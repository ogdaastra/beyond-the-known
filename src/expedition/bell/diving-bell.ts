import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import {
  audioCueId,
  entityId,
  SYSTEM_ORDER,
  vehicleId,
  type AirPocket,
  type AirSample,
  type ColliderHandle,
  type GameServices,
  type GameSystem,
  type Grasping,
  type Handles,
  type InputAction,
  type ItemId,
  type Looming,
  type Ride,
  type Seat,
  type Unsubscribe,
  type Vec3,
  type VehicleDefinition,
} from '../../contracts';
import { keyName } from '../../core';
import { eggs } from '../flue/brood';
import { CABLE, dark, gap, PLUMB, rises } from '../../core/flue';
import { Brooder, type Deed } from './brooder';
import { BrooderBody } from './brooder-body';
import type { Beam, PromptLabel, Triple } from '../cab';
import { Vessel } from '../fleet';
import { Headlights } from '../headlights';
import { Veil } from '../veil';
import { stepIn } from '../step-in';
import { Hang } from './hang';
import { BellModel } from './model';
import { DECK, EYE, GLASS, HUNG, STEP, TOLL } from './places';

const { abs, cos, exp, hypot, max, min, PI, sin } = Math;
const clamp = (x: number, low = 0, high = 1) => max(low, min(high, x));
const wrap = (angle: number) => Math.atan2(sin(angle), cos(angle));

/** Seconds to climb in and out, and when it is dark on the way. */
const [IN, OUT] = [1.5, 1.1];
/** Seconds for which whoever sits in it is reminded of the keys. */
const HELP = 22;
/** How far they can look aside before the seat turns after them, in radians, and how fast it does. */
const GLANCES = 0.5;
const TURNS = 3.2;
/** Metres that the lamp shines, and how strong it is. */
const [REACH, BRIGHT] = [48, 1.95];
/** Metres from which the float is still drawn, and at which its bell is heard. */
const DRAWN = 900;
const TOLLS = 460;
const SEA = 0xc9f2e6;
const AIR = 0xffecc8;

/** What the rest of the game knows about whoever sits in it. */
export interface Sitter {
  /** Put them there, on their feet. */
  setDown(feet: Vec3, yaw: number, pitch?: number): void;
  still(): boolean;
  /** They hold their breath, and how hard they had to gasp a moment ago, from 0 to 1. */
  breath(): { readonly holding: boolean; readonly gasp: number };
  /** How loud they are in the room that they play in, from 0 to 1. Nothing without a microphone. */
  voice(): number;
  /** The scanner is at work. */
  scans(): boolean;
  /** Something hits what they sit in, from 0 to 1. */
  shaken(strength: number): void;
}
interface Registrar {
  register(
    id: ReturnType<typeof entityId>,
    verb: 'use',
    site?: undefined,
    label?: () => PromptLabel | null,
    handling?: Grasping,
  ): Unsubscribe;
  relabel(): void;
}

/** What is said of it to everybody who asks a vehicle something. It is never built, and never bought. */
const definition = {
  id: vehicleId('veh_diving_bell'),
  version: 1,
  name: 'bell',
  description: 'A glass ball on a cable.',
  ...{ craft: 'bell', icon: 'bell', tint: '#c4602c', unlock: 'blueprint' },
  ingredients: [{ item: 'itm_glass' as ItemId, count: 1 }],
  ...{ depth: 2000, speed: 6, cell: 1, drain: 1, spaces: 0, bays: 0, lightMetres: REACH },
} as unknown as VehicleDefinition;

export interface BellSave {
  /** Times that somebody has met what lives down there, and that it has taken them home. */
  readonly met: number;
  readonly taken: number;
  /** They were in it when this was written. */
  readonly inside: boolean;
}

/**
 * The glass ball on its cable, the float that it hangs from, and what may come for it. There is no
 * engine in it and hardly anything to do: a lever, a lamp, and holding still.
 */
export class DivingBell implements GameSystem, AirPocket {
  readonly id = 'diving-bell';
  readonly order = SYSTEM_ORDER.gameplay + 2;
  readonly craft = 'bell';
  readonly brooder = new Brooder();
  private services: GameServices | null = null;
  private model: BellModel | null = null;
  private lights: Headlights | null = null;
  private body: BrooderBody | null = null;
  private readonly off: Unsubscribe[] = [];
  private readonly solids: ColliderHandle[] = [];
  private ball: ColliderHandle | null = null;
  private readonly veil = new Veil();
  private readonly panel = document.createElement('div');
  private readonly line = document.createElement('span');
  private readonly help = document.createElement('small');

  private phase: 'none' | 'entering' | 'aboard' | 'leaving' = 'none';
  private age = 0;
  private from: Vec3 = [0, 0, 0];
  private readonly vessel = new Vessel(
    -880,
    definition,
    HUNG,
    0,
    () => 1,
    () => 0,
  );

