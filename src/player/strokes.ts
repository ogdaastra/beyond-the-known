import { blank, curls, Mixed, pose, readCycle, type Cycle, type Pose } from './pose';
import { hump } from './springs';

const { flat, paddle, loose, rest } = curls;

/**
 * One turn of a stroke: stretched out to glide, sweep out, catch the water, pull it in under the
 * chest, and shoot forward again while the legs kick.
 */
const ahead: Cycle = [
  [0, pose([-0.062, -0.075, -0.575], [0.05, 0.42, -1], [0.12, -1, 0], flat, { elbow: 0.2 })],
  [0.2, pose([-0.078, -0.065, -0.585], [0.02, 0.44, -1], [-0.16, -1, 0], flat, { elbow: 0.3 })],
  [
    0.36,
    pose([-0.24, -0.055, -0.53], [-0.34, 0.38, -0.88], [-0.62, -0.74, 0.12], paddle, {
      elbow: 0.6,
    }),
  ],
  [
    0.48,
    pose([-0.335, -0.115, -0.475], [-0.26, 0.08, -0.97], [-0.1, -0.7, 0.7], paddle, {
      elbow: 0.95,
    }),
  ],
  [
    0.59,
    pose([-0.225, -0.195, -0.385], [0.3, 0.04, -0.94], [0.62, -0.45, 0.62], paddle, { elbow: 0.8 }),
  ],
  [
    0.69,
    pose([-0.085, -0.185, -0.36], [0.3, 0.4, -0.86], [0.84, -0.52, 0.1], rest, {
      elbow: 0.2,
      thumb: 0.35,
    }),
  ],
  [
    0.83,
    pose([-0.058, -0.125, -0.5], [0.12, 0.36, -0.93], [0.5, -0.86, 0], paddle, { elbow: 0.1 }),
  ],
];
/** Reach up, and press the water down past the hips. */
const upward: Cycle = [
  [0, pose([-0.15, 0.085, -0.48], [0.1, 0.9, -0.42], [-0.1, -0.42, -0.9], flat, { elbow: 0.5 })],
  [0.2, pose([-0.18, 0.1, -0.485], [-0.05, 0.9, -0.42], [-0.2, -0.42, -0.9], flat, { elbow: 0.6 })],
  [
    0.36,
    pose([-0.31, 0.045, -0.46], [-0.62, 0.55, -0.56], [-0.2, -0.86, -0.46], paddle, { elbow: 0.9 }),
  ],
  [
    0.48,
    pose([-0.375, -0.085, -0.42], [-0.72, 0, -0.68], [0.05, -1, 0.05], paddle, { elbow: 0.95 }),
  ],
  [
    0.6,
    pose([-0.33, -0.27, -0.36], [-0.42, -0.52, -0.74], [0.35, -0.7, 0.55], paddle, { elbow: 0.7 }),
  ],
  [0.74, pose([-0.17, -0.25, -0.35], [0.28, 0.3, -0.9], [0.8, -0.4, 0.2], rest, { elbow: 0.3 })],
  [
    0.88,
    pose([-0.13, -0.03, -0.41], [0.16, 0.75, -0.62], [0.4, -0.3, -0.86], rest, { elbow: 0.35 }),
  ],
];
/**
 * Scoop the water up past the shoulders. The thumbs stay on top or outside all the way: a palm
 * that is turned right up, and down again after it, looks like a hand coming off its wrist.
 */
