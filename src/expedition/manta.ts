import type { Vec2, Vec3 } from '../contracts';
import type { Lying } from './afloat';

/** What the pilot is asking for on this step. */
export interface Helm {
  /** Each from -1 to 1. */
  readonly forward: number;
  readonly right: number;
  readonly rise: number;
  readonly boost: boolean;
  readonly quiet: boolean;
  /** Where the pilot is looking, in radians. */
  readonly yaw: number;
  readonly pitch: number;
}

/** What this hull can do once its modules are counted. */
export interface Traits {
  /** Metres of water it is rated for. */
  readonly depth: number;
  /** Metres per second at cruise. */
  readonly speed: number;
  /** Charge used each second at cruise. */
  readonly drain: number;
  readonly noise: number;
  readonly wear: number;
}

/** The water around the hull. */
export interface Sea {
  /** Metres from the surface down to the middle of the hull. */
  readonly depth: number;
  readonly current: Vec3 | null;
  /** How hard a swell is pushing under the wings, from 0 to 1. */
  readonly swell?: number;
  /** Metres of clear water in front of the nose, down to the depth the hull is rated for. */
  readonly room?: number;
  /** It is open sea for as far as a leap can go, so the hull may break out of the water. */
  readonly open?: boolean;
  /** The hull rests on a bank with too little water over it. The flat way back to deeper water. */
  readonly back?: Vec3 | null;
  /** The waves of a storm, or null on a flat sea. */
  readonly waves?: Waves | null;
}

/** What they do right here. Metres a second, and metres that the surface climbs along x and z. */
export interface Waves {
  readonly rate: number;
  readonly slope: Vec2;
  /** How they move the water that the hull is in, and what a breaking one pushes it with. */
  readonly flow: Vec3;
  /** How the hull would lie on them with nobody at the helm. */
  readonly lying: Lying;
}

/** Charge used each second by the air, the instruments and the lights. */
const IDLE = 0.012;
export const LIGHTS = 0.03;
/** Depth of the middle of the hull while it floats, with the pilot's eyes above the water. */
export const FLOAT = 0.2;
const BOOST = 1.55;
const QUIET = 0.42;
const ASTERN = 0.42;
const SIDEWAYS = 0.4;
/** Share of cruise that a pair of legs can keep up on the pedals. */
const PEDALS = 0.2;
const BALLAST = 2.5;
const TURN = 1.45;
/** How far the pilot can look round before the hull has to follow. */
const NECK = 1.15;
export const PITCH = 0.95;
/** Speed lost in a touch that is too light to be heard, in metres per second. */
const BUMPER = 2.4;

/**
 * What a swell adds for a pilot who is holding forward, and the most it takes the hull to, in
 * metres per second. The water does all of the work, so the motors run free for as long.
 */
const CARRIED = 8.5;
const FASTEST = 16;
/** Metres of clear water that it takes to be carried at all, and to be carried as far as it goes. */
const [CLOSE, CLEAR] = [9, 26];

/**
 * A leap. It takes this much speed, and this much of it upwards, to break out of the water, and
 * only so much of that upwards gets through. In metres per second. The next one takes a while.
 */
const LEAP = { speed: 8.4, up: 2.6, most: 6.2, again: 1.6 } as const;
const GRAVITY = 9.8;
/**
 * The wings hold most of the hull for a moment, as long as it is fast. They were made for water,
 * so they lose their hold with every second in the air, and then it drops like anything else.
 */
const HOLD = { most: 0.8, seconds: 2.4, slow: 4, fast: 9 } as const;
/** Speed that the air takes each second, and the share that the sea takes when it is back. */
const [AIR, SLAP] = [0.12, 0.22];
/** Metres over the floating line at which the hull starts to drag, and at which nothing drives it. */
const [TOUCH, DRY] = [0.08, 0.5];
/** Over this it is not floating any more. It falls. */
const LOOSE = 0.9;
/** Metres down to which the hull goes up and down as the surface does, and where it no longer does. */
const [FLOATS, UNDER] = [0.7, 2.4];
/** How quickly it lies over with a wave. */
const ROCKS = 5;
/** How the bank slows the hull, and how the hull slides off it again. */
const [DRAG, SLIDE] = [3.4, 8.5];

const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