  readonly hang = new Hang(HUNG, CABLE, (from, way, metres) => {
    const hit = this.services?.physics.raycast(from, way, metres, ['terrain']);
    return hit ? hit.distance : metres;
  });
  /** Where it was a step ago and is now, and the same for how it leans. */
  private readonly was = new Vector3(...HUNG);
  private readonly now = new Vector3(...HUNG);
  private readonly leant: [number, number] = [0, 0];
  private readonly at = new Vector3(...HUNG);
  private readonly lie = new Quaternion();
  private readonly euler = new Euler(0, 0, 0, 'YXZ');

  /** Which way the seat faces, and where they look. */
  private turned = 0;
  private readonly looks = { yaw: 0, pitch: 0 };
  private lit = false;
  private glow = 0;
  /** How far the whole ball was knocked off its place, and how fast it is going back. */
  private readonly jolt = new Vector3();
  private readonly jolts = new Vector3();
  private cracks: (readonly [number, number, number, number])[] = [];
  /** Rings that suckers have left on the glass. They stay until somebody wipes them off up there. */
  private marks: (readonly [number, number, number, number])[] = [];
  private mist = 0;
  private helpFor = 0;
  private told = '';
  private closed = false;
  /** What they asked the lever for a step ago, so that one press is one notch. */
  private pressed = 0;
  private gasped = 0;
  /** The rising water here, in metres a second, as the third dial has it. */
  private draught = 0;
  private tolls = 3;
  private tolling = 0;
  private wet = false;
  private creaks = 6;
  /** The knock that is still in the cable, from 0 to 1. */
  private rung = 0;

  constructor(
    private readonly root: HTMLElement,
    private readonly interactions: Registrar,
    private readonly sitter: Sitter,
  ) {
    this.panel.className = 'helm-prompt';
    this.panel.setAttribute('role', 'status');
    this.panel.hidden = true;
    this.panel.append(this.line, this.help);
  }

  init(services: GameServices): void {
    this.services = services;
    const { bus, physics, render, world } = services;
    this.root.append(this.veil.element, this.panel);
    this.model = new BellModel();
    for (const part of this.model.parts) render.add(part);
    this.body = new BrooderBody();
    this.model.ball.add(this.body.group);
    this.lights = new Headlights(render, [[0, 0, 0]]);
    this.build(physics);
    for (const release of [
      world.addAirPocket?.(this),
      world.addWaterMover?.((at, out) => this.flow(at, out)),
    ])
      if (release) this.off.push(release);
    this.off.push(
      this.interactions.register(entityId('bell_ball'), 'use', undefined, () =>
        this.phase === 'none' ? { text: 'Climb into the bell', name: 'Bell' } : null,
      ),
      bus.on('interaction:performed', ({ target }) => {
        if (target === 'bell_ball') this.board();
      }),
      // She feels a light on one of hers, wherever she is.
      bus.on('discovery:recorded', ({ discovery }) => {
        if (discovery.startsWith('flue_')) this.brooder.roused();
      }),
      bus.on('save:loaded', () => {
        this.empty();
        if (!this.wasInside) return;
        this.wasInside = false;
        this.ashore();
      }),
      // Whoever is taken somewhere else is not in it any more.
      bus.on('debug:teleport-requested', () => {
        this.empty();
      }),
    );
  }

  dispose(): void {
    const { services } = this;
    for (const off of this.off.splice(0)) off();
    for (const solid of this.solids.splice(0)) services?.physics.removeCollider(solid);
    if (this.ball) services?.physics.removeCollider(this.ball);
    for (const part of this.model?.parts ?? []) services?.render.remove(part);
    this.body?.dispose();
    this.model?.dispose();
    this.lights?.dispose();
    this.veil.element.remove();
    this.panel.remove();
    this.model = this.body = this.lights = this.ball = this.services = null;
  }

  // ---------------------------------------------------------------------------- What is solid

