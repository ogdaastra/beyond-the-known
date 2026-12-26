import { Matrix4, Object3D, PerspectiveCamera, Quaternion, Vector3 } from 'three';
import { CLAM, type Striker, type Vec3 } from '../contracts';
import {
  curls,
  lengthOf,
  pose,
  readTrack,
  shift,
  type Curl,
  type Key,
  type Pose,
  type Track,
} from './pose';
import { clamp, hump, mix, ramp } from './springs';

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

/** Their left hand: in it goes, there it stays, and out it comes when the clam gives way. */
function caught(opens: number, long: number, tugs: readonly number[]): Hold[] {
  const inward: Vec3 = [0.1, 0.62, -0.78];
  const down: Vec3 = [0.12, -0.76, -0.62];
  const stuck = (out: number, curl: Curl, thumb = 0.2) =>
    pose(from(MOUTH, -0.004, -0.004 + 0.045 - out * 0.6, -0.05 + out), inward, down, curl, {
      thumb,
      elbow: 0.3,
    });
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
      { time: tug - 0.2, pose: stuck(0.002, curls.rest), on: 'mouth' },
      { time: tug, pose: stuck(0.02, curls.flat, 0.05), on: 'mouth' },
      { time: tug + 0.18, pose: stuck(0.004, curls.loose), on: 'mouth' },
    );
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

/** The two ends of a swing, and the moment that it lands. */
function swing(
  time: number,
  back: Pose,
  hits: Pose,
  { wind = 0.2, after = null as Pose | null, stays = 0.05 } = {},
): Hold[] {
  return [
    { time: time - wind, pose: back, on: 'lid' },
    { time, pose: hits, on: 'lid', hit: true },
    { time: time + stays, pose: after ?? hits, on: 'lid' },
  ];
}

/** Out of view at the belt, where one thing is changed for another. */
const belt = holding([0.34, -0.56, -0.2], [-0.05, -0.8, -0.6], [0, 0.6, -0.8], curls.grasp, {
  elbow: 0.7,
});
/** Down to the belt with whatever they had, and up again with what they hit it with. */
const drawn = (time: number, raised: Pose, up = 0.34): Hold[] => [
  { time: 0.06, pose: null },
  { time, pose: belt, rest: true },
  { time: time + up, pose: raised, on: 'lid' },
];
/** Both hands come free, and the tool hangs in the hand again. */
const over = (opens: number, long: number, away: Pose): Hold[] => [
  { time: opens + 0.32, pose: away },
  { time: long, pose: null },
];
const all = (times: readonly number[], hard: readonly number[], kind: Blow['with']): Blow[] =>
  times.map((time, i) => ({ time, hard: hard[i] ?? 1, with: kind }));

/** The front of it comes down on the shell, over and over. */
function battered(times: readonly number[], nose: Vec3): Hold[] {
  const up = holding([0.29, 0.05, -0.4], [-0.16, 0.86, -0.48], [-0.1, 0.45, 0.88]);
  return times.flatMap((time, i) =>
    swing(
      time,
      up,
      landing(
        nose,
        from(LID, 0.02 - 0.03 * (i % 2), -0.01, 0.01),
        [-0.44, -0.24, -0.86],
        [-0.12, 0.95, -0.28],
      ),
    ),
  );
}
const NOSE: Vec3 = [-0.074, 0.066, -0.233];
const lowered = holding([0.32, -0.21, -0.41], [0.24, 0.14, -0.96], [0, 1, 0.14]);

