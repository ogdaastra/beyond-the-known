import { Euler, Quaternion, Vector3 } from 'three';
import {
  audioCueId,
  entityId,
  vehicleId,
  type ColliderHandle,
  type EntityId,
  type GameEventMap,
  type GameServices,
  type InputAction,
  type Seat,
  type Unsubscribe,
  type Vec3,
} from '../contracts';
import type { Expedition } from './expedition';
import type { Vessel } from './fleet';
import { MovingRoom, type Fixture, type Frame } from './moving-room';
import type { Reserve } from './reserve';
import './vehicles.css';

export type Triple = [number, number, number];
export type Instruments = NonNullable<GameEventMap['vehicle:instruments']>;
export type Power = Pick<Reserve, 'draw' | 'charge' | 'capacity'>;
type Engine = NonNullable<GameEventMap['engine:load']>['engine'];

export interface PromptLabel {
  readonly text: string;
  readonly blocked?: boolean;
}
interface Registrar {
  register(id: EntityId, verb: 'use', site?: undefined, label?: () => PromptLabel): Unsubscribe;
  relabel(): void;
}

/** What only the rest of the game can do for a vehicle that somebody lives in. */
export interface Yard {
  setDown(feet: Vec3, yaw: number, pitch?: number): void;
  /** Open the hold and the module bays. */
  open(vessel: Vessel): void;
  /** Power for a parked vehicle that stands near enough to somebody's home, or null. */
  grid(position: Vec3): Power | null;
  /** Lie down until there is something to get up for. A night in here is felt for some minutes. */
  sleep(warm: () => boolean, minutes: number): void;
  still(): boolean;
  /** Metres from the driver's eyes to the camera, or 0 while they look out of the windows. */
  away?(): number;
}

/** What makes one that stands parked solid, and lets it be used from outside. */
export interface Parked {
  readonly solids: ColliderHandle[];
  readonly off: Unsubscribe[];
}

/** Seconds for which a driver is reminded of the keys. */
export const HELP = 14;
const DOWN: Vec3 = [0, -1, 0];
const UP: Vec3 = [0, 1, 0];
const solid = ['terrain', 'static'] as const;
const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

/**
 * What every vehicle with somebody inside it has in common, whatever it goes on: the way in and
 * out, the room, the keys, what is said and heard. How it moves and looks is its own business.
 */
export abstract class Cab {
  /** Whose motors are heard. */
  protected abstract readonly engine: Engine;
  protected services: GameServices | null = null;
  protected readonly off: Unsubscribe[] = [];
  private readonly veil = document.createElement('div');
  private readonly panel = document.createElement('div');
  private readonly line = document.createElement('span');
  private readonly help = document.createElement('small');

  protected phase: 'none' | 'entering' | 'aboard' | 'leaving' = 'none';
  /** Seconds since they began to climb in, or out. */
  protected age = 0;
  /** The one that the player is in. */
  protected vessel: Vessel | null = null;
  protected room: MovingRoom | null = null;
  /** Its cell ran flat, and has not gained enough since to go on. */
  protected spent = false;
  /** Seconds for which the keys are still shown. */
  protected helpFor = 0;
  protected readonly warned = new Set<string>();
  /** Where they stood when they began to climb in. */
  private from: Vec3 = [0, 0, 0];
  private readonly fixed: Unsubscribe[] = [];
  private told = '';
  private shown = '';
  private heard = -1;
  private closed = '';

  protected readonly spot = new Vector3();
  protected readonly turn = new Quaternion();
  protected readonly euler = new Euler(0, 0, 0, 'YXZ');

  constructor(
    private readonly root: HTMLElement,
    protected readonly interactions: Registrar,
    protected readonly kit: Expedition,
    protected readonly yard: Yard,
  ) {
    this.veil.className = 'helm-veil';
    this.veil.hidden = true;
    this.panel.className = 'helm-prompt';
    this.panel.setAttribute('role', 'status');
    this.panel.hidden = true;
    this.panel.append(this.line, this.help);
  }

