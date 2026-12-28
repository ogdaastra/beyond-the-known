import { Vector3 } from 'three';
import type { MovementMode, Vec2, Vec3 } from '../contracts';
import { LAP, type PlayerMotion } from './momentum';
import { Respiration, type Lungs } from './respiration';
import { chance, clamp, ease, mix, Spring, turnTo } from './springs';
import { ENTERS, haulOf, kickOf, leanOf, pullOf } from './strokes';

/** Metres per second at which somebody comes down who gets out of something. */
const STEP_DOWN = 3.2;
/** Seconds of standing on both legs, and then on either one before it is the turn of the other. */
const EVENLY = 5;
const LEANS_FOR = [9, 26] as const;

/** What the body is doing. The hands, the legs, the eyes, the glass and the sounds all follow it. */
export interface BodyMotion {
  mode: MovementMode;
  /** Steps in pairs: a right foot lands at every whole turn, and a left one halfway. */
  gait: number;
  /** How much of a step to show, and how much of that is running. From 0 to 1. */
  pace: number;
  run: number;
  /** Feet that have come down, and strokes that have caught the water, since the start. */
  steps: number;
  pulls: number;
  /** Metres a second, and the part of that which is upward. */
  speed: number;
  rise: number;
  /** Fullness of the chest and air on its way out, from 0 to 1. */
  fill: number;
  out: number;
  effort: number;
  /** How much they are in the water, and how much of a stroke to show. */
  wet: number;
  stroke: number;
  /** Strokes swum, and how hard the arms and the legs push at this moment. */
  turn: number;
  pull: number;
  kick: number;
  /**
   * How much of that is a front crawl, how far they are rolled over in it, from 1 on the left ear to
   * -1 on the right one, and the arm that went in last: -1 is the left one, and 0 is both at once.
   */
  crawl: number;
  lean: number;
  arm: -1 | 0 | 1;
  /** The way that they swim, as they see it: right, up and ahead. At most 1 long. */
  readonly way: [number, number, number];
  /** How fast they look round, in radians a second. */
  spin: number;
  nod: number;
  climb: number;
  /** Holds climbed, in pairs like the steps, and hands that have come down on one. */
  grip: number;
  holds: number;
  /** Metres a second to the right, as they see it. */
  aside: number;
  /** Speed of the last landing, in metres a second, for the frame it happens in. */
  landed: number;
  /** A tool striking home, for the frame it happens in. */
  struck: boolean;
  /** How far a hand is stretched out to something, from 0 to 1. */
  reach: number;
  /** Metres that they lean ahead, to get at something that they use. */
  lunge: number;
  /** Where a glove lies on the glass, heel and fingertips, in screen units from -1 to 1. */
  wipe: readonly [Vec2, Vec2] | null;
  /** How far the head is bowed out of the mask, from 0 to 1. */
  bow: number;
  /** How far the head goes back for a mouthful, in radians. */
  tip: number;
  /** Palms that have come down on a wall since the start, and how hard the last one did. */
  touches: number;
  touch: number;
  /** Which leg somebody stands on who stands about: -1 is all on the left one, and 1 on the right. */
  weight: number;
  /** How far land sways for somebody fresh from the sea, aside and up. About 1 at the most. */
  readonly sea: { aside: number; up: number };
  /** Something heavy on their arms, and the sea in their suit once they are out of it, from 0 to 1. */
  load: number;
  sodden: number;
  /** How much of that still drips off them, which goes on for longer than they feel it. */
  runs: number;
  /** How far their knees give while they lift, from 0 to 1. */
  dip: number;
}

/** Metres from one foot to the next at this many metres a second. */
export const stepAt = (speed: number): number => 0.62 + 0.2 * Math.min(speed, 7);

export interface Moment {
  readonly dt: number;
  readonly still: boolean;
  readonly mode: MovementMode;
  /** Their eyes, in a room that carries them as if it stood still. */
  readonly at: Vec3;
  /** How far their feet are up in the world. */
  readonly foot: number;
  readonly yaw: number;
  readonly pitch: number;
  readonly labour: number;
  /** Motors do the work of the arms. */
  readonly towed: number;
  readonly own: PlayerMotion | null;
  readonly lungs: Lungs | null;
}

