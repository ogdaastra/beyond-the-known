import type { Vec3 } from '../contracts';
import { chargerAt } from './charger-model';
import { switchAt } from './dock-switch';
import {
  DOOR_HALF,
  DOOR_HEIGHT,
  HATCH,
  POD,
  shapeOf,
  spin,
  STOREY,
  switchAt as plateAt,
  type Climb,
  type Shape,
} from './habitat-shapes';
import { showerSolid } from './shower';

/** One box of collision, in the frame of the module it belongs to. */
export interface Solid {
  readonly at: Vec3;
  readonly half: Vec3;
  readonly turn: number;
  /** Radians that its own +X is raised above level. */
  readonly lean?: number;
  /** Rungs. Walking into them with jump held goes up. */
  readonly climb?: boolean;
  /** Aiming at this one offers the module's own action. */
  readonly target?: boolean;
  /** A switch that turns the lights of the whole home down, or up again. */
  readonly lights?: boolean;
  /** The switch in a dock for charging what it holds. */
  readonly charging?: boolean;
  /** A hand shower. */
  readonly shower?: boolean;
}

const quarters = [0, 1, 2, 3].map((n) => (n * Math.PI) / 2);
const box = (at: Vec3, half: Vec3, turn = 0): Solid => ({ at, half, turn });

/** The same box on each of the four sides. */
const around = ([x, y, z]: Vec3, half: Vec3, offset = 0): Solid[] =>
  quarters.map((turn) => {
    const [dx, dz] = spin(x, z, turn + offset);
    return box([dx, y, dz], half, turn + offset);
  });

/**
 * An eight-sided room. Its floor and walls follow the cut corners, so nothing unseen sticks out.
 * Each floor in `floors` has a doorway on all four sides. Only the lowest is laid here.
 */
