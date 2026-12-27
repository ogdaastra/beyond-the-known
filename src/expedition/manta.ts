import { Euler, Quaternion } from 'three';
import type { Vec2, Vec3 } from '../contracts';
import type { Lying } from './afloat';

/** What the pilot does with the hull itself, when they fly it by hand. Each from -1 to 1. */
export interface Stick {
  /** Nose up. */
  readonly pitch: number;
  /** Right wing down. */
  readonly roll: number;
  /** Nose to the right. */
  readonly yaw: number;
  /** They want less motion: no loops, no rolls, and the roll stick turns the hull instead. */
  readonly calm?: boolean;
  /** Let go of, it brings the hull level. Otherwise that stays the way that it was left. */
  readonly levels?: boolean;
}

/** What the pilot is asking for on this step. */
export interface Helm {
  /** Each from -1 to 1. */
  readonly forward: number;
  readonly right: number;
  readonly rise: number;
  /** How far the motors are driven past full ahead, from 0 to 1. */
  readonly boost: number;
  readonly quiet: boolean;
  /** Where the pilot is looking, in radians. */
  readonly yaw: number;
  readonly pitch: number;
  /** The hull goes by this, and not by where they look. */
  readonly stick?: Stick;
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
/** Share of cruise that the motors reach when they are given everything. */
export const BOOST = 1.55;
/** Share of cruise at which hardly anything hears the motors. */
export const QUIET = 0.42;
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

/** Radians a second that a hull flown by hand turns at: hardly moving, at cruise, and in the air. */
const RATES = {
  pitch: [0.8, 1.15, 0.5],
  yaw: [1.3, 0.75, 0.35],
  roll: [1.5, 2.5, 3.7],
} as const;
/** How soon the hull does what the stick says, and how soon it slides no more after a turn. */
const [ANSWERS, GRIPS] = [7, 3.2];
/** The wings come level, when that is wanted: how eagerly, at most how fast, and how soon. */
const LEVEL = { pull: 2.2, most: 1.6, air: 3, after: 3 } as const;
/** A wing that hangs turns the hull with it, in radians a second. */
const HANGS = 0.55;
/** With less motion it leans this far, and its nose goes no higher or lower than `PITCH`. */
const CALM = 0.3;

const clamp = (n: number, low = -1, high = 1) => Math.max(low, Math.min(high, n));
const mix = (a: number, b: number, share: number) => a + (b - a) * share;
const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

/**
 * The Manta's motion. The hull turns by the pilot's hand like a plane and stays the way that it was
 * left, or swings round after their eyes and leans into the turn. It glides on when the motors stop. Knows nothing about scenery, input or saves.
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
  /**
   * Radians a second that it turns by the pilot's hand: nose up, nose left, and left wing down.
   * In its own axes, so that they mean the same thing whichever way up it is.
   */
  readonly rates: [pitch: number, yaw: number, roll: number] = [0, 0, 0];
  /** How far the stick has been let go of, from 0 to 1, for a hull that then comes level. */
  private free = 0;
  private readonly turn = new Quaternion();
  private readonly by = new Quaternion();
  private readonly euler = new Euler(0, 0, 0, 'YXZ');

  get speed(): number {
    return Math.hypot(this.velocity[0], this.velocity[1] + this.trim, this.velocity[2]);
  }

  /** It goes backwards. */
  get astern(): boolean {
    const [x, y, z] = this.heading();
    const [u, v, w] = this.velocity;
    return u * x + v * y + w * z < -0.05;
  }