  private build(physics: GameServices['physics']): void {
    const { top, half, pool } = DECK;
    const box = (at: Vec3, halfExtents: Vec3, userData = 'bell_float') => {
      this.solids.push(
        physics.addCollider({
          group: 'static',
          position: [PLUMB.x + at[0], at[1], PLUMB.z + at[2]],
          rotation: [0, 0, 0, 1],
          shape: { kind: 'box', halfExtents },
          userData,
        }),
      );
    };
    const side = (half - pool) / 2;
    for (const way of [-1, 1]) {
      box([way * (pool + side), top - 0.12, 0], [side, 0.12, half]);
      box([0, top - 0.12, way * (pool + side)], [pool, 0.12, side]);
      box([way * (pool + 0.06), top + 0.08, 0], [0.06, 0.08, pool + 0.12]);
      box([0, top + 0.08, way * (pool + 0.06)], [pool, 0.08, 0.06]);
      box([way * (half - 0.1), top + 0.52, 0], [0.04, 0.52, half - 0.1]);
      box([way * (half + 0.7) * 0.5, top + 0.52, -half + 0.1], [(half - 0.7) / 2, 0.52, 0.04]);
      for (const z of [-1, 1]) {
        const leg = half - 0.65;
        box([way * leg, -3.2, z * leg], [0.46, 4.9, 0.46]);
        box([way * (pool + 0.6), top + 1.1, z * (pool + 0.28)], [0.17, 1.1, 0.17]);
      }
      box([way * (half - 0.65), -7.6, 0], [0.6, 0.6, half]);
      box([0, -7.6, way * (half - 0.65)], [half, 0.5, 0.5]);
    }
    box([0, top + 0.52, half - 0.1], [half - 0.1, 0.52, 0.04]);
    box([0, top + 1.1, 3.3], [1.25, 1.1, 0.85]);
    box([-1.75, top + 0.53, 3.3], [0.42, 0.55, 0.5]);
    box([2.75, top + 0.26, 3.6], [0.56, 0.26, 0.29]);
    box([1.25, top + 0.8, -3.35], [0.43, 0.8, 0.04]);
    box([0, 0, -half - 0.12], [0.3, top + 0.3, 0.05], 'climb_bell');
    this.fix(true);
  }
  /** It can be looked at and climbed into for as long as nobody sits in it. */
  private fix(solid: boolean): void {
    const physics = this.services?.physics;
    if (!physics || solid === !!this.ball) return;
    if (this.ball) {
      physics.removeCollider(this.ball);
      this.ball = null;
      return;
    }
    this.ball = physics.addCollider({
      group: 'static',
      position: [...HUNG],
      rotation: [0, 0, 0, 1],
      shape: { kind: 'box', halfExtents: [1.1, 1.36, 1.1] },
      userData: 'bell_ball',
    });
  }

  // ------------------------------------------------------------- What everybody asks a vehicle

  get aboard(): Vessel | null {
    return this.phase === 'none' ? null : this.vessel;
  }
  get inside(): boolean {
    return this.phase === 'aboard' || (this.phase === 'entering' && this.age > IN / 2);
  }
  readonly outdoors = false;
  get driving(): boolean {
    return this.inside;
  }
  /** They see all round, and there is a scanner on the lamp. */
  get hands(): boolean | 'use' | 'scan' {
    return this.phase === 'none' ? false : this.phase === 'aboard' ? 'scan' : true;
  }
  get hullAt(): Vec3 | null {
    return this.inside ? this.at.toArray() : null;
  }
  readonly bow = null;
  readonly within = (): Vec3 | null => null;
  readonly aim = (): ((origin: Triple, direction: Triple) => void) | null => null;
  readonly hull = (): Quaternion | null => (this.inside ? this.lie : null);
  readonly handles = (): Handles | null => (this.inside ? (this.model?.handles ?? null) : null);
  readonly door = (): number | null =>
    this.phase === 'entering' && !this.inside ? max(0, IN / 2 - this.age) : null;
  readonly under = (): null => null;
  readonly outside = (): null => null;
  readonly outlet = (): null => null;
  /** Seconds through a breath. */
  private lungs = 0;
  private breathe(dt: number): void {
    const { brooder, sitter } = this;
    if (!this.inside || sitter.breath().holding) {
      this.lungs = 0;
      return;
    }
    const effort = min(1, 0.12 + (brooder.about ? 0.4 : 0) + 0.4 * this.gasped);
    const long = 4.6 - 2.2 * effort;
    const before = this.lungs;
    this.lungs = (before + dt / long) % 1;
    // Out first, and then in again.
    if (this.lungs < before) this.cue('bell_breath_out', null, 0.85 + 0.4 * effort);
    else if (before < 0.46 && this.lungs >= 0.46)
      this.cue('bell_breath_in', null, 0.85 + 0.45 * effort);
  }
  readonly recharge = (): string => 'There is no cell in here. The sea does the winding.';
  /** Nobody builds another one, or puts this one somewhere else. */
  readonly site = (): never => {
    throw new Error('There is only the one bell');
  };
  readonly stand = (): null => null;
  readonly changed = (): void => undefined;
  readonly clear = (): void => undefined;
  *hulls(): Generator<never> {
    // Nothing that swims is kept away from it by more than its glass.
  }
  shoved(): void {
    this.knock([0, 0, 0], 0.3);
  }

  private readonly lamp = {
    ...{ on: true, power: 1, tint: SEA, metres: REACH },
    position: new Vector3(),
    direction: new Vector3(0, 0, -1),
  };
  readonly beam = (): Beam | null => {
    if (!this.inside || !this.model) return null;
    const { lamp } = this;
    lamp.on = this.glow > 0.01;
    lamp.power = (this.wet ? BRIGHT : 0.8) * this.glow;
    lamp.tint = this.wet ? SEA : AIR;
    return lamp;
  };

  /** Air that nobody has to pay for. It is only the glass that keeps the sea off it. */
  private readonly air: AirSample = { level: -Infinity, stale: false };
  sample([x, y, z]: Vec3): AirSample | null {
    if (!this.inside) return null;
    const { x: bx, y: by, z: bz } = this.at;
    // The view is drawn up to one step behind the ball.
    return hypot(x - bx, y - by, z - bz) < GLASS + 0.4 ? this.air : null;
  }

