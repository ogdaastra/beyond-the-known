import { AHEAD, curls, pose, type Curl, type Cycle, type Key, type Pose, type Track } from './pose';
import { PETTING, type Vec3 } from '../contracts';
import { wiping } from './mask-moves';

const { flat, rest, loose, grasp, fist, point } = curls;

/** From the middle of the palm to the tip of the index finger, and how far that is to the side. */
const FINGERTIP = 0.127;
const ASIDE = 0.029;

/** A pose about the thing in front of them: how far short of it the palm is. */
function near(
  short: Vec3,
  fingers: Vec3,
  palm: Vec3,
  curl: Curl,
  { thumb = 0.2, elbow = 0.3, reach = 1 } = {},
): Pose {
  const at: Vec3 = [AHEAD.x + short[0], AHEAD.y + short[1], AHEAD.z + short[2]];
  return pose(at, fingers, palm, curl, { thumb, elbow, reach });
}
/** The palm behind a finger that has `gap` metres to go. */
const behind = (gap: number, up = 0): Vec3 => [
  -ASIDE - 0.25 * (FINGERTIP + gap),
  -0.3 * (FINGERTIP + gap) + up,
  0.92 * (FINGERTIP + gap),
];
const pointing: Vec3 = [0.25, 0.3, -0.92];
const down: Vec3 = [0.3, -0.95, 0];

const from: Key = { time: 0, pose: null };
const back = (time: number): Key => ({ time, pose: null });

export interface Gesture {
  readonly left?: Track;
  readonly right?: Track;
  /** Something small carried in the left hand, and from when to when. */
  readonly holds?: readonly ['flask' | 'cell' | 'find', from: number, to: number];
}

/** Both hands do the same. */
const both = (keys: readonly Key[]): Gesture => ({ left: { keys }, right: { keys } });

/** The animal moves under the palm while it lies there, so here the hand only comes down and goes up. */
function petting(): Gesture {
  const { touch, every, lies, strokes, over } = PETTING;
  const along: Vec3 = [0.4, 0.02, -0.92];
  const down: Vec3 = [0.22, -0.95, -0.2];
  const on = (high: number, curl: Curl) =>
    near([-0.012, 0.034 + high, 0.03], along, down, curl, { thumb: 0.25, elbow: 0.42 });
  const up = near([-0.03, 0.1, 0.055], [0.36, 0.22, -0.91], [0.24, -0.93, 0.1], rest, {
    thumb: 0.15,
    elbow: 0.4,
  });
  const keys: Key[] = [
    from,
    {
      time: 0.36,
      pose: near([-0.05, 0.1, 0.1], [0.34, 0.4, -0.85], [0.3, -0.85, -0.3], flat, { elbow: 0.35 }),
    },
  ];
  for (let n = 0; n < strokes; n++) {
    const at = touch + n * every;
    keys.push({ time: at, pose: on(0.004, flat) });
    if (n < strokes - 1) {
      keys.push({ time: at + lies * 0.5, pose: on(-0.006, curls.paddle) });
      keys.push({ time: at + lies, pose: on(0.012, rest) });
      keys.push({ time: at + (lies + every) / 2, pose: up });
    } else
      for (let i = 1; i <= 6; i++)
        keys.push({ time: at + (i * lies) / 6, pose: on(-0.002, i % 2 ? loose : curls.paddle) });
  }
  keys.push(
    {
      time: over - 0.42,
      pose: near([-0.09, 0.05, 0.13], [0.3, 0.35, -0.88], [0.4, -0.9, 0], rest, { reach: 0.6 }),
    },
    back(over),
  );
  return { left: { keys } };
}

/** The left hand under the grip of a tool that is held open for it, so far short of the slot. */
const foot = (short: number, curl: Curl, thumb: number): Pose =>
  pose(
    [-0.022 - 0.63 * short, -0.222 - 0.73 * short, -0.475 + 0.1 * short],
    [0.75, 0.3, -0.6],
    [0.3, 0.9, 0.3],
    curl,
    { thumb, elbow: 0.7 },
  );

