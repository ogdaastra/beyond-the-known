import type { BufferGeometry } from 'three';
import { paints, roomAir } from './cabin-bits';
import {
  clamp,
  cornice,
  course,
  doorway,
  FRAME,
  framed,
  joined,
  nut,
  panelled,
  plate,
  strip,
  type Course,
} from './cabin-walls';
import { Forge, type Lamp } from './forge';
import { DOOR_HALF } from './habitat-shapes';
import { ease, Joiner, made, through, type Look } from './joinery';

/**
 * The insides of whatever is long and narrow: corridors, slopes, stairs, airlocks, docks and pods.
 * The faces of the walls are 1 metre from the middle, where they always were, so whatever hung on
 * one still does. A passage that climbs is made lying flat, and raised by `raised` once it is lit.
 */
type Triple = readonly [number, number, number];
const { abs, cos, exp, floor, hypot, max, min, PI, sin, sqrt } = Math;

/** From the middle to the face of a wall. */
export const ASIDE = 1;
/** Where the ceiling bends away from the wall, and how high it is there and in the middle. */
const [EDGE, BROW, CROWN] = [0.86, 2.335, 2.37];
/** From the middle to the end of the glass overhead. */
export const LIGHT = 1.2;

export interface Tube {
  /** From its middle to either end. */
  readonly reach: number;
  /** Places along it where its floor will bend. */
  readonly bends?: readonly number[];
  /** It floods. No wood on its walls and no cloth. */
  readonly wet?: boolean;
}
/** The end walls, which the doors are in. */
export const innerOf = ({ reach }: Pick<Tube, 'reach'>): number => reach - 0.12;

const byBoth = (j: Joiner, make: (side: -1 | 1) => void): void => {
  make(-1);
  j.group({ turn: [0, PI, 0] }, () => {
    make(1);
  });
};
/** Places from one to another, no two further apart than `cell`, and all of `cuts` between them. */
function along(from: number, to: number, cell: number, cuts: readonly number[] = []): number[] {
  const count = max(1, Math.ceil((to - from) / cell));
  const all = Array.from({ length: count + 1 }, (_, i) => from + ((to - from) * i) / count);
  const inside = cuts.filter((x) => x > from + 0.01 && x < to - 0.01);
  return [...all.filter((x) => !inside.some((cut) => abs(cut - x) < 0.05)), ...inside].sort(
    (a, b) => a - b,
  );
}
const crownAt = (z: number): number => CROWN - (CROWN - BROW) * (z / EDGE) ** 2;

/** One side of it, the one at -Z, from door to door. */
function flank(j: Joiner, tube: Tube, wall: Course): void {
  const { pale, steel, oak, brass } = paints;
  const { bends = [], wet = false } = tube;
  const inner = innerOf(tube);
  const both = [0, wall.long] as const;
  /** Metres along the wall for a place along the passage. */
  const spot = (x: number) => wall.long / 2 + x;
  const count = max(1, Math.round((inner * 2) / 1.05));
  const seams = Array.from({ length: count - 1 }, (_, i) =>
    spot(-inner + (inner * 2 * (i + 1)) / count),
  );
  const top = 2.03;
  panelled(j, wall, {
    from: 0,
    to: wall.long,
    seams,
    top,
    kick: 0.043,
    ...(wet && { soft: { ...paints.navy, of: made.leather, gloss: 0.42 } }),
  });
  if (wet)
    strip(j, wall, { ...steel, gloss: 0.5 }, both, [
      [0.004, top + 0.012],
      [-0.012, top + 0.014],
      [-0.016, top + 0.03],
      [-0.016, top + 0.074],
      [-0.01, top + 0.09],
      [0.004, top + 0.092],
    ]);
  else {
    // It stops at the frames of the doors, with a block at either end.
    const stop = FRAME - BEHIND + 0.004;
    const both = [stop, wall.long - stop] as const;
    cornice(j, wall, both, top + 0.012, both);
  }
  const spring = top + (wet ? 0.09 : 0.078);
  const cove: Look = {
    ...pale,
    gloss: 0.12,
    ...(!wet && {
      dim: (_x: number, _y: number, _z: number, _u: number, v: number) =>
        0.82 + 1.1 * exp(-v * 3.4) * ease(v * 9 + 0.35),
    }),
  };
  j.sheet(
    cove,
    (x, v) => {
      const turn = v * (PI / 2);
      return [
        x,
        spring + (BROW - spring) * sin(turn),
        -ASIDE - 0.004 + (ASIDE + 0.004 - EDGE) * (1 - cos(turn)),
      ];
    },
    along(-inner, inner, 0.7, bends),
    [0, 0.12, 0.3, 0.55, 0.78, 1],
  );
  // A rail to hold, on feet of brass.
  if (wet) return;
  const [high, off, end] = [0.9, 0.062, inner - 0.24];
  j.tube(
    oak,
    along(-end, end, 0.8, bends).map((x): Triple => [x, high, -ASIDE + off]),
    0.021,
    { sides: 12 },
  );
  for (const x of along(-end + 0.12, end - 0.12, 1.4)) bracket(j, brass, [x, high, -ASIDE], off);
}