  stop(yaw = this.yaw): void {
    this.velocity.fill(0);
    this.yaw = yaw;
    this.pitch = this.roll = this.trim = this.swing = this.load = this.noise = this.carried = 0;
    this.nod = this.list = this.free = 0;
    this.rates.fill(0);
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
    const boost = live && !quiet && forward > 0 ? (helm?.boost ?? 0) : 0;
    const pace = pedals ? PEDALS : quiet ? QUIET : mix(1, BOOST, boost);
    const { velocity: v } = this;

    const stick = helm?.stick;
    const steering = forward !== 0 || right !== 0;
    if (helm && stick) {
      const grip = live ? 1 : pedals ? 0.5 : 0;
      const levels = stick.levels || stick.calm;
      const rests = levels && forward === 0 ? clamp(1 - this.speed / 2.5, 0) : 0;
      this.bend(dt, stick, {
        grip: grip * (1 - 0.8 * dry),
        pace: clamp(this.speed / 7, 0),
        level: Math.max(dry, 1 - Math.ceil(grip)),
        nose: 0,
        eager: Math.max(dry, grip ? rests : 1),
        held: this.stays(sea, live) ? clamp((1.2 - sea.depth) / 0.8, 0) : 0,
      });
    } else this.follow(dt, helm, steering, { live, pedals, quiet, dry });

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
    const pull = spills || (faster && swell > 0) ? 3 : forward ? mix(1.25, 1.5, boost) : 0.55;
    // Quick off the mark, long to run down. The wings hold it far better than they hold a slip.
    const nextAlong = along + (wanted - along) * ease(pull, dt);
    const nextSide = side + (slide - side) * ease(right ? 1.6 : 2.4, dt);
    const slip = ease(stick ? GRIPS : 2.4, dt);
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
    if (!stick) {
      const bank = this.swing * 0.34 * Math.min(1, Math.abs(along) / 4) - nextSide * 0.03;
      this.roll += (bank - this.roll) * ease(helm ? 3 : 6, dt);
    }

    const free = 1 - 0.92 * swell;
    const work = Math.max(
      Math.abs(forward) * (forward < 0 ? 0.6 : free),
      Math.abs(right) * 0.6 * free,
    );
    // With a throttle the motors are quiet by themselves for as long as it is set low.
    const heat = stick ? clamp((work - QUIET) / (1 - QUIET), 0) : 1;
    this.load = work * (pedals ? 0.08 : quiet ? 0.22 : mix(mix(0.52, 0.62, heat), 1, boost));
    this.noise = Math.min(1, this.load * traits.noise);
    if (!state.powered) return 0;
    const motors = work * (quiet ? 0.26 : mix(mix(0.62, 1, heat), 2.6, boost));
    return (motors * traits.drain + Math.abs(rise) * 0.06 + IDLE) * dt;
  }

  /** The hull goes where the pilot looks, at its own pace. */
  private follow(
    dt: number,
    helm: Helm | null,
    steering: boolean,
    by: { live: boolean; pedals: boolean; quiet: boolean; dry: number },
  ): void {
    const { live, pedals, quiet, dry } = by;
    // It follows the eyes while it is under way. At rest it only follows a long look round.
    const away = helm ? wrap(helm.yaw - this.yaw) : 0;
    const past = Math.abs(away) - NECK;
    const error =
      !(live || pedals) || !helm ? 0 : steering ? away : past > 0 ? Math.sign(away) * past : 0;
    const limit = TURN * (pedals ? 0.5 : quiet ? 0.75 : 1) * (1 - 0.8 * dry);
    const swing = clamp(error * 3, -limit, limit);
    this.swing += (swing - this.swing) * ease(5, dt);
    this.yaw = wrap(this.yaw + this.swing * dt);
    const level = helm && steering ? clamp(helm.pitch, -PITCH, PITCH) : 0;
    const lean = live || pedals ? level : 0;
    // Nobody is left on the ceiling for long when they want to get out.
    const most = helm ? dt : 3 * dt;
    this.pitch += clamp((lean - this.pitch) * ease(helm ? 2.4 : 5, dt), -most, most);
    this.rates.fill(0);
  }

  /** The surface keeps it in, because it is too slow for a leap or has no room for one. */
  private stays(sea: Sea, live: boolean): boolean {
    return !(sea.open && live && this.soaked > LEAP.again && this.speed > LEAP.speed);
  }

