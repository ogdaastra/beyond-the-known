import { Matrix4, Quaternion, Vector3 } from 'three';
import { COMES, GROUNDWORK, type BodyWork, type Groundwork, type Vec3 } from '../contracts';
import {
  blank,
  curls,
  lay,
  lengthOf,
  nudge,
  pose,
  readTrack,
  shift,
  type Curl,
  type Key,
  type Pose,
  type Track,
} from './pose';
import { lensed, type Eyes } from './snared';
import { clamp, hump, ramp, smooth } from './springs';

/**
 * Sand that is scooped with both hands, salt that is smashed with a fist, and clay that is stamped
 * loose. All of it is written in metres about the middle of the place: +X to the right of whoever is
 * at it, +Y up out of the ground and +Z towards them. So it meets the ground wherever that is.
 */

/** Seconds for one whole job, for what goes on after it is done. */
const WHOLE = 1.55;
/** Seconds in which they let go of it when they stop before the end. */
const LEAVES = 0.24;
/** Metres that a boot goes into the clay, and the ankle over the sole and behind its middle. */
const PRINT = 0.026;
const [ANKLE, HEEL] = [0.1, 0.044];
/** How high a knee brings the boot up, and as a share of the job how long before it lands. */
const LIFTS = 0.33;
const SWINGS = 0.2;

export interface View {
  readonly eye: Vec3;
  /** What they look at. */
  readonly at: Vec3;
}
const spot = new Vector3();
/** Where somebody is who works there, and what they have before their eyes. */
export function bentOver(by: BodyWork, site: Matrix4): View {
  const { high, back, past } = GROUNDWORK[by];
  return {
    eye: spot.set(0, high, back).applyMatrix4(site).toArray(),
    at: spot.set(0, 0, -past).applyMatrix4(site).toArray(),
  };
}

interface Hold extends Key {
  /** It is about the ground, and not about themselves. */
  readonly site?: boolean;
}
type Side = 0 | 1;

/** For either hand: `x` is to the right for both of them, and so are the ways that it points. */
function hand(
  side: Side,
  [x, y, z]: Vec3,
  fingers: Vec3,
  palm: Vec3,
  curl: Curl = curls.rest,
  more: Parameters<typeof pose>[4] = {},
): Pose {
  // The right one is written in the mirror.
  const way = side ? -1 : 1;
  return pose(
    [way * x, y, z],
    [way * fingers[0], fingers[1], fingers[2]],
    [way * palm[0], palm[1], palm[2]],
    curl,
    more,
  );
}

/** Closed as hard as it goes. */
const FIST: Curl = [1.12, 1.14, 1.14, 1.14];
/** Cupped, with the fingers closed up against each other. */
const cupped: Curl = [0.2, 0.24, 0.29, 0.36];

/** Both hands go in, draw together and come up full. */
function scooping(side: Side, { levels }: Groundwork): Hold[] {
  const s = side ? 1 : -1;
  const [first = 0, second = 0] = levels;
  // Nobody has two hands that do the same thing at the very same moment.
  const late = side ? 0.012 : 0;
  const both = (
    time: number,
    [out, y, z]: Vec3,
    [fx, fy, fz]: Vec3,
    [px, py, pz]: Vec3,
    curl: Curl,
    more: Partial<Hold> & { readonly aside?: number } = {},
  ): Hold => ({
    time: time + late,
    pose: hand(
      side,
      [s * out + (more.aside ?? 0), y, z + (side ? 0.006 : 0)],
      [-s * fx, fy, fz],
      [-s * px, py, pz],
      curl,
      { thumb: 0.24, elbow: 0.42 },
    ),
    site: true,
    ...(more.hit && { hit: true }),
    ...(more.rest && { rest: true }),
  });
  return [
    { time: 0, pose: null },
    both(0.15, [0.135, first + 0.12, 0.07], [0.12, -0.5, -0.85], [0.9, -0.2, 0], curls.paddle),
    both(0.3, [0.1, first - 0.04, 0.02], [0.12, -0.74, -0.62], [0.96, 0.1, -0.1], curls.paddle, {
      hit: true,
    }),
    both(0.41, [0.066, first - 0.055, 0.045], [0.18, -0.55, -0.8], [0.8, 0.55, 0.1], cupped),
    both(0.52, [0.105, first + 0.075, 0.07], [0.2, -0.22, -0.95], [0.72, 0.4, 0.1], curls.rest),
    both(0.61, [0.125, second + 0.1, 0.045], [0.1, -0.62, -0.77], [0.94, 0, 0], curls.paddle),
    both(0.72, [0.088, second - 0.09, -0.005], [0.14, -0.78, -0.6], [0.95, 0.1, -0.1], cupped, {
      hit: true,
    }),
    both(0.82, [0.052, second - 0.062, 0.03], [0.17, -0.42, -0.88], [0.64, 0.76, 0.1], cupped),
    both(0.93, [0.047, second + 0.045, 0.05], [0.17, -0.02, -0.98], [0.42, 0.9, 0], cupped),
    both(1.06, [0.047, second + 0.165, 0.085], [0.16, 0.06, -0.98], [0.36, 0.93, 0.02], cupped),
    both(1.2, [0.047, second + 0.18, 0.1], [0.16, 0.08, -0.98], [0.36, 0.93, 0.04], cupped),
    // Over to the bag at their hip, and in with it.
    both(1.42, [0.05, 0.13, 0.36], [0.3, -0.1, -0.95], [0.5, 0.8, 0.3], cupped, { aside: 0.12 }),
    both(1.54, [0.055, 0.03, 0.47], [0.3, -0.4, -0.86], [0.8, 0.1, 0.55], curls.rest, {
      aside: 0.16,
    }),
    { time: 1.8, pose: null },
  ];
}