/** What holds a rail off the wall at -Z. */
function bracket(j: Joiner, look: Look, [x, y, z]: Triple, off: number): void {
  j.turned(
    look,
    [
      [0.024, 0],
      [0.022, 0.006],
      [0.009, 0.009],
      [0.008, off - 0.014],
    ],
    { sides: 11, at: [x, y - 0.012, z], turn: [PI / 2, 0, 0] },
  );
  j.turned(
    look,
    [
      [0.0236, -0.014],
      [0.0236, 0.014],
    ],
    { sides: 11, at: [x, y, z + off], turn: [0, 0, PI / 2] },
  );
}

/** The ceiling between two places along it. */
function ceiling(j: Joiner, from: number, to: number, cuts: readonly number[] = []): void {
  j.sheet(
    { ...paints.pale, gloss: 0.12, dim: 0.82 },
    (x, z) => [x, crownAt(z), z],
    along(from, to, 0.5, cuts),
    [-EDGE, -0.45, 0, 0.45, EDGE],
  );
}

/** Two panes overhead, each in a frame that is bolted down and clamped as those of a hull are. */
function skylight(j: Joiner): void {
  const { grey, steel, rubber } = paints;
  const [half, wide] = [LIGHT / 2, EDGE];
  for (const x of [-half, half]) {
    // Its frame faces down.
    j.group({ at: [x, BROW, 0], turn: [PI / 2, 0, 0] }, () => {
      const inside: readonly [number, number] = [half - 0.13, wide - 0.13];
      framed(j, grey, [
        [half, wide, 0.004, -0.02],
        [half, wide, 0.004, 0.008],
        [half - 0.008, wide - 0.008, 0.01, 0.016],
        [inside[0] + 0.03, inside[1] + 0.03, 0.12, 0.016],
        [inside[0] + 0.026, inside[1] + 0.026, 0.116, 0.034],
        [inside[0] + 0.018, inside[1] + 0.018, 0.11, 0.04],
        [inside[0] + 0.006, inside[1] + 0.006, 0.1, 0.04],
        [inside[0], inside[1], 0.095, 0.03],
        [inside[0], inside[1], 0.095, -0.05],
      ]);
      framed(j, { ...rubber, dim: 0.8 }, [
        [inside[0] + 0.001, inside[1] + 0.001, 0.095, -0.05],
        [inside[0] - 0.012, inside[1] - 0.012, 0.085, -0.06],
        [inside[0] - 0.012, inside[1] - 0.012, 0.085, -0.08],
        // From here on it is seen from above, through the glass.
        [half + 0.01, wide + 0.06, 0.01, -0.034],
      ]);
      const [bx, bz] = [half - 0.05, wide - 0.05];
      for (const [px, pz] of [
        ...[-0.62, -0.21, 0.21, 0.62].flatMap((t) => [-1, 1].map((s) => [s * bx, t] as const)),
        ...[-0.32, 0, 0.32].flatMap((t) => [-1, 1].map((s) => [t, s * bz] as const)),
      ])
        nut(j, steel, { at: [px, pz, 0.016], turn: [PI / 2, 0, 0] });
      for (const side of [-1, 1])
        clamp(j, {
          at: [0, side * (inside[1] + 0.022), 0.045],
          turn: [PI / 2, side > 0 ? 0 : PI, 0],
        });
    });
  }
}

/** Planks along it, with one across each side, from one end wall to the other. */
export function planks(j: Joiner, from: number, to: number, cuts: readonly number[] = []): void {
  const deck: Look = {
    tint: 0x9a6a44,
    of: made.deck,
    gloss: 0.56,
    dim: (_x, _y, z) => 1 - 0.4 * ease((abs(z) - 0.62) / 0.36),
  };
  const xs = along(from, to, 0.6, cuts);
  j.sheet(deck, (x, z) => [x, 0, -z], xs, [-0.885, -0.6, 0, 0.6, 0.885], {
    uv: ([x, , z]) => [x, z],
  });
  for (const side of [-1, 1]) {
    const [a, b] = side < 0 ? [0.891, 1.05] : [-1.05, -0.891];
    j.sheet({ ...paints.teak, dim: 0.66 }, (x, z) => [x, 0.0005, -z], xs, [a, b], {
      uv: (_at, x, z) => [x, z],
    });
    const [c, d] = side < 0 ? [0.884, 0.892] : [-0.892, -0.884];
    j.sheet({ tint: 0x17120e }, (x, z) => [x, 0.0002, -z], xs, [c, d]);
  }
}

