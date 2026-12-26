import type { Vec2, Vec3 } from '../../contracts';
import { hoop } from '../city/hoop';
import { among, corner, laid, rows } from '../city/laid';
import type { Mason } from '../city/mason';
import { track, voussoirs, type Outline } from '../city/voussoirs';
import { loggia } from './plan';
import { ceiling, course, frame, onto, rib, walls } from './room';
import { flags, marks, old, pick } from './stone';

const { abs, cos, exp, floor, max, min, PI, sin } = Math;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Levels under the room and how far out over the sea its footing stands at each of them. */
const lean: readonly Vec2[] = [
  [-2.9, -93.9],
  [-1.6, -94.9],
  [-0.2, -96.2],
  [1.1, -97.6],
  [2.2, -98.8],
  [3.2, -99.6],
  [3.9, -100],
  [4.44, -100.05],
];
/** It runs this far back, well into the rock. */
const BACK = -88;
const [x0, x1] = [loggia.min[0] - 0.7, loggia.max[0] + 0.7];
/** The front of it at a level, in one long curve. */
const front = (level: number) => {
  let i = 1;
  while (i < lean.length - 1 && (lean[i]?.[0] ?? 0) < level) i++;
  const at = (k: number) => lean[max(0, min(lean.length - 1, k))] ?? [0, 0];
  const [p, a, b, q] = [at(i - 2), at(i - 1), at(i), at(i + 1)];
  const t = max(0, min(1, (level - a[0]) / (b[0] - a[0])));
  const bend =
    (2 * a[1] +
      (b[1] - p[1]) * t +
      (2 * p[1] - 5 * a[1] + 4 * b[1] - q[1]) * t * t +
      (3 * a[1] - p[1] - 3 * b[1] + q[1]) * t ** 3) /
    2;
  return bend;
};

/**
 * What carries the room: stones that stand further and further out of the cliff in one curve, like
 * the underside of a boat, and three consoles that run up it.
 */
function footing(m: Mason) {
  const turn = 1.5;
  const [low, high] = [-2.9, 4.44];
  /** Along the west side, round to the front, and back along the east side. */
  const side = 10;
  const arc = (turn * PI) / 2;
  const wide = x1 - x0 - 2 * turn;
  const long = 2 * (side + arc) + wide;
  const plan = (s: number, level: number, out: number): Vec2 => {
    const face = front(level) + 0.45 * min(1, max(0, (3.3 - level) / 0.8));
    // The sides draw in below, like the front.
    const set = 0.16 * (-99.6 - min(-93, face));
    const inside = -set * -1 - out;
    const [a, b] = [x0 - inside, x1 + inside];
    if (s < side) return [a, face + turn + (side - s)];
    if (s < side + arc) {
      const t = (s - side) / turn;
      return [a + turn - turn * cos(t), face + turn - (turn + out) * sin(t)];
    }
    if (s <= side + arc + wide)
      return [mix(a + turn, b - turn, (s - side - arc) / wide), face - out];
    if (s < side + 2 * arc + wide) {
      const t = (s - side - arc - wide) / turn;
      return [b - turn + turn * sin(t), face + turn - (turn + out) * cos(t)];
    }
    return [b, face + turn + (s - side - 2 * arc - wide)];
  };
  laid(
    m,
    (s, up, out) => {
      const [x, z] = plan(s, up, out);
      return [x, up, min(BACK, z)];
    },
    {
      ...{ from: 0, to: long, wide: [1.5, 2.8], seed: 9, lost: 0.015, wear: 0.16, proud: 0.09 },
      rows: [
        { low, high: -1.75, bends: 2 },
        { low: -1.75, high: -0.7, bends: 2 },
        { low: -0.7, high: 0.42, bends: 2 },
        { low: 0.42, high: 1.32, bends: 2 },
        { low: 1.32, high: 2.36, bends: 2 },
        { low: 2.36, high: 3.32, bends: 2 },
        { low: 3.32, high: 3.41, line: true, wide: [1.8, 3.4] },
        { low: 3.41, high, bends: 2, wide: [2, 3.6] },
      ],
      bends: (a, b) => among([...corner(side, arc, 4), ...corner(side + arc + wide, arc, 4)], a, b),
      colour: (row, chance) => (row === 6 ? old.alloy : course(row + 1, chance)),
    },
  );
  // It is closed above and below.
  m.within([(x0 + x1) / 2, -95], () => {
    for (const [level, up] of [
      [high - 0.02, true],
      [low + 0.02, false],
    ] as const) {
      const ring = Array.from({ length: 29 }, (_, i): Vec3 => {
        const [x, z] = plan((i / 28) * long, level, -0.05);
        return [x, level, min(BACK, z)];
      });
      m.face(up ? ring.reverse() : ring, old.mid, [0.8]);
    }
  });
  // Three consoles, that swell towards the lip.
  for (const [i, x] of [x0 + 2.2, (x0 + x1) / 2 + 0.3, x1 - 2.4].entries()) {
    const points: Vec3[] = [];
    for (let k = 0; k <= 12; k++) {
      const level = mix(-3.3, 3.28, k / 12);
      points.push([x, level, front(level) + 0.3]);
    }
    const way = track(points, [1, 0, 0]);
    const sign = way.at(way.long / 2).u[2] < 0 ? 1 : -1;
    const outline: Outline = (metres) => {
      const t = metres / way.long;
      const [d, w] = [0.38 + 0.26 * t, 0.42 + 0.26 * t * t];
      const section: Vec2[] = [
        [d * sign, -w * 0.45],
        [d * sign, w * 0.45],
        [d * 0.4 * sign, w],
        [-0.5 * sign, w],
        [-0.5 * sign, -w],
        [d * 0.4 * sign, -w],
      ];
      return sign > 0 ? section : section.reverse();
    };
    const cuts = [0];
    while ((cuts.at(-1) ?? 0) < way.long - 1.9)
      cuts.push((cuts.at(-1) ?? 0) + 1.1 + 0.6 * pick(cuts.length, i, 2));
    voussoirs(m, way, outline, {
      cuts: [...cuts, way.long],
      colour: (k) => [0x6c7b80, 0x63727a, 0x74838a][floor(pick(k, i, 1) * 3)] ?? old.mid,
    });
  }
}