  /** How much of the water that rises in the crack is there, for whoever swims in it. */
  flow(at: Vec3, out: [number, number, number]): boolean {
    const up = rises(at) * this.brooder.breath;
    if (up < 0.05) return false;
    out[0] = out[2] = 0;
    out[1] = up;
    return true;
  }

  /** Something so large that everything else goes quiet near it. */
  readonly looming: Looming[] = [];

  // ------------------------------------------------------------------------------ In and out

  private board(): void {
    const { services } = this;
    if (!services || this.phase !== 'none') return;
    const { x, y, z } = services.render.camera.position;
    this.from = [x, y, z];
    this.phase = 'entering';
    this.age = 0;
    this.hang.reset();
    this.brooder.reset();
    this.settle();
    this.cracks = [];
    this.marks = [];
    this.lit = true;
    this.glow = 0;
    this.cue('hatch_open', HUNG);
    this.fix(false);
    // They sit down with their back to the drum, and look out past the ladder.
    this.turned = 0;
    this.interactions.relabel();
  }
  private leave(): void {
    this.phase = 'leaving';
    this.age = 0;
    this.cue('hatch_open', null);
  }
  /** On the deck beside it, with their eyes on it. */
  private ashore(): void {
    this.sitter.setDown([PLUMB.x + STEP[0], STEP[1] + 0.05, PLUMB.z + STEP[2]], PI, 0);
  }
  /** Out of it, with nothing said about where the player goes next. The winch has the ball back. */
  private empty(): void {
    const { services } = this;
    const was = this.phase !== 'none';
    this.phase = 'none';
    this.hang.reset();
    this.brooder.reset();
    this.cracks = [];
    this.settle();
    this.lit = false;
    this.fix(true);
    this.panel.hidden = true;
    this.told = '';
    if (!was || !services) return;
    this.veil.lift();
    this.enclose(false);
    services.render.setDryRoom?.(null);
    this.interactions.relabel();
  }
  /** For whoever is stuck, or taken off elsewhere: out on the float. True if they were in it. */
  free(): boolean {
    if (this.phase === 'none') return false;
    this.empty();
    this.ashore();
    return true;
  }
  private settle(): void {
    this.now.set(...this.hang.at);
    this.was.copy(this.now);
    this.at.copy(this.now);
    this.leant.fill(0);
    this.jolt.set(0, 0, 0);
    this.jolts.set(0, 0, 0);
  }
  private enclose(inside: boolean): void {
    if (inside === this.closed) return;
    this.closed = inside;
    this.services?.bus.emit('shelter:changed', { inside, powered: true });
  }

  // ---------------------------------------------------------------------------------- Moving

  private readonly eye = new Vector3();
  private readonly tipped = new Quaternion();
  /** For the player's controls. Null when they have their own legs to move them. */
  readonly ride = (): Ride | null => (this.phase === 'none' ? null : this.seat);
  private readonly seat: Ride = {
    step: (dt, yaw, pitch, stride): Seat => {
      this.age += dt;
      if (this.phase === 'entering' && this.age >= IN) {
        this.phase = 'aboard';
        this.helpFor = HELP;
        this.enclose(true);
      }
      const { hang } = this;
      const aboard = this.phase === 'aboard';
      this.was.copy(this.now);
      this.leant[0] = hang.tilt[0];
      this.leant[1] = hang.tilt[1];
      if (this.inside) {
        const right = aboard ? stride.right : 0;
        if (aboard) this.notch(stride.forward > 0.5 ? 1 : stride.forward < -0.5 ? -1 : 0);
        hang.step(dt, [right * cos(yaw), -right * sin(yaw)], this.heave());
        this.now.set(...hang.at);
        this.happens(dt);
        this.meet(dt);
      }
      // On the way out they stay on the seat until it is dark.
      if (this.phase === 'leaving') return this.pose(1, yaw, pitch);
      if (!this.inside) {
        const door = this.eye.set(HUNG[0], HUNG[1] + EYE[1], HUNG[2]).toArray();
        const t = this.sitter.still() ? 0 : this.age / (IN / 2);
        return { ...stepIn(this.from, door, min(1, t), yaw, pitch), stale: false };
      }
      // The seat comes after a look that goes far enough to a side.
      const aside = wrap(yaw - this.turned);
      const over = abs(aside) - GLANCES;
      if (over > 0)
        this.turned = wrap(this.turned + Math.sign(aside) * over * (1 - exp(-TURNS * dt)));
      this.looks.yaw = yaw;
      this.looks.pitch = pitch;
      return this.pose(1, yaw, pitch);
    },
  };