/** A long rug down the middle, in the colours of the round ones. */
function runner(j: Joiner, half: number, wide = 0.52): void {
  const bands = [
    [1, 0x1d2f3b],
    [0.95, 0xeadfc6],
    [0.905, 0xa93c22],
    [0.8, 0xd9a24f],
    [0.7, 0x1d2f3b],
    [0.655, 0xb2432a],
  ] as const;
  const high = 0.0045;
  for (const [i, [outer, tint]] of bands.entries()) {
    const inner = bands[i + 1]?.[0] ?? 0;
    // Bands across its two ends as well, one within the other.
    const [w, l] = [wide * outer, half - wide * (1 - outer)];
    const [v, m] = [wide * inner, half - wide * (1 - inner)];
    const wool: Look = { tint, of: made.wool };
    const flat = (x0: number, x1: number, z0: number, z1: number, cells: number) => {
      j.sheet(
        wool,
        (x, z) => [x, outer === 1 && (abs(x) > half - 1e-6 || abs(z) > wide - 1e-6) ? 0 : high, -z],
        along(x0, x1, cells),
        [-z1, -z0],
        { uv: ([x, , z]) => [x, z] },
      );
    };
    if (!inner) {
      flat(-l, l, -w, w, 0.6);
      continue;
    }
    for (const side of [-1, 1]) {
      const [z0, z1] = side < 0 ? [-w, -v] : [v, w];
      flat(-l, l, z0, z1, 0.6);
      const [x0, x1] = side < 0 ? [-l, -m] : [m, l];
      flat(x0, x1, -v, v, 1);
    }
  }
  // Fringes at both ends.
  for (const side of [-1, 1])
    for (let i = 0; i < 26; i++) {
      const z = -wide + 0.02 + ((wide * 2 - 0.04) * i) / 25;
      j.sheet(
        { tint: 0xeadfc6, of: made.wool },
        (u, v) => [side * (half + 0.035 * (side > 0 ? u : 1 - u)), 0.002, z + (0.5 - v) * 0.017],
        1,
        1,
      );
    }
}

/** How near to the middle of a door the wall beside it goes, behind the frame. */
const BEHIND = DOOR_HALF + 0.03;
/** The end walls stand this much nearer, clear of the flange that is bolted on behind them. */
const PROUD = 0.03;
/** What all of them share: both sides, the end walls with their doors, and the ceiling. */
function shell(j: Joiner, tube: Tube, light: boolean, ends: readonly (-1 | 1)[] = [-1, 1]): void {
  const { bends = [] } = tube;
  const inner = innerOf(tube);
  const wall = course(
    [
      [-inner + PROUD, -BEHIND],
      [-inner + PROUD, -ASIDE],
      [inner - PROUD, -ASIDE],
      [inner - PROUD, -BEHIND],
    ],
    0.06,
    { cuts: bends.map((x) => ASIDE - BEHIND + inner - PROUD + x - (4 - PI) * 0.03) },
  );
  byBoth(j, () => {
    flank(j, tube, wall);
  });
  if (light) {
    ceiling(j, -inner, -LIGHT, bends);
    ceiling(j, LIGHT, inner, bends);
    skylight(j);
  } else ceiling(j, -inner, inner, bends);
  for (const end of ends)
    j.group({ turn: [0, end > 0 ? 0 : PI, 0] }, () => {
      doorway(j, inner, tube.reach);
      // Over the door the wall goes up to the ceiling.
      j.sheet(
        { ...paints.cream, dim: 0.9 },
        (z, v) => {
          // A little further than the ceiling, which hides the rest.
          const out = min(1, max(0, abs(z) - EDGE) / 0.16);
          const roof = 0.012 + (out ? 2.1 + (BROW + 0.01 - 2.1) * sqrt(1 - out * out) : crownAt(z));
          return [inner + 0.002, 2 + (roof - 2) * v, z];
        },
        [-1.02, -0.99, -0.94, -EDGE, -0.45, 0, 0.45, EDGE, 0.94, 0.99, 1.02],
        1,
      );
    });
}

/** Light from behind the cornice, from the lamps in the lintels, and what falls in from above. */
export function lampsOf(reach: number, light: boolean, middle = 0): Lamp[] {
  const count = max(2, Math.round(reach * 1.5));
  return [
    ...Array.from({ length: count }, (_, i): Lamp => ({
      at: [middle - reach + (reach * 2 * (i + 0.5)) / count, 2.22, 0],
      colour: 0xffe2bf,
      power: light ? 0.62 : 0.8,
      reach: 1.15,
    })),
    ...(light
      ? [-0.6, 0.6].map((x): Lamp => ({
          at: [middle + x, 2.3, 0],
          colour: 0x9fdcec,
          power: 0.3,
          reach: 0.9,
        }))
      : []),
  ];
}
/** The strips of light behind the cornice. */
function coves(g: Forge, inner: number, bends: readonly number[] = []): void {
  const xs = along(-inner + 0.04, inner - 0.04, 0.7, bends);
  for (const side of [-1, 1])
    for (const [i, a] of xs.slice(0, -1).entries()) {
      const b = xs[i + 1] ?? a;
      const at = (x: number, off: number): Triple => [x, 2.121, side * (ASIDE - off)];
      const [p, q] = side < 0 ? [a, b] : [b, a];
      g.quad(at(p, 0.04), at(p, 0.006), at(q, 0.006), at(q, 0.04), [0xffca8c]);
    }
}