  /** The hull turns by the pilot's hand, round its own axes. It only comes level if they want that. */
  private bend(
    dt: number,
    { pitch, roll, yaw, calm, levels: keel }: Stick,
    how: {
      /** How much of the stick gets through, from 0 to 1. */
      grip: number;
      /** How fast it goes, from 0 to 1 at cruise, or null in the air. */
      pace: number | null;
      /** How far it comes level whatever the stick says. */
      level: number;
      /** Where the nose settles, and how eagerly it does. */
      nose: number;
      eager: number;
      /** How far the surface holds the nose down. */
      held: number;
    },
  ): void {
    const { grip, pace, nose, eager, held } = how;
    const { rates } = this;
    const at = (of: keyof typeof RATES) =>
      grip * (pace === null ? RATES[of][2] : mix(RATES[of][0], RATES[of][1], pace));
    const turn = clamp(calm ? yaw + roll : yaw);
    const loose = Math.abs(pitch) < 0.05 && Math.abs(roll) < 0.05;
    this.free = calm || (keel && loose) ? Math.min(1, this.free + LEVEL.after * dt) : 0;
    const upright = Math.cos(this.roll);
    const most = pace === null ? LEVEL.air : LEVEL.most;

    const lean = -turn * CALM * grip * (pace ?? 0);
    const levels = Math.max(this.free, how.level) * Math.cos(this.pitch);
    const rolls = clamp(wrap(lean - this.roll) * LEVEL.pull, -most, most) * levels;
    let climbs = pitch * at('pitch');
    if (Math.abs(pitch) < 0.05 || how.level > 0)
      climbs += clamp((nose - this.pitch) * 1.6, -1.2, 1.2) * eager * upright;
    if (held > 0) climbs -= clamp((this.pitch - 0.2) * 4, 0, 1.6) * held * upright;
    if (calm) climbs = clamp(climbs, (-PITCH - this.pitch) * 4, (PITCH - this.pitch) * 4);
    const want = [climbs, -turn * at('yaw'), (calm ? 0 : -roll * at('roll')) + rolls] as const;
    const share = ease(ANSWERS, dt);
    for (const i of [0, 1, 2] as const) rates[i] += (want[i] - rates[i]) * share;

    const [x, , z] = rates;
    // On a level keel it goes round the way a compass does, so that nothing tips it over.
    const y = calm ? 0 : rates[1];
    const fast = Math.hypot(x, y, z);
    if (fast > 1e-6) {
      const half = (fast * dt) / 2;
      const along = Math.sin(half) / fast;
      this.by.set(x * along, y * along, z * along, Math.cos(half));
      this.turn.setFromEuler(this.euler.set(this.pitch, this.yaw, this.roll)).multiply(this.by);
      this.euler.setFromQuaternion(this.turn);
      this.pitch = this.euler.x;
      this.yaw = this.euler.y;
      this.roll = this.euler.z;
    }
    // A wing that hangs pulls the hull round with it, whichever way the nose points.
    const hangs = HANGS * Math.sin(this.roll) * Math.cos(this.pitch) * grip * (pace ?? 0);
    this.yaw = wrap(this.yaw + (hangs + (calm ? rates[1] : 0)) * dt);
    this.swing = 0;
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
    const nose = flat > 1 ? clamp(Math.atan2(v[1], flat) * 0.8, -0.6, PITCH) : 0;
    if (helm?.stick) {
      const grip = powered ? 1 : 0.5;
      this.bend(dt, helm.stick, { grip, pace: null, level: 0, nose, eager: 1, held: 0 });
    } else {
      const away = helm ? wrap(helm.yaw - this.yaw) : 0;
      this.swing += (clamp(away, -0.35, 0.35) - this.swing) * ease(2, dt);
      this.yaw = wrap(this.yaw + this.swing * dt);
      this.pitch += (nose - this.pitch) * ease(2.2, dt);
      this.roll += (this.swing * 0.5 - this.roll) * ease(helm ? 2 : 6, dt);
      this.rates.fill(0);
    }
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