  /** Their head, and how the ball lies, somewhere between two steps. */
  private pose(alpha: number, yaw: number, pitch: number): Seat {
    const { eye, hang, leant, tipped, turned } = this;
    const [tx, tz] = hang.tilt.map((x, i) => (leant[i] ?? 0) + (x - (leant[i] ?? 0)) * alpha);
    this.tip(tx ?? 0, tz ?? 0, tipped);
    const [ex, ey, ez] = EYE;
    eye
      .set(cos(turned) * ex + sin(turned) * ez, ey, cos(turned) * ez - sin(turned) * ex)
      .applyQuaternion(tipped)
      .add(this.now)
      .add(this.jolt);
    // A lean to their right, as they face now.
    const roll = -((tx ?? 0) * cos(yaw) - (tz ?? 0) * sin(yaw)) * (this.sitter.still() ? 0 : 0.8);
    return { eye: eye.toArray(), yaw, pitch, roll, stale: false };
  }
  private tip(tx: number, tz: number, out: Quaternion): Quaternion {
    // Leaning to +X is a turn about -Z, and to +Z one about +X.
    return out.setFromEuler(this.euler.set(tz, 0, -tx, 'YXZ'));
  }
  private heave(): number {
    const water = this.services?.world.sampleWater([PLUMB.x, -0.4, PLUMB.z]);
    return this.sitter.still() ? 0 : clamp(water?.surfaceY ?? 0, -1.5, 1.5) * 0.18;
  }

  /** One press moves the lever by one notch, and it stays there. */
  private notch(asked: -1 | 0 | 1): void {
    const before = this.pressed;
    this.pressed = asked;
    if (!asked || asked === before) return;
    const { hang } = this;
    if (hang.loose) {
      this.answer('There is nothing on the end of the lever any more.');
      return;
    }
    const next = clamp(hang.lever + asked, -1, 1) as -1 | 0 | 1;
    if (next < 0 && hang.out <= 0.01) return;
    if (next === hang.lever) return;
    hang.lever = next;
    this.noise = 0.5;
    this.cue('bell_order', null);
  }
  /** How loud something in here just was, from 0 to 1. */
  private noise = 0;

  /** What the last step did to the ball. */
  private happens(dt: number): void {
    const { hang } = this;
    this.noise = max(0, this.noise - 0.8 * dt);
    if (hang.bump > 0.1) {
      this.cue('bell_knock', null, 0.8 + 0.35 * (1 - hang.bump));
      this.knock([0, 0, 0], hang.bump);
      this.noise = max(this.noise, 0.4 + 0.6 * hang.bump);
      if (hang.bump > 0.75 && this.cracks.length < 2) this.crack(0.3 + 0.2 * Math.random());
    }
    if (hang.snapped) {
      this.cue('bell_strand', null);
      this.knock([0, -0.6, 0], 1);
      this.noise = 1;
      this.crack(0.45 + 0.3 * Math.random());
      if (hang.loose) {
        this.lit = false;
        this.notify('The cable has gone. There is a pin that lets go of the lead.');
      }
    }
    if (hang.arrived === 'end') this.cue('bell_stop', null);
    if (hang.arrived === 'top') {
      this.cue('bell_stop', null);
      this.helpFor = max(this.helpFor, 6);
    }
    const wet = this.now.y < -0.3;
    if (wet !== this.wet) {
      this.wet = wet;
      if (this.phase === 'aboard') this.cue(wet ? 'bell_under' : 'bell_out', null);
    }
    // The deeper it hangs, the more it has to say about it.
    this.creaks -= dt * (0.3 + 1.1 * clamp(hang.out / 800)) * (0.4 + min(1, abs(hang.speed) / 4));
    if (this.creaks <= 0) {
      this.creaks = 5 + 9 * Math.random();
      if (this.brooder.mood === 'away' && hang.out > 40)
        this.cue('bell_creak', null, 0.85 + 0.3 * Math.random());
    }
  }
  private knock([x, y, z]: Vec3, strength: number): void {
    this.rung = max(this.rung, strength);
    if (!this.sitter.still()) {
      const a = 2 * PI * Math.random();
      this.jolts.add(
        this.eye.set(x + 0.7 * strength * cos(a), y - 0.5 * strength, z + 0.7 * strength * sin(a)),
      );
    }
    this.sitter.shaken(strength);
  }
  /** Somewhere in front of them, where they cannot miss it. */
  private crack(size: number, at?: Vec3): void {
    if (this.cracks.length >= 4) return;
    const a = this.looks.yaw + (Math.random() - 0.5) * 1.3;
    const up = -0.15 + 0.55 * Math.random();
    const flat = Math.sqrt(1 - up * up);
    const [x, y, z] = at ?? [-sin(a) * flat, up, -cos(a) * flat];
    this.cracks.push([x, y, z, size]);
    this.cue('bell_crack', null);
  }

  // ----------------------------------------------------------------------- Whoever comes for it