export interface Inside {
  readonly cabin: BufferGeometry;
  readonly glow: Forge;
}
/** Metres that a floor goes on under the foot of the walls, which is set back. */
const FOOT = 0.05;

export function corridorInside(): Inside {
  const j = new Joiner();
  const tube = { reach: 2 };
  const inner = innerOf(tube);
  shell(j, tube, true);
  planks(j, -inner - FOOT, inner + FOOT);
  runner(j, 1.5);
  const glow = new Forge(0);
  coves(glow, inner);
  return { cabin: j.bake(lampsOf(2, true), roomAir), glow };
}

/** Raised out of the level: each point by the height of the floor where it is. */
function raised(shape: BufferGeometry, up: (x: number) => number): BufferGeometry {
  const [position, normal] = [shape.getAttribute('position'), shape.getAttribute('normal')];
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const lean = (up(x + 0.01) - up(x - 0.01)) / 0.02;
    const [nx, ny, nz] = [normal.getX(i), normal.getY(i), normal.getZ(i)];
    const way = nx - lean * ny;
    const far = hypot(way, ny, nz) || 1;
    position.setY(i, position.getY(i) + up(x));
    normal.setXYZ(i, way / far, ny / far, nz / far);
  }
  shape.computeBoundingSphere();
  return shape;
}

export interface Rise {
  readonly reach: number;
  /** The floor climbs between these two places. */
  readonly from: number;
  readonly to: number;
  readonly rise: number;
  readonly up: (x: number) => number;
  /** As many as there are steps, or none for a slope. */
  readonly steps: number;
}
/** A slope or a stairway. Its glow still lies flat. */
export function climbingInside(way: Rise): Inside {
  const { reach, from, to, up, steps } = way;
  const j = new Joiner();
  const bends = [from, to];
  const tube = { reach, bends };
  const inner = innerOf(tube);
  shell(j, tube, true);
  if (steps) {
    planks(j, -inner - FOOT, from);
    planks(j, to, inner + FOOT);
    // A board of oak up both sides, which the steps are let into.
    for (const side of [-1, 1])
      j.block(paints.oak, [to - from + 0.06, 0.44, 0.05], {
        at: [(from + to) / 2, -0.07, side * 0.972],
        edge: 0.007,
        cells: [8, 1, 1],
        bare: side > 0 ? '-y+z' : '-y-z',
      });
  } else {
    planks(j, -inner - FOOT, inner + FOOT, bends);
    // Bars across it, close enough together to hold a boot.
    const count = floor((to - from) / 0.24);
    for (let i = 0; i < count; i++) {
      const x = from + 0.12 + i * 0.24;
      j.block(paints.dark, [0.05, 0.022, 1.3], { at: [x, 0.008, 0], edge: 0.006, bare: '-y' });
      for (const side of [-1, 1]) j.screw(paints.brass, 0.009, { at: [x, 0.019, side * 0.56] });
    }
  }
  const lamps = lampsOf(reach, true);
  const cabin = raised(j.bake(lamps, roomAir), up);
  const glow = new Forge(0);
  coves(glow, inner, bends);
  if (!steps) return { cabin, glow };
  const laid = flight(way).bake(
    lamps.map((lamp): Lamp => ({
      ...lamp,
      at: [lamp.at[0], lamp.at[1] + up(lamp.at[0]), lamp.at[2]],
    })),
    { ...roomAir, shut: [] },
  );
  return { cabin: joined([cabin, laid]), glow };
}