export const gestures = {
  /** A finger on a control. */
  press: {
    left: {
      keys: [
        from,
        { time: 0.15, pose: near(behind(0.055, -0.012), pointing, down, point, { thumb: 0.9 }) },
        { time: 0.23, pose: near(behind(0), pointing, down, point, { thumb: 0.9 }), hit: true },
        { time: 0.31, pose: near(behind(-0.007), pointing, down, point, { thumb: 0.9 }) },
        {
          time: 0.46,
          pose: near([-0.13, -0.11, 0.2], [0.2, 0.25, -0.95], down, loose, {
            thumb: 0.5,
            reach: 0.6,
          }),
        },
        back(0.78),
      ],
    },
  },
  /** An open palm laid on something, and left there for a moment. */
  touch: {
    left: {
      keys: [
        from,
        {
          time: 0.2,
          pose: near([-0.075, -0.075, 0.14], [0.16, 0.86, -0.48], [0.14, -0.4, -0.9], loose, {
            reach: 0.9,
          }),
        },
        {
          time: 0.36,
          pose: near([-0.03, -0.035, 0.03], [0.14, 0.97, -0.18], [0.06, -0.1, -1], rest, {
            thumb: 0.1,
          }),
        },
        {
          time: 0.52,
          pose: near([-0.026, -0.03, 0.052], [0.12, 0.99, 0.03], [0.05, 0.03, -1], flat, {
            thumb: 0,
          }),
        },
        {
          time: 0.98,
          pose: near([-0.02, -0.024, 0.051], [0.14, 0.99, 0.04], [0.05, 0.04, -1], flat, {
            thumb: 0,
          }),
        },
        {
          time: 1.16,
          pose: near([-0.08, -0.09, 0.15], [0.16, 0.7, -0.7], [0.16, -0.7, -0.7], rest, {
            reach: 0.6,
          }),
        },
        back(1.5),
      ],
    },
  },
  /** An arm thrown up before the face, and slow to come down again. It stays out of the middle. */
  flinch: {
    left: {
      keys: [
        from,
        {
          time: 0.16,
          pose: pose([-0.2, -0.1, -0.37], [0.42, 0.88, 0.1], [0.2, 0, -1], rest, {
            thumb: 0.1,
            elbow: 0.75,
          }),
          hit: true,
        },
        {
          time: 0.5,
          pose: pose([-0.19, -0.12, -0.36], [0.4, 0.9, 0.05], [0.2, 0, -1], flat, {
            thumb: 0.1,
            elbow: 0.7,
          }),
        },
        {
          time: 0.8,
          pose: pose([-0.21, -0.18, -0.37], [0.3, 0.75, -0.45], [0.35, -0.4, -0.85], loose, {
            thumb: 0.3,
            elbow: 0.5,
          }),
        },
        back(1.25),
      ],
    },
  },
  /** Laid on the head of an animal, and drawn along its back. The last stroke is a scratch. */
  pet: petting(),
  /** Take hold of something that is held fast, pull at it twice, and let it be. */
  tug: {
    left: {
      keys: [
        from,
        {
          time: 0.14,
          pose: near([-0.06, -0.035, 0.12], [0.28, 0.1, -0.95], [0.6, -0.78, -0.1], flat, {
            thumb: 0,
          }),
        },
        {
          time: 0.22,
          pose: near([-0.03, -0.016, 0.055], [0.26, 0.05, -0.96], [0.68, -0.72, -0.1], grasp, {
            thumb: 0.8,
          }),
        },
        {
          time: 0.32,
          pose: near([-0.045, -0.045, 0.125], [0.24, 0.12, -0.96], [0.68, -0.72, -0.1], grasp, {
            thumb: 0.9,
            elbow: 0.5,
          }),
          hit: true,
        },
        {
          time: 0.4,
          pose: near([-0.03, -0.018, 0.058], [0.26, 0.05, -0.96], [0.68, -0.72, -0.1], grasp, {
            thumb: 0.8,
          }),
        },
        {
          time: 0.5,
          pose: near([-0.045, -0.042, 0.115], [0.24, 0.12, -0.96], [0.68, -0.72, -0.1], grasp, {
            thumb: 0.9,
            elbow: 0.5,
          }),
          hit: true,
        },
        {
          time: 0.68,
          pose: near([-0.09, -0.09, 0.19], [0.24, 0.16, -0.95], [0.5, -0.85, 0], loose, {
            reach: 0.6,
          }),
        },
        back(1),
      ],
    },
  },
  /** A fingertip run along a line of marks. */
  trace: {
    left: {
      keys: [
        from,
        {
          time: 0.22,
          pose: near([-0.17, -0.045, 0.15], pointing, down, point, { thumb: 0.8 }),
        },
        { time: 0.34, pose: near([-0.15, -0.032, 0.118], pointing, down, point, { thumb: 0.8 }) },
        {
          time: 0.66,
          pose: near([-0.055, -0.044, 0.117], [0.2, 0.3, -0.93], down, point, { thumb: 0.8 }),
        },
        {
          time: 0.96,
          pose: near([0.035, -0.036, 0.118], [0.12, 0.3, -0.95], [0.38, -0.92, 0], point, {
            thumb: 0.8,
          }),
        },
        {
          time: 1.12,
          pose: near([-0.02, -0.1, 0.2], [0.2, 0.25, -0.95], down, loose, { reach: 0.6 }),
        },
        back(1.46),
      ],
    },
  },
  /** Take what has come loose, have a look at it, and put it into the pack at the hip. */
  stow: {
    holds: ['find', 0.3, 0.92],
    left: {
      keys: [
        from,
        {
          time: 0.13,
          pose: near([-0.06, -0.03, 0.11], [0.28, 0.05, -0.96], [0.68, -0.72, -0.1], flat, {
            thumb: 0,
          }),
        },
        {
          time: 0.24,
          pose: near([-0.03, -0.016, 0.055], [0.26, 0, -0.96], [0.74, -0.66, -0.1], grasp, {
            thumb: 0.8,
          }),
        },
        {
          time: 0.48,
          pose: pose([-0.12, -0.17, -0.42], [0.5, 0.3, -0.81], [0.5, 0.35, 0.8], grasp, {
            thumb: 0.8,
            elbow: 0.35,
          }),
        },
        {
          time: 0.58,
          pose: pose([-0.13, -0.18, -0.41], [0.48, 0.24, -0.84], [0.52, 0.3, 0.8], grasp, {
            thumb: 0.8,
            elbow: 0.38,
          }),
        },
        {
          time: 0.82,
          pose: pose([-0.27, -0.44, -0.24], [0.1, -0.75, -0.65], [0.85, -0.3, 0.2], grasp, {
            thumb: 0.8,
            elbow: 0.7,
          }),
        },
        {
          time: 0.93,
          pose: pose([-0.29, -0.47, -0.2], [0.05, -0.85, -0.52], [0.9, -0.2, 0.2], loose, {
            elbow: 0.75,
          }),
        },
        back(1.28),
      ],
    },
  },
  /** A supply from the hip to the port at the chin of the mask, and tipped up. */
  supply: {
    holds: ['flask', 0.2, 1.72],
    left: {
      keys: [
        from,
        {
          time: 0.2,
          pose: pose([-0.27, -0.43, -0.24], [0.15, -0.7, -0.7], [0.85, -0.3, 0.2], grasp, {
            thumb: 0.8,
            elbow: 0.6,
          }),
        },
        {
          time: 0.5,
          pose: pose([-0.13, -0.19, -0.36], [0.72, 0.2, -0.66], [0.55, 0, 0.84], grasp, {
            thumb: 0.9,
            elbow: 0.5,
          }),
        },
        {
          time: 0.72,
          pose: pose([-0.075, -0.145, -0.235], [0.86, 0.36, -0.36], [0.35, 0.1, 0.93], grasp, {
            thumb: 0.9,
            elbow: 0.8,
          }),
        },
        {
          time: 1.02,
          pose: pose([-0.07, -0.115, -0.225], [0.8, 0.56, -0.22], [0.2, 0.12, 0.97], grasp, {
            thumb: 0.9,
            elbow: 1.05,
          }),
        },
        {
          time: 1.28,
          pose: pose([-0.075, -0.12, -0.23], [0.82, 0.5, -0.27], [0.24, 0.12, 0.96], grasp, {
            thumb: 0.9,
            elbow: 0.95,
          }),
        },
        {
          time: 1.5,
          pose: pose([-0.17, -0.25, -0.33], [0.5, -0.1, -0.86], [0.7, -0.2, 0.68], grasp, {
            thumb: 0.8,
            elbow: 0.6,
          }),
        },
        {
          time: 1.72,
          pose: pose([-0.28, -0.45, -0.22], [0.05, -0.8, -0.6], [0.9, -0.2, 0.2], grasp, {
            thumb: 0.7,
            elbow: 0.7,
          }),
        },
        back(2.1),
      ],
    },
  },
  /** A power cell pushed home, and patted. */
  slot: {
    holds: ['cell', 0.18, 0.74],
    left: {
      keys: [
        from,
        {
          time: 0.18,
          pose: pose([-0.27, -0.42, -0.25], [0.15, -0.7, -0.7], [0.85, -0.3, 0.2], grasp, {
            thumb: 0.8,
            elbow: 0.6,
          }),
        },
        {
          time: 0.46,
          pose: pose([-0.03, -0.15, -0.4], [0.72, 0.05, -0.69], [0.68, -0.25, 0.68], grasp, {
            thumb: 0.9,
            elbow: 0.7,
          }),
        },
        {
          time: 0.6,
          pose: pose([0.055, -0.2, -0.47], [0.76, -0.12, -0.64], [0.6, -0.4, 0.68], grasp, {
            thumb: 0.9,
            elbow: 0.8,
          }),
          hit: true,
        },
        {
          time: 0.76,
          pose: pose([0.01, -0.17, -0.44], [0.72, 0.1, -0.69], [0.4, -0.8, 0.45], rest, {
            elbow: 0.7,
          }),
        },
        {
          time: 0.87,
          pose: pose([0.04, -0.195, -0.465], [0.74, 0, -0.67], [0.3, -0.9, 0.3], flat, {
            thumb: 0,
            elbow: 0.75,
          }),
          hit: true,
        },
        back(1.3),
      ],
    },
  },
  /**
   * The battery out of the back of a drive, down to the pack, and the next one into its place. The
   * drive is held close by the other hand. `skimmer.ts` knows the same moments.
   */
  swap: {
    holds: ['cell', 0.55, 1.5],
    left: {
      keys: [
        from,
        {
          time: 0.32,
          pose: pose([-0.06, -0.06, -0.41], [0.8, -0.1, -0.6], [0.25, -0.95, 0.15], loose, {
            thumb: 0.3,
            elbow: 0.75,
          }),
        },
        {
          time: 0.5,
          pose: pose([-0.045, -0.1, -0.44], [0.82, -0.2, -0.54], [0.25, -0.95, 0.15], grasp, {
            thumb: 0.85,
            elbow: 0.75,
          }),
          hit: true,
        },
        {
          time: 0.76,
          pose: pose([-0.09, -0.05, -0.38], [0.8, 0.05, -0.6], [0.4, -0.75, 0.5], grasp, {
            thumb: 0.9,
            elbow: 0.7,
          }),
        },
        {
          time: 1.02,
          pose: pose([-0.28, -0.45, -0.22], [0.1, -0.75, -0.65], [0.85, -0.3, 0.2], grasp, {
            thumb: 0.8,
            elbow: 0.6,
          }),
        },
        {
          time: 1.32,
          pose: pose([-0.07, -0.045, -0.4], [0.8, 0, -0.6], [0.3, -0.9, 0.3], grasp, {
            thumb: 0.9,
            elbow: 0.75,
          }),
        },
        {
          time: 1.5,
          pose: pose([-0.045, -0.1, -0.44], [0.82, -0.2, -0.54], [0.25, -0.95, 0.15], grasp, {
            thumb: 0.85,
            elbow: 0.75,
          }),
          hit: true,
        },
        {
          time: 1.64,
          pose: pose([-0.055, -0.065, -0.425], [0.8, 0, -0.6], [0.2, -0.95, 0.2], flat, {
            thumb: 0.1,
            elbow: 0.7,
          }),
        },
        {
          time: 1.75,
          pose: pose([-0.045, -0.092, -0.44], [0.82, -0.12, -0.56], [0.2, -0.97, 0.15], flat, {
            thumb: 0.1,
            elbow: 0.72,
          }),
          hit: true,
        },
        back(2.1),
      ],
    },
  },
  /**
   * The battery out of the foot of a grip, and the next one in. The other hand holds the tool as
   * in `armed.open`. `tool-cell.ts` knows the same moments.
   */
  reload: {
    holds: ['cell', 0.55, 1.5],
    left: {
      keys: [
        from,
        { time: 0.34, pose: foot(0.07, loose, 0.3) },
        { time: 0.5, pose: foot(0, grasp, 0.85), hit: true },
        { time: 0.76, pose: foot(0.09, grasp, 0.9) },
        {
          time: 1.02,
          pose: pose([-0.28, -0.45, -0.22], [0.1, -0.75, -0.65], [0.85, -0.3, 0.2], grasp, {
            thumb: 0.8,
            elbow: 0.6,
          }),
        },
        { time: 1.32, pose: foot(0.08, grasp, 0.9) },
        { time: 1.5, pose: foot(0, grasp, 0.85), hit: true },
        { time: 1.64, pose: foot(0.035, flat, 0.1) },
        { time: 1.75, pose: foot(0.008, flat, 0.1), hit: true },
        back(2.1),
      ],
    },
  },
  /** A battery from the hip into a bay of the charger in front of them. */
  load: {
    holds: ['cell', 0, 0.56],
    left: {
      keys: [
        from,
        {
          time: 0.12,
          pose: pose([-0.27, -0.42, -0.25], [0.15, -0.7, -0.7], [0.85, -0.3, 0.2], grasp, {
            thumb: 0.8,
            elbow: 0.6,
          }),
        },
        {
          time: 0.4,
          pose: near([-0.05, 0.02, 0.1], [0.28, 0.25, -0.93], [0.9, -0.3, 0.2], grasp, {
            thumb: 0.85,
          }),
        },
        {
          time: 0.55,
          pose: near([-0.035, -0.012, 0.05], [0.26, 0.15, -0.95], [0.9, -0.3, 0.2], grasp, {
            thumb: 0.85,
          }),
          hit: true,
        },
        {
          time: 0.7,
          pose: near([-0.07, -0.02, 0.12], [0.26, 0.2, -0.94], [0.8, -0.5, 0.1], loose, {
            thumb: 0.3,
          }),
        },
        back(1.1),
      ],
    },
  },
  /** One out of a bay, and into the pack at the hip. */
  unload: {
    holds: ['cell', 0.26, 0.92],
    left: {
      keys: [
        from,
        {
          time: 0.15,
          pose: near([-0.06, -0.01, 0.11], [0.26, 0.2, -0.94], [0.85, -0.4, 0.1], loose, {
            thumb: 0.3,
          }),
        },
        {
          time: 0.27,
          pose: near([-0.035, -0.012, 0.05], [0.26, 0.15, -0.95], [0.9, -0.3, 0.2], grasp, {
            thumb: 0.85,
          }),
          hit: true,
        },
        {
          time: 0.5,
          pose: pose([-0.12, -0.17, -0.42], [0.45, 0.3, -0.84], [0.85, -0.3, 0.4], grasp, {
            thumb: 0.85,
            elbow: 0.4,
          }),
        },
        {
          time: 0.8,
          pose: pose([-0.27, -0.44, -0.24], [0.1, -0.75, -0.65], [0.85, -0.3, 0.2], grasp, {
            thumb: 0.8,
            elbow: 0.7,
          }),
        },
        back(1.2),
      ],
    },
  },
  /** Two fingers to the switch at the temple. */
  temple: {
    left: {
      keys: [
        from,
        {
          time: 0.17,
          pose: pose([-0.29, -0.09, -0.33], [0, 0.86, 0.1], [0.95, 0.05, 0.25], point, {
            thumb: 0.7,
            elbow: 1.1,
          }),
        },
        {
          time: 0.26,
          pose: pose([-0.262, -0.055, -0.25], [0.12, 0.9, 0.3], [0.95, 0, 0.2], point, {
            thumb: 0.7,
            elbow: 1.2,
          }),
          hit: true,
        },
        {
          time: 0.34,
          pose: pose([-0.268, -0.06, -0.255], [0.1, 0.9, 0.28], [0.95, 0, 0.2], point, {
            thumb: 0.7,
            elbow: 1.2,
          }),
        },
        back(0.72),
      ],
    },
  },
  /** The palm of a glove across the glass of the mask, and once more for what it left. */
  wipe: { left: wiping },
  /** Both hands on the rim of a canopy, and in. */
  board: both([
    from,
    {
      time: 0.2,
      pose: pose([-0.19, -0.1, -0.55], [0.1, 0.3, -0.95], [0.1, -0.95, -0.2], flat, {
        thumb: 0,
        elbow: 0.4,
      }),
    },
    {
      time: 0.32,
      pose: pose([-0.18, -0.13, -0.57], [0.1, 0.1, -1], [0.1, -0.95, -0.1], grasp, {
        thumb: 0.8,
        elbow: 0.5,
      }),
    },
    {
      time: 0.7,
      pose: pose([-0.24, -0.36, -0.28], [0, -0.1, -1], [0.1, -0.98, 0], grasp, {
        thumb: 0.8,
        elbow: 0.9,
      }),
    },
    back(1),
  ]),
  /** Push off from the seat behind, and find a balance. */
  alight: both([
    {
      time: 0,
      pose: pose([-0.27, -0.36, -0.24], [-0.1, -0.1, -1], [0.1, -1, 0], grasp, {
        thumb: 0.8,
        elbow: 0.9,
      }),
    },
    {
      time: 0.32,
      pose: pose([-0.33, -0.17, -0.44], [-0.35, 0.3, -0.9], [0, -0.95, -0.2], flat, {
        thumb: 0,
        elbow: 0.8,
      }),
    },
    {
      time: 0.6,
      pose: pose([-0.31, -0.2, -0.44], [-0.2, 0.15, -0.96], [0.1, -0.98, 0], rest, { elbow: 0.7 }),
    },
    back(1),
  ]),
  /** Arms out in front as the sea closes over, then drawn wide to stop. */
  plunge: both([
    from,
    {
      time: 0.13,
      pose: pose([-0.1, 0.02, -0.56], [0.12, 0.5, -0.86], [0.2, -0.85, -0.45], flat, {
        thumb: 0,
        elbow: 0.5,
      }),
    },
    {
      time: 0.42,
      pose: pose([-0.24, 0, -0.54], [-0.3, 0.55, -0.78], [-0.4, -0.55, -0.7], flat, {
        thumb: 0,
        elbow: 0.8,
      }),
    },
    {
      time: 0.8,
      pose: pose([-0.36, -0.15, -0.45], [-0.5, 0.1, -0.86], [-0.15, -0.98, 0.1], rest, {
        elbow: 0.9,
      }),
    },
    back(1.3),
  ]),
  /** Work the stiffness out of a glove. */
  stretch: {
    left: {
      keys: [
        from,
        {
          time: 0.45,
          pose: pose([-0.13, -0.15, -0.4], [0.3, 0.75, -0.6], [0.55, 0.2, 0.8], flat, {
            thumb: 0,
            elbow: 0.35,
          }),
        },
        {
          time: 0.8,
          pose: pose([-0.125, -0.155, -0.395], [0.32, 0.74, -0.6], [0.55, 0.2, 0.8], fist, {
            thumb: 1,
            elbow: 0.35,
          }),
        },
        {
          time: 1.15,
          pose: pose([-0.13, -0.15, -0.4], [0.24, 0.8, -0.55], [0.1, 0.45, 0.9], flat, {
            thumb: 0,
            elbow: 0.45,
          }),
        },
        {
          time: 1.5,
          pose: pose([-0.135, -0.16, -0.4], [0.3, 0.72, -0.62], [0.6, 0.1, 0.8], fist, {
            thumb: 1,
            elbow: 0.35,
          }),
        },
        back(2.1),
      ],
    },
  },
  /** The first thing that anybody does with a hand in the morning. */
  rouse: {
    left: {
      keys: [
        from,
        {
          time: 0.5,
          pose: pose([-0.16, -0.17, -0.4], [0.28, 0.72, -0.6], [0.45, 0.1, 0.9], loose, {
            thumb: 0.4,
            elbow: 0.4,
          }),
        },
        {
          time: 0.85,
          pose: pose([-0.12, -0.11, -0.39], [0.2, 0.88, -0.4], [0.35, 0.2, 0.9], flat, {
            thumb: 0,
            spread: 0.1,
            elbow: 0.45,
          }),
        },
        {
          time: 1.15,
          pose: pose([-0.115, -0.115, -0.38], [0.24, 0.86, -0.42], [0.4, 0.2, 0.88], grasp, {
            thumb: 0.8,
            elbow: 0.45,
          }),
        },
        {
          time: 1.42,
          pose: pose([-0.11, -0.1, -0.37], [0.22, 0.88, -0.38], [0.36, 0.2, 0.9], rest, {
            thumb: 0.2,
            elbow: 0.45,
          }),
        },
        // The back of a finger against the eye, twice.
        {
          time: 1.8,
          pose: pose([-0.085, -0.035, -0.17], [0.5, 0.82, 0.1], [0.1, 0.1, 1], loose, {
            thumb: 0.7,
            elbow: 0.8,
          }),
          hit: true,
        },
        {
          time: 1.98,
          pose: pose([-0.06, -0.028, -0.165], [0.55, 0.8, 0.12], [0.1, 0.1, 1], loose, {
            thumb: 0.7,
            elbow: 0.8,
          }),
        },
        {
          time: 2.14,
          pose: pose([-0.088, -0.038, -0.168], [0.5, 0.82, 0.1], [0.1, 0.1, 1], loose, {
            thumb: 0.7,
            elbow: 0.8,
          }),
        },
        back(2.75),
      ],
    },
  },
} as const satisfies Readonly<Record<string, Gesture>>;
export type GestureName = keyof typeof gestures;