  private meet(dt: number): void {
    const { brooder, hang, sitter } = this;
    const { holding, gasp } = sitter.breath();
    this.gasped = max(gasp, this.gasped - dt);
    const deep = this.phase === 'aboard' && !(hang.loose && hang.light);
    brooder.step(dt, {
      at: deep ? hang.at : null,
      light: max(this.glow > 0.02 ? 1 : 0, sitter.scans() ? 1 : 0),
      breathes: !holding,
      gasp,
      voice: sitter.voice(),
      winch: hang.loose ? 0 : clamp(abs(hang.speed) / 2) * (hang.lever ? 1 : 0),
      knock: this.noise,
    });
    if (brooder.deed) this.does(brooder.deed);
    // Round the rock that hangs out over the last floor, and only then to its place in the row.
    const aside = hang.at[1] < gap[1] + 3.2;
    hang.hold = brooder.holds
      ? { to: [aside ? gap[0] : PLUMB.x, gap[1], aside ? gap[2] : PLUMB.z], pace: 10.5 }
      : null;
    this.loom();
  }
  /** Where the arm that is on the glass came from, out from the ball. */
  readonly armAt = new Vector3(1, 0, 0);
  private does(deed: Deed): void {
    const { brooder, armAt } = this;
    if (deed === 'arrives' || deed === 'touches') {
      const a = brooder.side;
      armAt.set(cos(a), 0.1 + 0.4 * sin(a * 2.3), sin(a)).normalize();
      this.knock([-0.3 * armAt.x, 0, -0.3 * armAt.z], 0.5);
      this.hang.knock([-0.5 * armAt.x, 0, -0.5 * armAt.z]);
    } else if (deed === 'takes') {
      this.knock([0, -1.2, 0], 1);
      this.crack(0.7);
    } else if (deed === 'presses') this.crack(0.35);
    else if (deed === 'lays') this.knock([0, -0.2, 0], 0.4);
    else if (deed === 'loses') this.knock([0, 0.4, 0], 0.5);
    this.tellOf(deed);
  }
  /** What is heard of her. She never makes a sound with anything but her arms. */
  private tellOf(deed: Deed): void {
    const { armAt } = this;
    const { x, y, z } = this.now;
    const out = (metres: number): Vec3 => [
      x + armAt.x * metres,
      y + armAt.y * metres,
      z + armAt.z * metres,
    ];
    const cues: Partial<Record<Deed, readonly [name: string, at: Vec3 | null]>> = {
      stops: ['brooder_stops', [x, y - 30, z]],
      arrives: ['brooder_lands', out(1.4)],
      touches: ['brooder_lands', out(1.4)],
      presses: ['brooder_presses', out(1.4)],
      lifts: ['brooder_lifts', out(1.4)],
      goes: ['brooder_lifts', out(1.4)],
      takes: ['brooder_takes', null],
      lays: ['brooder_lays', [x, y - 1.4, z]],
      loses: ['brooder_loses', null],
      breathes: ['brooder_breathes', [x, y - 24, z]],
    };
    const [name, at] = cues[deed] ?? [];
    if (name) this.cue(name, at ?? null);
  }
  private loom(): void {
    const { brooder, looming } = this;
    looming.length = 0;
    if (!brooder.about || brooder.mood === 'leaving') return;
    const { armAt } = this;
    const far = brooder.far + 2;
    const { x, y, z } = this.now;
    looming.push({
      at: [x + armAt.x * far, y + armAt.y * far - far * 0.4, z + armAt.z * far],
      far: brooder.far,
      hush: [90, 6],
      mood: brooder.holds ? 'striking' : brooder.sure > 0.45 ? 'warning' : 'wary',
      minds: true,
    });
  }

  // ---------------------------------------------------------------------------------- Frames