/**
 * The Manta's motion. The hull swings round after the pilot's eyes, leans into the turn and
 * glides on when the motors stop. Knows nothing about scenery, input or saves.
 */
export class Manta {
  /** Through the water, in world axes. Ballast is separate, so letting go holds a depth. */
  readonly velocity: [number, number, number] = [0, 0, 0];
  yaw = 0;
  pitch = 0;
  roll = 0;
  /** Motor load from 0 to 1, and how far it carries. */
  load = 0;
  noise = 0;
  /** How much of a swell the wings have caught, from 0 to 1. */
  carried = 0;
  /** Seconds out of the water, or null while the hull is in it. */
  aloft: number | null = null;
  /** Radians that a wave has its nose up and its right wing up, on top of what the pilot does. */
  nod = 0;
  list = 0;
  /** Metres per second at which it came down on the water in this step, or 0. */
  slapped = 0;
  /** It got out by itself, with its wings spread. Anything else only falls. */
  private leapt = false;
  /** Seconds since it came down. It has to find its way in the water again before the next leap. */
  private soaked = 9;
  private trim = 0;
  private swing = 0;

  get speed(): number {
    return Math.hypot(this.velocity[0], this.velocity[1] + this.trim, this.velocity[2]);
  }

  stop(yaw = this.yaw): void {
    this.velocity.fill(0);
    this.yaw = yaw;
    this.pitch = this.roll = this.trim = this.swing = this.load = this.noise = this.carried = 0;
    this.nod = this.list = 0;
    this.aloft = null;
    this.slapped = 0;
    this.soaked = 9;
  }

  /** Unit vector out of the nose. */
  heading(): [number, number, number] {
    const flat = Math.cos(this.pitch);
    return [-Math.sin(this.yaw) * flat, Math.sin(this.pitch), -Math.cos(this.yaw) * flat];
  }

