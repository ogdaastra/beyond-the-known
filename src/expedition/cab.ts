import { Euler, Quaternion, Vector3, type Object3D } from 'three';
import {
  audioCueId,
  entityId,
  vehicleId,
  type ColliderHandle,
  type EntityId,
  type GameEventMap,
  type GameServices,
  type Grasp,
  type Grasping,
  type Handles,
  type InputAction,
  type Ride,
  type Seat,
  type Unsubscribe,
  type Vec3,
  type VehicleDefinition,
} from '../contracts';
import { keyName } from '../core';
import { facing, riding } from '../core/grasps';
import type { Structure } from '../core/walls';
import { AtHand } from './at-hand';
import type { Outside } from './chase-view';
import type { Expedition } from './expedition';
import { craftClass } from './crafts';
import { HullWalls } from './home-walls';
import { rays, type Launch, type Vessel } from './fleet';
import type { GroundShade } from './ground-shade';
import { MovingRoom, type Fixture, type Frame } from './moving-room';
import { nameplate } from './nameplate';
import type { Reserve } from './reserve';
import { stepIn } from './step-in';
import type { Pose, Terrain } from './strider';
import { Veil } from './veil';
import { lieOf, type Bed, type Bunk } from './waking';
import './vehicles.css';

export type Triple = [number, number, number];
export type Instruments = NonNullable<GameEventMap['vehicle:instruments']>;
export type Power = Pick<Reserve, 'draw' | 'charge' | 'capacity'>;
type Engine = NonNullable<GameEventMap['engine:load']>['engine'];

export interface PromptLabel {
  readonly text: string;
  readonly blocked?: boolean;
  /** Stays in view where the words round it are left out. */
  readonly name?: string;
}
interface Registrar {
  register(
    id: EntityId,
    verb: 'use',
    site?: undefined,
    label?: () => PromptLabel | null,
    handling?: Grasping,
  ): Unsubscribe;
  relabel(): void;
}

/** Light that falls on whatever is in front of it. */
export interface Beam {
  readonly on: boolean;
  readonly power: number;
  readonly tint?: number;
  readonly metres: number;
  readonly position: Vector3;
  readonly direction: Vector3;
}

/** What only the rest of the game can do for a vehicle that somebody lives in. */
export interface Yard {
  setDown(feet: Vec3, yaw: number, pitch?: number): void;
  /** Open the hold and the module bays. */
  open(vessel: Vessel): void;
  /** Power for a parked vehicle that stands near enough to somebody's home, or null. */
  grid(position: Vec3): Power | null;
  /** Lie down until there is something to get up for. A night in here is felt for some minutes. */
  sleep(warm: () => boolean, minutes: number, bunk: Bunk | null): void;
  still(): boolean;
  /** Something sticky has come off on their hands. */
  gum?(): void;
  /** Metres from the driver's eyes to the camera, or 0 while they look out of the windows. */
  away?(): number;
}

/** One vehicle as it stands in the world: how it lies and how it looks. */
export interface Machine {
  readonly motion: Frame & { asleep: boolean };
  readonly view: {
    readonly root: Object3D;
    readonly handles: Handles | null;
    /** What a hand goes to on that part of it. Null for what is only touched where they look. */
    grasp?(part: string): Grasp | null;
    dispose(): void;
  };
  readonly shade: Pick<GroundShade, 'update' | 'hide' | 'dispose'>;
  /** Seconds until its shadow is looked at again. The sun hardly moves over one that is parked. */
  shaded: number;
  /** What makes one that stands parked solid, and lets it be used from outside. */
  readonly solids: ColliderHandle[];
  readonly off: Unsubscribe[];
  readonly was: { readonly at: Vector3; readonly turn: Quaternion };
  /** How much of the sky it can see from where it is parked, looked at now and then. */
  sky: number;
  lookIn: number;
  /** Charge it gained or lost each second, lately. */
  flow: number;
  fed: Power | null;
}
/** Everything about one that has only just been put into the world, apart from what it is. */
export const idle = ({ position, turn }: Frame) => ({
  ...{ shaded: 0, solids: [], off: [], sky: 1, lookIn: 0, flow: 0, fed: null },
  was: { at: position.clone(), turn: turn.clone() },
});

