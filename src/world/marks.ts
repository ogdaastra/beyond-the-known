type Stroke = readonly (readonly [across: number, up: number])[];

const { cos, PI, sin } = Math;
/** Part of a circle, from and to a number of quarter turns, anticlockwise from the right. */
const arc = (r: number, from: number, to: number, n = 10, up = 0): Stroke =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = ((from + ((to - from) * i) / n) * PI) / 2;
    return [r * cos(a), up + r * sin(a)] as const;
  });
const wedge: Stroke = [
  [-0.95, -0.75],
  [0.95, -0.75],
  [0.1, 0.95],
  [-0.95, -0.75],
];
const square: Stroke = [
  [-0.8, -0.8],
  [0.8, -0.8],
  [0.8, 0.8],
  [-0.8, 0.8],
  [-0.8, -0.8],
];

/**
 * The marks of the fifteen who shared one seat, each inside a circle of radius 1. They are the heads
 * of the pegs off the landing, and the heads of the figures on the slab in the north.
 */
export const marks = {
  ring: [arc(0.9, 0, 4, 14)],
  wedge: [wedge],
  square: [square],
  hook: [[[-0.35, -1], ...arc(0.6, 2, -0.9, 9, 0.35).map(([u, v]) => [u + 0.25, v] as const)]],
  fork: [
    [
      [0, -1],
      [0, -0.1],
      [-0.75, 0.95],
    ],
    [
      [0, -0.1],
      [0.75, 0.95],
    ],
  ],
  cross: [
    [
      [-0.9, 0.1],
      [0.9, 0.1],
    ],
    [
      [0, -1],
      [0, 0.95],
    ],
  ],
  cup: [arc(0.9, 2, 4, 9, 0.35)],
  bar: [
    [
      [-1, 0.6],
      [1, 0.6],
    ],
    [
      [0, 0.6],
      [0, -1],
    ],
  ],
  eye: [arc(0.95, 0, 4, 14), arc(0.32, 0, 4, 7)],
  steps: [
    [
      [-0.95, -0.8],
      [-0.3, -0.8],
      [-0.3, 0],
      [0.35, 0],
      [0.35, 0.8],
      [0.95, 0.8],
    ],
  ],
  kite: [
    [
      [0, -1],
      [0.7, 0.25],
      [0, 0.95],
      [-0.7, 0.25],
      [0, -1],
    ],
  ],
  rake: [
    [
      [-0.8, 0.9],
      [-0.8, -0.1],
      [0.8, -0.1],
      [0.8, 0.9],
    ],
    [
      [0, 0.9],
      [0, -1],
    ],
  ],
  roof: [
    [
      [-0.95, -0.4],
      [0, 0.8],
      [0.95, -0.4],
    ],
  ],
  bolt: [
    [
      [0.55, 0.95],
      [-0.5, 0.1],
      [0.5, -0.1],
      [-0.55, -0.95],
    ],
  ],
  pair: [
    [
      [-0.45, -0.95],
      [-0.45, 0.8],
    ],
    [
      [0.45, -0.8],
      [0.45, 0.95],
    ],
  ],
} as const satisfies Record<string, readonly Stroke[]>;
export type Mark = keyof typeof marks;