export class Body {
  readonly motion: BodyMotion = {
    mode: 'walking',
    gait: 0.3,
    pace: 0,
    run: 0,
    steps: 0,
    pulls: 0,
    speed: 0,
    rise: 0,
    fill: 0.5,
    out: 0,
    effort: 0,
    wet: 0,
    stroke: 0,
    turn: 0.72,
    pull: 0,
    kick: 0,
    crawl: 0,
    lean: 0,
    arm: 0,
    way: [0, 0, 0],
    spin: 0,
    nod: 0,
    climb: 0,
    grip: 0,
    holds: 0,
    aside: 0,
    landed: 0,
    struck: false,
    reach: 0,
    lunge: 0,
    wipe: null,
    bow: 0,
    tip: 0,
    touches: 0,
    touch: 0,
    weight: 0,
    sea: { aside: 0, up: 0 },
    load: 0,
    sodden: 0,
    runs: 0,
    dip: 0,
  };
  private readonly breathing = new Respiration();
  private readonly last: [number, number, number] = [0, 0, 0];
  private yaw = 0;
  private pitch = 0;
  private known = false;
  private readonly way = new Vector3();
  private fall = 0;
  private stood = 0;
  private caught = 0;
  private entered = 0;
  /** The leg that they have been on, for how much longer, and how many times they have changed. */
  private leg = 0;
  private bears = 0;
  private shifts = 0;
  private readonly weight = new Spring();
  private readonly spin = new Spring();
  private readonly nod = new Spring();
  /** Metres covered since the last frame, unless they were put down somewhere else. */
  moved = 0;
  /** The way that they go over the ground, in metres a second. */
  readonly course = new Vector3();

  /** Whatever comes next does not follow from what was. */
  forget(): void {
    this.known = false;
    this.fall = 0;
  }