/** Two low walls with round tops along the edge, that go down towards the gap between them. */
function parapet(m: Mason) {
  const y = loggia.min[1];
  const z = loggia.min[2] - 0.7;
  for (const [from, to, worn] of [
    [loggia.min[0] - 0.1, -160.9, 0.1],
    [loggia.max[0] + 0.1, -159.1, 0.3],
  ] as const) {
    const s = Math.sign(to - from);
    const long = abs(to - from);
    const points = Array.from({ length: 11 }, (_, i): Vec3 => {
      const t = i / 10;
      return [from + s * long * t, y + 0.42 - 0.34 * t ** 7, z];
    });
    const way = track(points, [0, 0, s]);
    const up = way.at(1).u[1] > 0 ? 1 : -1;
    const outline: Outline = (metres) => {
      const t = metres / way.long;
      // Hollow where people leaned on it.
      const h = -worn * exp(-(((t - 0.45) / 0.16) ** 2));
      const section: Vec2[] = [
        [-0.53 * up, -0.3],
        [(h + 0.22) * up, -0.27],
        [(h + 0.37) * up, -0.17],
        [(h + 0.42) * up, 0],
        [(h + 0.37) * up, 0.17],
        [(h + 0.22) * up, 0.27],
        [-0.53 * up, 0.3],
      ];
      return up > 0 ? section : section.reverse();
    };
    const cuts = [0];
    while ((cuts.at(-1) ?? 0) < way.long - 2)
      cuts.push((cuts.at(-1) ?? 0) + 1.1 + 0.7 * pick(cuts.length, from, 1));
    voussoirs(m, way, outline, {
      ...{ cuts: [...cuts, way.long], bends: 2, slant: -0.18 * up, wear: 0.2 },
      colour: (k) => (pick(k, from, 2) > 0.5 ? old.pale : 0x7b8886),
    });
  }
}

/** An old marker with two blades, a tall one and a short one, and the sky due north between them. */
function marker(m: Mason) {
  const y = loggia.min[1];
  const [x, z] = [-156.6, loggia.min[2] + 2.2];
  const ring = (w: number, d: number, up: number, cut = 0.14): Vec3[] =>
    (
      [
        [-w, d - cut],
        [cut - w, d],
        [w - cut, d],
        [w, d - cut],
        [w, cut - d],
        [w - cut, -d],
        [cut - w, -d],
        [-w, cut - d],
      ] as const
    ).map(([u, v]) => [x + u, y + up, z + v]);
  m.mark('basin_northern_rim_datum');
  m.loft(
    [
      ring(0.8, 0.62, -0.06),
      ring(0.76, 0.58, 0.1),
      ring(0.63, 0.5, 0.2),
      ring(0.6, 0.5, 0.98),
      ring(0.66, 0.55, 1.06),
      ring(0.62, 0.51, 1.14),
    ],
    [old.deep, old.deep, old.deep, old.mid, old.mid],
  );
  for (const s of [-1, 1]) {
    const points = Array.from({ length: 7 }, (_, i): Vec3 => {
      const t = i / 6;
      return [x + s * 0.33 - 0.07 * t * t, y + 1.08 + (s < 0 ? 0.92 : 0.48) * t, z];
    });
    const way = track(points, [0, 0, 1]);
    const outline: Outline = (metres) => {
      const t = metres / way.long;
      const [w, d] = [0.24 - 0.05 * t, 0.42 - 0.1 * t * t];
      return [
        [w, -d * 0.6],
        [w, d * 0.6],
        [w * 0.4, d],
        [-w * 0.4, d],
        [-w, d * 0.6],
        [-w, -d * 0.6],
        [-w * 0.4, -d],
        [w * 0.4, -d],
      ];
    };
    const own = way.at(0.1).u[0];
    voussoirs(m, way, outline, {
      ...{ cuts: [0, way.long], bends: 3, slant: -0.16 * own, wear: 0.1, colour: () => old.mid },
    });
  }
  marks(m, [x, y + 0.56, z + 0.49], 0, 0.8);
  m.mark(null);
}