  init(services: GameServices): void {
    if (this.services) throw new Error(`Already active: ${this.engine}`);
    this.services = services;
    this.root.append(this.veil, this.panel);
    this.off.push(
      services.bus.on('engine:paused', () => {
        this.heard = -1;
      }),
    );
  }

  dispose(): void {
    for (const off of this.off.splice(0)) off();
    this.veil.remove();
    this.panel.remove();
    this.services = null;
  }

  // ------------------------------------------------------------------------------- Asked by others

  /** Where the one that the player is in is, and how it lies. */
  protected abstract get frame(): Frame | null;

  /** The one that the player is in, on their feet or in its seat. */
  get aboard(): Vessel | null {
    return this.phase === 'none' ? null : this.vessel;
  }
  /** Inside it, and not only on the way in. */
  get inside(): boolean {
    return this.phase !== 'none' && this.room !== null;
  }
  get driving(): boolean {
    return this.inside && !!this.room?.seated;
  }
  /** What the interaction key may be used for: everything, only the scanner, or nothing. */
  get hands(): boolean | 'scan' {
    if (this.phase === 'none') return false;
    if (this.phase !== 'aboard') return true;
    return this.driving ? 'scan' : false;
  }
  /** Where the player's eyes are in the room, as if it stood still. Null in the seat and outside. */
  readonly within = (): Vec3 | null =>
    this.room && !this.room.seated && this.phase !== 'none' ? this.room.place : null;
  /** Turns a look into the world into a look at the room. */
  readonly aim = (): ((origin: Triple, direction: Triple) => void) | null => {
    const { room, frame } = this;
    if (!room || room.seated || !frame) return null;
    return (origin, direction) => {
      room.aim(frame, origin, direction);
    };
  };
  /** Power for something small, from the one that the player is in. */
  outlet(): Vessel['power'] | null {
    const { vessel } = this;
    return vessel && this.inside && vessel.charge > 0.3 && this.live(vessel) ? vessel.power : null;
  }
  /** Fit a spare cell to the one that the player is in. Says why when it cannot. */
  recharge(amount: number): string | null {
    const { vessel } = this;
    if (!vessel || !this.inside) return 'You are not aboard anything.';
    if (vessel.charge > 0.95) return `The ${vessel.name}'s cell is already full.`;
    vessel.power.charge += vessel.power.capacity * 0.5 * amount;
    this.cue('cell_fit');
    return null;
  }

  protected name(vessel: Vessel): EntityId {
    return entityId(`veh_${String(vessel.id)}`);
  }
  protected live(vessel: Vessel): boolean {
    return vessel.power.charge > 0 && !(vessel === this.vessel && this.spent);
  }

  // ------------------------------------------------------------------------- What is said