/** The side of the right fist comes down on it like a hammer, harder every time. */
function smashing(side: Side, work: Groundwork): Hold[] {
  const { beats } = GROUNDWORK.smash;
  if (!side) {
    // The left hand keeps them up while the other one swings.
    const [x, z] = [-0.2, 0.09];
    const level = Math.max(work.level(x, z), work.level(x + 0.03, z - 0.07));
    const props = (up: number, spread: number) =>
      hand(0, [x, level + 0.018 + up, z], [0.3, -0.08, -0.95], [0.12, -0.98, 0.1], curls.flat, {
        ...{ thumb: 0.05, elbow: 0.5, spread },
      });
    return [
      { time: 0, pose: null },
      { time: 0.13, pose: props(0.06, 0), site: true },
      { time: 0.22, pose: props(0, 0.2), site: true, hit: true },
      ...beats.map(({ at, hard }) => ({
        time: at,
        pose: props(-0.004 * hard, 0.2 + 0.1 * hard),
        site: true,
      })),
      { time: 1.02, pose: props(0, 0.15), site: true },
      { time: 1.2, pose: null },
    ];
  }
  const raised = (hard: number) =>
    hand(
      1,
      [0.17 + 0.05 * hard, 0.27 + 0.15 * hard, 0.13 + 0.03 * hard],
      [-0.08, 0.68, -0.7],
      [-0.66, -0.6, -0.5],
      FIST,
      { thumb: 2.2, elbow: 0.62 },
    );
  const lands = (n: number, up: number) => {
    const [x, z] = beats[n]?.on ?? [0, 0];
    return hand(
      1,
      // The middle of the fist is before the palm and over its own edge.
      [x + 0.022, (work.levels[n] ?? 0) + 0.046 + up, z + 0.028],
      [-0.12, -0.24, -0.96],
      [-0.78, -0.6, 0.12],
      FIST,
      { thumb: 2.2, elbow: 0.5 },
    );
  };
  const keys: Hold[] = [{ time: 0, pose: null }];
  for (const [n, { at, hard }] of beats.entries()) {
    keys.push(
      { time: at - (n ? 0.115 : 0.12), pose: raised(hard), site: true },
      { time: at, pose: lands(n, -0.012), site: true, hit: true },
      { time: at + 0.045, pose: lands(n, n > 1 ? -0.012 : 0.02), site: true },
    );
  }
  // That one hurt. They open the hand, and shake it.
  const shaken = (way: number, less: number) =>
    hand(
      1,
      [0.15 + 0.014 * way * less, 0.16 + 0.018 * way * less, 0.17],
      [-0.1 + 0.18 * way * less, -0.1 + 0.32 * way * less, -0.9],
      [-0.6, -0.76, 0],
      way > 0 ? curls.loose : curls.flat,
      { thumb: 0.15, elbow: 0.55 },
    );
  keys.push({ time: 1.08, pose: lands(2, 0.03), site: true });
  for (let i = 0; i < 4; i++)
    keys.push({ time: 1.2 + 0.062 * i, pose: shaken(i % 2 ? 1 : -1, 1 - i / 5), site: true });
  keys.push({ time: 1.72, pose: null });
  return keys;
}