/** How the room looks from outside: like a loaf, with round shoulders of this size. */
const SHELL = 0.35;
const SHOULDER = 1.7;
const [w0, w1] = [loggia.min[0] - SHELL, loggia.max[0] + SHELL];
/** The top of it, so far along the front. */
const roof = (u: number) => {
  const off = max(0, SHOULDER - min(u - w0, w1 - u)) / SHOULDER;
  return loggia.max[1] + SHELL - SHOULDER * (1 - Math.sqrt(max(0, 1 - off * off)));
};

/** What somebody sees of its walls and its roof from the air and from the sea, where the rock ends. */
function outside(m: Mason) {
  const { min: low, max: high } = loggia;
  const foot = low[1] - 0.6;
  const tall = high[1] + SHELL - SHOULDER - foot;
  const arc = (SHOULDER * PI) / 2;
  const wide = w1 - w0 - 2 * SHOULDER;
  const long = 2 * (tall + arc) + wide;
  /** Up one side, over, and down the other. */
  const section = (s: number, out: number): Vec2 => {
    const r = SHOULDER + out;
    if (s < tall) return [w0 - out, foot + s];
    if (s < tall + arc) {
      const t = (s - tall) / SHOULDER;
      return [w0 + SHOULDER - r * cos(t), foot + tall + r * sin(t)];
    }
    if (s <= tall + arc + wide) return [w0 + SHOULDER + s - tall - arc, foot + tall + r];
    if (s < tall + 2 * arc + wide) {
      const t = (s - tall - arc - wide) / SHOULDER;
      return [w1 - SHOULDER + r * sin(t), foot + tall + r * cos(t)];
    }
    return [w1 + out, foot + tall - (s - tall - 2 * arc - wide)];
  };
  laid(
    m,
    (s, up, out) => {
      // It spreads towards the cliff like a root, and is lost in it.
      const rise = min(1, max(0, min(s, long - s)) / 2.6);
      const [x, y] = section(s, out + 2.6 * rise * (max(0, up - 1) / 10) ** 1.7);
      return [x, y, low[2] + up];
    },
    {
      ...{ from: 0, to: long, wide: [1.7, 3.3], wear: 0.16, seed: 52, proud: 0.08 },
      rows: rows(-0.05, 1.3, 2.4, 3.8, 5, 6.3, 7.8, 9.4, 11, 12.85),
      bends: (a, b) => among([...corner(tall, arc, 5), ...corner(tall + arc + wide, arc, 5)], a, b),
      colour: (_, chance) => course(1, chance),
    },
  );
}

/** The room with no fourth wall, and one long lid of stone over its view. */
export function buildLoggia(m: Mason) {
  const { min: low, max: high } = loggia;
  const y = low[1];
  footing(m);
  walls(m, loggia, { sides: ['east', 'west'], reach: 0.8, line: 1.95, seed: 6 });
  ceiling(m, loggia, false);
  outside(m);
  // Out over the edge. It comes down on the west side almost to the level of the eyes.
  frame(m, onto(loggia, 'north'), {
    ...{ from: low[0] + 0.75, to: high[0] - 0.75, low: y - 0.4, high: high[1] - 0.55, drop: 1.15 },
    ...{ sweep: [2.6, 5.2], half: 0.55, deep: 0.62, into: 0.22, long: [1.1, 2.1] },
    fill: roof,
    brim: 0.56,
  });
  for (const [i, z] of [-95.2, -91.6, -88.4].entries())
    rib(m, (s, up, on) => [low[0] + s, up, z + on], {
      ...{ wide: high[0] - low[0], top: high[1], reach: 0.8, foot: [1.9, 1.9], seed: i + 20 },
      ...{ half: 0.2, deep: 0.38 },
    });
  m.floor(
    [low[0], low[2] - 1],
    [high[0], high[2] + 1],
    y,
    (u, v) => max(abs(u + 160) - 0.56, low[2] + 0.4 - v),
    { ...flags, size: 1, deep: 0.5 },
  );
  parapet(m);
  marker(m);
  // One stone of the lid came down, and nobody took it away.
  hoop(
    m,
    (turn, out, up) => [
      -164.9 + (1.6 + out) * cos(turn),
      y + 0.2 + up + 0.1 * out,
      -98.6 + (1.6 + out) * sin(turn),
    ],
    {
      ...{ from: 0.55, to: 1.1, parts: 3, thick: 0.3, wide: 0.24, bevel: 0.16 },
      colour: () => 0x68777e,
    },
  );
}