/** Seconds from the start of a gesture to the end of it. */
export function spanOf({ left, right }: Gesture): number {
  return Math.max(left?.keys.at(-1)?.time ?? 0, right?.keys.at(-1)?.time ?? 0);
}

/** A free hand that has nothing to do. */
export const idle = pose([-0.3, -0.264, -0.5], [0.3, 0.14, -0.94], [0.5, -0.86, 0.05], rest, {
  thumb: 0.25,
  elbow: 0.25,
});
/** Close to the body, to keep out of the way. */
export const tucked = pose([-0.215, -0.265, -0.4], [0.42, 0.22, -0.88], [0.55, -0.83, 0], loose, {
  thumb: 0.4,
  elbow: 0.4,
});
/** Out for balance in the air. */
export const flying = pose([-0.335, -0.17, -0.43], [-0.35, 0.22, -0.91], [0.05, -1, 0], flat, {
  thumb: 0,
  spread: 0.09,
  elbow: 0.85,
});
/** Down beside the seat of a vehicle, out of view. */
export const seated = pose([-0.34, -0.5, -0.28], [0, 0, -1], [0.3, -0.95, 0], rest, { elbow: 0.4 });

/** Arms swing from the shoulder. One turn is two steps, and the hand is furthest ahead at 0. */
export const walking: Cycle = [
  [0, pose([-0.225, -0.235, -0.475], [0.32, 0.26, -0.91], [0.62, -0.78, 0], rest, { elbow: 0.2 })],
  [0.25, pose([-0.255, -0.275, -0.44], [0.3, 0.1, -0.95], [0.6, -0.8, 0], rest, { elbow: 0.25 })],
  [
    0.5,
    pose([-0.295, -0.315, -0.37], [0.24, -0.06, -0.97], [0.6, -0.8, 0], loose, { elbow: 0.35 }),
  ],
  [0.75, pose([-0.265, -0.285, -0.425], [0.3, 0.06, -0.95], [0.6, -0.8, 0], loose, { elbow: 0.3 })],
];
const pump = { thumb: 0.8 };
export const running: Cycle = [
  [
    0,
    pose([-0.145, -0.165, -0.415], [0.42, 0.62, -0.66], [0.86, -0.2, 0.36], grasp, {
      ...pump,
      elbow: 0.1,
    }),
  ],
  [
    0.25,
    pose([-0.215, -0.245, -0.4], [0.32, 0.36, -0.88], [0.92, -0.2, 0.2], grasp, {
      ...pump,
      elbow: 0.25,
    }),
  ],
  [
    0.5,
    pose([-0.3, -0.36, -0.265], [0.16, 0.02, -0.99], [0.96, -0.2, 0.1], grasp, {
      ...pump,
      elbow: 0.45,
    }),
  ],
  [
    0.75,
    pose([-0.235, -0.27, -0.355], [0.3, 0.26, -0.92], [0.92, -0.2, 0.2], grasp, {
      ...pump,
      elbow: 0.3,
    }),
  ],
];