/** Their arms keep them up on the one leg that they have left. */
function balancing(side: Side): Hold[] {
  const s = side ? 1 : -1;
  // Seen by somebody who looks at their own boots: down is ahead, and ahead is up.
  const out = (time: number, up: number, wide: number): Hold => ({
    time,
    pose: hand(
      side,
      [s * (0.29 + 0.07 * wide), -0.09 + 0.06 * wide, -0.4 + 0.12 * up],
      [s * (0.75 + 0.25 * wide), 0.5, -0.3 + 0.25 * up],
      [-s * 0.18, -0.16 - 0.1 * up, -0.95],
      up > 0.5 ? curls.flat : curls.rest,
      { thumb: 0.1, spread: 0.25 * up, elbow: 0.75 },
    ),
  });
  const keys: Hold[] = [{ time: 0, pose: null }];
  for (const { at, side: foot, hard } of GROUNDWORK.stomp.beats) {
    // The arm across from the leg that goes up is the one that goes out furthest.
    const far = foot === s ? 0.45 : 1;
    keys.push(out(at - 0.09, far * (0.7 + 0.3 * hard), far));
    keys.push({ ...out(at + 0.035, 0.12, 0.3 * far) });
  }
  keys.push({ time: 1.25, pose: null });
  return keys;
}

const authors = {
  scoop: scooping,
  smash: smashing,
  stomp: (side: Side) => balancing(side),
} satisfies Record<BodyWork, (side: Side, work: Groundwork) => Hold[]>;

/** From when on nobody has to wait for their hands any more. As a share of the job. */
const FREE: Readonly<Record<BodyWork, number>> = { scoop: 1.62, smash: 1.02, stomp: 1.04 };

/** When the sand goes into the pack, as a share of the job. */
const TIPS = 1.42;

/** One job from the moment that they begin, until both hands and boots are their own again. */
export class Toil {
  /** As a share of the job. It goes on past 1, while they put away what they have. */
  time = 0;
  /** How near they are to it, and how much of all this there is, from 0 to 1. */
  private near = 0;
  private left = 0;
  private quits = false;
  private struck = 0;
  /** A blow has landed since the last picture, and how hard. */
  blow = 0;
  /** Which hand or boot that was: -1 is the left one, 1 the right one, and 0 both. */
  with: -1 | 0 | 1 = 0;
  /** The sand has just begun to slide off their palms, into the pack. */
  tips = false;
  private readonly tracks: readonly [Track & { keys: Hold[] }, Track & { keys: Hold[] }];
  private readonly written: readonly [readonly Hold[], readonly Hold[]];
  private readonly way = new Matrix4();
  private readonly turn = new Quaternion();
  private readonly eye = new Vector3();
  private readonly there = new Vector3();

  constructor(readonly work: Groundwork) {
    const write = authors[work.by];
    this.written = [write(0, work), write(1, work)];
    const own = (keys: readonly Hold[]) => ({
      keys: keys.map((key) => ({ ...key, pose: key.pose && Float64Array.from(key.pose) })),
    });
    this.tracks = [own(this.written[0]), own(this.written[1])];
    this.there.fromArray(bentOver(work.by, work.site).eye);
  }

  get by(): BodyWork {
    return this.work.by;
  }
  get over(): boolean {
    return this.left >= LEAVES || this.time >= Math.max(...this.tracks.map(lengthOf), 1.3);
  }
  /** Both hands have this to do and nothing else. */
  get busy(): boolean {
    return !this.quits && this.time < FREE[this.work.by];
  }
  /** Some of a hand may be in the ground. */
  get inside(): boolean {
    return this.work.by !== 'stomp' && this.time > 0.2 && this.time < 1.1;
  }
  /** How much of all this there is to be seen. */
  get amount(): number {
    return this.near * (1 - smooth(this.left / LEAVES));
  }

  /** `on` says whether they are still at it. */
  update(dt: number, on: boolean, eyes: Eyes): void {
    const { work, time } = this;
    if (on) this.time = Math.max(this.time, work.share);
    else if (work.share < 1) this.quits = true;
    else this.time = Math.max(1, this.time + dt / WHOLE);
    if (this.quits) this.left += dt;
    const far = this.eye.copy(eyes.position).distanceTo(this.there);
    // Once it is done they may go wherever they like, and their hands do not stay behind.
    if (on) this.near = 1 - ramp(far, 0.2, 0.9);
    else if (far > 0.9) this.near *= Math.exp(-6 * dt);
    const { beats } = GROUNDWORK[work.by];
    this.blow = 0;
    for (; on && this.time >= (beats[this.struck]?.at ?? Infinity); this.struck++) {
      this.blow = beats[this.struck]?.hard ?? 0;
      this.with = beats[this.struck]?.side ?? 0;
    }
    this.tips = work.by === 'scoop' && !this.quits && time < TIPS && this.time >= TIPS;
    this.fit(eyes);
  }