/** Steps of oak with a rug down the middle of them, where they really are. */
function flight({ from, to, rise, steps }: Rise): Joiner {
  const j = new Joiner();
  const { oak, brass, cream } = paints;
  const run = (to - from) / steps;
  const high = rise / steps;
  const thick = 0.045;
  const wide = 1.9;
  for (let i = 0; i <= steps; i++) {
    const front = from + run * i;
    const top = high * (i + 0.5);
    // The first riser and the last are half as high, because a step starts halfway up the bend.
    const foot = i ? top - high : 0;
    const head = i < steps ? top : rise;
    const face = front + 0.02;
    j.sheet(
      { ...cream, dim: (_x, y) => 0.62 + 0.38 * ease((head - y) / 0.12) },
      (z, v) => [face, foot + (head - foot) * v, z],
      [-wide / 2, -0.5, 0, 0.5, wide / 2],
      [0, 0.35, 1],
    );
    if (i === steps) break;
    // The board one treads on, with a round nose.
    const [lip, low] = [front - 0.025, top - thick];
    j.sheet(
      oak,
      (z, v) => {
        const bend = min(1, max(0, v - 1)) * PI;
        if (v < 1) return [face + (lip + 0.016 - face) * v, low, z];
        if (v > 2) return [lip + 0.016 + (run + 0.03) * (v - 2), top, z];
        return [lip + 0.016 - 0.016 * sin(bend) ** 0.6, low + (thick / 2) * (1 - cos(bend)), z];
      },
      [-wide / 2, -0.5, 0.5, wide / 2],
      [0, 1, 1.12, 1.3, 1.7, 1.88, 2, 2.4, 3],
      { uv: ([x, y, z]) => [z, x + y] },
    );
    // It goes up the riser, round the nose of the step and on to the next one.
    const nose = front - 0.025;
    const back = front + run + 0.018;
    const line = [
      [face - 0.005, foot + 0.004],
      [face - 0.005, top - thick - 0.012],
      [nose - 0.005, top - thick],
      [nose - 0.007, top - 0.012],
      [nose + 0.008, top + 0.005],
      [back, top + 0.005],
    ] as const;
    const on = (z: number, v: number): Triple => {
      const k = min(line.length - 2, floor(v));
      const [a, b] = [line[k] ?? [0, 0], line[k + 1] ?? [0, 0]];
      return [a[0] + (b[0] - a[0]) * (v - k), a[1] + (b[1] - a[1]) * (v - k), z];
    };
    for (const [z0, z1, tint] of [
      [-0.46, -0.43, 0x1d2f3b],
      [-0.43, -0.36, 0xd9a24f],
      [-0.36, 0.36, 0xb2432a],
      [0.36, 0.43, 0xd9a24f],
      [0.43, 0.46, 0x1d2f3b],
    ] as const)
      j.sheet(
        { tint, of: made.wool },
        on,
        [z0, z1],
        line.map((_, n) => n),
        {
          uv: ([x, y, z]) => [z, x + y],
        },
      );
    // A rod holds it down in the corner.
    if (!i) continue;
    const [x, y] = [face - 0.014, foot + 0.012];
    j.tube(
      brass,
      [
        [x, y, -0.52],
        [x, y, 0.52],
      ],
      0.0065,
      { sides: 8 },
    );
    for (const side of [-1, 1])
      j.turned(
        brass,
        [
          [0.0125, -0.012],
          [0.0125, 0.008],
          [0, 0.014],
        ],
        { sides: 9, at: [x, y, side * 0.52], turn: [side * (PI / 2), 0, 0] },
      );
  }
  return j;
}

// --------------------------------------------------------------------- Rooms that are flooded

/** A long lamp overhead behind bars, `half` metres to each side of `x`. */
function lamp(j: Joiner, glow: Forge, x: number, half: number): void {
  const { steel } = paints;
  const wide = 0.15;
  j.group({ at: [x, CROWN, 0], turn: [PI / 2, 0, 0] }, () => {
    framed(j, steel, [
      [half + 0.045, wide + 0.045, 0.06, -0.004],
      [half + 0.045, wide + 0.045, 0.06, 0.014],
      [half + 0.036, wide + 0.036, 0.055, 0.024],
      [half + 0.008, wide + 0.008, 0.035, 0.026],
      [half, wide, 0.03, 0.02],
      [half, wide, 0.03, 0],
    ]);
    const count = Math.round(half / 0.24);
    for (let i = 0; i < count; i++) {
      const at = -half + (half * 2 * (i + 0.5)) / count;
      j.tube(
        steel,
        [
          [at, -wide - 0.012, 0.022],
          [at, -wide + 0.03, 0.036],
          [at, wide - 0.03, 0.036],
          [at, wide + 0.012, 0.022],
        ],
        0.006,
        { sides: 7 },
      );
    }
  });
  glow.box(0xffe2b4, [half * 2 + 0.01, 0.03, wide * 2 + 0.01], {
    at: [x, 2.372, 0],
    grain: 0,
  });
}

/** Where the water goes: slats of teak over a dark well with a rim of steel. */
function drain(j: Joiner, x: number, half: readonly [number, number]): void {
  const { steel, teak } = paints;
  const [long, wide] = half;
  j.sheet({ tint: 0x0d1215 }, (u, v) => [x + (u * 2 - 1) * long, 0.003, (1 - v * 2) * wide], 1, 1);
  j.group({ at: [x, 0, 0], turn: [-PI / 2, 0, 0] }, () => {
    framed(
      j,
      steel,
      [
        [long + 0.03, wide + 0.03, 0.05, 0],
        [long + 0.026, wide + 0.026, 0.046, 0.018],
        [long + 0.004, wide + 0.004, 0.024, 0.021],
        [long, wide, 0.02, 0.002],
      ],
      { steps: 3 },
    );
  });
  const count = Math.round((long * 2) / 0.082);
  const step = (long * 2) / count;
  for (let i = 0; i < count; i++)
    j.block({ ...teak, gloss: 0.3 }, [step - 0.022, 0.018, wide * 2 - 0.01], {
      at: [x - long + step * (i + 0.5), 0.014, 0],
      edge: 0.004,
      bare: '-y-z+z',
    });
}

