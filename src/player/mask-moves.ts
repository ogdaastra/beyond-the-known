import { Quaternion, Euler, Vector3 } from 'three';
import type { Vec3 } from '../contracts';
import { PORT } from './mask-model';
import { blank, curls, FIST, pose, TURN, type Curl, type Key, type Pose, type Track } from './pose';

const { flat, rest, loose, grasp } = curls;

/** Where a thing is, and how it is turned. It is a `Pose` of which only that much is read. */
function placed(at: Vec3, [x, y, z]: Vec3 = [0, 0, 0]): Pose {
  const one = blank();
  one.set(at);
  new Quaternion().setFromEuler(new Euler(x, y, z)).toArray(one, TURN);
  return one;
}
const home = placed([0, 0, 0]);

/**
 * One job with the mask. Where the hands are is written in the space of the mask, for the left as
 * always, so that they stay on it wherever it goes. The mask is where it is worn at `home`.
 */
export interface MaskJob {
  readonly left: Track;
  readonly right: Track;
  readonly mask: Track;
  readonly hose: Track;
  /** From when to when each hand has hold of it, left hand first. */
  readonly holds: readonly [readonly [number, number], readonly [number, number]];
  readonly long: number;
}

const { at: port, out } = PORT;
/**
 * A fist round the ring of the hose, with the thumb towards the mask. The right hand, so mirrored.
 * `off` is how far the hose has been taken from its socket, and `twist` how far it is turned.
 */
function onRing(off: Vec3, twist: number, curl: Curl, thumb: number, aside = 0): Pose {
  const away = new Vector3(-out.x, out.y, out.z);
  const fingers = new Vector3(0.5, 0.72, -0.5);
  fingers.addScaledVector(away, -fingers.dot(away)).normalize();
  fingers.applyQuaternion(new Quaternion().setFromAxisAngle(away, twist));
  const palm = away.clone().cross(fingers);
  const middle = new Vector3(-port[0] - off[0], port[1] + off[1], port[2] + off[2])
    .addScaledVector(away, 0.034)
    .addScaledVector(palm, -FIST[0] - aside)
    .addScaledVector(away, FIST[1])
    .addScaledVector(fingers, FIST[2]);
  return pose(middle.toArray(), fingers.toArray(), palm.toArray(), curl, { thumb, elbow: 0.7 });
}

/** On the side of the frame: fingers round the front of it, and the thumb behind. */
const side = (more: number, curl: Curl, thumb: number): Pose =>
  pose(
    [-0.157 - more, -0.052 - 0.4 * more, -0.1 - 0.4 * more],
    [0.42, 0.86, -0.22],
    [0.86, -0.36, 0.36],
    curl,
    {
      thumb,
      elbow: 0.7,
    },
  );
const hold: Curl = [-0.04, 0.28, 0.38, 0.5];
const held = side(0, hold, 0.9);
const open = side(0.035, flat, 0);

const nothing = (time: number): Key => ({ time, pose: null });
const at = (time: number, one: Pose, more: Partial<Key> = {}): Key => ({
  time,
  pose: one,
  ...more,
});

/** Between two of these a hand does not move on the frame at all. */
const fast = { rest: true } as const;

/** At the hip, out of view. */
const stowed = placed([-0.3, -0.52, -0.06], [-0.9, 0.5, 0.5]);

/** Moments of taking it off, in seconds. */
export const DOFF = { click: 0.6, hiss: 0.63, clips: 1.64, breaks: 1.84, away: 3.32 } as const;
/** Where the hose is held for a moment once it is off, and where it is let go. */
const free: Vec3 = [-0.004, -0.022, -0.14];
const low: Vec3 = [0.05, -0.27, -0.09];

/**
 * Undo the hose with a quarter turn, let it fall, take the frame in both hands, pull until the skirt
 * lets go of the face, and put it away at the hip.
 */