  /** Fit it all to the ground as it is seen from there. */
  private fit(eyes: Eyes): void {
    const { way, turn } = this;
    lensed(eyes, way).multiply(this.work.site);
    turn.setFromRotationMatrix(this.work.site).premultiply(quiet.copy(eyes.quaternion).invert());
    for (const [i, keys] of this.written.entries())
      for (const [n, { site, pose }] of keys.entries()) {
        const own = this.tracks[i as Side].keys[n]?.pose;
        if (!site || !pose || !own) continue;
        own.set(pose);
        shift(own, way, turn, i ? 1 : -1);
        this.reachable(own);
      }
  }
  /** No arm is any longer than this. */
  private reachable(own: Pose): void {
    const [x = 0, y = 0, z = 0] = own;
    const far = Math.hypot(x, y, z);
    if (far <= ARM) return;
    const less = ARM / far - 1;
    nudge(own, x * less, y * less, z * less);
  }

  /** Where a hand is now, if it would be at `base` without all this. Returns how much of it is this. */
  read(i: Side, base: Pose, out: Pose): number {
    const track = this.tracks[i];
    const { amount, time } = this;
    const last = lengthOf(track);
    if (amount <= 0 || time <= 0 || time >= last) {
      out.set(base);
      return 0;
    }
    readTrack(track, time, base, out);
    const much = amount * ramp(time, 0, COMES) * (1 - ramp(time, last - 0.22, last));
    if (amount < 1) {
      this.whole.set(out);
      out.set(base);
      lay(out, this.whole, amount);
    }
    return much;
  }

  private readonly whole = blank();

  /** How much of a heap they have in their hands, from 0 to 1. */
  get heap(): number {
    if (this.work.by !== 'scoop') return 0;
    const { time } = this;
    return (
      this.amount *
      ramp(time, 0.74, 0.88) *
      (1 - 0.3 * ramp(time, 0.92, 1.4)) *
      (1 - ramp(time, 1.43, 1.56))
    );
  }
  /** How much of it runs out between their fingers, and at the end all at once. */
  get runs(): number {
    if (this.work.by !== 'scoop' || this.quits) return 0;
    const { time } = this;
    return Math.max(
      0.8 * hump(time, 0.43, 0.52, 0.66),
      hump(time, 0.86, 0.98, 1.4),
      1.6 * hump(time, TIPS, 1.5, 1.6),
    );
  }

  /** Radians that they bend over from the hips. */
  get bends(): number {
    return this.amount * (this.work.by === 'stomp' ? 0.34 : 0.95);
  }

  /** How far their knees give, and come up before it, from -1 to 1. */
  get dip(): number {
    const { beats } = GROUNDWORK[this.work.by];
    let sum = 0;
    for (const { at, hard } of beats) {
      sum += hard * hump(this.time, at - 0.03, at + 0.03, at + 0.2);
      if (this.work.by === 'stomp') sum -= 0.5 * hard * hump(this.time, at - 0.2, at - 0.08, at);
    }
    return this.amount * sum;
  }

  /**
   * Where the ankle of a boot is now, in the world, if it would be at `rests` without all this.
   * Returns how much of it is this.
   */
  boot(i: Side, rests: Vector3, out: Vector3): number {
    const { work, time } = this;
    if (work.by !== 'stomp') return 0;
    const own = i ? 1 : -1;
    let much = 0;
    out.copy(rests);
    let from = this.stood.copy(rests);
    for (const [n, { at, side, on }] of GROUNDWORK.stomp.beats.entries()) {
      if (side !== own || time < at - SWINGS) continue;
      const lands = this.lands
        .set(on[0], (work.levels[n] ?? 0) - Math.min(PRINT, 0.4 * work.deep) + ANKLE, on[1] + HEEL)
        .applyMatrix4(work.site);
      const goes = clamp((time - at + SWINGS) / SWINGS, 0, 1);
      // Up with the knee, over it, and then down with everything they have.
      const over = smooth(goes / 0.62);
      out.copy(from).lerp(lands, over);
      const lift = goes < 0.62 ? smooth(goes / 0.62) : 1 - ((goes - 0.62) / 0.38) ** 2;
      out.y += LIFTS * lift;
      from = this.stood.copy(lands);
      much = 1;
    }
    const last = own > 0 ? 1.12 : 0.92;
    return much * this.amount * (1 - ramp(time, last, last + 0.2));
  }
  private readonly stood = new Vector3();
  private readonly lands = new Vector3();

  /** From the space of the hands back to the world. */
  outward(eyes: Eyes, point: Vector3): Vector3 {
    return point.applyMatrix4(lensed(eyes, this.back).invert());
  }
  private readonly back = new Matrix4();
}
const ARM = 0.82;
const quiet = new Quaternion();
