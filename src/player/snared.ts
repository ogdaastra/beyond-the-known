import { Matrix4, Object3D, PerspectiveCamera, Quaternion, Vector3 } from 'three';
import { CLAM, type Striker, type Vec3 } from '../contracts';
import {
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
import { chance, clamp, hump, mix, ramp, smooth } from './springs';

/**
 * A clam has shut on their left hand. The right one gets it open again with whatever it holds. All
 * of it is written for one view of one clam, and then fitted to the clam that is really there.
 */

/** Half of the angle of the lens that the hands are seen through. */
export const LENS = Math.tan((29 * Math.PI) / 180);

/** Where their eyes are drawn to, from the middle of the mouth: right, up and out, in metres. */
const EYES: Vec3 = [0.06, 0.45, 0.41];
/** What they look at from there, on a clam of size 1. */
const LOOK: Vec3 = [0.05, 0.05, -0.1];

/** Whose view it is written for. */
const USUAL = { size: 1.1, fov: 70 } as const;

const at = new Vector3();
const turn = new Quaternion();
const scale = new Vector3();
const one = new Vector3(1, 1, 1);
/** A place on a clam that stands there, in metres and turned as the clam is, whatever its size. */
export function placed(pose: Matrix4, place: Vec3, into: Matrix4): Matrix4 {
  pose.decompose(at, turn, scale);
  return into.compose(at.fromArray(place).applyMatrix4(pose), turn, one);
}

const mouth = new Matrix4();
const aim = new Vector3();
const eyeball = new Object3D();
/** Where somebody is who has a hand in that clam. */
export function drawnTo(pose: Matrix4, size: number, open: number): PoseOfEyes {
  placed(pose, CLAM.mouth(open), mouth);
  eyeball.position.fromArray(EYES).applyMatrix4(mouth);
  aim.fromArray(LOOK).multiplyScalar(size).applyMatrix4(mouth);
  // Whoever is caught there looks at it, however the bed slopes.
  const [dx, dy, dz] = aim.sub(eyeball.position).toArray();
  const { x, y, z } = eyeball.position;
  return { eye: [x, y, z], yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(dy, Math.hypot(dx, dz)) };
}
export interface PoseOfEyes {
  readonly eye: Vec3;
  readonly yaw: number;
  readonly pitch: number;
}

/** What a pose is about: the mouth that has the hand, or the lid that is hit. */
type On = 'mouth' | 'lid';
interface Hold extends Key {
  readonly on?: On;
}
interface Fit {
  readonly way: Matrix4;
  readonly turn: Quaternion;
}

/** The eyes that see it: where they are, how they are turned, and the lens in degrees. */
export interface Eyes {
  readonly position: Vector3;
  readonly quaternion: Quaternion;
  readonly fov: number;
}
/** From the world to how the hands see it. They are seen through a longer lens than the world is. */
export function lensed({ position, quaternion, fov }: Eyes, out: Matrix4): Matrix4 {
  const lens = LENS / Math.tan((fov * Math.PI) / 360);
  return out
    .compose(position, quaternion, one)
    .invert()
    .premultiply(squash.makeScale(lens, lens, 1));
}
const squash = new Matrix4();
const seen = new Matrix4();
const eyes = new Quaternion();

/** Where the mouth and the lid are for the hands. */
function placeAll(
  camera: Eyes,
  pose: Matrix4,
  open: number,
  into: Readonly<Record<On, Matrix4>>,
): void {
  lensed(camera, seen);
  eyes.copy(camera.quaternion).invert();
  for (const on of ['mouth', 'lid'] as const) {
    const place = placed(pose, CLAM[on](open), into[on]);
    turn.setFromRotationMatrix(place).premultiply(eyes);
    at.setFromMatrixPosition(place).applyMatrix4(seen);
    place.compose(at, turn, one);
  }
}

/** Where both are in the view that all of it is written for. */
const written = (() => {
  const { size, fov } = USUAL;
  const pose = new Matrix4().makeScale(size, size, size);
  const camera = new PerspectiveCamera(fov);
  const { eye, yaw, pitch } = drawnTo(pose, size, CLAM.bitten(size));
  camera.position.fromArray(eye);
  camera.rotation.set(pitch, yaw, 0, 'YXZ');
  const places = { mouth: new Matrix4(), lid: new Matrix4() };
  placeAll(camera, pose, CLAM.bitten(size), places);
  return places;
})();
export const MOUTH = new Vector3().setFromMatrixPosition(written.mouth);
export const LID = new Vector3().setFromMatrixPosition(written.lid);

/** Seconds that the hand is on its way in while the clam still gapes. */
export const LUNGE = 0.3;

/** Seconds in which it slams. */
const SNAP = 0.07;
/** Seconds after it has given way until it slams again, and until they can move once more. */
export const LETS = 0.3;
const FREES = 0.7;

export interface Blow {
  readonly time: number;
  /** From 0 to 1. */
  readonly hard: number;
  /** What it sounds like: a tool, a fist, or a point that goes in between the shells. */
  readonly with: 'tool' | 'fist' | 'point';
}
/** All that somebody does about it, from the hand going in until both are their own again. */
export interface Ordeal {
  readonly left: readonly Hold[];
  readonly right: readonly Hold[];
  readonly blows: readonly Blow[];
  /** When the tool comes from the belt, out of view. Null for one that is in the hand already. */
  readonly draws: number | null;
  /** When they pull at it with all they have. */
  readonly tugs: readonly number[];
  /** When they wrench at it after that, between the blows and through them. */
  readonly yanks: readonly number[];
  /** The clam gives way. */
  readonly opens: number;
  readonly long: number;
  /** How far it is being levered open before that, as radians on a clam of size 1. */
  readonly pry?: (time: number) => number;
}

const hold = { thumb: 0.72, elbow: 0.45 };

/** A right hand, written as it is seen: which way its tool points, and what is up for the tool. */
function holding(
  palm: Vec3,
  [fx, fy, fz]: Vec3,
  [ux, uy, uz]: Vec3,
  curl: Curl = curls.grasp,
  more: { thumb?: number; elbow?: number; straight?: number } = {},
): Pose {
  const [ax, ay, az] = [-fx, fy, fz];
  const [bx, by, bz] = [-ux, uy, uz];
  // Fingers along the tool, and the palm on its side.
  const side: Vec3 = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
  return pose([-palm[0], palm[1], palm[2]], [ax, ay, az], side, curl, { ...hold, ...more });
}
/** The same with a point of the tool where it is wanted. The point is in the space of the palm. */
function landing(
  point: Vec3,
  [x, y, z]: Vec3,
  forward: Vec3,
  up: Vec3,
  curl?: Curl,
  more?: { thumb?: number; elbow?: number; straight?: number },
): Pose {
  const one = holding([0, 0, 0], forward, up, curl, more);
  turn.fromArray(one, 3);
  at.set(-point[0], point[1], point[2]).applyQuaternion(turn);
  one[0] = -x - at.x;
  one[1] = y - at.y;
  one[2] = z - at.z;
  return one;
}
const from = (place: Vector3, x: number, y: number, z: number): Vec3 => [
  place.x + x,
  place.y + y,
  place.z + z,
];

/** From -1 to 1. It looks like chance, and is the same every time. */
const either = (n: number, seed: number): number => 2 * chance(n, seed) - 1;

/** They never stop wrenching at it, from the first blow until it gives way. */
function yanking(since: number, opens: number): number[] {
  const times: number[] = [];
  let time = since + 0.12;
  for (let i = 0; time < opens - 0.08; i++) {
    times.push(time);
    time += 0.13 + 0.08 * chance(i, since);
  }
  return times;
}

/** Their left hand: in it goes, there it stays, and out it comes when the clam gives way. */
function caught(
  opens: number,
  long: number,
  tugs: readonly number[],
  yanks: readonly number[],
): Hold[] {
  const down: Vec3 = [0.12, -0.76, -0.62];
  /** `twist` is to which side they wrench it, from -1 to 1. */
  const stuck = (out: number, curl: Curl, thumb = 0.2, twist = 0) =>
    pose(
      from(MOUTH, -0.004 + 0.02 * twist, -0.004 + 0.045 - out * 0.6, -0.05 + out),
      [0.1 + 0.2 * twist, 0.62, -0.78],
      [down[0] - 0.3 * twist, down[1], down[2]],
      curl,
      { thumb, elbow: 0.3 + 0.28 * twist },
    );
  const keys: Hold[] = [
    { time: -LUNGE, pose: null },
    {
      time: -0.13,
      pose: pose(from(MOUTH, -0.03, -0.05, 0.11), [0.1, 0.45, -0.88], down, curls.rest, {
        elbow: 0.3,
      }),
      on: 'mouth',
    },
    { time: -0.01, pose: stuck(0, curls.loose), on: 'mouth' },
    { time: 0.05, pose: stuck(0.006, curls.flat, 0), on: 'mouth', hit: true },
  ];
  for (const tug of tugs)
    keys.push(
      { time: tug - 0.07, pose: stuck(0, curls.rest), on: 'mouth' },
      { time: tug, pose: stuck(0.022, curls.flat, 0.05), on: 'mouth', hit: true },
    );
  for (const [i, yank] of yanks.entries()) {
    const twist = (i % 2 ? -1 : 1) * (0.45 + 0.55 * chance(i, 3));
    keys.push(
      { time: yank - 0.055, pose: stuck(0, curls.rest, 0.2, -0.3 * twist), on: 'mouth' },
      {
        time: yank,
        pose: stuck(0.018 + 0.014 * chance(i, 5), curls.flat, 0.05, twist),
        on: 'mouth',
        hit: true,
      },
    );
  }
  keys.push(
    { time: opens, pose: stuck(0.004, curls.loose), on: 'mouth', rest: true },
    {
      time: opens + 0.17,
      pose: pose([-0.2, -0.13, -0.36], [0.35, 0.75, -0.55], [0.5, -0.5, -0.7], curls.loose, {
        elbow: 0.7,
      }),
      hit: true,
    },
  );
  // It hurts. They shake it.
  for (let i = 0; i < 5; i++) {
    const flick = i % 2 ? 1 : -1;
    const less = 1 - i / 6;
    keys.push({
      time: opens + 0.36 + i * 0.1,
      pose: pose(
        [-0.19 + 0.012 * flick * less, -0.15 - 0.022 * flick * less, -0.38],
        [0.3 + 0.12 * flick * less, 0.55 - 0.5 * flick * less, -0.72],
        [0.55, -0.45, -0.7],
        flick > 0 ? curls.loose : curls.rest,
        { elbow: 0.6, thumb: 0.1 },
      ),
    });
  }
  keys.push({ time: long, pose: null });
  return keys;
}

/** One pose on its way to another. */
function towards(one: Pose, other: Pose, share: number): Pose {
  const out = Float64Array.from(one);
  lay(out, other, share);
  return out;
}

/** Seconds that it takes to bounce off the shell. */
const BOUNCE = 0.03;
/**
 * Blow upon blow, as fast as an arm can. No two are alike: each comes from somewhere else, and the
 * less time there is before it, the shorter the swing.
 */
function flurry(
  times: readonly number[],
  back: Pose,
  hits: (i: number) => Pose,
  { on = 'lid', loose = 0.075 }: { readonly on?: On; readonly loose?: number } = {},
): Hold[] {
  let last: { readonly time: number; readonly pose: Pose } | null = null;
  const keys: Hold[] = [];
  for (const [i, time] of times.entries()) {
    const gap = last ? time - last.time : 0.24;
    const hit = hits(i);
    const raised = towards(hit, back, clamp(0.65 + (gap - 0.12) / 0.2, 0.65, 1.15));
    nudge(raised, loose * either(i, 1), 0.8 * loose * either(i, 2), 0.4 * loose * either(i, 3));
    if (last) keys.push({ time: last.time + BOUNCE, pose: towards(last.pose, raised, 0.35), on });
    keys.push(
      { time: time - Math.max(0.055, 0.42 * gap), pose: raised, on },
      { time, pose: hit, on, hit: true },
    );
    last = { time, pose: hit };
  }
  if (last) keys.push({ time: last.time + BOUNCE, pose: towards(last.pose, back, 0.25), on });
  return keys;
}
/** A direction that is never quite the same. */
const about = ([x, y, z]: Vec3, i: number, much = 0.13): Vec3 => [
  x + much * either(i, 4),
  y + much * either(i, 5),
  z,
];
const spot = new Vector3();
/** Somewhere on the lid about the place that they aim at, `x` to the right and `z` to its lip. */
function shell(x: number, z: number, i: number): Vec3 {
  const [right, out] = [x + 0.035 * either(i, 6), z + 0.03 * either(i, 7)];
  // It falls away to its lip.
  return spot
    .set(right, -0.8 * (out - z), out)
    .applyMatrix4(written.lid)
    .toArray();
}

/** Wrenched up and let down again and again: how far it is by when, from 0 to 1. */
type Pumps = readonly (readonly [time: number, share: number])[];
const pumping = (since: number, opens: number): Pumps =>
  (
    [
      [0, 0],
      [0.17, 0.5],
      [0.29, 0.12],
      [0.44, 0.7],
      [0.56, 0.28],
      [0.71, 0.86],
      [0.81, 0.45],
      [1, 1],
    ] as const
  ).map(([part, share]) => [mix(since, opens, part), share]);
const pumped = (pumps: Pumps, down: Pose, up: Pose): Hold[] =>
  pumps.map(([time, share], i) => ({
    time,
    pose: towards(down, up, share),
    on: 'mouth',
    // Up it goes with a jerk.
    hit: i % 2 === 1,
  }));
const prying =
  (pumps: Pumps, most: number) =>
  (time: number): number => {
    const next = pumps.findIndex(([when]) => when > time);
    if (next < 0) return most;
    const [a, b] = [pumps[next - 1], pumps[next]];
    if (!a || !b) return 0;
    return most * mix(a[1], b[1], smooth((time - a[0]) / (b[0] - a[0])));
  };

/** Out of view at the belt, where one thing is changed for another. */
const belt = holding([0.34, -0.56, -0.2], [-0.05, -0.8, -0.6], [0, 0.6, -0.8], curls.grasp, {
  elbow: 0.7,
});
/** Down to the belt with whatever they had, and up again with what they hit it with. */
const drawn = (time: number, raised: Pose, up = 0.26): Hold[] => [
  { time: 0.06, pose: null },
  { time, pose: belt, rest: true },
  { time: time + up, pose: raised, on: 'lid' },
];
/** Both hands come free, and the tool hangs in the hand again. */
const over = (opens: number, long: number, away: Pose): Hold[] => [
  { time: opens + 0.32, pose: away },
  { time: long, pose: null },
];
/** How hard each of them is. The last one has everything in it. */
const all = (times: readonly number[], kind: Blow['with'], [least, most] = [0.55, 0.9]): Blow[] =>
  times.map((time, i) => ({
    time,
    hard: i === times.length - 1 ? 1 : mix(least, most, chance(i, 8)),
    with: kind,
  }));

/** The front of the scanner comes down on the shell, over and over. */
const RAISED = holding([0.29, 0.05, -0.4], [-0.16, 0.86, -0.48], [-0.1, 0.45, 0.88]);
const battered = (times: readonly number[]): Hold[] =>
  flurry(times, RAISED, (i) =>
    landing(NOSE, shell(0.01, 0, i), about([-0.44, -0.24, -0.86], i), [-0.12, 0.95, -0.28]),
  );
const NOSE: Vec3 = [-0.074, 0.066, -0.233];
const lowered = holding([0.32, -0.21, -0.41], [0.24, 0.14, -0.96], [0, 1, 0.14]);

/** The left hand, and when, are the same for all of them. */
function ordeal(
  tugs: readonly number[],
  opens: number,
  rest: Pick<Ordeal, 'right' | 'blows' | 'draws' | 'pry'> & {
    readonly long: number;
    /** Until when both hands pull as one. */
    readonly both?: number;
  },
): Ordeal {
  const { both = tugs.at(-1) ?? 0, ...more } = rest;
  const yanks = yanking(both, opens);
  return { ...more, tugs, opens, yanks, left: caught(opens, rest.long, tugs, yanks) };
}

const ordeals: Readonly<Record<Striker, Ordeal>> = {
  scanner: (() => {
    const times = [0.62, 0.8, 0.95, 1.12, 1.38, 1.53, 1.67, 1.84, 1.98, 2.26];
    const [opens, long] = [2.26, 3.3];
    return ordeal([0.22, 0.4], opens, {
      right: [
        { time: 0, pose: null },
        { time: 0.15, pose: holding([0.31, -0.18, -0.44], [-0.2, 0.42, -0.88], [0, 0.9, 0.42]) },
        { time: 0.34, pose: holding([0.27, -0.1, -0.42], [-0.26, 0.6, -0.76], [0, 0.78, 0.6]) },
        ...battered(times),
        ...over(opens, long, lowered),
      ],
      blows: all(times, 'tool'),
      draws: null,
      long,
    });
  })(),

  /** Head first, again and again, and then the point goes in under the lid and tears at it. */
  pick: (() => {
    const point: Vec3 = [-0.031, 0.151, -0.287];
    const up = holding([0.24, 0.03, -0.36], [-0.1, 0.55, -0.83], [-0.1, 0.83, 0.55]);
    const times = [0.8, 1.02, 1.21, 1.39, 1.66, 1.84];
    const jabs = [2.08, 2.24];
    const hook = landing(
      point,
      from(MOUTH, 0.13, 0.02, -0.03),
      [-0.62, 0.02, -0.78],
      [-0.42, 0.85, 0.35],
    );
    const heave = landing(
      point,
      from(MOUTH, 0.13, 0.07, -0.03),
      [-0.55, 0.42, -0.72],
      [-0.4, 0.62, 0.67],
    );
    const aims = holding([0.26, -0.06, -0.36], [-0.35, 0.1, -0.93], [0, 1, 0.1]);
    const [opens, long] = [2.98, 4];
    const pumps = pumping(2.32, opens);
    return ordeal([0.2, 0.36], opens, {
      right: [
        ...drawn(0.34, up),
        ...flurry(times, up, (i) =>
          landing(point, shell(0.03, 0, i), about([-0.5, -0.34, -0.8], i), [-0.3, 0.9, -0.2]),
        ),
        ...flurry(jabs, aims, () => hook, { on: 'mouth', loose: 0.02 }),
        ...pumped(pumps, hook, heave),
        ...over(opens, long, lowered),
      ],
      blows: [...all(times, 'tool', [0.65, 0.95]), ...all(jabs, 'point', [0.4, 0.5])],
      pry: prying(pumps, 0.09),
      draws: 0.34,
      long,
    });
  })(),

  /** Swung from the side like a bat, without its arc. */
  cutter: (() => {
    const side: Vec3 = [-0.06, 0.09, -0.29];
    const times = [0.8, 0.98, 1.13, 1.3, 1.45, 1.71, 1.86, 2.01, 2.17, 2.46];
    const wide = holding([0.4, 0.02, -0.36], [0.72, 0.22, -0.66], [-0.3, 0.95, 0]);
    const [opens, long] = [2.46, 3.5];
    return ordeal([0.2, 0.36], opens, {
      right: [
        ...drawn(0.34, wide),
        ...flurry(times, wide, (i) =>
          landing(side, shell(0.09, 0.01, i), about([-0.76, 0, -0.65], i), [-0.05, 1, -0.05]),
        ),
        ...over(opens, long, lowered),
      ],
      blows: all(times, 'tool'),
      draws: 0.34,
      long,
    });
  })(),

  /** Short and very quick, at the gap beside their own wrist. */
  probe: (() => {
    const tip: Vec3 = [-0.031, 0.119, -0.281];
    const times = [0.76, 0.89, 1.01, 1.14, 1.32, 1.44, 1.55, 1.68, 1.8, 2.06];
    const last = times.length - 1;
    const stab = (x: number, deep: number, i = 0): Pose =>
      landing(
        tip,
        from(MOUTH, x, 0.015, 0.05 - deep),
        about([-0.42, -0.02, -0.9], i, 0.07),
        [-0.1, 0.98, 0.1],
      );
    const inside = stab(0.12, 0.09, last);
    const lifts = landing(
      tip,
      from(MOUTH, 0.12, 0.05, -0.04),
      [-0.4, 0.12, -0.9],
      [-0.55, 0.82, 0.2],
    );
    const [opens, long] = [2.72, 3.75];
    const pumps = pumping(2.12, opens);
    return ordeal([0.2, 0.36], opens, {
      right: [
        ...drawn(0.32, stab(0.14, -0.16)),
        ...flurry(
          times,
          stab(0.14, -0.14),
          (i) => (i === last ? inside : stab(0.11 + 0.07 * chance(i, 9), 0.03, i)),
          { on: 'mouth', loose: 0.02 },
        ),
        ...pumped(pumps, inside, lifts),
        ...over(opens, long, lowered),
      ],
      blows: all(times, 'point', [0.35, 0.55]),
      pry: prying(pumps, 0.07),
      draws: 0.32,
      long,
    });
  })(),

  /** Long and heavy: blows with all of it, and then it is a crowbar. */
  tongs: (() => {
    const tips: Vec3 = [-0.064, 0.15, -0.42];
    const up = holding([0.3, -0.04, -0.33], [-0.3, 0.72, -0.62], [0, 0.65, 0.75]);
    const times = [0.86, 1.1, 1.3, 1.51, 1.8, 2];
    const jabs = [2.26, 2.42];
    const inside = landing(
      tips,
      from(MOUTH, 0.11, 0.02, -0.08),
      [-0.4, -0.16, -0.9],
      [0, 0.98, -0.18],
    );
    const lever = landing(
      tips,
      from(MOUTH, 0.11, 0.08, -0.07),
      [-0.36, 0.26, -0.9],
      [0, 0.96, 0.28],
    );
    const aims = landing(tips, from(MOUTH, 0.17, 0, 0.1), [-0.4, -0.16, -0.9], [0, 0.98, -0.18]);
    const [opens, long] = [3.16, 4.2];
    const pumps = pumping(2.5, opens);
    return ordeal([0.2, 0.36], opens, {
      right: [
        ...drawn(0.36, up, 0.3),
        ...flurry(times, up, (i) =>
          landing(
            tips,
            // The lid is under them all the way, so they come down flat on it.
            from(LID, -0.02 + 0.04 * either(i, 6), 0.05, -0.04),
            about([-0.42, 0.2, -0.88], i, 0.07),
            [0, 0.97, 0.22],
          ),
        ),
        ...flurry(jabs, aims, () => inside, { on: 'mouth', loose: 0.02 }),
        ...pumped(pumps, inside, lever),
        ...over(opens, long, holding([0.3, -0.2, -0.4], [0.5, 0.34, -0.8], [-0.1, 0.92, 0.36])),
      ],
      blows: [...all(times, 'tool', [0.7, 0.95]), ...all(jabs, 'point', [0.4, 0.5])],
      pry: prying(pumps, 0.12),
      draws: 0.36,
      long,
    });
  })(),

  /** Rammed into it from the hip, and then heaved up under the lid. */
  builder: (() => {
    const front: Vec3 = [-0.04, 0.12, -0.293];
    const drawnBack = holding([0.27, -0.2, -0.3], [-0.3, 0.12, -0.94], [0, 1, 0.12]);
    const times = [0.6, 0.8, 0.97, 1.15, 1.42, 1.59];
    const jabs = [1.84, 2];
    const under = landing(front, from(MOUTH, 0.13, 0.01, -0.03), [-0.4, 0.12, -0.9], [0, 1, 0.12]);
    const heave = landing(
      front,
      from(MOUTH, 0.12, 0.08, -0.03),
      [-0.36, 0.42, -0.83],
      [0, 0.88, 0.45],
    );
    const aims = holding([0.29, -0.26, -0.3], [-0.34, 0.1, -0.93], [0, 1, 0.1]);
    const [opens, long] = [2.74, 3.8];
    const pumps = pumping(2.08, opens);
    return ordeal([0.22, 0.4], opens, {
      right: [
        { time: 0, pose: null },
        { time: 0.18, pose: holding([0.32, -0.24, -0.4], [-0.2, 0.3, -0.93], [0, 0.95, 0.3]) },
        { time: 0.42, pose: drawnBack, on: 'lid' },
        ...flurry(
          times,
          drawnBack,
          (i) =>
            landing(
              front,
              from(LID, 0.06 + 0.035 * either(i, 6), -0.05, 0.02),
              about([-0.36, 0.1, -0.92], i, 0.08),
              [0, 1, 0.1],
            ),
          { loose: 0.03 },
        ),
        ...flurry(jabs, aims, () => under, { on: 'mouth', loose: 0.02 }),
        ...pumped(pumps, under, heave),
        ...over(opens, long, lowered),
      ],
      blows: [...all(times, 'tool', [0.65, 0.95]), ...all(jabs, 'point', [0.45, 0.6])],
      pry: prying(pumps, 0.12),
      draws: null,
      long,
    });
  })(),

  /** With nothing in it, the hand beats on the shell until it hurts. Then they think of the scanner. */
  fists: (() => {
    const heel: Vec3 = [-0.02, 0, 0.012];
    const open: Curl = [0.14, 0.12, 0.16, 0.24];
    const flat = { thumb: 0.1, elbow: 0.55 };
    const cocked = holding(
      [0.27, 0.02, -0.33],
      [-0.1, 0.98, 0.02],
      [-0.96, -0.1, 0.24],
      open,
      flat,
    );
    const sore = (way: number) =>
      holding(
        [0.25 + 0.012 * way, -0.12 - 0.02 * way, -0.42],
        [-0.3, 0.4 - 0.45 * way, -0.8],
        [0.5, 0.8, 0.3],
        way > 0 ? curls.rest : curls.flat,
        { thumb: 0.1, elbow: 0.6 },
      );
    const slaps = [0.52, 0.68, 0.82, 0.96, 1.13, 1.26, 1.4, 1.6];
    const scanner = [2.5, 2.67, 2.81, 2.97, 3.11, 3.38];
    const [opens, long] = [3.38, 4.45];
    return ordeal([0.2, 0.36], opens, {
      right: [
        { time: 0.04, pose: null },
        {
          time: 0.24,
          pose: holding([0.26, -0.08, -0.42], [-0.3, 0.5, -0.8], [0.1, 0.85, 0.5], curls.loose),
        },
        ...flurry(slaps, cocked, (i) =>
          landing(
            heel,
            from(LID, 0.08 + 0.03 * either(i, 6), -0.02, 0.012),
            [-0.24, 0.86, -0.44],
            [-0.95, -0.2, 0.1],
            open,
            flat,
          ),
        ),
        ...[-1, 1, -1].map((way, i): Hold => ({ time: 1.74 + i * 0.07, pose: sore(way) })),
        { time: 2.08, pose: belt, rest: true },
        { time: 2.32, pose: RAISED, on: 'lid' },
        ...battered(scanner),
        ...over(opens, long, lowered),
      ],
      blows: [...all(slaps, 'fist', [0.4, 0.65]), ...all(scanner, 'tool', [0.65, 0.95])],
      draws: 2.08,
      long,
    });
  })(),

  /** Their other hand was on the skimmer and is empty now. Both pull, and then the scanner comes out. */
  hauler: (() => {
    // From above, with the fingers round the far side of the other arm and the thumb this way.
    const onWrist = (out: number) =>
      landing(
        [-0.05, 0, -0.03],
        from(MOUTH, -0.062 - out, -0.082 - out, 0.096 + out),
        [-0.9, 0.25, -0.35],
        [-0.42, -0.5, 0.75],
        [0.62, 0.66, 0.7, 0.74],
        { thumb: 0.55, elbow: 0.7 },
      );
    const tugs = [0.42, 0.6, 0.76, 0.96];
    const scanner = [1.62, 1.79, 1.94, 2.1, 2.24, 2.4, 2.68];
    const [opens, long] = [2.68, 3.75];
    return ordeal(tugs, opens, {
      right: [
        { time: 0.02, pose: null },
        { time: 0.26, pose: onWrist(0), on: 'mouth', hit: true },
        ...tugs.flatMap((time): Hold[] => [
          { time: time - 0.07, pose: onWrist(0), on: 'mouth' },
          { time, pose: onWrist(0.017), on: 'mouth', hit: true },
        ]),
        { time: 1.2, pose: belt, rest: true },
        { time: 1.44, pose: RAISED, on: 'lid' },
        ...battered(scanner),
        ...over(opens, long, lowered),
      ],
      blows: all(scanner, 'tool', [0.65, 0.95]),
      both: 1,
      draws: 1.2,
      long,
    });
  })(),
};

/** How they are thrown about by it: metres back from it and up, and radians. */
export interface Heave {
  back: number;
  yaw: number;
  pitch: number;
  roll: number;
}

/** One of these at a time, from the lunge to the last shake of the hand. */
export class Snared {
  readonly ordeal: Ordeal;
  time = -LUNGE;
  private readonly fits = {
    mouth: { way: new Matrix4(), turn: new Quaternion() },
    lid: { way: new Matrix4(), turn: new Quaternion() },
  } satisfies Record<On, Fit>;
  private readonly places = { mouth: new Matrix4(), lid: new Matrix4() };
  private readonly tracks: readonly [Track & { keys: Hold[] }, Track & { keys: Hold[] }];

  constructor(readonly what: Striker) {
    this.ordeal = ordeals[what];
    const own = (keys: readonly Hold[]) => ({
      keys: keys.map((key) => ({ ...key, pose: key.pose && Float64Array.from(key.pose) })),
    });
    this.tracks = [own(this.ordeal.left), own(this.ordeal.right)];
  }

  get over(): boolean {
    return this.time >= this.ordeal.long;
  }
  /** Seconds until they can move again. Their hands take a little longer. */
  get frees(): number {
    return this.ordeal.opens + FREES;
  }
  /** Some of their hand is between the shells. */
  get inside(): boolean {
    return this.time > -0.2 && this.time < this.ordeal.opens + 0.16;
  }
  /** What they hit it with is in their hand by now. */
  get armed(): boolean {
    return this.time >= (this.ordeal.draws ?? -LUNGE);
  }

  /** How far the clam is open, if it was at `gaping` when it got them. */
  open(size: number, gaping: number): number {
    const { time } = this;
    const { blows, opens, pry } = this.ordeal;
    const shut = CLAM.bitten(size);
    if (time <= 0) return gaping;
    if (time < SNAP) return mix(gaping, shut, (time / SNAP) ** 2);
    if (time >= opens) {
      const up = 1 - (1 - clamp((time - opens) / 0.13, 0, 1)) ** 2;
      return mix(shut, 0.72, up);
    }
    let more = 0.03 * hump(time, SNAP, SNAP + 0.04, SNAP + 0.16);
    for (const { time: hit, hard } of blows)
      more += 0.05 * hard * hump(time, hit, hit + 0.03, hit + 0.15);
    return shut + (more + (pry?.(time) ?? 0)) / size;
  }

  /** How it throws them about. */
  heave(): Heave {
    const { time, swayed } = this;
    const { blows, opens, tugs, yanks } = this.ordeal;
    swayed.back = -0.03 * hump(time, 0, 0.06, 0.32);
    swayed.pitch = -0.035 * hump(time, 0, 0.05, 0.36);
    swayed.yaw = 0.02 * hump(time, 0, 0.05, 0.3);
    swayed.roll = 0.035 * hump(time, 0.01, 0.09, 0.4);
    for (const [i, tug] of tugs.entries()) {
      const pull = hump(time, tug - 0.09, tug, tug + 0.13);
      const way = i % 2 ? -1 : 1;
      swayed.back += 0.075 * pull;
      swayed.pitch += 0.045 * pull;
      swayed.roll += 0.05 * way * pull;
      swayed.yaw += 0.03 * way * pull;
    }
    // Everything they have is in it, and it shakes.
    const strain = ramp(time, 0.1, 0.25) * (1 - ramp(time, opens - 0.05, opens));
    swayed.back += 0.0025 * strain * Math.sin(time * 71);
    swayed.pitch += 0.003 * strain * Math.sin(time * 83);
    for (const [i, yank] of yanks.entries()) {
      const pull = hump(time, yank - 0.06, yank, yank + 0.12);
      const way = i % 2 ? -1 : 1;
      swayed.back += 0.045 * pull;
      swayed.roll += 0.045 * way * pull;
      swayed.yaw += 0.03 * way * pull;
    }
    for (const [i, { time: hit, hard }] of blows.entries()) {
      const kick = hard * hump(time, hit - 0.012, hit + 0.025, hit + 0.15);
      const lift = hard * hump(time, hit - 0.12, hit - 0.05, hit);
      swayed.back += 0.025 * lift - 0.045 * kick;
      swayed.pitch += 0.022 * lift - 0.05 * kick;
      swayed.yaw += 0.035 * either(i, 11) * kick;
      swayed.roll += 0.014 * lift + 0.055 * either(i, 12) * kick;
    }
    // All that they pulled with throws them back from it, and there they stay.
    const loose = hump(time, opens, opens + 0.2, opens + FREES);
    swayed.back += 0.2 * (1 - (1 - clamp((time - opens) / FREES, 0, 1)) ** 3);
    swayed.pitch += 0.07 * loose;
    swayed.roll -= 0.03 * loose;
    return swayed;
  }
  private readonly swayed: Heave = { back: 0, yaw: 0, pitch: 0, roll: 0 };

  /** Fit it all to the clam as it is now, for eyes that see it from there. */
  fit(camera: Eyes, clam: Matrix4, open: number): void {
    placeAll(camera, clam, open, this.places);
    for (const on of ['mouth', 'lid'] as const) {
      const { way, turn } = this.fits[on];
      way.copy(back[on]).premultiply(this.places[on]);
      turn.setFromRotationMatrix(way);
    }
    for (const [i, keys] of [this.ordeal.left, this.ordeal.right].entries())
      for (const [n, { on, pose }] of keys.entries()) {
        const own = this.tracks[i as 0 | 1].keys[n]?.pose;
        if (!on || !pose || !own) continue;
        own.set(pose);
        shift(own, this.fits[on].way, this.fits[on].turn, i ? 1 : -1);
      }
  }

  /** Where a hand is now, if it would be at `base` without all this. Returns how much of it is this. */
  read(i: 0 | 1, base: Pose, out: Pose): number {
    const track = this.tracks[i];
    const first = track.keys[0]?.time ?? 0;
    if (this.time <= first) {
      out.set(base);
      return 0;
    }
    readTrack(track, this.time, base, out);
    return (
      ramp(this.time, first, first + 0.15) *
      (1 - ramp(this.time, lengthOf(track) - 0.3, lengthOf(track)))
    );
  }
}
const back = { mouth: written.mouth.clone().invert(), lid: written.lid.clone().invert() };