function drum(
  half: number,
  inset: number,
  side: number,
  top: number,
  floors: readonly number[] = [0],
): Solid[] {
  const inner = half - inset;
  const edge = side + 0.04;
  // The distance to a cut corner, and half of its length.
  const cut = (half - 0.06 + edge) / Math.SQRT2;
  const across = (half - 0.06 - edge) / Math.SQRT2;
  const jamb = (side - DOOR_HALF) / 2;
  // Beside the doors of a junction there is no wall to hang a switch on.
  const narrow = side < 1;
  const [x, y, z] = plateAt(inner, narrow ? 'frame' : 'wall');
  return [
    box([0, -0.15, 0], [half, 0.15, edge]),
    box([0, -0.15, 0], [edge, 0.15, half]),
    box([0, -0.15, 0], [cut, 0.15, across], Math.PI / 4),
    box([0, -0.15, 0], [cut, 0.15, across], (3 * Math.PI) / 4),
    ...around([cut - 0.1, top / 2, 0], [0.1, top / 2, across + 0.06], Math.PI / 4),
    ...[-1, 1].flatMap((sign) =>
      around([inner + inset / 2, top / 2, sign * (DOOR_HALF + jamb)], [inset / 2, top / 2, jamb]),
    ),
    ...floors.flatMap((floor, i) => {
      const [low, high] = [floor + DOOR_HEIGHT, floors[i + 1] ?? top];
      return around(
        [inner + inset / 2, (low + high) / 2, 0],
        [inset / 2, (high - low) / 2, DOOR_HALF],
      );
    }),
    box([0, top + 0.1, 0], [inner - 0.1, 0.14, side]),
    box([0, top + 0.1, 0], [side, 0.14, inner - 0.1]),
    // The plate beside every doorway.
    ...floors.flatMap((floor) =>
      around([x, floor + y, z], narrow ? [0.03, 0.14, 0.045] : [0.025, 0.14, 0.085]).map(
        (plate): Solid => ({ ...plate, lights: true }),
      ),
    ),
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

/** A passage with a wall across its far end, and a panel by the door that works the pump. */
function pod(): Solid[] {
  const middle = (POD.x0 + POD.x1) / 2;
  return [
    ...passage((POD.x1 - POD.x0) / 2).map((solid): Solid => ({
      ...solid,
      at: [solid.at[0] + middle, solid.at[1], solid.at[2]],
    })),
    box([POD.x0 + 0.08, DOOR_HEIGHT / 2, 0], [0.08, DOOR_HEIGHT / 2, DOOR_HALF + 0.05]),
    { ...box([0.75, 1.32, 0.94], [0.27, 0.34, 0.09]), target: true },
  ];
}

/** A board between two points of the same upright plane, `thick` metres deep below its face. */
function board(
  [x0, y0]: readonly [number, number],
  [x1, y1]: readonly [number, number],
  thick: number,
  halfZ: number,
  z = 0,
): Solid {
  const lean = Math.atan2(y1 - y0, x1 - x0);
  const at: Vec3 = [
    (x0 + x1) / 2 + (Math.sin(lean) * thick) / 2,
    (y0 + y1) / 2 - (Math.cos(lean) * thick) / 2,
    z,
  ];
  return { ...box(at, [Math.hypot(x1 - x0, y1 - y0) / 2, thick / 2, halfZ]), lean };
}

/** A passage whose floor climbs. The steps of a stairway are drawn over the same smooth slope. */
function climbing({ foot: { x1: reach }, climb }: Shape): Solid[] {
  const { from, to, rise } = climb ?? ({ from: 0, to: 0, rise: 0 } satisfies Climb);
  const end = 0.06;
  const wall = 2.4;
  const flat = reach - to;
  return [
    board([from, 0], [to, rise], 0.24, 1.18),
    board([from, 2.6], [to, rise + 2.6], 0.24, 1.18),
    ...[-1, 1].map((side) => board([from, wall], [to, rise + wall], wall * 0.9, 0.1, side * 1.09)),
    ...[
      [-1, 0],
      [1, rise],
    ].flatMap(([tip = 0, y = 0]) => {
      const middle = tip * (reach - flat / 2);
      return [
        box([middle, y - 0.12, 0], [flat / 2, 0.12, 1.18]),
        box([middle, y + 2.48, 0], [flat / 2, 0.12, 1.18]),
        // These run on past the bend, and close the corner that a leaning wall leaves there.
        ...[-1, 1].map((side) =>
          box([tip * (reach - 0.4), y + wall / 2, side * 1.09], [0.4, wall / 2, 0.1]),
        ),
        ...[-1, 1].map((side) => box([tip * (reach - end), y + 1.1, side * 0.9], [end, 1.1, 0.1])),
        box([tip * (reach - end), y + 2.3, 0], [end, 0.1, 1]),
      ];
    }),
  ];
}

/** Two rooms in one drum. The upper floor has a hatch in it, with a ladder at one edge. */
function shaft(): Solid[] {
  const [half, inset, side] = [1.75, 0.2, 1.12];
  const edge = side + 0.04;
  const y = STOREY - 0.12;
  const { x0, x1, half: open } = HATCH;
  const deck = (ax: number, bx: number, az: number, bz: number) =>
    box([(ax + bx) / 2, y, (az + bz) / 2], [(bx - ax) / 2, 0.12, (bz - az) / 2]);
  const corner = [edge * Math.SQRT2 - 0.05, (half - 0.06 + edge) / Math.SQRT2] as const;
  return [
    ...drum(half, inset, side, STOREY + 2.64, [0, STOREY]),
    deck(-half, x0, -edge, edge),
    deck(x1, half, -edge, edge),
    deck(x0, x1, -edge, -open),
    deck(x0, x1, open, edge),
    deck(-edge, edge, -half, -edge),
    deck(-edge, edge, edge, half),
    ...around(
      [(corner[0] + corner[1]) / 2, y, 0],
      [(corner[1] - corner[0]) / 2, 0.12, (half - 0.06 - edge) / Math.SQRT2 + 0.04],
      Math.PI / 4,
    ),
    // Rails on three sides. The fourth is where the ladder comes up.
    box([x0 - 0.04, STOREY + 0.52, 0], [0.04, 0.52, open + 0.08]),
    ...[-1, 1].map((edgeOf) =>
      box([(x0 + x1) / 2, STOREY + 0.52, edgeOf * (open + 0.04)], [(x1 - x0) / 2, 0.52, 0.04]),
    ),
    { ...box([x1 + 0.02, STOREY / 2, 0], [0.04, STOREY / 2, 0.36]), climb: true },
    // The spine behind the rungs. Nobody climbs them from the back.
    box([x1 + 0.12, STOREY / 2 - 0.12, 0], [0.06, STOREY / 2 - 0.12, 0.4]),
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
  slope: () => climbing(shapeOf('slope')),
  stairs: () => climbing(shapeOf('stairs')),
  shaft,
  airlock: () => [...passage(1.5), ...showerSolid('airlock')],
  pod: () => [...pod(), ...showerSolid('pod')],
  bell: () => [
    ...pod(),
    ...showerSolid('bell'),
    ...[-1, 1].map((side) => box([-0.6, 1.1, side * 1.35], [1.85, 1.3, 0.18])),
    box([-0.6, 2.85, 0], [1.2, 0.25, 0.8]),
  ],
  dock: () => [
    ...passage(1.5),
    { ...box([1.42, 1.1, 0], [0.07, 1.1, 0.82]), target: true },
    { ...box([...switchAt], [0.1, 0.15, 0.06]), charging: true },
    // The gantry over the berth, and the two arms that hold a hull under its belly.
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
    { ...box([0.66, 0.21, 0], [0.4, 0.21, 1.1]), target: true },
  ],
  solar: () => [
    { ...box([0, 0.75, 0], [0.22, 0.75, 0.22]), target: true },
    { ...box([0, 1.72, 0], [0.72, 0.36, 1.2]), target: true },
  ],
  thermal: () => [{ ...box([0, 0.85, 0], [0.62, 0.85, 0.62]), target: true }],
  floodlight: () => [{ ...box([0, 1.4, 0], [0.16, 1.4, 0.16]), target: true }],
  mast: () => [{ ...box([0, 2.6, 0], [0.24, 2.6, 0.26]), target: true }],
  turbine: () => [
    { ...box([0, 1.1, 0], [0.14, 1.1, 0.14]), target: true },
    { ...box([-0.1, 2.35, 0], [0.6, 0.22, 0.22]), target: true },
  ],
  // The post is in the way. What hangs from it only has to be reached.
  chime: () => [
    { ...box([-0.14, 1.2, 0], [0.06, 1.2, 0.06]), target: true },
    { ...box([0.22, 1.55, 0], [0.16, 0.5, 0.16]), target: true },
  ],
  daylight: () => [{ ...box([0, 1.15, 0], [0.42, 1.15, 0.42]), target: true }],
  fabricator: () => fitting(2.1),
  locker: () => fitting(2.1),
  bunk: () => fitting(0.62),
  planter: () => fitting(0.8),
  // The drain stands low before its board, and the wheel over it can be reached.
  plug: () => [
    { ...box([-0.02, 0.08, 0], [0.38, 0.08, 0.72]), target: true },
    { ...box([-0.33, 0.88, 0], [0.09, 0.84, 0.68]), target: true },
    { ...box([-0.05, 1.06, 0.33], [0.16, 0.24, 0.24]), target: true },
    { ...box([0.03, 0.85, -0.3], [0.09, 0.69, 0.09]), target: true },
  ],
  battery: () => fitting(1.8),
  cradle: () => fitting(1.3),
  charger: () => [
    {
      ...box(
        [chargerAt.deep / 2, chargerAt.up, 0],
        [chargerAt.deep / 2, chargerAt.high, chargerAt.wide],
      ),
      target: true,
    },
  ],
  tank: () => fitting(1.78),
  garden: () => fitting(1.9),
  galley: () => fitting(2.02),
  lab: () => fitting(1.8),
  vitrine: () => fitting(1.86, [0.35, 0.93, 0.5]),
  armchair: () => [
    { ...box([0.02, 0.22, 0], [0.38, 0.22, 0.42]), target: true },
    { ...box([-0.3, 0.6, 0], [0.13, 0.4, 0.4]), target: true },
  ],
  chart: () => [{ ...box([0, 0.4, 0], [0.4, 0.4, 0.6]), target: true }],
  // What stands over it can be aimed at as well.
  holo: () => [
    { ...box([0, 0.39, 0], [0.42, 0.39, 0.42]), target: true },
    { ...box([0, 1.08, 0], [0.3, 0.3, 0.3]), target: true },
  ],
  lamp: () => [{ ...box([0, 0.84, 0], [0.13, 0.84, 0.13]), target: true }],
  hearth: () => [{ ...box([0, 0.48, 0], [0.38, 0.48, 0.38]), target: true }],
  pot: () => [{ ...box([0, 0.4, 0], [0.2, 0.4, 0.2]), target: true }],
  // Whatever stands in it can be aimed at as well.
  nest: () => [
    { ...box([0, 0.4, 0], [0.26, 0.4, 0.26]), target: true },
    { ...box([0, 0.9, 0], [0.14, 0.12, 0.14]), target: true },
  ],
  tape: () => [{ ...box([0, 0.32, 0], [0.24, 0.32, 0.5]), target: true }],
  // Thin enough to walk over, and enough to aim at when it has to go.
  rug: () => [box([0, 0.004, 0], [0.93, 0.006, 0.6])],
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

/** The board of a ramp on land, from the sill of an outer door at `x` to the ground. */
export const rampSolid = (x: number, { run, drop }: { run: number; drop: number }): Solid =>
  board([x - 0.04, 0], [x + run + 0.12, -drop], 0.08, 0.76);

/** What closes an opening that leads nowhere. +X points out of the room. */
export const coverSolid = box([-0.09, DOOR_HEIGHT / 2, 0], [0.09, DOOR_HEIGHT / 2, DOOR_HALF]);
/** A shut airlock door, at `x` along the chamber. */
export const doorSolid = (x: number): Solid =>
  box([x, DOOR_HEIGHT / 2, 0], [0.06, DOOR_HEIGHT / 2, DOOR_HALF + 0.05]);