/** Seconds for which a driver is reminded of the keys. */
export const HELP = 14;
/** What one pot of seal paste gives back. */
const PATCH = 0.35;
const HOME_CHARGE = 1.2;
const HOME_MEND = 0.012;
/** The share of its charge that a home keeps back. */
const HOME_KEEPS = 0.3;
/** Metres from which its shadow can still be made out. */
const SHADED = 110;
const SEATS: ReadonlySet<string> = new Set(['seat', 'helm', 'wheel']);
const DOWN: Vec3 = [0, -1, 0];
const UP: Vec3 = [0, 1, 0];
const solid = ['terrain', 'static'] as const;
const firm = { kind: 'rock', damp: 0 } as const;
const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

/**
 * What every vehicle with somebody inside it has in common, whatever it goes on: the way in and
 * out, the room, the keys, what is said and heard. How it moves and looks is its own business.
 */
export abstract class Cab<M extends Machine = Machine> {
  /** The class of vehicle that this looks after, which is also whose motors are heard. */
  abstract readonly craft: Engine;
  protected readonly machines = new Map<Vessel, M>();
  /** It as boxes, for whatever swims and must not end up in one of its rooms. */
  protected abstract readonly bulk: readonly Fixture[];
  private readonly outlines = new WeakMap<M, HullWalls>();
  protected services: GameServices | null = null;
  /** What a driver has asked for with a hand that is still on its way to the switch. */
  protected readonly atHand = new AtHand();
  protected readonly off: Unsubscribe[] = [];
  protected readonly veil = new Veil();
  private readonly panel = document.createElement('div');
  private readonly line = document.createElement('span');
  private readonly help = document.createElement('small');

  /** All of them that are out there, as walls to go round. */
  *hulls(): Generator<Structure> {
    for (const machine of this.machines.values()) {
      let walls = this.outlines.get(machine);
      if (!walls) this.outlines.set(machine, (walls = new HullWalls(this.bulk)));
      yield walls.at(machine.motion, machine.motion.asleep);
    }
  }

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
  protected from: Vec3 = [0, 0, 0];
  private readonly fixed: Unsubscribe[] = [];
  private told = '';
  private shown = '';
  private heard = -1;
  private closed = '';
  /** The time by the sky a frame ago. */
  private hour: number | null = null;

  protected readonly spot = new Vector3();
  protected readonly turn = new Quaternion();
  protected readonly euler = new Euler(0, 0, 0, 'YXZ');

  constructor(
    private readonly root: HTMLElement,
    protected readonly interactions: Registrar,
    protected readonly kit: Expedition,
    protected readonly yard: Yard,
  ) {
    this.panel.className = 'helm-prompt';
    this.panel.setAttribute('role', 'status');
    this.panel.hidden = true;
    this.panel.append(this.line, this.help);
  }

  init(services: GameServices): void {
    if (this.services) throw new Error(`Already active: ${this.craft}`);
    this.services = services;
    this.root.append(this.veil.element, this.panel);
    this.off.push(
      services.bus.on('engine:paused', () => {
        this.heard = -1;
      }),
      services.bus.on('interaction:performed', ({ target }) => {
        for (const vessel of this.machines.keys()) {
          const id = this.name(vessel);
          if (target === id) this.board(vessel);
          else if (target === `${id}_hull`) this.tend(vessel);
          else if (target.startsWith(`${id}_`)) this.used(vessel, target.slice(id.length + 1));
        }
      }),
    );
  }

  dispose(): void {
    for (const off of this.off.splice(0)) off();
    this.veil.element.remove();
    this.panel.remove();
    this.services = null;
  }