/** The wrist unit turned to the face, to be read. */
export const reading = pose(
  [0.079, -0.0307, -0.1914],
  [0.98, 0.11, -0.1],
  [0.05, -0.3, -0.95],
  loose,
  { thumb: 0.4, elbow: 0.9, straight: 1 },
);
const light: Curl = [0.12, 0.15, 0.19, 0.24];
/** The arm laid across the view, its glass leant back from the eye, under the picture over it. */
export const projecting = pose([0.1, -0.143, -0.315], [1, 0.03, -0.035], [0, -0.3, -0.95], light, {
  thumb: 0.1,
  elbow: 0.9,
  straight: 1,
});
/** The other hand while they read, written for the left: up beside the picture, with nothing to do. */
export const beside = pose(
  [-0.455, -0.255, -0.45],
  [0.12, 0.72, -0.62],
  [0.72, -0.12, -0.5],
  rest,
  {
    thumb: 0.25,
    elbow: 0.25,
  },
);

const holding: Curl = [0.62, 0.72, 0.74, 0.76];
/** With a finger on the trigger. */
const trigger: Curl = [0.46, 0.72, 0.74, 0.76];
const firm = { thumb: 0.55 };
/** What the right hand does with a tool in it, written for the left like everything else. */
export const armed = {
  /** Low, and clear of the view. */
  rest: pose([-0.375, -0.372, -0.605], [0.32, 0.04, -0.84], [0.94, -0.08, 0.34], holding, {
    ...firm,
    elbow: 0.35,
  }),
  /** Tipped up at something that can be read. */
  ready: pose([-0.325, -0.295, -0.56], [0.28, 0.2, -0.9], [1, -0.12, 0.28], trigger, {
    ...firm,
    elbow: 0.3,
  }),
  up: pose([-0.18, -0.2, -0.5], [0.22, 0.28, -0.93], [1, -0.12, 0.2], trigger, {
    ...firm,
    elbow: 0.25,
  }),
  tucked: pose([-0.34, -0.37, -0.54], [0.36, 0, -0.86], [0.96, -0.1, 0.34], holding, {
    ...firm,
    elbow: 0.45,
  }),
  running: pose([-0.32, -0.37, -0.53], [0.5, 0.16, -0.74], [0.82, -0.2, 0.5], holding, {
    ...firm,
    elbow: 0.5,
  }),
  /** At the hip, where it is taken from and goes back to. */
  hip: pose([-0.34, -0.56, -0.2], [0.05, -0.8, -0.6], [1, 0, 0.05], grasp, {
    thumb: 0.5,
    elbow: 0.7,
  }),
  /** Rolled over, with the foot of its grip towards the other hand. */
  open: pose([-0.1, -0.11, -0.45], [0.12, 0.42, -0.9], [0.8, 0.58, 0.3], holding, {
    ...firm,
    elbow: 0.5,
  }),
  /** Held against the work with both hands. */
  steady: pose([-0.13, -0.19, -0.46], [0.16, 0.12, -0.98], [1, -0.1, 0.16], trigger, {
    ...firm,
    elbow: 0.45,
  }),
} as const;
/**
 * The other hand, under the front of the tool. Seen from the tool, so that it goes wherever the tool
 * goes: up in the middle of the palm, and the fingers round the far side.
 */