  /**
   * One step. `powered` is whether the cell has charge and `sound` whether the hull still holds.
   * With a flat cell the pilot can pedal: slow, silent and free, so nobody is ever stuck out there.
   * Writes this step's movement to `out` and returns the charge it took.
   */
  step(
    dt: number,
    helm: Helm | null,
    traits: Traits,
    sea: Sea,
    state: { readonly powered: boolean; readonly sound: boolean },
    out: [number, number, number],
  ): number {
    this.slapped = 0;
    const over = FLOAT - sea.depth;
    this.rock(dt, sea);
    if (this.aloft !== null || over > LOOSE) {
      if (over > 0) return this.fly(dt, helm, over, sea, state.powered, out);
      this.land();
    }
    const live = state.powered && state.sound;
    const pedals = state.sound && !state.powered;
    // With its wings on a bank there is nothing left for the motors to push against.
    const dry = Math.max(0, Math.min(1, (over - TOUCH) / (DRY - TOUCH)));
    const wet = 1 - dry;
    const forward = live || pedals ? (helm?.forward ?? 0) * wet : 0;
    const right = live ? (helm?.right ?? 0) * wet : 0;
    const quiet = !!helm?.quiet;
    const boost = live && !quiet && !!helm?.boost && forward > 0;
    const pace = pedals ? PEDALS : boost ? BOOST : quiet ? QUIET : 1;
    const { velocity: v } = this;

    // The hull follows the eyes while it is under way. At rest it only follows a long look round.
    const away = helm ? wrap(helm.yaw - this.yaw) : 0;
    const steering = forward !== 0 || right !== 0;
    const past = Math.abs(away) - NECK;
    const error =
      !(live || pedals) || !helm ? 0 : steering ? away : past > 0 ? Math.sign(away) * past : 0;
    const limit = TURN * (pedals ? 0.5 : quiet ? 0.75 : 1) * (1 - 0.8 * dry);
    const swing = Math.max(-limit, Math.min(limit, error * 3));
    this.swing += (swing - this.swing) * ease(5, dt);
    this.yaw = wrap(this.yaw + this.swing * dt);
    const level = helm && steering ? Math.max(-PITCH, Math.min(PITCH, helm.pitch)) : 0;
    const lean = live || pedals ? level : 0;
    this.pitch += Math.max(-dt, Math.min(dt, (lean - this.pitch) * ease(2.4, dt)));

    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    const nose = this.heading();
    const along = v[0] * nose[0] + v[1] * nose[1] + v[2] * nose[2];
    const side = v[0] * cos - v[2] * sin;
    const drive = forward * traits.speed * pace * (forward < 0 ? ASTERN : 1);
    // The wings catch a swell whatever the cell holds, and spill it when something is in the way.
    const room = Math.max(0, Math.min(1, ((sea.room ?? CLEAR) - CLOSE) / (CLEAR - CLOSE)));
    const swell = Math.max(0, forward) * (sea.swell ?? 0) * (quiet ? 0.6 : 1) * room;
    this.carried = swell;
    const wanted = swell > 0 ? Math.max(drive, Math.min(FASTEST, drive + CARRIED * swell)) : drive;
    const slide = right * traits.speed * SIDEWAYS * Math.min(1, pace);
    const faster = wanted > along;
    const spills = !faster && room < 1 && along > traits.speed;
    const pull = spills || (faster && swell > 0) ? 3 : forward ? (boost ? 1.5 : 1.25) : 0.55;
    // Quick off the mark, long to run down. The wings hold it far better than they hold a slip.
    const nextAlong = along + (wanted - along) * ease(pull, dt);
    const nextSide = side + (slide - side) * ease(right ? 1.6 : 2.4, dt);
    const slip = ease(2.4, dt);
    const across: Vec3 = [cos, 0, -sin];
    for (const i of [0, 1, 2] as const) {
      const rest = v[i] - along * nose[i] - side * across[i];
      v[i] = rest * (1 - slip) + nextAlong * nose[i] + nextSide * across[i];
      if (!steering && Math.abs(v[i]) < 0.01) v[i] = 0;
    }

    if (sea.back) {
      // The weight of it does the rest: it grinds to a stop, and slides back to where it floats.
      const kept = Math.exp(-DRAG * dry * dt);
      for (const i of [0, 2] as const) v[i] = v[i] * kept + sea.back[i] * SLIDE * dry * dt;
    }

    // Tanks need no motor: with a flat cell they still blow, and a broken hull blows them itself.
    const asked = helm?.rise ?? 0;
    const rise = !state.sound ? 0.75 : state.powered ? asked : Math.max(0, asked) * 0.6;
    this.trim += (rise * BALLAST * (quiet ? 0.6 : 1) - this.trim) * ease(2.2, dt);
    if (rise === 0 && Math.abs(this.trim) < 0.01) this.trim = 0;

    out[0] = v[0] * dt;
    out[1] = (v[1] + this.trim) * dt;
    out[2] = v[2] * dt;
    if (sea.current) for (const i of [0, 1, 2] as const) out[i] += sea.current[i] * dt;
    // What the surface does under it on this step, on the way that it goes.
    let climbs = 0;
    if (sea.waves) {
      const { flow, rate, slope } = sea.waves;
      for (const i of [0, 2] as const) out[i] += flow[i] * dt;
      climbs = rate * dt + slope[0] * out[0] + slope[1] * out[2];
      const floats = Math.max(0, Math.min(1, (UNDER - sea.depth) / (UNDER - FLOATS)));
      out[1] += floats * climbs + (1 - floats) * flow[1] * dt;
    }
    // Fast enough, and with nothing but sea ahead, it breaks out. Otherwise the surface holds it.
    const up = v[1] + this.trim;
    this.soaked += dt;
    const leaps = sea.open && live && this.soaked > LEAP.again;
    if (leaps && up > LEAP.up && this.speed > LEAP.speed) {
      if (over + up * dt > 0) {
        v[1] = Math.min(up, LEAP.most);
        this.trim = this.aloft = 0;
        this.leapt = true;
        out[1] = v[1] * dt;
      }
    } else out[1] = Math.min(out[1], climbs - over * ease(6, dt));

    // It leans into a turn like a wing, left side down when the nose swings left.
    const bank = this.swing * 0.34 * Math.min(1, Math.abs(along) / 4) - nextSide * 0.03;
    this.roll += (bank - this.roll) * ease(3, dt);

    const free = 1 - 0.92 * swell;
    const work = Math.max(
      Math.abs(forward) * (forward < 0 ? 0.6 : free),
      Math.abs(right) * 0.6 * free,
    );
    this.load = work * (pedals ? 0.08 : boost ? 1 : quiet ? 0.22 : 0.62);
    this.noise = Math.min(1, this.load * traits.noise);
    if (!state.powered) return 0;
    const motors = work * (boost ? 2.6 : quiet ? 0.26 : 1);
    return (motors * traits.drain + Math.abs(rise) * 0.06 + IDLE) * dt;
  }