/** Two pipes under the ceiling, in collars, with a ring of colour that says what is in them. */
function pipes(j: Joiner, from: number, to: number): void {
  const { steel, iron, orange, brass } = paints;
  const [r, y, z] = [0.044, 2.16, 0.8];
  for (const side of [-1, 1]) {
    const pipe: Look = side < 0 ? { ...paints.grey, tint: 0xb9c1ba } : steel;
    j.tube(
      pipe,
      [
        [from, y, side * z],
        [(from + to) / 2, y, side * z],
        [to, y, side * z],
      ],
      r,
      { sides: 16 },
    );
    const ring = (look: Look, x: number, wide: number, out: number) =>
      j.turned(
        look,
        [
          [r, -wide / 2],
          [r + out, -wide / 2 + 0.003],
          [r + out, wide / 2 - 0.003],
          [r, wide / 2],
        ],
        { sides: 16, at: [x, y, side * z], turn: [0, 0, PI / 2] },
      );
    for (const end of [from, to]) ring(iron, end, 0.03, 0.022);
    for (const x of along(from + 0.3, to - 0.3, 1.1)) {
      ring(iron, x, 0.034, 0.008);
      j.block(iron, [0.03, 0.17, 0.02], { at: [x, y + 0.1, side * (z + 0.028)], edge: 0.003 });
    }
    ring(side < 0 ? orange : brass, (from + to) / 2 + 0.14, 0.07, 0.002);
  }
}

/** A rail of steel along one wall, for whoever is waiting for the water. */
function rail(j: Joiner, side: -1 | 1, from: number, to: number): void {
  const { steel } = paints;
  j.group({ turn: [0, side < 0 ? 0 : PI, 0] }, () => {
    const [a, b] = side < 0 ? [from, to] : [-to, -from];
    j.tube(
      steel,
      [
        [a, 0.9, 0.062 - ASIDE],
        [(a + b) / 2, 0.9, 0.062 - ASIDE],
        [b, 0.9, 0.062 - ASIDE],
      ],
      0.019,
      { sides: 12 },
    );
    for (const x of [a + 0.1, (a + b) / 2, b - 0.1]) bracket(j, steel, [x, 0.9, -ASIDE], 0.062);
  });
}

/** Something wound up, on a hook on the wall at +Z or -Z. */
function coil(
  j: Joiner,
  look: Look,
  [x, y, z]: Triple,
  { r, thick, turns, side }: { r: number; thick: number; turns: number; side: -1 | 1 },
): void {
  const steps = 26 * turns;
  const line = Array.from({ length: steps + 1 }, (_, i): Triple => {
    const angle = (i / 26) * 2 * PI + PI / 2;
    const far = r + 0.008 * sin(i * 0.7) + (i / steps) * thick;
    return [
      x + cos(angle) * far,
      y + sin(angle) * far * 1.08,
      z - side * thick * 1.7 * ((i / steps) * turns - turns / 2),
    ];
  });
  j.tube(look, line, thick, { sides: 8 });
  const { brass } = paints;
  j.tube(
    brass,
    through(
      [
        [x, y + r * 1.02, side * ASIDE],
        [x, y + r * 0.98, z - side * 0.02],
        [x, y + r * 0.98, z - side * (thick * turns + 0.03)],
        [x, y + r * 1.2, z - side * (thick * turns + 0.045)],
      ],
      8,
    ),
    0.008,
    { sides: 8 },
  );
}

/** The chamber of an airlock. Its shower is hung on it elsewhere. */
export function airlockInside(fit: (j: Joiner) => void): Inside {
  const [j, glow] = [new Joiner(), new Forge(0)];
  const tube = { reach: 1.5, wet: true };
  const inner = innerOf(tube);
  shell(j, tube, false);
  planks(j, -inner - FOOT, inner + FOOT);
  drain(j, 0, [0.45, 0.45]);
  pipes(j, -1.15, 1.15);
  rail(j, -1, -0.85, 0.85);
  lamp(j, glow, 0, 0.7);
  fit(j);
  return { cabin: j.bake(lampsOf(1.5, false), roomAir), glow };
}

/** A dock ends in a hatch with a wide pane, in a frame that is dogged shut. */
export function dockInside(fit: (j: Joiner) => void): Inside {
  const [j, glow] = [new Joiner(), new Forge(0)];
  const tube = { reach: 1.5, wet: true };
  const inner = innerOf(tube);
  shell(j, tube, false);
  planks(j, -inner - FOOT, inner + FOOT);
  drain(j, 0.7, [0.45, 0.65]);
  pipes(j, -1.15, 1.15);
  rail(j, -1, -0.85, 0.85);
  lamp(j, glow, -0.1, 0.7);
  hatch(j);
  // The lead that charges whatever lies in the berth.
  coil(j, { ...paints.orange, of: made.leather, gloss: 0.3 }, [0.6, 1.6, 0.925], {
    ...{ r: 0.135, thick: 0.013, turns: 3, side: 1 },
  });
  fit(j);
  return { cabin: j.bake(lampsOf(1.5, false), roomAir), glow };
}