  // ------------------------------------------------------------------------------- Asked by others

  /** Climb in from where they stand. */
  abstract board(vessel: Vessel): void;
  /** Anything else on it that has a name was used. */
  protected abstract used(vessel: Vessel, what: string): void;
  /** Where a new one could be put together in front of the player, or why it cannot. */
  abstract site(
    definition: VehicleDefinition,
    aim: { readonly eye: Vec3; readonly look: Vec3 },
  ): Launch;
  /** Somewhere that one could stand after the land has changed, or null. */
  abstract stand(x: number, z: number, heading: number): Pose | null;
  /** Something alive has pushed the one that somebody is in. */
  abstract shoved(): void;
  /** For the player's controls. Null when they have their own legs to move them. */
  abstract readonly ride: () => Ride | null;
  /** For the view from outside, as long as somebody drives. */
  abstract readonly outside: () => Outside | null;
  /** For the lamp the player already carries: the one they are in shines in its place. */
  abstract readonly beam: () => Beam | null;

  /** The one that the player is in, as it stands in the world. */
  protected get held(): M | null {
    return (this.vessel && this.machines.get(this.vessel)) ?? null;
  }
  /** Where the hull is while somebody is in it and it is on the move, or null. */
  get hullAt(): Vec3 | null {
    const machine = this.held;
    if (!machine || !this.inside || machine.motion.asleep) return null;
    return machine.motion.position.toArray();
  }
  /** Metres from there to its bow, for one that is long enough for that to matter. */
  get bow(): number | null {
    return null;
  }
  /** The nearest one to somebody, for what grows under it. */
  readonly under = (): { readonly at: Vec3; readonly heading: number } | null => {
    const eye = this.services?.render.camera.position;
    let best: M | null = null;
    let nearest = 90;
    for (const machine of this.machines.values()) {
      const far = eye ? machine.motion.position.distanceTo(eye) : Infinity;
      if (far >= nearest) continue;
      nearest = far;
      best = machine;
    }
    if (!best) return null;
    const { x, y, z } = best.motion.position;
    this.euler.setFromQuaternion(best.motion.turn, 'YXZ');
    return { at: [x, y - this.over(best), z], heading: this.euler.y };
  };
  /** Metres from the ground up to where the frame of one begins. */
  protected over(_: M): number {
    return 0;
  }

