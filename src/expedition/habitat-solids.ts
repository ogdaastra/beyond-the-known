import type { Vec3 } from '../contracts';
import { DOOR_HALF, DOOR_HEIGHT, shapeOf, spin } from './habitat-shapes';

/** One box of collision, in the frame of the module it belongs to. */
export interface Solid {
  readonly at: Vec3;
  readonly half: Vec3;
  readonly turn: number;
  /** Aiming at this one offers the module's own action. */
  readonly target?: boolean;
}

const quarters = [0, 1, 2, 3].map((n) => (n * Math.PI) / 2);
const box = (at: Vec3, half: Vec3, turn = 0): Solid => ({ at, half, turn });

/** The same box on each of the four sides. */
const around = ([x, y, z]: Vec3, half: Vec3, offset = 0): Solid[] =>
  quarters.map((turn) => {
    const [dx, dz] = spin(x, z, turn + offset);
    return box([dx, y, dz], half, turn + offset);
  });

/** An eight-sided room. Its floor and walls follow the cut corners, so nothing unseen sticks out. */
function drum(half: number, inset: number, side: number, top: number): Solid[] {
  const inner = half - inset;
  const edge = side + 0.04;
  // The distance to a cut corner, and half of its length.
  const cut = (half - 0.06 + edge) / Math.SQRT2;
  const across = (half - 0.06 - edge) / Math.SQRT2;
  const jamb = (side - DOOR_HALF) / 2;
  return [
    box([0, -0.15, 0], [half, 0.15, edge]),
    box([0, -0.15, 0], [edge, 0.15, half]),
    box([0, -0.15, 0], [cut, 0.15, across], Math.PI / 4),
    box([0, -0.15, 0], [cut, 0.15, across], (3 * Math.PI) / 4),
    ...around([cut - 0.1, top / 2, 0], [0.1, top / 2, across + 0.06], Math.PI / 4),
    ...[-1, 1].flatMap((sign) =>
      around([inner + inset / 2, top / 2, sign * (DOOR_HALF + jamb)], [inset / 2, top / 2, jamb]),
    ),
    ...around(
      [inner + inset / 2, (DOOR_HEIGHT + top) / 2, 0],
      [inset / 2, (top - DOOR_HEIGHT) / 2, DOOR_HALF],
    ),
    box([0, top + 0.1, 0], [inner - 0.1, 0.14, side]),
    box([0, top + 0.1, 0], [side, 0.14, inner - 0.1]),
  ];
}

/** Floor, side walls and roof of a straight passage, narrowing to a doorway at each end. */
function passage(reach: number): Solid[] {
  const end = 0.06;
  return [
    box([0, -0.12, 0], [reach, 0.12, 1.18]),
    box([0, 2.48, 0], [reach, 0.12, 1.18]),
    ...[-1, 1].map((side) => box([0, 1.2, side * 1.09], [reach, 1.2, 0.1])),
    ...[-1, 1].flatMap((tip) => [
      ...[-1, 1].map((side) => box([tip * (reach - end), 1.1, side * 0.9], [end, 1.1, 0.1])),
      box([tip * (reach - end), 2.3, 0], [end, 0.1, 1]),
    ]),
  ];
}

const fitting = (height: number, half: Vec3 = [0.4, height / 2, 0.78]): Solid[] => [
  { ...box([-0.04, height / 2, 0], half), target: true },
];

const solids: Readonly<Record<string, () => Solid[]>> = {
  room: () => drum(3, 0.28, 1.55, 2.64),
  dome: () => drum(3, 0.28, 1.55, 2.86),
  junction: () => drum(1.5, 0.2, 0.95, 2.64),
  corridor: () => passage(2),
  airlock: () => passage(1.5),
  dock: () => [
    ...passage(1.5),
    { ...box([1.42, 1.1, 0], [0.07, 1.1, 0.82]), target: true },
    // The gantry over the berth, and the two arms that hold a hull by its skids.
    box([2.9, 2.78, 0], [1.6, 0.12, 0.2]),
    ...[-1, 1].map((side) => box([2.3, 0.18, side * 0.5], [0.9, 0.09, 0.1])),
  ],
  window: () => [
    box([-0.1, -0.1, 0], [0.9, 0.1, 1.55]),
    box([-0.2, 2.5, 0], [0.8, 0.1, 1.6]),
    ...[-1, 1].flatMap((side) => [
      box([-0.3, 1.2, side * 1.53], [0.62, 1.2, 0.08]),
      box([-0.86, 1.2, side * 1.2], [0.1, 1.2, 0.4]),
      box([0.68, 1.4, side * 1.14], [0.42, 1.4, 0.06], side * -0.85),
    ]),
    box([-0.86, 2.3, 0], [0.1, 0.1, 0.8]),
    box([1.12, 1.4, 0], [0.06, 1.4, 0.75]),
    // The seat. Low enough to step up on.
    box([0.66, 0.21, 0], [0.4, 0.21, 1.1]),
  ],
  solar: () => [
    { ...box([0, 0.75, 0], [0.22, 0.75, 0.22]), target: true },
    { ...box([0, 1.72, 0], [0.72, 0.36, 1.2]), target: true },
  ],
  thermal: () => [{ ...box([0, 0.85, 0], [0.62, 0.85, 0.62]), target: true }],
  floodlight: () => [{ ...box([0, 1.4, 0], [0.16, 1.4, 0.16]), target: true }],
  fabricator: () => fitting(2.06),
  locker: () => fitting(2.1),
  bunk: () => fitting(0.62),
  planter: () => fitting(0.8),
  battery: () => fitting(1.8),
  cradle: () => fitting(1.3),
  tank: () => fitting(1.78),
  shelf: () => [box([-0.2, 0.95, 0], [0.24, 0.95, 0.78])],
};

const made = new Map<string, readonly Solid[]>();
export function solidsOf(shape: string): readonly Solid[] {
  let list = made.get(shape);
  if (!list) {
    shapeOf(shape);
    made.set(shape, (list = solids[shape]?.() ?? []));
  }
  return list;
}

/** What closes an opening that leads nowhere. +X points out of the room. */
export const coverSolid = box([-0.09, DOOR_HEIGHT / 2, 0], [0.09, DOOR_HEIGHT / 2, DOOR_HALF]);
/** A shut airlock door, at `x` along the chamber. */
export const doorSolid = (x: number): Solid =>
  box([x, DOOR_HEIGHT / 2, 0], [0.06, DOOR_HEIGHT / 2, DOOR_HALF + 0.05]);