const downward: Cycle = [
  [0, pose([-0.17, -0.24, -0.41], [0.12, 0.05, -1], [0.95, 0.1, 0], rest, { elbow: 0.2 })],
  [0.2, pose([-0.2, -0.235, -0.43], [0, 0.05, -1], [0.85, 0.5, 0.05], paddle, { elbow: 0.3 })],
  [
    0.36,
    pose([-0.29, -0.16, -0.46], [-0.25, 0.25, -0.93], [0.75, 0.62, 0], paddle, { elbow: 0.5 }),
  ],
  [0.49, pose([-0.33, -0.03, -0.46], [-0.3, 0.5, -0.8], [0.82, 0.5, 0.05], paddle, { elbow: 0.7 })],
  [0.61, pose([-0.28, 0.05, -0.43], [-0.1, 0.72, -0.68], [0.95, 0.2, 0.1], rest, { elbow: 0.7 })],
  [
    0.8,
    pose([-0.17, -0.09, -0.38], [0.18, 0.42, -0.89], [0.95, -0.1, 0.15], loose, { elbow: 0.4 }),
  ],
];
/** Push the water away in front. */
const backward: Cycle = [
  [0, pose([-0.15, -0.19, -0.35], [0.1, 0.72, -0.68], [0.3, -0.7, -0.65], rest, { elbow: 0.6 })],
  [0.24, pose([-0.17, -0.165, -0.37], [0, 0.92, -0.4], [0, -0.35, -0.94], paddle, { elbow: 0.75 })],
  [0.44, pose([-0.2, -0.13, -0.5], [-0.12, 0.96, -0.22], [0, -0.2, -1], paddle, { elbow: 0.7 })],
  [
    0.58,
    pose([-0.27, -0.13, -0.53], [-0.3, 0.7, -0.65], [-0.1, -0.7, -0.7], paddle, { elbow: 0.7 }),
  ],
  [0.78, pose([-0.26, -0.21, -0.45], [-0.15, 0.1, -1], [0.1, -1, 0.05], loose, { elbow: 0.6 })],
];
/** Towards the side that the hand is on: reach out, and draw the water in. */
const outward: Cycle = [
  [0, pose([-0.38, -0.12, -0.45], [-0.62, 0.15, -0.78], [0.1, -1, 0], flat, { elbow: 0.9 })],
  [
    0.22,
    pose([-0.42, -0.12, -0.44], [-0.62, 0.05, -0.78], [0.5, -0.8, -0.3], paddle, { elbow: 1 }),
  ],
  [0.42, pose([-0.3, -0.155, -0.46], [-0.2, 0, -1], [0.97, -0.2, 0.1], paddle, { elbow: 0.9 })],
  [0.58, pose([-0.13, -0.18, -0.42], [0.2, 0, -1], [0.95, -0.25, -0.1], paddle, { elbow: 0.6 })],
  [0.76, pose([-0.18, -0.21, -0.36], [0.1, 0.1, -1], [0.3, -0.95, 0], loose, { elbow: 0.6 })],
];
/** Away from that side: from the middle, and push it out. */
const inward: Cycle = [
  [0, pose([-0.12, -0.2, -0.38], [0.25, 0.15, -0.95], [0.2, -1, 0], rest, { elbow: 0.4 })],
  [0.24, pose([-0.09, -0.17, -0.44], [0.16, 0.1, -1], [-0.65, -0.75, 0], paddle, { elbow: 0.8 })],
  [
    0.42,
    pose([-0.23, -0.155, -0.48], [-0.12, 0.05, -1], [-0.96, -0.25, 0], paddle, { elbow: 0.9 }),
  ],
  [
    0.58,
    pose([-0.38, -0.16, -0.44], [-0.5, 0.05, -0.86], [-0.8, -0.5, 0.3], paddle, { elbow: 0.8 }),
  ],
  [0.78, pose([-0.25, -0.215, -0.39], [-0.12, 0.05, -1], [0, -1, 0], loose, { elbow: 0.5 })],
];
/** Hanging in the water: small figures of eight, leaning on it with either edge of the palm. */
const treading: Cycle = [
  [0, pose([-0.215, -0.2, -0.45], [0.05, 0.12, -1], [-0.36, -0.93, 0], rest, { elbow: 0.55 })],
  [
    0.22,
    pose([-0.285, -0.205, -0.44], [-0.2, 0.08, -0.98], [-0.42, -0.9, 0], paddle, { elbow: 0.7 }),
  ],
  [0.46, pose([-0.345, -0.18, -0.41], [-0.4, 0.12, -0.9], [0.05, -1, 0], rest, { elbow: 0.8 })],
  [
    0.68,
    pose([-0.3, -0.195, -0.385], [-0.2, 0.1, -0.98], [0.42, -0.9, 0], paddle, { elbow: 0.65 }),
  ],
  [0.88, pose([-0.225, -0.205, -0.44], [0.02, 0.1, -1], [0.28, -0.96, 0], rest, { elbow: 0.5 })],
];
/**
 * One arm of a front crawl: in ahead of the shoulder, long, down with the elbow high, back past the
 * hip, and forward again through the air. The other arm is half a turn behind.
 */