export const support = pose([0, 0, 0], [0.8, 0.12, -0.58], [0.1, 0.97, 0.1], grasp, {
  thumb: 0.5,
  elbow: 0.4,
});

/** Swinging a pick. It lands at 0, and jumps back off the rock. */
export const swinging: Cycle = [
  [
    0,
    pose([-0.1, -0.19, -0.5], [0.12, -0.42, -0.9], [1, 0, 0.12], grasp, {
      thumb: 0.8,
      elbow: 0.4,
      reach: 0.7,
    }),
    'hit',
  ],
  [
    0.09,
    pose([-0.105, -0.165, -0.48], [0.12, -0.2, -0.98], [1, 0, 0.12], grasp, {
      thumb: 0.8,
      elbow: 0.4,
      reach: 0.6,
    }),
  ],
  [
    0.42,
    pose([-0.17, -0.03, -0.37], [0.05, 0.72, -0.7], [1, -0.08, 0.02], grasp, {
      thumb: 0.8,
      elbow: 0.8,
      reach: 0.2,
    }),
  ],
  [
    0.66,
    pose([-0.2, 0.055, -0.3], [0, 0.97, -0.24], [1, 0, 0], grasp, {
      thumb: 0.8,
      elbow: 1,
      reach: 0.1,
    }),
  ],
  [
    0.82,
    pose([-0.18, 0.05, -0.34], [0.03, 0.9, -0.44], [1, 0, 0], grasp, {
      thumb: 0.8,
      elbow: 0.95,
      reach: 0.2,
    }),
  ],
];
/** Pulling something loose with a bare hand: take hold, lean back, and it gives. */
export const pulling: Cycle = [
  [0, near([-0.07, -0.05, 0.1], [0.28, 0.1, -0.95], [0.5, -0.86, -0.05], rest, { thumb: 0.1 })],
  [0.16, near([-0.035, -0.02, 0.06], [0.24, 0, -0.97], [0.6, -0.8, -0.05], rest, { thumb: 0.1 })],
  [
    0.3,
    near([-0.035, -0.024, 0.062], [0.24, 0.02, -0.97], [0.6, -0.8, -0.05], grasp, { thumb: 0.85 }),
  ],
  [
    0.62,
    near([-0.05, -0.05, 0.1], [0.26, 0.2, -0.94], [0.68, -0.72, 0.1], fist, {
      thumb: 0.9,
      elbow: 0.5,
    }),
  ],
  [
    0.8,
    near([-0.1, -0.1, 0.21], [0.36, 0.3, -0.88], [0.7, -0.66, 0.25], fist, {
      thumb: 0.9,
      elbow: 0.6,
      reach: 0.7,
    }),
  ],
];