const ordeals: Readonly<Record<Striker, Ordeal>> = {
  scanner: (() => {
    const times = [1.28, 1.7, 2.1];
    const [opens, long, tugs] = [2.1, 3.2, [0.45, 0.88]];
    return {
      left: caught(opens, long, tugs),
      right: [
        { time: 0, pose: null },
        { time: 0.2, pose: holding([0.31, -0.18, -0.44], [-0.2, 0.42, -0.88], [0, 0.9, 0.42]) },
        { time: 0.75, pose: holding([0.29, -0.14, -0.43], [-0.26, 0.5, -0.83], [0, 0.85, 0.5]) },
        ...battered(times, NOSE),
        ...over(opens, long, lowered),
      ],
      blows: all(times, [0.7, 0.85, 1], 'tool'),
      draws: null,
      ...{ tugs, opens, long },
    };
  })(),

  /** Head first, twice, and then the point goes in under the lid and lifts it. */
  pick: (() => {
    const point: Vec3 = [-0.031, 0.151, -0.287];
    const up = holding([0.24, 0.03, -0.36], [-0.1, 0.55, -0.83], [-0.1, 0.83, 0.55]);
    const hits = landing(point, from(LID, 0.03, 0, 0), [-0.5, -0.34, -0.8], [-0.3, 0.9, -0.2]);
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
    const [opens, long, tugs] = [3.02, 4.1, [0.42, 0.84]];
    return {
      left: caught(opens, long, tugs),
      right: [
        ...drawn(0.52, up, 0.5),
        ...swing(1.42, up, hits, { wind: 0.22 }),
        ...swing(1.98, up, hits, { wind: 0.24 }),
        { time: 2.25, pose: holding([0.26, -0.06, -0.36], [-0.35, 0.1, -0.93], [0, 1, 0.1]) },
        { time: 2.45, pose: hook, on: 'mouth', hit: true },
        { time: 2.6, pose: hook, on: 'mouth' },
        { time: opens, pose: heave, on: 'mouth' },
        ...over(opens, long, lowered),
      ],
      blows: [...all([1.42, 1.98], [0.9, 1], 'tool'), { time: 2.45, hard: 0.5, with: 'point' }],
      pry: (time) => 0.09 * ramp(time, 2.6, opens),
      draws: 0.52,
      ...{ tugs, opens, long },
    };
  })(),

  /** Swung from the side like a bat, without its arc. */
  cutter: (() => {
    const side: Vec3 = [-0.06, 0.09, -0.29];
    const times = [1.36, 1.74, 2.1, 2.5];
    const wide = holding([0.4, 0.02, -0.36], [0.72, 0.22, -0.66], [-0.3, 0.95, 0]);
    const hits = landing(side, from(LID, 0.09, -0.02, 0.02), [-0.76, 0, -0.65], [-0.05, 1, -0.05]);
    const [opens, long, tugs] = [2.5, 3.6, [0.42, 0.84]];
    return {
      left: caught(opens, long, tugs),
      right: [
        ...drawn(0.52, wide, 0.5),
        ...times.flatMap((time) => swing(time, wide, hits, { wind: 0.2 })),
        ...over(opens, long, lowered),
      ],
      blows: all(times, [0.6, 0.7, 0.8, 1], 'tool'),
      draws: 0.52,
      ...{ tugs, opens, long },
    };
  })(),

  /** Short and quick, at the gap beside their own wrist. */
  probe: (() => {
    const tip: Vec3 = [-0.031, 0.119, -0.281];
    const times = [1.2, 1.42, 1.63, 1.83, 2.02];
    const last = 2.42;
    const stab = (x: number, deep: number): Pose =>
      landing(tip, from(MOUTH, x, 0.015, 0.05 - deep), [-0.42, -0.02, -0.9], [-0.1, 0.98, 0.1]);
    const [opens, long, tugs] = [2.62, 3.7, [0.42, 0.8]];
    return {
      left: caught(opens, long, tugs),
      right: [
        ...drawn(0.5, stab(0.14, -0.16), 0.45),
        ...times.flatMap((time, i): Hold[] => [
          { time: time - 0.1, pose: stab(0.13, -0.09), on: 'mouth' },
          { time, pose: stab(0.12 + 0.03 * (i % 3), 0.03), on: 'mouth', hit: true },
        ]),
        { time: last - 0.2, pose: stab(0.15, -0.16), on: 'mouth' },
        { time: last, pose: stab(0.12, 0.09), on: 'mouth', hit: true },
        {
          time: opens,
          pose: landing(
            tip,
            from(MOUTH, 0.12, 0.05, -0.04),
            [-0.4, 0.12, -0.9],
            [-0.55, 0.82, 0.2],
          ),
          on: 'mouth',
        },
        ...over(opens, long, lowered),
      ],
      blows: [
        ...all(times, [0.35, 0.35, 0.4, 0.4, 0.45], 'point'),
        { time: last, hard: 0.8, with: 'point' },
      ],
      pry: (time) => 0.07 * ramp(time, last + 0.05, opens),
      draws: 0.5,
      ...{ tugs, opens, long },
    };
  })(),

  /** Long and heavy: two blows with all of it, and then it is a crowbar. */
  tongs: (() => {
    const tips: Vec3 = [-0.064, 0.15, -0.42];
    const up = holding([0.3, -0.04, -0.33], [-0.3, 0.72, -0.62], [0, 0.65, 0.75]);
    const hits = landing(tips, from(LID, -0.02, 0.05, -0.04), [-0.42, 0.2, -0.88], [0, 0.97, 0.22]);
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
    const [opens, long, tugs] = [3.1, 4.2, [0.42, 0.84]];
    return {
      left: caught(opens, long, tugs),
      right: [
        ...drawn(0.54, up, 0.55),
        ...swing(1.5, up, hits, { wind: 0.26 }),
        ...swing(2.06, up, hits, { wind: 0.28 }),
        {
          time: 2.4,
          pose: landing(tips, from(MOUTH, 0.17, 0, 0.1), [-0.4, -0.16, -0.9], [0, 0.98, -0.18]),
          on: 'mouth',
        },
        { time: 2.58, pose: inside, on: 'mouth', hit: true },
        { time: 2.7, pose: inside, on: 'mouth' },
        { time: opens, pose: lever, on: 'mouth' },
        ...over(opens, long, holding([0.3, -0.2, -0.4], [0.5, 0.34, -0.8], [-0.1, 0.92, 0.36])),
      ],
      blows: [...all([1.5, 2.06], [0.9, 1], 'tool'), { time: 2.58, hard: 0.5, with: 'point' }],
      pry: (time) => 0.12 * ramp(time, 2.7, opens),
      draws: 0.54,
      ...{ tugs, opens, long },
    };
  })(),

  /** Rammed into it from the hip, and then heaved up under the lid. */
  builder: (() => {
    const front: Vec3 = [-0.04, 0.12, -0.293];
    const drawnBack = holding([0.27, -0.2, -0.3], [-0.3, 0.12, -0.94], [0, 1, 0.12]);
    const rams = landing(front, from(LID, 0.06, -0.05, 0.02), [-0.36, 0.1, -0.92], [0, 1, 0.1]);
    const under = landing(front, from(MOUTH, 0.13, 0.01, -0.03), [-0.4, 0.12, -0.9], [0, 1, 0.12]);
    const heave = landing(
      front,
      from(MOUTH, 0.12, 0.08, -0.03),
      [-0.36, 0.42, -0.83],
      [0, 0.88, 0.45],
    );
    const [opens, long, tugs] = [2.72, 3.8, [0.45]];
    return {
      left: caught(opens, long, tugs),
      right: [
        { time: 0, pose: null },
        { time: 0.24, pose: holding([0.32, -0.24, -0.4], [-0.2, 0.3, -0.93], [0, 0.95, 0.3]) },
        ...swing(1.02, drawnBack, rams, { wind: 0.24 }),
        ...swing(1.54, drawnBack, rams, { wind: 0.26 }),
        { time: 1.86, pose: holding([0.29, -0.26, -0.3], [-0.34, 0.1, -0.93], [0, 1, 0.1]) },
        { time: 2.1, pose: under, on: 'mouth', hit: true },
        { time: 2.24, pose: under, on: 'mouth' },
        { time: opens, pose: heave, on: 'mouth' },
        ...over(opens, long, lowered),
      ],
      blows: [...all([1.02, 1.54], [0.85, 1], 'tool'), { time: 2.1, hard: 0.6, with: 'point' }],
      pry: (time) => 0.12 * ramp(time, 2.24, opens),
      draws: null,
      ...{ tugs, opens, long },
    };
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
    const slaps = (x: number) =>
      landing(
        heel,
        from(LID, x, -0.02, 0.012),
        [-0.24, 0.86, -0.44],
        [-0.95, -0.2, 0.1],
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
    const scanner = [3, 3.4];
    const raised = holding([0.29, 0.05, -0.4], [-0.16, 0.86, -0.48], [-0.1, 0.45, 0.88]);
    const [opens, long, tugs] = [3.4, 4.5, [0.42, 0.82]];
    return {
      left: caught(opens, long, tugs),
      right: [
        { time: 0.1, pose: null },
        {
          time: 0.42,
          pose: holding([0.26, -0.08, -0.42], [-0.3, 0.5, -0.8], [0.1, 0.85, 0.5], curls.loose),
        },
        ...swing(1.04, cocked, slaps(0.1), { wind: 0.2 }),
        ...swing(1.36, cocked, slaps(0.06), { wind: 0.17 }),
        ...swing(1.68, cocked, slaps(0.09), { wind: 0.17 }),
        ...[-1, 1, -1].map((way, i): Hold => ({ time: 1.88 + i * 0.09, pose: sore(way) })),
        { time: 2.36, pose: belt, rest: true },
        { time: 2.7, pose: raised, on: 'lid' },
        ...battered(scanner, NOSE),
        ...over(opens, long, lowered),
      ],
      blows: [
        ...all([1.04, 1.36, 1.68], [0.4, 0.5, 0.65], 'fist'),
        ...all(scanner, [0.85, 1], 'tool'),
      ],
      draws: 2.36,
      ...{ tugs, opens, long },
    };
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
    const scanner = [1.98, 2.38, 2.76];
    const raised = holding([0.29, 0.05, -0.4], [-0.16, 0.86, -0.48], [-0.1, 0.45, 0.88]);
    const [opens, long, tugs] = [2.76, 3.86, [0.62, 1.04]];
    return {
      left: caught(opens, long, tugs),
      right: [
        { time: 0.02, pose: null },
        { time: 0.34, pose: onWrist(0), on: 'mouth', hit: true },
        { time: 0.42, pose: onWrist(0), on: 'mouth' },
        { time: 0.62, pose: onWrist(0.015), on: 'mouth' },
        { time: 0.82, pose: onWrist(0), on: 'mouth' },
        { time: 1.04, pose: onWrist(0.015), on: 'mouth' },
        { time: 1.12, pose: onWrist(0), on: 'mouth' },
        { time: 1.42, pose: belt, rest: true },
        { time: 1.72, pose: raised, on: 'lid' },
        ...battered(scanner, NOSE),
        ...over(opens, long, lowered),
      ],
      blows: all(scanner, [0.7, 0.85, 1], 'tool'),
      draws: 1.42,
      ...{ tugs, opens, long },
    };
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
      more += 0.05 * hard * hump(time, hit, hit + 0.045, hit + 0.26);
    return shut + (more + (pry?.(time) ?? 0)) / size;
  }

  /** How it throws them about. */
  heave(): Heave {
    const { time, swayed } = this;
    const { blows, opens, tugs } = this.ordeal;
    swayed.back = -0.03 * hump(time, 0, 0.06, 0.32);
    swayed.pitch = -0.035 * hump(time, 0, 0.05, 0.36);
    swayed.yaw = 0.02 * hump(time, 0, 0.05, 0.3);
    swayed.roll = 0.035 * hump(time, 0.01, 0.09, 0.4);
    for (const [i, tug] of tugs.entries()) {
      const pull = hump(time, tug - 0.2, tug, tug + 0.22);
      const way = i % 2 ? -1 : 1;
      // Everything they have is in it, and it shakes.
      const strain = pull * Math.sin(time * 71) * 0.0025;
      swayed.back += 0.07 * pull + strain;
      swayed.pitch += 0.04 * pull + strain;
      swayed.roll += 0.04 * way * pull;
      swayed.yaw += 0.025 * way * pull;
    }
    for (const [i, { time: hit, hard }] of blows.entries()) {
      const kick = hard * hump(time, hit - 0.012, hit + 0.04, hit + 0.24);
      const lift = hard * hump(time, hit - 0.24, hit - 0.09, hit);
      swayed.back += 0.02 * lift - 0.02 * kick;
      swayed.pitch += 0.014 * lift - 0.022 * kick;
      swayed.yaw += (i % 2 ? 0.006 : -0.006) * kick;
      swayed.roll += 0.014 * lift - 0.012 * kick;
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