function hatch(j: Joiner): void {
  const { grey, orange, steel, rubber, brass, cream } = paints;
  const face = 1.39;
  const half = DOOR_HALF;
  // What is behind the gaps, clear of the pane.
  const back = (y0: number, y1: number) =>
    j.sheet(
      { ...rubber, dim: 0.5 },
      (u, v) => [face + 0.02, y0 + (y1 - y0) * v, -half + 2 * half * u],
      1,
      1,
    );
  back(0, 0.99);
  back(1.93, 2.2);
  const on = (s: number, y: number, deep: number): Triple => [face + deep, y, s];
  const edge = half - 0.006;
  plate(j, cream, [-edge, edge, 0.012, 0.915], [-0.4, 0, 0.4], on, 0.05);
  j.block(orange, [0.02, 0.05, half * 2 - 0.008], {
    at: [face + 0.007, 0.948, 0],
    edge: 0.008,
    cells: [1, 1, 4],
    bare: '+x',
  });
  plate(j, cream, [-edge, edge, 1.985, 2.192], [-0.4, 0, 0.4], on, 0.04);
  j.group({ at: [face, 1.48, 0], turn: [0, -PI / 2, 0] }, () => {
    framed(j, grey, [
      [edge, 0.5, 0.05, -0.02],
      [edge, 0.5, 0.05, 0.012],
      [edge - 0.008, 0.492, 0.045, 0.02],
      [0.672, 0.43, 0.13, 0.02],
      [0.668, 0.426, 0.126, 0.04],
      [0.66, 0.418, 0.12, 0.046],
      [0.64, 0.398, 0.11, 0.046],
      [0.632, 0.39, 0.105, 0.036],
      [0.632, 0.39, 0.105, -0.03],
    ]);
    framed(j, { ...rubber, dim: 0.8 }, [
      [0.633, 0.391, 0.105, -0.028],
      [0.62, 0.378, 0.095, -0.038],
      [0.624, 0.382, 0.095, -0.05],
    ]);
    for (const [x, y] of [
      ...[-0.6, -0.36, -0.12, 0.12, 0.36, 0.6].flatMap((t) => [-1, 1].map((s) => [t, s * 0.462])),
      ...[-0.24, 0, 0.24].flatMap((t) => [-1, 1].map((s) => [s * 0.735, t])),
    ] as [number, number][])
      nut(j, steel, { at: [x, y, 0.02], turn: [PI / 2, 0, 0] });
    for (const side of [-1, 1])
      for (const y of [-0.2, 0.2])
        clamp(j, {
          at: [side * 0.655, y, 0.05],
          turn: [PI / 2, side > 0 ? -PI / 2 : PI / 2, 0],
        });
  });
  // The wheel that undoes it.
  j.group({ at: [face, 0.5, 0], turn: [0, 0, PI / 2] }, () => {
    j.turned(
      grey,
      [
        [0.105, 0],
        [0.1, 0.012],
        [0.05, 0.02],
        [0.032, 0.026],
        [0.028, 0.07],
        [0.036, 0.078],
        [0.034, 0.094],
        [0, 0.1],
      ],
      { sides: 26 },
    );
    const round = Array.from({ length: 33 }, (_, i): Triple => {
      const a = (i / 32) * 2 * PI;
      return [cos(a) * 0.17, 0.086, sin(a) * 0.17];
    });
    j.tube(orange, round, 0.0145, { sides: 10, ring: true });
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * 2 * PI + 0.3;
      j.tube(
        steel,
        [
          [cos(a) * 0.028, 0.084, sin(a) * 0.028],
          [cos(a) * 0.16, 0.086, sin(a) * 0.16],
        ],
        0.0085,
        { sides: 8, open: true },
      );
    }
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * 2 * PI;
      nut(j, brass, { at: [cos(a) * 0.078, 0.014, sin(a) * 0.078] });
    }
  });
}

/** A chamber by itself, `middle` metres along X from where it is drawn, and all that is fixed in it. */
export function podInside(reach: number, middle: number, fit: (j: Joiner) => void): Inside {
  const [j, glow] = [new Joiner(), new Forge(0)];
  const tube = { reach, wet: true };
  const inner = innerOf(tube);
  j.group({ at: [middle, 0, 0] }, () => {
    shell(j, tube, false);
    planks(j, -inner - FOOT, inner + FOOT);
  });
  drain(j, 0.7, [0.45, 0.45]);
  pipes(j, middle - 1.75, middle + 1.75);
  rail(j, 1, -2.1, -0.2);
  lamp(j, glow, -0.7, 1.2);
  pumpPanel(j, glow);
  // Rope, and a bag of canvas with a flap.
  coil(j, { ...paints.sand, tint: 0xc9a56a }, [-0.5, 1.5, -0.92], {
    ...{ r: 0.14, thick: 0.013, turns: 3, side: -1 },
  });
  satchel(j, [-1.1, 1.5, -0.905]);
  fit(j);
  return { cabin: j.bake(lampsOf(reach, false, middle), roomAir), glow };
}