  update({ dt, still, mode, at, foot, yaw, pitch, labour, towed, own, lungs }: Moment): void {
    const { motion, last } = this;
    if (dt <= 0) return;
    const [dx, dy, dz] = [at[0] - last[0], at[1] - last[1], at[2] - last[2]];
    const far = Math.hypot(dx, dy, dz);
    // Nobody moves a metre in a frame, except by being put down somewhere else.
    const known = this.known && far < 1;
    this.moved = known ? far : 0;
    const flat = known ? Math.hypot(dx, dz) : 0;
    const swims = mode === 'swimming' || mode === 'diving';
    const climbs = mode === 'climbing';
    const walks = mode === 'walking' || mode === 'running' || mode === 'crouching';
    const rise = known ? dy / dt : 0;

    motion.landed = 0;
    if (motion.mode === 'airborne' && walks) motion.landed = -this.fall;
    // Out of a vehicle, or up from its seat, there is always a step down.
    if (motion.mode === 'piloting' && walks) motion.landed = STEP_DOWN;
    this.fall = mode === 'airborne' ? Math.min(this.fall, rise) : 0;
    motion.mode = mode;
    motion.speed = this.moved / dt;
    motion.rise += (rise - motion.rise) * ease(dt, 16);
    motion.spin = this.spin.step(dt, known ? turnTo(this.yaw, yaw) / dt : 0, 22);
    motion.nod = this.nod.step(dt, known ? (pitch - this.pitch) / dt : 0, 22);

    // Feet. A step gets longer with speed, so running is not only walking in a hurry.
    const level = flat / dt;
    if (known) this.course.lerp(this.way.set(dx / dt, 0, dz / dt), ease(dt, 14));
    const going = walks && level > 0.12;
    motion.pace += (Number(going && !still) - motion.pace) * (still ? 1 : ease(dt, 9));
    const running = mode === 'running' ? 1 : clamp((level - 4) / 2, 0, 1);
    motion.run += ((going ? running : 0) - motion.run) * ease(dt, 6);
    if (going) {
      // The first foot comes down soon after they set off.
      if (this.stood > 0.25) motion.gait = Math.floor(motion.gait * 2) / 2 + 0.28;
      this.stood = 0;
      const before = Math.floor(motion.gait * 2);
      motion.gait += flat / (2 * stepAt(level));
      motion.steps += Math.floor(motion.gait * 2) - before;
    } else this.stood += dt;
    this.settle(dt, mode === 'walking' && !still && !going);

    // Arms and legs in the water.
    const wish = own?.wish ?? ([0, 0, 0] as const);
    const hard = swims ? Math.min(1, Math.hypot(...wish)) * (1 - clamp(towed, 0, 1)) : 0;
    motion.wet += (Number(swims) - motion.wet) * (still ? 1 : ease(dt, 5));
    motion.stroke +=
      (Number(hard > 0.02 && !still) - motion.stroke) *
      (still ? 1 : ease(dt, hard > 0.02 ? 7 : 3.2));
    motion.turn = own?.turn ?? motion.turn;
    const crawl = (motion.crawl = motion.stroke * (own?.crawl ?? 0));
    motion.lean = crawl * leanOf(motion.turn);
    motion.pull =
      motion.stroke * mix(pullOf(motion.turn), 0.5 * haulOf(motion.turn), own?.crawl ?? 0);
    motion.kick = (motion.stroke - crawl) * kickOf(motion.turn);
    // Both arms catch the water once in a stroke. In a crawl each hand goes in by itself.
    const [each, both] = [Math.floor(2 * (motion.turn - ENTERS)), Math.floor(motion.turn - 0.4)];
    const crawls = crawl > 0.5;
    if (hard > 0.02 && (crawls ? each > this.entered : both > this.caught)) {
      motion.pulls++;
      motion.arm = !crawls ? 0 : each % 2 ? 1 : -1;
    }
    this.entered = each;
    this.caught = both;
    if (hard > 0.02) {
      const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
      const k = ease(dt, 6);
      const { way } = motion;
      way[0] += (wish[0] * cos - wish[2] * sin - way[0]) * k;
      way[1] += (wish[1] - way[1]) * k;
      way[2] += (-wish[0] * sin - wish[2] * cos - way[2]) * k;
    }
    motion.aside = this.course.x * Math.cos(yaw) - this.course.z * Math.sin(yaw);
    const held = Math.floor(motion.grip * 2);
    motion.grip = foot / LAP;
    if (climbs && known) motion.holds += Math.abs(Math.floor(motion.grip * 2) - held);
    motion.climb += (Number(climbs && !still) - motion.climb) * (still ? 1 : ease(dt, 11));

    const work =
      mode === 'running'
        ? 1
        : climbs
          ? 0.85
          : swims
            ? (0.7 + 0.3 * crawl) * hard
            : 0.55 * labour + (going ? 0.12 : 0);
    const weight = 0.6 * motion.load + 0.5 * motion.sodden;
    this.breathing.advance(dt, Math.min(1, work + weight), lungs);
    motion.fill = this.breathing.fill;
    motion.out = this.breathing.out;
    motion.effort = this.breathing.effort;

    last[0] = at[0];
    last[1] = at[1];
    last[2] = at[2];
    this.yaw = yaw;
    this.pitch = pitch;
    this.known = true;
  }

  /** Nobody stands on both legs for long. They go from the one to the other every now and then. */
  private settle(dt: number, stands: boolean): void {
    if (!stands || this.stood < EVENLY) this.leg = this.bears = 0;
    else if ((this.bears -= dt) <= 0) {
      const next = chance(++this.shifts, 53);
      this.leg = (this.leg > 0 || (!this.leg && next < 0.5) ? -1 : 1) * mix(0.6, 1, next);
      this.bears = mix(...LEANS_FOR, chance(this.shifts, 59));
    }
    this.motion.weight = this.weight.step(dt, this.leg, stands ? 2.4 : 7);
  }

  /** Sat in a vehicle, which does all the moving. */
  ride(): void {
    const { motion } = this;
    motion.mode = 'piloting';
    motion.speed = motion.rise = motion.landed = motion.stroke = motion.pull = motion.kick = 0;
    motion.crawl = motion.lean = 0;
    motion.pace = motion.climb = motion.spin = motion.nod = motion.reach = motion.wet = 0;
    motion.aside = motion.weight = motion.load = motion.sodden = motion.dip = 0;
    this.weight.set(0);
    motion.struck = false;
    motion.wipe = null;
    this.forget();
  }
}