const crawling: Cycle = [
  [0, pose([-0.14, -0.17, -0.57], [0.1, -0.06, -1], [0.1, -1, 0], flat, { elbow: 0.75 })],
  [0.13, pose([-0.12, -0.235, -0.6], [0.05, 0.04, -1], [0.05, -1, 0], flat, { elbow: 0.5 })],
  [
    0.28,
    pose([-0.17, -0.26, -0.53], [0.08, -0.62, -0.78], [0.12, -0.75, 0.65], paddle, { elbow: 0.9 }),
  ],
  [
    0.42,
    pose([-0.16, -0.4, -0.33], [0.12, -0.86, -0.5], [0.15, -0.45, 0.88], paddle, { elbow: 0.95 }),
  ],
  [0.54, pose([-0.2, -0.48, -0.12], [0.02, -0.7, -0.7], [0.3, -0.65, 0.7], paddle, { elbow: 0.7 })],
  [0.65, pose([-0.34, -0.4, -0.08], [-0.16, -0.55, -0.8], [0.9, -0.4, 0.2], loose, { elbow: 0.9 })],
  [
    0.78,
    pose([-0.4, -0.14, -0.24], [-0.05, -0.5, -0.86], [0.75, -0.62, 0.2], loose, { elbow: 1.15 }),
  ],
  [0.9, pose([-0.27, -0.03, -0.45], [0.14, -0.34, -0.93], [0.35, -0.92, 0.1], rest, { elbow: 1 })],
];

/** Arms along the body, for the way straight down a shaft. */
export const arrow = pose([-0.045, -0.1, -0.57], [0.06, 0.16, -1], [0.3, -0.95, 0], flat, {
  elbow: 0.15,
});
/** Palms turned against the water to stop in it. */
export const brake = pose(
  [-0.29, -0.13, -0.52],
  [-0.3, 0.82, -0.48],
  [-0.05, -0.3, -0.95],
  paddle,
  {
    elbow: 0.85,
    spread: 0.06,
  },
);

const one = blank();
const mixed = new Mixed();

/**
 * One hand of whatever stroke takes them that way. `way` is written for the left: across, up and
 * ahead, each from -1 to 1, as seen from between the shoulders.
 */
export function readStroke(
  turn: number,
  [across, up, on]: readonly [across: number, up: number, on: number],
  out: Pose,
): void {
  mixed.clear();
  for (const [cycle, share] of [
    [ahead, Math.max(0, on)],
    [backward, Math.max(0, -on)],
    [upward, Math.max(0, up)],
    [downward, Math.max(0, -up)],
    [outward, Math.max(0, -across)],
    [inward, Math.max(0, across)],
  ] as const) {
    if (share < 0.03) continue;
    readCycle(cycle, turn, one);
    mixed.add(one, share * share);
  }
  if (!mixed.into(out)) readCycle(treading, turn, out);
}
export function readTread(turn: number, out: Pose): void {
  readCycle(treading, turn, out);
}

/** The left arm of a crawl. The right one is half a turn on. */
export function readCrawl(turn: number, out: Pose): void {
  readCycle(crawling, turn, out);
}
/**
 * How far they have rolled over at this point of a crawl, to have their mouth out of the water on one
 * side: 1 is onto the left ear, under the arm that is stretched out, and -1 onto the right one.
 */
export const leanOf = (turn: number): number => Math.cos(2 * Math.PI * (turn - 0.19));
/** The part of its turn after which a hand is in the water ahead of them. */
export const ENTERS = 0.1;
/** How hard either arm of a crawl is pushing. One of them always is, or nearly. */
export const haulOf = (turn: number): number =>
  Math.max(...[turn, turn + 0.5].map((at) => hump(((at % 1) + 1) % 1, 0.2, 0.44, 0.62)));

/** How hard the arms are pushing the water back at this point of a stroke, from 0 to 1. */
export const pullOf = (turn: number): number => hump(((turn % 1) + 1) % 1, 0.3, 0.52, 0.66);
/** The same for the legs, which kick while the arms shoot forward. */
export const kickOf = (turn: number): number => {
  const at = (((turn - 0.66) % 1) + 1) % 1;
  return hump(at, 0.02, 0.17, 0.36);
};