  protected key(action: InputAction): string {
    const [code = ''] = this.services?.input.bindings()[action] ?? [];
    return code
      .replace(/^Key(?=[A-Z]$)/, '')
      .replace(/^(Shift|Control|Alt)(Left|Right)$/, '$1')
      .replace(/^Digit/, '')
      .toUpperCase();
  }
  protected cue(name: string, position: Vec3 | null = null): void {
    this.services?.bus.emit('audio:cue', { cue: audioCueId(name), position });
  }
  protected notify(text: string): void {
    this.services?.bus.emit('ui:notification', { kind: 'system', text });
  }
  protected tell(vessel: Vessel, change: GameEventMap['vehicle:changed']['change']): void {
    this.services?.bus.emit('vehicle:changed', {
      vehicle: vehicleId(vessel.definition.id),
      change,
    });
  }
  protected checkpoint(): void {
    this.services?.bus.emit('save:requested', { reason: 'checkpoint' });
  }
  /** Said once, until whatever caused it has clearly passed. */
  protected warn(kind: string, active: boolean, over: boolean, text: string): void {
    if (over) this.warned.delete(kind);
    if (!active || this.warned.has(kind)) return;
    this.warned.add(kind);
    this.notify(text);
  }
  /** How hard its motors work and how far they are heard, both from 0 to 1. */
  protected sound(load: number, noise: number): void {
    const now = Math.round(load * 40) / 40;
    if (now === this.heard) return;
    this.heard = now;
    this.services?.bus.emit('engine:load', { engine: this.engine, load: now, noise });
  }
  /** The room is a shelter like any other: warm, dry and quiet. */
  protected enclose(inside: boolean, powered = true): void {
    const now = inside ? String(powered) : '';
    if (now === this.closed) return;
    this.closed = now;
    this.services?.bus.emit('shelter:changed', { inside, powered });
  }
  /** The gauges of whoever drives, or null for somebody who does not. */
  protected report(now: Instruments | null): void {
    const key = now ? JSON.stringify(now) : '';
    if (key === this.shown) return;
    this.shown = key;
    this.services?.bus.emit('vehicle:instruments', now);
  }
  /** What the interaction key does in the seat, and for a while what all the others do. */
  protected prompt(dt: number, word: string, keys: readonly (readonly [InputAction, string])[]) {
    const seated = this.phase === 'aboard' && this.driving;
    const away = !!this.yard.away?.();
    this.helpFor = Math.max(0, this.helpFor - (seated ? dt : 0));
    const line = seated && this.helpFor > 0 ? word : '';
    const help = line
      ? [...keys, ['outside_view', away ? 'inside' : 'outside'] as const]
          .map(([action, does]) => `${this.key(action)}\u00a0${does}`)
          .join(' · ')
      : '';
    const told = `${line}|${help}|${this.vessel?.name ?? ''}`;
    if (told === this.told) return;
    this.told = told;
    this.panel.hidden = !line;
    this.panel.dataset['kind'] = 'leave';
    this.panel.dataset['view'] = away ? 'outside' : 'seat';
    const cap = document.createElement('kbd');
    cap.textContent = this.key('interact');
    const words = document.createElement('span');
    words.textContent = ` · ${line}`;
    this.line.replaceChildren(cap, words);
    this.help.textContent = help;
  }

  // -------------------------------------------------------------------------- In and out

  /** Begin to climb in, from where they stand. */
  protected enter(services: GameServices, vessel: Vessel): void {
    const { x, y, z } = services.render.camera.position;
    this.from = [x, y, z];
    this.vessel = vessel;
    this.phase = 'entering';
    this.age = 0;
  }
  /** Towards the door, as far as anybody gets before it is dark. */
  protected approach(door: Vector3, seconds: number, yaw: number, pitch: number): Seat {
    const near = this.yard.still() ? 0 : Math.min(1, this.age / seconds) ** 2 * 0.55;
    return {
      eye: [
        this.from[0] + (door.x - this.from[0]) * near,
        this.from[1] + (door.y - this.from[1]) * near,
        this.from[2] + (door.z - this.from[2]) * near,
      ],
      yaw,
      pitch,
      roll: 0,
      stale: false,
    };
  }
  /** Dark halfway in, and dark by the time they step out. Both in seconds. */
  protected curtain(entering: number, leaving: number): void {
    const dip =
      this.phase === 'entering'
        ? 1 - Math.abs(this.age / (entering / 2) - 1)
        : this.phase === 'leaving'
          ? Math.min(1, this.age / (leaving / 2))
          : 0;
    this.veil.hidden = dip <= 0;
    this.veil.style.opacity = Math.min(1, Math.max(0, dip) * 1.25).toFixed(3);
  }
  /** Out of it, with nothing said about where the player goes next. */
  protected empty(): void {
    this.phase = 'none';
    this.vessel = null;
    this.strip();
    this.veil.hidden = true;
    this.panel.hidden = true;
    this.told = '';
    const { services } = this;
    if (!services) return;
    this.sound(0, 0);
    this.enclose(false);
    services.render.setDryRoom?.(null);
    this.report(null);
  }
  /** Somewhere free to stand: the first of these steps that there is room on, or else the roof. */
  protected clearSpot(
    { physics }: GameServices,
    { position, turn }: Frame,
    heading: number,
    steps: readonly Vec3[],
    roof: Vec3,
  ): [feet: Vec3, yaw: number] {
    for (const step of steps) {
      const at = new Vector3(...step).applyQuaternion(turn).add(position);
      const floor = physics.raycast([at.x, at.y + 1.5, at.z], DOWN, 3.6, solid);
      if (!floor || floor.normal[1] < 0.6) continue;
      const feet: Vec3 = [at.x, floor.point[1] + 0.05, at.z];
      if (physics.raycast([feet[0], feet[1] + 0.1, feet[2]], UP, 1.8, solid)) continue;
      const from = new Vector3(0, 1.2, step[2] * 0.6).applyQuaternion(turn).add(position);
      const to = new Vector3(at.x, feet[1] + 1.1, at.z).sub(from);
      const span = to.length();
      to.divideScalar(span);
      if (physics.raycast(from.toArray(), to.toArray(), span + 0.4, solid)) continue;
      return [feet, wrap(heading + Math.atan2(-step[0], step[2]) + Math.PI)];
    }
    return [new Vector3(...roof).applyQuaternion(turn).add(position).toArray(), heading];
  }