  /** The one that the player is in, on their feet or in its seat. */
  get aboard(): Vessel | null {
    return this.phase === 'none' ? null : this.vessel;
  }
  /** Inside it, and not only on the way in. */
  get inside(): boolean {
    return this.phase !== 'none' && this.room !== null;
  }
  /** Out in the weather, although they are aboard. */
  get outdoors(): boolean {
    return false;
  }
  get driving(): boolean {
    return this.inside && !!this.room?.seated;
  }
  /** What the driver has their hands on, or null for anybody else. */
  readonly handles = (): Handles | null =>
    this.driving && this.phase !== 'none' ? (this.held?.view.handles ?? null) : null;
  /** Whether their hands are busy: at the controls and at the door, or `use` in its rooms. */
  get hands(): boolean | 'use' {
    if (this.phase === 'none') return false;
    return this.phase !== 'aboard' || this.driving || 'use';
  }
  /** Where the player's eyes are in the room, as if it stood still. Null in the seat and outside. */
  readonly within = (): Vec3 | null =>
    this.room && !this.room.seated && this.phase !== 'none' ? this.room.place : null;
  /** How the one that the player is in lies, as it is drawn. */
  readonly hull = (): Quaternion | null =>
    this.inside ? (this.held?.view.root.quaternion ?? null) : null;
  /** The bunk in the one that the player is in, from a bed in its own frame. */
  protected berth(bed: Bed): Bunk {
    const at = this.spot;
    return {
      lie: () => {
        const frame = this.held?.motion;
        if (!frame || !this.room) return null;
        return lieOf(
          (point) => at.fromArray(point).applyQuaternion(frame.turn).add(frame.position).toArray(),
          bed,
        );
      },
      turn: () => {
        const [x, , z] = bed.room;
        this.room?.stand(this.room.feet, Math.atan2(-x, -z));
      },
    };
  }
  /** Turns a look into the world into a look at the room. */
  readonly aim = (): ((origin: Triple, direction: Triple) => void) | null => {
    const { room } = this;
    const frame = this.held?.motion;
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
  recharge(): string | null {
    const { vessel } = this;
    if (!vessel || !this.inside) return 'You are not aboard anything.';
    if (vessel.charge > 0.95) return `The ${vessel.name}'s cell is already full.`;
    const given = this.kit.drain((1 - vessel.charge) / 0.5);
    if (typeof given === 'string') return given;
    vessel.power.charge += vessel.power.capacity * 0.5 * given;
    this.cue('cell_fit');
    return null;
  }

  protected name(vessel: Vessel): EntityId {
    return entityId(`veh_${String(vessel.id)}`);
  }
  protected live(vessel: Vessel): boolean {
    return vessel.power.charge > 0 && !(vessel === this.vessel && this.spent);
  }

  // ------------------------------------------------------------------- One for each in the fleet

  protected abstract raise(services: GameServices, vessel: Vessel): M;
  /** Show what it is fitted out with. */
  protected abstract dress(vessel: Vessel, machine: M): void;
  /** Solid and usable from outside, for as long as it is parked with nobody in it. */
  protected abstract fix(services: GameServices, vessel: Vessel, machine: M): void;

  /** One was put together, taken apart, fitted out or moved. */
  changed(): void {
    const { services } = this;
    if (!services) return;
    const fleet = this.kit.fleet.of(this.craft);
    for (const [vessel, machine] of this.machines)
      if (!fleet.includes(vessel)) this.lift(services, vessel, machine);
    for (const vessel of fleet) {
      let machine = this.machines.get(vessel);
      if (!machine) this.machines.set(vessel, (machine = this.raise(services, vessel)));
      this.dress(vessel, machine);
      const loose = (this.phase !== 'none' && vessel === this.vessel) || !machine.motion.asleep;
      if (loose === (machine.solids.length === 0)) continue;
      if (loose) this.loosen(services, machine);
      else this.fix(services, vessel, machine);
    }
    this.interactions.relabel();
  }
  private lift(services: GameServices, vessel: Vessel, machine: M): void {
    this.loosen(services, machine);
    machine.view.dispose();
    machine.shade.dispose();
    this.machines.delete(vessel);
  }
  /** Take every one of them out of the scene. The next save to load puts its own there. */
  clear(): void {
    const { services } = this;
    if (!services) return;
    for (const [vessel, machine] of [...this.machines]) this.lift(services, vessel, machine);
  }
  /** Everything follows the save that was just read. Returns the one that the player was in. */
  protected restore(): Vessel | null {
    this.veil.drop();
    this.clear();
    this.empty();
    this.hour = null;
    const fleet = this.kit.fleet.of(this.craft);
    const vessel = fleet.find(({ piloted, aboard }) => piloted || aboard);
    this.changed();
    if (!vessel) return null;
    this.vessel = vessel;
    this.phase = 'aboard';
    this.changed();
    return vessel;
  }
  /** Where it stood in the save, for whoever makes it anew. */
  protected poseOf({ position, heading, tilt }: Vessel): Pose {
    this.euler.set(tilt[0], heading, tilt[1], 'YXZ');
    return { position, turn: this.turn.setFromEuler(this.euler).toArray() };
  }

  /** The land as wheels and feet find it. */
  protected readonly land: Terrain = {
    ray: (from, way, metres) => this.services?.physics.raycast(from, way, metres, solid) ?? null,
    footing: (x, y, z) => {
      const ground = this.services?.world.groundAt?.(x, z, y + 0.5);
      // Whatever was built or lies on the land is as good as rock.
      return ground && Math.abs(ground.y - y) < 0.4 ? ground : firm;
    },
    water: (x, y, z) => this.depthAt(x, y, z),
    charted: (x, z) => (this.services?.world.heightAt(x, z) ?? null) !== null,
  };

  /** Its shadow, for as long as anybody is near enough to miss it. */
  protected cast({ world, sky }: GameServices, machine: M, far: number, dt: number): void {
    const { shade, motion, view } = machine;
    if (far > SHADED || !view.root.visible) {
      shade.hide();
      machine.shaded = 0;
      return;
    }
    machine.shaded -= dt;
    if (motion.asleep && machine.shaded > 0) return;
    machine.shaded = 1.5;
    const { position, quaternion } = view.root;
    this.spot.set(0, -this.over(machine), 0).applyQuaternion(quaternion).add(position);
    shade.update(this.spot, quaternion, sky, (x, z, below) => world.heightAt(x, z, below));
  }

  /** Whether it lies still enough for a cable from somebody's home. */
  protected moored({ motion }: M): boolean {
    return motion.asleep;
  }
  /** Daylight on the film, and power from a home close by. */
  protected feed({ world, sky }: GameServices, dt: number, daylight: number): void {
    // Somebody slept. The cable was in all that time.
    const now = sky?.seconds ?? 0;
    const slept = this.hour === null || now - this.hour < 30 ? 0 : now - this.hour;
    this.hour = now;
    for (const [vessel, machine] of this.machines) {
      const { motion } = machine;
      const { power, traits } = vessel;
      const { x, y, z } = motion.position;
      machine.lookIn -= dt;
      if (machine.lookIn <= 0) {
        machine.lookIn = 1.5;
        machine.sky = world.groundAt?.(x, z, y + 0.5)?.open ?? 1;
        const before = machine.fed;
        machine.fed = this.moored(machine) ? this.yard.grid([x, y, z]) : null;
        if (machine.fed && !before && vessel === this.vessel && vessel.charge < 1)
          this.warn(
            'cable',
            true,
            false,
            'Parked close enough to run a cable. It is charging now.',
          );
      }
      let gained = rays(traits, daylight * machine.sky, y) * dt;
      const { fed } = machine;
      // Never the last of what a home lives on.
      if (fed && fed.charge > fed.capacity * HOME_KEEPS) {
        const spare = fed.charge - fed.capacity * HOME_KEEPS;
        const wanted = Math.min(spare, power.capacity - power.charge, HOME_CHARGE * (dt + slept));
        if (wanted > 0 && fed.draw(wanted)) gained += wanted;
        if (vessel.hull < 1 && fed.draw(HOME_MEND * 12 * dt)) {
          const before = Math.ceil(vessel.hull * 100);
          vessel.hull = Math.min(1, vessel.hull + HOME_MEND * (dt + slept));
          if (Math.ceil(vessel.hull * 100) !== before) this.interactions.relabel();
          if (vessel.hull >= 1) this.tell(vessel, 'repaired');
        }
      }
      power.charge += gained;
      if (motion.asleep) machine.flow += (gained / dt - machine.flow) * Math.min(1, 2 * dt);
    }
  }

  /** This high over the middle of every one that is parked. */
  protected *parked(over: Vec3): Generator<Vec3> {
    for (const [vessel, { motion }] of this.machines) {
      if (vessel === this.vessel) continue;
      this.spot
        .set(...over)
        .applyQuaternion(motion.turn)
        .add(motion.position);
      yield this.spot.toArray();
    }
  }

  // ------------------------------------------------------------------------- What is said

  protected condition(vessel: Vessel): string {
    const body = craftClass(this.craft).body.toLowerCase();
    return `${nameplate(vessel)}, ${body} ${String(Math.ceil(vessel.hull * 100))}%`;
  }
  /** Its flanks are lockers. A dent in one of them comes first. */
  protected hullLabel(vessel: Vessel): PromptLabel {
    const name = nameplate(vessel);
    if (vessel.hull > 0.995) return { text: `Open the hold · ${this.condition(vessel)}`, name };
    const body = craftClass(this.craft).body.toLowerCase();
    return this.kit.pack.count('itm_seal_paste')
      ? { text: `Patch the ${body} · 1 ${this.kit.name('itm_seal_paste')}`, name }
      : {
          text: `Open the hold · ${body} ${String(Math.ceil(vessel.hull * 100))}%, needs seal paste`,
          name,
        };
  }
  /** One pot of paste on whatever is worst, or a look in the lockers. */
  private tend(vessel: Vessel): void {
    if (vessel.hull > 0.995 || !this.kit.pack.count('itm_seal_paste')) {
      this.yard.open(vessel);
      return;
    }
    this.kit.spend([{ item: 'itm_seal_paste', count: 1 }]);
    vessel.hull = Math.min(1, vessel.hull + PATCH);
    this.cue('hull_patch', vessel.position);
    this.interactions.relabel();
    this.tell(vessel, 'repaired');
    this.checkpoint();
  }

  protected key(action: InputAction): string {
    const { input } = this.services ?? {};
    if (!input) return '';
    const name = keyName(input, action);
    return input.device === 'keys' ? name.toUpperCase() : name;
  }
  protected cue(name: string, position: Vec3 | null = null): void {
    this.services?.bus.emit('audio:cue', { cue: audioCueId(name), position });
  }
  protected notify(text: string): void {
    this.services?.bus.emit('ui:notification', { kind: 'system', text });
  }
  /** Why the key that they just pressed did nothing. It shows in quiet play as well. */
  protected refuse(text: string): void {
    this.services?.bus.emit('ui:notification', { kind: 'answer', text });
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
    this.services?.bus.emit('engine:load', { engine: this.craft, load: now, noise });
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
  /**
   * What the interaction key does in the seat, and for a while what all the others do. A `job` is
   * something in front of them that one of the other keys would do now, and it always shows.
   */
  protected prompt(
    dt: number,
    word: string,
    keys: readonly (readonly [InputAction, string])[],
    job: {
      readonly action: InputAction;
      readonly text: string;
      readonly blocked: boolean;
    } | null = null,
  ) {
    const seated = this.phase === 'aboard' && this.driving;
    const away = !!this.yard.away?.();
    this.helpFor = Math.max(0, this.helpFor - (seated ? dt : 0));
    const taught = seated && this.helpFor > 0;
    const line = seated && job ? job.text : taught ? word : '';
    const help = taught
      ? [...keys, ['outside_view', away ? 'inside' : 'outside'] as const]
          .map(([action, does]) => `${this.key(action)}\u00a0${does}`)
          .join(' · ')
      : '';
    const press = this.key(job?.action ?? 'interact');
    const told = `${line}|${help}|${press}|${String(job?.blocked)}|${this.vessel?.name ?? ''}`;
    if (told === this.told) return;
    this.told = told;
    this.panel.hidden = !line;
    // Its words go with it.
    if (!line) return;
    this.panel.dataset['kind'] = job ? 'work' : 'leave';
    this.panel.toggleAttribute('data-blocked', !!job?.blocked);
    this.panel.dataset['view'] = away ? 'outside' : 'seat';
    const cap = document.createElement('kbd');
    cap.textContent = press;
    const words = document.createElement('span');
    // What cannot be done has no key.
    words.textContent = job?.blocked ? line : ` · ${line}`;
    this.line.replaceChildren(...(job?.blocked ? [] : [cap]), words);
    this.help.textContent = help;
  }

  // -------------------------------------------------------------------------- In and out

  /** Seconds from the first step towards it to the moment that they are through the door. */
  protected abstract readonly through: number;
  /** How many of those are left to somebody who is on their way in, or null. */
  readonly door = (): number | null =>
    this.phase === 'entering' && !this.inside ? Math.max(0, this.through - this.age) : null;

  /** Begin to climb in, from where they stand. */
  protected enter(services: GameServices, vessel: Vessel): void {
    const { x, y, z } = services.render.camera.position;
    this.from = [x, y, z];
    this.vessel = vessel;
    this.phase = 'entering';
    this.age = 0;
  }
  /** Towards the door, as far as anybody gets before it is dark. */
  protected approach(door: Vector3, yaw: number, pitch: number): Seat {
    const t = this.yard.still() ? 0 : this.age / this.through;
    return { ...stepIn(this.from, door.toArray(), t, yaw, pitch), stale: false };
  }
  /** Dark halfway in, and dark by the time they step out. Both in seconds. */
  protected curtain(entering: number, leaving: number): void {
    const dip =
      this.phase === 'entering'
        ? 1 - Math.abs(this.age / (entering / 2) - 1)
        : this.phase === 'leaving'
          ? Math.min(1, this.age / (leaving / 2))
          : 0;
    this.veil.set(dip);
  }
  /** Out of it, with nothing said about where the player goes next. */
  protected empty(): void {
    this.phase = 'none';
    this.vessel = null;
    this.strip();
    this.veil.lift();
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
    /** Metres over its origin at which the way out has to be clear. */
    chest = 1.2,
  ): [feet: Vec3, yaw: number] {
    for (const step of steps) {
      const at = new Vector3(...step).applyQuaternion(turn).add(position);
      const floor = physics.raycast([at.x, at.y + 1.5, at.z], DOWN, 3.6, solid);
      if (!floor || floor.normal[1] < 0.6) continue;
      const feet: Vec3 = [at.x, floor.point[1] + 0.05, at.z];
      if (physics.raycast([feet[0], feet[1] + 0.1, feet[2]], UP, 1.8, solid)) continue;
      const from = new Vector3(0, chest, step[2] * 0.6).applyQuaternion(turn).add(position);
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
    words: Readonly<Record<string, () => PromptLabel | null>>,
  ): void {
    const id = this.name(vessel);
    this.strip();
    this.room = new MovingRoom(
      services.physics,
      parts.map((part) => (part.name ? { ...part, name: `${id}_${part.name}` } : part)),
    );
    for (const [name, text] of Object.entries(words)) {
      const part = parts.find((one) => one.name === name);
      this.label(this.fixed, `${id}_${name}`, text, (spot) => {
        const view = this.machines.get(vessel)?.view;
        // They sit down with their hands on what they steer with.
        if (!view || SEATS.has(name)) return null;
        return view.grasp?.(name) ?? (part ? this.touch(view.root, part, spot) : null);
      });
    }
  }
  private strip(): void {
    for (const off of this.fixed.splice(0)) off();
    this.room?.dispose();
    this.room = null;
  }
  /** An open hand on that side of something which they look at. */
  private touch(root: Object3D, { at, half }: Fixture, spot: Vec3): Grasp | null {
    if (!this.room) return null;
    const there = this.room.within(spot);
    const out = ([0, 1, 2] as const).map((i) => (there[i] - at[i]) / half[i]);
    const most = Math.max(...out.map(Math.abs));
    const [x = 0, y = 0, z = 0] = out.map((far) => (Math.abs(far) === most ? Math.sign(far) : 0));
    return { way: 'lay', at: riding(root, facing(there, [x, y, z])) };
  }
  protected label(
    off: Unsubscribe[],
    id: string,
    text: () => PromptLabel | null,
    handling?: Grasping,
  ): void {
    off.push(this.interactions.register(entityId(id), 'use', undefined, text, handling));
  }
  /** One solid part of a parked hull, given in the hull's own frame. */
  protected wall(
    { physics }: GameServices,
    { solids }: Machine,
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
  protected loosen({ physics }: GameServices, { solids, off }: Machine): void {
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
    const water = this.services?.world.sampleWater(probe, true);
    return water ? (water.around ?? (water.submerged ? water.depth : 0)) : 0;
  }
}