  /** The sea lays it over, and lets go of it as it leaves the water. */
  private rock(dt: number, { waves }: Sea): void {
    const held = waves && this.aloft === null ? waves.lying : null;
    const share = ease(ROCKS, dt);
    this.nod += ((held?.nod ?? 0) - this.nod) * share;
    this.list += ((held?.list ?? 0) - this.list) * share;
    if (!held && Math.abs(this.nod) + Math.abs(this.list) < 1e-4) this.nod = this.list = 0;
  }

  /** One step through the air. The nose follows the way it goes, and there is little to steer with. */
  private fly(
    dt: number,
    helm: Helm | null,
    over: number,
    sea: Sea,
    powered: boolean,
    out: [number, number, number],
  ): number {
    const { velocity: v } = this;
    this.aloft = (this.aloft ?? 0) + dt;
    this.trim = this.carried = this.noise = 0;
    this.load += (0.1 * Math.abs(helm?.forward ?? 0) * (powered ? 1 : 0) - this.load) * ease(4, dt);
    const flat = Math.hypot(v[0], v[2]);
    const quick = Math.max(0, Math.min(1, (flat - HOLD.slow) / (HOLD.fast - HOLD.slow)));
    const hold = this.leapt ? HOLD.most * quick * Math.max(0, 1 - this.aloft / HOLD.seconds) : 0;
    v[1] -= GRAVITY * (1 - hold) * dt;
    const kept = Math.exp(-(sea.back ? DRAG : AIR) * dt);
    for (const i of [0, 2] as const) v[i] = v[i] * kept + (sea.back?.[i] ?? 0) * SLIDE * dt;
    const away = helm ? wrap(helm.yaw - this.yaw) : 0;
    this.swing += (Math.max(-0.35, Math.min(0.35, away)) - this.swing) * ease(2, dt);
    this.yaw = wrap(this.yaw + this.swing * dt);
    const nose = flat > 1 ? Math.max(-0.6, Math.min(PITCH, Math.atan2(v[1], flat) * 0.8)) : 0;
    this.pitch += (nose - this.pitch) * ease(2.2, dt);
    this.roll += (this.swing * 0.5 - this.roll) * ease(2, dt);
    for (const i of [0, 1, 2] as const) out[i] = v[i] * dt;
    // It comes down on the water, and never through it in one go.
    out[1] = Math.max(out[1], -over - 0.02);
    return powered ? IDLE * dt : 0;
  }

  /** Back in the water. Some of the fall goes on under it, and most of it is spent on the sea. */
  private land(): void {
    const { velocity: v } = this;
    this.slapped = Math.max(0, -v[1]);
    this.aloft = null;
    this.leapt = false;
    this.soaked = 0;
    v[0] *= 1 - SLAP;
    v[1] *= 0.55;
    v[2] *= 1 - SLAP;
  }

  /** Something solid was in the way. Returns how hard the knock was, where 1 is as hard as can be. */
  meet(asked: Vec3, applied: Vec3): number {
    let lost = 0;
    for (const i of [0, 1, 2] as const) {
      const gone = asked[i] - applied[i];
      if (Math.abs(gone) < 1e-4) continue;
      // Sliding along a slope lifts the hull. Only what was stopped counts.
      const share = Math.abs(asked[i]) < 1e-4 ? 1 : Math.max(0, Math.min(1, applied[i] / asked[i]));
      const before = this.velocity[i];
      if (share < 0.98) this.velocity[i] *= share;
      lost += (before - this.velocity[i]) ** 2;
      if (i === 1 && share < 0.98) this.trim *= share;
    }
    const knock = Math.sqrt(lost);
    return knock > BUMPER ? (knock - BUMPER) * 0.035 : 0;
  }
}

/** Share of the hull lost each second below the depth it is rated for. */
export function crushing(depth: number, rated: number): number {
  const over = depth - rated;
  return over > 0 ? 0.008 + over * 0.0035 : 0;
}