  private readonly day = new Vector3();
  private readonly box = new Matrix4();
  private readonly unit = new Vector3(GLASS, GLASS, GLASS);
  update(dt: number, alpha: number): void {
    const { services, model, hang, at, lie } = this;
    if (!services || !model) return;
    const { clock, input, render, sky } = services;
    const step = clock.paused ? 0 : dt;
    const { position } = render.camera;
    const far = hypot(position.x - PLUMB.x, position.y, position.z - PLUMB.z);
    const seen = this.phase !== 'none' || far < DRAWN;
    for (const part of model.parts) part.visible = seen;
    this.toll(step, far);
    if (!seen) {
      this.lights?.update(0, at, lie);
      return;
    }
    if (this.phase === 'aboard' && !clock.paused) this.keys(input);
    // Nobody can be put anywhere from inside a step of the player's own controls.
    if (this.phase === 'leaving' && this.age >= OUT) {
      this.empty();
      this.ashore();
      services.bus.emit('save:requested', { reason: 'checkpoint' });
    }
    if (this.phase === 'none') {
      // Nobody in it. It only turns a little on its cable.
      this.was.copy(this.now);
      this.now.set(HUNG[0], HUNG[1] + this.heave(), HUNG[2]);
      this.turned += 0.03 * sin(clock.elapsed * 0.21) * step;
      this.looks.yaw = this.turned;
      this.looks.pitch = -0.5;
    }
    this.shake(step);
    this.breathe(step);
    at.lerpVectors(this.was, this.now, alpha).add(this.jolt);
    const [tx, tz] = hang.tilt.map(
      (x, i) => (this.leant[i] ?? 0) + (x - (this.leant[i] ?? 0)) * alpha,
    );
    this.tip(tx ?? 0, tz ?? 0, lie);
    model.ball.position.copy(at);
    model.ball.quaternion.copy(lie);
    model.float.visible = at.y > -260;
    model.hang(!hang.loose);
    const [x, y, z] = at.toArray();
    at.toArray(this.vessel.position);

    this.glow += ((this.lit ? 1 : 0) - this.glow) * (1 - exp(-(this.lit ? 5 : 22) * step));
    if (!this.lit && this.glow < 0.02) this.glow = 0;
    const under = max(0, -y);
    const light = sky?.daylight ?? 1;
    const black = 1 - dark([x, y, z]);
    this.day
      .set(exp(-0.09 * under), exp(-0.028 * under), exp(-0.024 * under))
      .multiplyScalar(0.85 * light * black);
    const up = rises([x, y, z]) * this.brooder.breath;
    this.draught += (up - this.draught) * (1 - exp(-2.5 * step));
    const nervous = this.brooder.about ? 1 : 0.25;
    const { holding } = this.sitter.breath();
    this.mist +=
      ((this.inside ? (holding ? 0.1 : 0.45 * nervous) : 0) - this.mist) * (1 - exp(-0.3 * step));
    const beacon = this.beacon(clock.elapsed, light);
    model.update({
      dt: step,
      now: clock.elapsed,
      turned: this.turned,
      looks: this.looks,
      out: hang.out,
      pull: hang.pull + this.rung * 1.6 * abs(sin(clock.elapsed * 19)),
      draught:
        under > 60 ? this.draught + 0.08 * sin(clock.elapsed * 5.3) * min(1, this.draught) : 0,
      lever: hang.lever,
      lamp: this.glow * (this.wet ? 1 : 0.22),
      day: this.day,
      mist: this.mist,
      beacon,
      squeeze: this.sitter.scans() ? 1 : 0,
      cracks: this.cracks,
      marks: this.marks,
    });
    this.embrace(step, clock.elapsed, model);
    model.beam(this.lamp.position, this.lamp.direction);
    const { lights, lamp } = this;
    if (lights) {
      const aimed = this.tipped.setFromEuler(
        this.euler.set(
          Math.asin(clamp(lamp.direction.y, -1, 1)),
          Math.atan2(-lamp.direction.x, -lamp.direction.z),
          0,
          'YXZ',
        ),
      );
      const haze = this.wet ? 0.3 + 0.7 * (1 - light * black) : 0;
      lights.update(this.inside ? this.glow * haze * 0.55 : 0, lamp.position, aimed);
    }
    if (this.phase !== 'none')
      render.setDryRoom?.(
        this.inside && under > 0 ? this.box.compose(at, lie, this.unit).invert() : null,
      );
    this.curtain();
    this.prompt(step);
  }

  private readonly toward = new Vector3();
  private readonly landed = new Vector3();
  /** As much of her as there is to be seen, and what her suckers do on the glass. */
  private embrace(dt: number, now: number, { ball, lit }: BellModel): void {
    const { armAt, body, brooder, landed, looks, services, toward } = this;
    if (!body || !services) return;
    body.group.visible = brooder.about;
    if (!brooder.about) return;
    const back = this.tipped.copy(ball.quaternion).invert();
    toward
      .set(-sin(looks.yaw) * cos(looks.pitch), sin(looks.pitch), -cos(looks.yaw) * cos(looks.pitch))
      .applyQuaternion(back);
    landed.copy(armAt).applyQuaternion(back);
    const home = brooder.holds ? clamp(1 - this.now.distanceTo(this.eye.fromArray(gap)) / 26) : 0;
    lit.nest.set(0.62, 0.3, 0.13).multiplyScalar(0.5 * home);
    const tall = services.render.camera.projectionMatrix.elements[5] * 540;
    if (brooder.mood === 'keeping') this.listens(dt);
    const steps = body.update(dt, now, brooder, landed, toward, lit, tall);
    if (steps) this.pops(body);
  }
  private beats = 0;
  /** All those hearts, on both sides of the place that it was put in. */
  private listens(dt: number): void {
    this.beats -= dt;
    if (this.beats > 0) return;
    this.beats = 0.16 + 0.3 * Math.random();
    const { at } = eggs.row[Math.floor(4 + 9 * Math.random())] ?? {};
    if (at) this.cue('brooder_hearts', [...at], 0.8 + 0.5 * Math.random());
  }
  /** Suckers let go of the glass and take hold again, and leave their rings where they were. */
  private pops(body: BrooderBody): void {
    const { marks } = this;
    const at = this.eye;
    const wide = body.cup(at);
    if (!wide) return;
    marks.push([at.x, at.y, at.z, wide]);
    if (marks.length > 14) marks.shift();
    const [x, y, z] = at.multiplyScalar(1.4).applyQuaternion(this.lie).add(this.at).toArray();
    this.cue(
      this.brooder.press > 0.6 ? 'brooder_squeak' : 'brooder_sucker',
      [x, y, z],
      0.85 + 0.3 * Math.random(),
    );
  }