/** What works the pump. Its lever is drawn by itself, because it moves. */
function pumpPanel(j: Joiner, glow: Forge): void {
  const { iron, brass, steel, rubber, cream, orange } = paints;
  const [x, y] = [0.75, 1.32];
  j.block({ ...iron, tint: 0x4d5f6a, gloss: 0.45 }, [0.5, 0.62, 0.08], {
    at: [x, y, 0.95],
    edge: 0.016,
    steps: 3,
    bare: '+z',
  });
  j.group({ at: [x, y, 0.91], turn: [0, PI, 0] }, () => {
    for (const a of [-1, 1])
      for (const b of [-1, 1])
        j.screw(steel, 0.011, { at: [a * 0.218, b * 0.278, 0], turn: [PI / 2, 0, 0] });
    // Round the screen, the slot of the lever, and three lamps.
    const at = (px: number, py: number) => ({ at: [x - px, py - y, 0] as Triple, steps: 3 });
    framed(
      j,
      brass,
      [
        [0.122, 0.082, 0.024, 0],
        [0.118, 0.078, 0.022, 0.012],
        [0.104, 0.064, 0.012, 0.014],
        [0.1, 0.06, 0.008, 0.004],
      ],
      at(0.84, 1.45),
    );
    framed(
      j,
      steel,
      [
        [0.052, 0.17, 0.05, 0],
        [0.049, 0.167, 0.047, 0.008],
        [0.036, 0.154, 0.034, 0.008],
        [0.034, 0.152, 0.032, 0.0005],
      ],
      at(0.62, 1.32),
    );
    j.block({ ...rubber, gloss: 0 }, [0.066, 0.3, 0.002], { ...at(0.62, 1.32), edge: 0 });
    // Up and down, as it says beside the lever: a mark of either colour.
    for (const [py, tint] of [
      [1.52, orange],
      [1.12, cream],
    ] as const)
      j.block(tint, [0.05, 0.012, 0.003], { ...at(0.62, py), edge: 0 });
    for (let i = 0; i < 3; i++)
      j.turned(
        steel,
        [
          [0.031, 0],
          [0.03, 0.008],
          [0.025, 0.009],
          [0.024, 0.002],
        ],
        { ...at(0.78 + i * 0.07, 1.22), sides: 16, turn: [PI / 2, 0, 0] },
      );
    // A plate that says what it is, in two lines.
    j.block(cream, [0.2, 0.05, 0.004], { ...at(0.85, 1.1), edge: 0.001 });
    for (const [py, wide] of [
      [1.11, 0.15],
      [1.092, 0.1],
    ] as const)
      j.block({ tint: 0x2a333a }, [wide, 0.006, 0.0055], { ...at(0.85, py), edge: 0 });
  });
  glow.box(0x8df1ff, [0.2, 0.12, 0.006], { at: [0.84, 1.45, 0.906], grain: 0 });
  for (const [i, tint] of [0x86f3c8, 0xffdc97, 0xff8a5a].entries())
    glow.tube(tint, 0.022, 0.022, 0.012, 14, {
      at: [0.78 + i * 0.07, 1.22, 0.906],
      turn: [PI / 2, 0, 0],
      grain: 0,
    });
}

function satchel(j: Joiner, at: Triple): void {
  const { sea, hide, brass } = paints;
  j.group({ at }, () => {
    j.cushion({ ...sea, tint: 0x4f6f80 }, [0.44, 0.3, 0.15], { full: 5, bare: '-z' });
    // Its flap hangs over the front.
    j.sheet(
      { ...sea, tint: 0x456474 },
      (u, v) => {
        const t = v * 1.2 - 0.2;
        const across = (u - 0.5) * 0.446;
        const bow = 1 - (abs(u - 0.5) * 2) ** 6;
        return t < 0
          ? [across, 0.152 * bow + 0.002, 0.075 + t * 0.65]
          : [across, 0.15 - t * 0.18, 0.068 + 0.014 * bow];
      },
      8,
      [1, 0.75, 0.5, 0.25, 0.17, 0].map((v) => v),
      { both: true, size: [0.44, 0.25] },
    );
    for (const x of [-0.12, 0.12]) {
      j.block(hide, [0.028, 0.17, 0.005], { at: [x, 0, 0.087], edge: 0.002, bare: '-z' });
      framed(
        j,
        brass,
        [
          [0.021, 0.015, 0.005, 0],
          [0.021, 0.015, 0.005, 0.005],
          [0.015, 0.009, 0.003, 0.005],
          [0.015, 0.009, 0.003, 0],
        ],
        { at: [x, -0.045, 0.089], steps: 2 },
      );
    }
    // By its handle, from a peg.
    j.tube(
      hide,
      through(
        [
          [-0.09, 0.14, 0],
          [-0.05, 0.2, 0],
          [0.05, 0.2, 0],
          [0.09, 0.14, 0],
        ],
        10,
      ),
      0.009,
      { sides: 7 },
    );
    j.tube(
      brass,
      [
        [0, 0.192, -0.095],
        [0, 0.192, 0.02],
      ],
      0.01,
      { sides: 9 },
    );
  });
}