export const doff: MaskJob = {
  long: 3.75,
  holds: [
    [1.62, 3.35],
    [1.62, 2.42],
  ],
  right: {
    keys: [
      nothing(0),
      at(0.3, onRing([0, 0, 0], -0.5, loose, 0.1, 0.03)),
      at(0.44, onRing([0, 0, 0], -0.4, grasp, 0.75), { rest: true }),
      at(0.6, onRing([0, 0, 0], 0.45, grasp, 0.8), { hit: true }),
      at(0.86, onRing(free, 0.4, grasp, 0.8)),
      at(1.16, onRing(low, 0.2, grasp, 0.75)),
      at(1.28, onRing([0.05, -0.25, -0.09], 0.2, loose, 0.2)),
      at(1.52, open),
      at(1.64, held, fast),
      at(2.36, held, fast),
      at(2.54, side(0.05, loose, 0.1)),
      nothing(3.05),
    ],
  },
  left: {
    keys: [nothing(1.05), at(1.48, open), at(1.62, held, fast), at(3.32, held, fast), nothing(3.7)],
  },
  mask: {
    keys: [
      at(0, home),
      at(0.44, home),
      // It gives a little under the hand that turns the ring.
      at(0.58, placed([0.0008, -0.001, 0], [0, 0, -0.012])),
      at(0.72, placed([-0.0006, 0.0006, 0], [0, 0, 0.006])),
      at(0.86, home, { rest: true }),
      at(1.66, home, { rest: true }),
      // The skirt holds on for a moment.
      at(DOFF.breaks, placed([0, -0.0015, -0.006], [-0.02, 0, 0])),
      at(2.17, placed([0, -0.014, -0.105], [-0.16, 0, 0.02])),
      at(2.54, placed([-0.018, -0.082, -0.225], [-0.62, 0.05, 0.1])),
      at(2.94, placed([-0.14, -0.215, -0.23], [-0.85, 0.25, 0.32])),
      at(DOFF.away, stowed, { rest: true }),
    ],
  },
  hose: {
    keys: [
      at(0, home),
      at(0.44, home, { rest: true }),
      at(0.6, home, { rest: true }),
      at(0.86, placed(free, [0, 0, 0])),
      at(1.16, placed(low, [0.1, 0, -0.2])),
      at(1.34, placed([0.09, -0.6, 0.02], [0.4, 0, -0.5])),
    ],
  },
};

/** Moments of putting it on. */
export const DON = { near: 0.36, seals: 0.72 } as const;

/** Up from the hip in one hand, over the eyes with both, and pressed home. */
export const don: MaskJob = {
  long: 1.2,
  holds: [
    [0.1, 0.84],
    [0.5, 0.84],
  ],
  left: {
    keys: [nothing(0), at(0.12, held, fast), at(0.84, held, fast), nothing(1.2)],
  },
  right: {
    keys: [nothing(0), at(0.34, open), at(0.48, held, fast), at(0.84, held, fast), nothing(1.2)],
  },
  mask: {
    keys: [
      at(0, stowed),
      at(0.1, stowed),
      at(DON.near, placed([-0.03, -0.1, -0.2], [-0.5, 0.05, 0.12])),
      at(0.58, placed([0, -0.01, -0.06], [-0.08, 0, 0])),
      at(DON.seals, placed([0, 0.0005, 0.003]), { hit: true }),
      at(0.88, home, { rest: true }),
    ],
  },
  hose: { keys: [at(0, home), at(1, home)] },
};

/** Across the glass with the flat of the glove, and back again lower down for what it left. */
export const wiping: Track = {
  keys: [
    nothing(0),
    at(
      0.24,
      pose([0.13, 0.03, -0.215], [0.72, 0.66, -0.06], [-0.05, 0.02, 1], flat, {
        thumb: 0,
        elbow: 1,
      }),
    ),
    at(
      0.46,
      pose([-0.01, 0.052, -0.2], [0.55, 0.82, -0.04], [0, 0, 1], flat, { thumb: 0, elbow: 1.05 }),
    ),
    at(
      0.68,
      pose([-0.165, 0.01, -0.205], [0.3, 0.95, -0.04], [0.06, 0, 1], flat, {
        thumb: 0,
        elbow: 0.95,
      }),
    ),
    at(
      0.82,
      pose([-0.17, -0.05, -0.205], [0.42, 0.9, -0.04], [0.06, 0, 1], rest, {
        thumb: 0.1,
        elbow: 0.95,
      }),
    ),
    at(
      1.06,
      pose([-0.02, -0.055, -0.195], [0.7, 0.7, -0.04], [0, 0, 1], flat, { thumb: 0, elbow: 1.05 }),
    ),
    at(
      1.28,
      pose([0.12, -0.075, -0.215], [0.85, 0.5, -0.06], [-0.04, 0.02, 1], flat, {
        thumb: 0,
        elbow: 1,
      }),
    ),
    nothing(1.75),
  ],
};
/** When the glove is on the glass. */
export const WIPES = [0.2, 1.34] as const;