  /** How bright the lamp on the mast is. It comes and goes slowly, and rests by day. */
  private beacon(now: number, light: number): number {
    const beat = max(0, sin((now * 2 * PI) / 7)) ** 3;
    return (0.12 + 0.88 * beat) * (0.25 + 0.75 * (1 - light));
  }
  /** The bell on the frame, which rings when the sea says so. */
  private toll(dt: number, far: number): void {
    const { model, services } = this;
    if (!model || !services) return;
    this.tolls -= dt;
    this.tolling = max(0, this.tolling - 0.4 * dt);
    const swings = 0.05 + 0.24 * this.tolling;
    model.toll.rotation.z = swings * sin(services.clock.elapsed * 3.4);
    if (this.tolls > 0 || far > TOLLS) return;
    this.tolls = 5.5 + 7 * Math.random();
    this.tolling = 1;
    this.cue('bell_toll', [PLUMB.x + TOLL[0], TOLL[1], PLUMB.z + TOLL[2]]);
  }

  private shake(dt: number): void {
    const { jolt, jolts } = this;
    this.rung = max(0, this.rung - 0.7 * dt);
    if (!dt) return;
    const parts = max(1, Math.ceil(dt / 0.02));
    for (let i = 0; i < parts; i++) {
      jolts.addScaledVector(jolt, (-190 * dt) / parts).multiplyScalar(exp((-7 * dt) / parts));
      jolt.addScaledVector(jolts, dt / parts);
    }
    if (jolt.length() > 0.22) jolt.setLength(0.22);
  }

  private keys(input: GameServices['input']): void {
    const { hang } = this;
    if (input.wasPressed('lamp')) {
      this.lit = !this.lit;
      this.cue('lamp_click', null);
    }
    if (!input.wasPressed('interact')) return;
    if (hang.out < 0.4) this.leave();
    else if (hang.loose && !hang.light) {
      hang.light = true;
      this.cue('bell_lead', null);
      this.knock([0, 0.5, 0], 0.7);
    } else
      this.answer(
        hang.loose ? 'It is on its way up by itself.' : 'Not down here. Haul it up first.',
      );
  }

  private curtain(): void {
    const { age, phase } = this;
    if (phase === 'entering') this.veil.set(1 - abs(age - IN / 2) / (IN / 2));
    else if (phase === 'leaving') this.veil.set(min(1, age / (OUT * 0.8)));
    else if (phase === 'aboard') this.veil.drop();
  }

  private key(action: InputAction): string {
    const { input } = this.services ?? {};
    if (!input) return '';
    const name = keyName(input, action);
    return input.device === 'keys' ? name.toUpperCase() : name;
  }
  /** What the interaction key does in here, and for a while what all the others do. */
  private prompt(dt: number): void {
    const { hang } = this;
    const seated = this.phase === 'aboard';
    this.helpFor = max(0, this.helpFor - (seated ? dt : 0));
    const taught = seated && this.helpFor > 0;
    const drop = seated && hang.loose && !hang.light;
    const line = drop ? 'Let go of the lead' : taught && hang.out < 0.4 ? 'Climb out' : '';
    const keys = [
      ['move_forward', 'down'],
      ['move_back', 'up'],
      ['move_left', 'swing left'],
      ['move_right', 'swing right'],
      ['lamp', 'lamp'],
      ['hold_breath', 'hold your breath'],
    ] as const;
    const help =
      taught && !hang.loose
        ? keys.map(([action, does]) => `${this.key(action)}\u00a0${does}`).join(' · ')
        : '';
    const told = `${line}|${help}|${this.key('interact')}`;
    if (told === this.told) return;
    this.told = told;
    this.panel.hidden = !line && !help;
    if (this.panel.hidden) return;
    this.panel.dataset['kind'] = drop ? 'work' : 'leave';
    this.panel.dataset['view'] = 'seat';
    const cap = document.createElement('kbd');
    cap.textContent = this.key('interact');
    const words = document.createElement('span');
    words.textContent = ` · ${line}`;
    this.line.replaceChildren(...(line ? [cap, words] : []));
    this.help.textContent = help;
  }

  private cue(name: string, position: Vec3 | null, pace?: number): void {
    this.services?.bus.emit('audio:cue', {
      cue: audioCueId(name),
      position,
      ...(pace !== undefined && { pace }),
    });
  }
  private notify(text: string): void {
    this.services?.bus.emit('ui:notification', { kind: 'system', text });
  }
  private answer(text: string): void {
    this.services?.bus.emit('ui:notification', { kind: 'answer', text });
  }

  // ------------------------------------------------------------------------------------ Saves

  private wasInside = false;
  save(): BellSave {
    const { met, taken } = this.brooder;
    return { met, taken, inside: this.phase !== 'none' };
  }
  load(saved: BellSave | null): void {
    this.brooder.met = saved?.met ?? 0;
    this.brooder.taken = saved?.taken ?? 0;
    this.wasInside = !!saved?.inside;
  }
  /** How much of its lamp there is, from 0 to 1. */
  get shining(): number {
    return this.inside ? this.glow : 0;
  }
  /** What the sound of it goes by. */
  get heard() {
    const { armAt, brooder, draught, hang, inside, now } = this;
    return {
      ...{ inside, draught, brooder },
      ...{ out: inside && now.y < 0 ? hang.out : 0, speed: hang.speed, pull: hang.pull },
      /** Which way she is. */
      from: [armAt.x, armAt.y - 0.5, armAt.z] as Vec3,
    };
  }
}