  // -------------------------------------------------------------------- The room and the hull

  /** Make the room. Every part with a name answers to a look with the words given for it. */
  protected furnish(
    services: GameServices,
    vessel: Vessel,
    parts: readonly Fixture[],
    words: Readonly<Record<string, () => PromptLabel>>,
  ): void {
    const id = this.name(vessel);
    this.strip();
    this.room = new MovingRoom(
      services.physics,
      parts.map((part) => (part.name ? { ...part, name: `${id}_${part.name}` } : part)),
    );
    for (const [name, text] of Object.entries(words)) this.label(this.fixed, `${id}_${name}`, text);
  }
  private strip(): void {
    for (const off of this.fixed.splice(0)) off();
    this.room?.dispose();
    this.room = null;
  }
  protected label(off: Unsubscribe[], id: string, text: () => PromptLabel): void {
    off.push(this.interactions.register(entityId(id), 'use', undefined, text));
  }
  /** One solid part of a parked hull, given in the hull's own frame. */
  protected wall(
    { physics }: GameServices,
    { solids }: Parked,
    { position, turn }: Frame,
    userData: string,
    at: Vec3,
    halfExtents: Vec3,
  ): void {
    const { x, y, z } = this.spot
      .set(...at)
      .applyQuaternion(turn)
      .add(position);
    solids.push(
      physics.addCollider({
        group: 'static',
        position: [x, y, z],
        rotation: turn.toArray(),
        shape: { kind: 'box', halfExtents },
        userData,
      }),
    );
  }
  protected loosen({ physics }: GameServices, { solids, off }: Parked): void {
    for (const release of off.splice(0)) release();
    for (const handle of solids.splice(0)) physics.removeCollider(handle);
  }
  /** What a save remembers of how it stands. */
  protected note(vessel: Vessel | null, { position, turn }: Frame): void {
    if (!vessel) return;
    position.toArray(vessel.position);
    this.euler.setFromQuaternion(turn, 'YXZ');
    vessel.heading = this.euler.y;
    vessel.tilt[0] = this.euler.x;
    vessel.tilt[1] = this.euler.z;
  }

  private readonly probe: Triple = [0, 0, 0];
  /** Metres of water over a point in the world, or 0. */
  protected depthAt(x: number, y: number, z: number): number {
    const { probe } = this;
    probe[0] = x;
    probe[1] = y;
    probe[2] = z;
    const water = this.services?.world.sampleWater(probe);
    return water ? (water.around ?? (water.submerged ? water.depth : 0)) : 0;
  }
}
