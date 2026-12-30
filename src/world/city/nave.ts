import type { Vec2, Vec3 } from '../../contracts';
import { skylights } from './courts';
import { laid, type Row, type Surface } from './laid';
import { roll, tone, type Mason } from './mason';
import { bowed, order, type Bow } from './order';
import { pierced } from './pierced';
import { archive, ROOF } from './plan';
import { track, voussoirs } from './voussoirs';

const { abs, cos, floor, hypot, max, min, PI, sin, sqrt } = Math;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

const [x0, z0] = archive.min;
const [x1, z1] = archive.max;
const F = archive.floor;
/** Level from which its three vaults rise, and the level of their long flat crowns. */
const SPRING = F + 7.5;
const CROWN = archive.ceiling - 0.1;
/** Half of the width of a crown. The slots of daylight are cut in these. */
const FLAT = 2;
/** Half as thick as the arcades are. */
const THICK = 0.75;
/** Where the crown of each vault runs, and the arcades that they share. */
const crowns = [262, 280, 298] as const;
export const arcades = [
  { x: 271, piers: [178, 196.2, 206, 218] },
  { x: 289, piers: [178, 192, 206, 218] },
] as const;

/** Inside it is dark, so its stone is the palest there is in the city. */
const paints = [0x6f6884, 0x7a738e, 0x857e98, 0x777089] as const;
const paint = (chance: number) => paints[floor(chance * 3.99)] ?? tone.slate;

/** Half of a vault: `t` runs from where it springs to the edge of its crown. */
const rising = (t: number, full: number): Vec2 => [
  1 - cos((t * PI) / 2) ** (2 / full),
  sin((t * PI) / 2) ** (2 / full),
];

/**
 * A section through a vault, from its western spring to its eastern one. It comes up full and round
 * on one side, and falls away flatter on the other, like a wave.
 */
function section(crown: number): Vec2[] {
  const i = crowns.indexOf(crown as (typeof crowns)[number]);
  const west = i ? (arcades[i - 1]?.x ?? 0) + THICK : x0;
  const east = i < 2 ? (arcades[i]?.x ?? 0) - THICK : x1;
  const steps = 6;
  const tall = CROWN - SPRING;
  const up = Array.from({ length: steps + 1 }, (_, k): Vec2 => {
    const [a, b] = rising(k / steps, 2.4);
    return [mix(west, crown - FLAT, a), SPRING + tall * b];
  });
  const down = Array.from({ length: steps + 1 }, (_, k): Vec2 => {
    const [a, b] = rising(k / steps, 1.75);
    return [mix(east, crown + FLAT, a), SPRING + tall * b];
  });
  return [...up, ...down.reverse()];
}

/** How high the vaults are over a place between the walls. */
function under(x: number): number {
  for (const crown of crowns) {
    const line = section(crown);
    const next = line.findIndex(([at]) => at >= x);
    const [a, b] = [line[next - 1], line[next]];
    if (a && b) return mix(a[1], b[1], (x - a[0]) / (b[0] - a[0] || 1));
  }
  return SPRING;
}

function vaults(m: Mason) {
  crowns.forEach((crown, n) => {
    const line = section(crown);
    const far = [0];
    line.forEach((p, i) => {
      const last = line[i - 1];
      if (last) far.push((far[i - 1] ?? 0) + hypot(p[0] - last[0], p[1] - last[1]));
    });
    /** Which way is down into the hall, at a corner of the section. */
    const down = (i: number): Vec2 => {
      const [a, b] = [line[max(0, i - 1)], line[min(line.length - 1, i + 1)]];
      if (!a || !b) return [0, -1];
      const run = hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return [(b[1] - a[1]) / run, -(b[0] - a[0]) / run];
    };
    const face: Surface = (s, up, out) => {
      const i = max(
        1,
        min(
          far.length - 1,
          far.findIndex((metres) => metres >= up - 1e-6),
        ),
      );
      const j = up > (far.at(-1) ?? 0) ? far.length - 1 : i;
      const [a = [0, 0], b = [0, 0]] = [line[j - 1], line[j]];
      const k = (up - (far[j - 1] ?? 0)) / ((far[j] ?? 1) - (far[j - 1] ?? 0) || 1);
      const [p, q] = [down(j - 1), down(j)];
      const c = max(0, min(1, k));
      return [
        mix(a[0], b[0], k) + mix(p[0], q[0], c) * out,
        mix(a[1], b[1], k) + mix(p[1], q[1], c) * out,
        z0 + s,
      ];
    };
    const rows = far.slice(1).map((high, i): Row => ({ low: far[i] ?? 0, high }));
    const level = line.findIndex(([x]) => abs(x - crown + FLAT) < 1e-6);
    const [low, high] = [far[level] ?? 0, far[level + 1] ?? 0];
    laid(m, face, {
      ...{ from: 0, to: z1 - z0, rows, wide: [2.4, 4.4], seed: n + 3, wear: 0.05, lost: 0 },
      gaps: skylights
        .filter(({ min: [x] }) => abs(x + FLAT - crown) < 0.1)
        .map(({ min: [, from], max: [, to] }) => ({ from: from - z0, to: to - z0, low, high })),
      colour: (row, chance) =>
        row === level ? (chance > 0.5 ? 0x8f88a1 : 0x867e98) : paint(chance),
    });
  });

  // The slots go up to the day between walls of their own, with a curb round them on the roof.
  for (const { min: a, max: b } of skylights) {
    const [w, d] = [b[0] - a[0], b[1] - a[1]];
    const sides: readonly (readonly [number, (s: number, out: number) => Vec2])[] = [
      [d, (s, out) => [a[0] + out, b[1] - s]],
      [d, (s, out) => [b[0] - out, a[1] + s]],
      [w, (s, out) => [a[0] + s, a[1] + out]],
      [w, (s, out) => [b[0] - s, b[1] - out]],
    ];
    sides.forEach(([long, on], i) => {
      laid(
        m,
        (s, y, out) => {
          const [x, z] = on(s, out);
          return [x, y, z];
        },
        {
          ...{ from: 0, to: long, wide: [1.9, 3.6], seed: a[0] + i, lost: 0 },
          rows: [CROWN + 0.04, 30.3, 32.2, ROOF + 0.1]
            .map((high, k, own): Row => ({ low: own[k - 1] ?? 0, high }))
            .slice(1),
          colour: (_, chance) => paint(chance),
        },
      );
    });
    const [x, z] = [a[0] + w / 2, a[1] + d / 2];
    for (const s of [-1, 1]) {
      pierced(m, (u, y, v) => [x + s * (w / 2 + 0.36 + v), y, z - s * u], {
        ...{ half: d / 2 + 0.75, deep: 0.36, foot: ROOF - 0.2, skirt: 0.1, seed: s + x },
        top: (u) => ROOF + 0.75 + 0.35 * max(0, u / d) ** 2,
        levels: [ROOF - 0.2, ROOF + 0.35, ROOF + 0.75],
        ...{ wide: [2, 3.8], paints: [tone.slate, 0x5f5a74, 0x6c6680] },
      });
      m.block([x, ROOF + 0.3, z + s * (d / 2 + 0.3)], [w / 2 + 0.1, 0.4, 0.3], tone.pale);
    }
    // Slats across it: daylight comes down, and nobody else does.
    const many = Math.round(d / 0.86);
    for (let k = 0; k < many; k++) {
      const at = a[1] + ((k + 0.5) * d) / many;
      const slat = (side: number): Vec3[] =>
        [
          [-0.02, 0.34],
          [-0.12, 0.3],
          [0.02, -0.3],
          [0.12, -0.26],
        ].map(([u = 0, y = 0]) => [x + side * (w / 2 + 0.08), ROOF + 0.12 + y, at + u]);
      m.chain([slat(-1), slat(1)], () => tone.alloy);
    }
  }
}

/** Between two places along an arcade, an arch, or half of one that comes down from a wall. */
interface Span {
  readonly from: number;
  readonly to: number;
  readonly half: boolean;
}
const PIER = 1.2;
const FOOT = F + 3.3;
const RING = 0.72;
function soffit(z: number, { from, to, half }: Span): number {
  const t = half
    ? max(0, min(1, (z - from) / (to - from)))
    : max(-1, min(1, (2 * z - from - to) / (to - from)));
  // Each is steeper on one side, the way that everything there leans.
  const own = half ? t : t - 0.16 * (1 - t * t);
  const rise = min(3.2, half ? 3.2 : (to - from) * 0.42);
  return FOOT + rise * sqrt(max(0, 1 - own * own));
}

/** A row of piers with arches from one to the next. The vaults on both sides stand on it. */
function arcade(m: Mason, x: number, piers: readonly number[], n: number) {
  const spans = [z0, ...piers].map((from, i): Span => {
    const to = piers[i] ?? z1;
    return {
      from: i ? from + PIER : from,
      to: i < piers.length ? to - PIER : to + PIER,
      half: i === 0,
    };
  });
  for (const [i, span] of spans.entries()) {
    const { from, to, half } = span;
    const steps = 18;
    const line = Array.from({ length: steps + 1 }, (_, k): Vec3 => {
      const t = half ? sin((k / steps) * (PI / 2)) : (1 - cos((k / steps) * PI)) / 2;
      const z = mix(from, to, t);
      return [x, soffit(z, span), z];
    }).filter(([, , z]) => z <= z1 + 0.2);
    const way = track(line, [1, 0, 0]);
    const up = way.at(way.long / 3).u[1] > 0 ? 1 : -1;
    const cuts = [0];
    while ((cuts.at(-1) ?? 0) < way.long - 1.4)
      cuts.push((cuts.at(-1) ?? 0) + 0.8 + 0.6 * roll(cuts.length, n, i));
    cuts.push(way.long);
    voussoirs(
      m,
      way,
      () =>
        [
          [RING, -THICK - 0.1],
          [RING, THICK + 0.1],
          [-0.02, THICK + 0.1],
          [-0.1, THICK - 0.05],
          [-0.1, 0.05 - THICK],
          [-0.02, -THICK - 0.1],
        ].map(([r = 0, v = 0]): Vec2 => [up * r, up * v]),
      {
        ...{ cuts, colour: (k) => (k % 2 ? 0x9189a2 : 0x857d97), wear: 0.12 },
        ...{ mortar: 0x4a455c, joint: 0.008 },
      },
    );
  }
  // What the stones over the arches stand on.
  const over = (z: number) => {
    const span = spans.find(({ from, to }) => z > from - 0.01 && z < to);
    return span ? soffit(z, span) + RING - 0.12 : FOOT;
  };
  const levels = [FOOT - 0.05, FOOT + 1.3, FOOT + 2.7, SPRING - 0.09];
  for (const side of [-1, 1])
    laid(
      m,
      (s, y, out) => {
        const z = side > 0 ? z1 - s : z0 + s;
        return [x + side * (THICK + out), max(y, min(over(z), SPRING - 0.02)), z];
      },
      {
        ...{ from: 0, to: z1 - z0, wide: [1.5, 3], seed: x + side, lost: 0 },
        rows: [
          ...levels.slice(1).map((high, i): Row => ({ low: levels[i] ?? 0, high })),
          { low: SPRING - 0.09, high: SPRING, line: true, wide: [3, 6] },
        ],
        bends: (from, to) =>
          Array.from({ length: floor((to - from) / 0.9) }, (_, i) => from + (i + 1) * 0.9).filter(
            (s) => s < to - 0.3,
          ),
        hidden: (s, y) => over(side > 0 ? z1 - s : z0 + s) > y - 0.03,
        colour: (row, chance) =>
          row === 3 ? (chance > 0.4 ? tone.alloy : tone.bright) : paint(chance),
      },
    );
  for (const z of piers)
    pierced(m, (u, y, v) => [x + v, y, z - u], {
      ...{ half: 1.5, deep: THICK + 0.16, foot: F - 0.3, skirt: 0.34, seed: z + x },
      ...{ top: () => FOOT, levels: [F - 0.3, F + 0.75, F + 2.1, FOOT], wide: [1.3, 2.6], paints },
    });
}

/** The way in from the court, and the one from the steps below. */
const great: Bow = { middle: 273, foot: F - 0.2, wide: 3.75, high: 6, square: 4.4 };
const low: Bow = { middle: 186, foot: F - 0.2, wide: 2.3, high: 4.3, square: 4.4 };

function walls(m: Mason) {
  const heights = [F - 0.2, F + 1.3, F + 2.7, F + 4.35, F + 5.9, SPRING - 0.09];
  const lower: readonly Row[] = [
    ...heights.slice(1).map((high, i): Row => ({ low: heights[i] ?? 0, high })),
    { low: SPRING - 0.09, high: SPRING, line: true, wide: [3, 6] },
  ];
  const colour = (row: number, chance: number) =>
    row === 5 ? (chance > 0.4 ? tone.alloy : tone.bright) : paint(row ? chance : chance * 0.5);
  // They stand clear of the rock, and out a little further where the damp has been at their foot.
  const foot = (y: number) => 0.3 + 0.16 * max(0, 1 - (y - F) / 0.9) ** 2;
  for (const side of [-1, 1])
    laid(
      m,
      (s, y, out) => [
        side < 0 ? x0 + foot(y) + out : x1 - foot(y) - out,
        y,
        side < 0 ? z1 - s : z0 + s,
      ],
      {
        ...{
          from: 0,
          to: z1 - z0,
          rows: lower,
          wide: [2.1, 4.2],
          seed: 20 + side,
          colour,
          lost: 0,
        },
        gaps: side < 0 ? [{ from: z1 - 188.4, to: z1 - 183.6, low: F - 1, high: F + 4.2 }] : [],
      },
    );
  // The ends go on up behind the vaults.
  const tall = 1.4;
  const upper = Array.from({ length: 5 }, (_, i): Row => {
    const base = SPRING + i * tall;
    return { low: base, high: base + tall };
  });
  for (const side of [-1, 1]) {
    const along = (s: number) => (side < 0 ? x0 + s : x1 - s);
    laid(m, (s, y, out) => [along(s), y, side < 0 ? z0 + foot(y) + out : z1 - foot(y) - out], {
      ...{ from: 0, to: x1 - x0, rows: [...lower, ...upper], seed: 30 + side, colour, lost: 0 },
      wide: [2.1, 4.2],
      hidden: (s, y) => y > SPRING + 0.1 && under(along(s)) < y - tall,
      gaps: side < 0 ? [{ from: 269.14 - x0, to: 276.86 - x0, low: F - 1, high: F + 6 }] : [],
    });
  }
}

const OUTSIDE = 163.35;
/**
 * Five orders of stone round the way in, one behind the other. Each goes higher than the one inside
 * it and leans further over, so that they open like the layers of the ground.
 */
function portal(m: Mason) {
  const onto = (u: number, y: number, into: number): Vec3 => [546 - u, y, 166 - into];
  const orders = Array.from({ length: 5 }, (_, i): Bow => {
    return {
      ...{ middle: 273, foot: F - 0.2, wide: 3.75 + 0.24 * i, high: 6 + 2.35 * i + 0.12 * i * i },
      ...{ square: 4.4 - 0.45 * i, aside: 0.32 * i },
    };
  });
  const [side, top] = [4.96, 34.4];
  /** From the last bow straight on to the edge of the wall. */
  const last = orders[4] ?? great;
  const heart: Vec2 = [273, F + 8];
  const edge = (t: number): Vec2 => {
    const [u, y] = bowed(last, t);
    const [du, dy] = [u - heart[0], y - heart[1]];
    const k = min(side / (abs(du) || 1e-6), dy > 0 ? (top - heart[1]) / dy : 1e6);
    return dy > 0 ? [heart[0] + du * k, heart[1] + dy * k] : [heart[0] + Math.sign(du) * side, y];
  };
  // Where that turns the corners of the wall.
  const corners = [0, 1].map((right) => {
    let [a, b] = right ? [1, 0.5] : [0, 0.5];
    for (let i = 0; i < 30; i++) {
      const t = (a + b) / 2;
      if (edge(t)[1] < top - 1e-4) a = t;
      else b = t;
    }
    return b;
  });
  const shades = [0x9790a6, 0x7f7892, 0x6f6884, 0x5f5a74, 0x524d66];
  const deep = (166 - OUTSIDE) / 5;
  orders.forEach((bow, i) => {
    const next = orders[i + 1];
    const shade = shades[i] ?? tone.slate;
    order(m, onto, bow, next ?? edge, {
      front: deep * (i + 1),
      deep: deep + 0.05,
      paints: [shade, shade + 0x060607, shade - 0x050506],
      broad: i < 2 ? 1 : 2,
      ...{ wide: [1.1, 2.1], seed: i + 2, bends: next ? [] : corners },
    });
  });
  // One line of metal in the third of them.
  const [a, b] = [orders[2], orders[3]];
  if (a && b)
    thread(m, 0.12, 0.88, (t) => {
      const [p, q] = [bowed(a, t), bowed(b, t)];
      return onto(mix(p[0], q[0], 0.5), mix(p[1], q[1], 0.5), deep * 3 + 0.02);
    });
  pierced(m, (u, y, v) => [273 - u, y, 164.7 - v], {
    ...{ half: side + 0.3, deep: 1.42, foot: 33.4, skirt: 0, seed: 9 },
    top: (u) => 35 + 0.75 * ((u + 5) / 10) ** 2,
    levels: [33.4, 34.35, 35],
    ...{ wide: [2, 3.6], paints: [tone.slate, 0x5f5a74, 0x6c6680] },
  });

  // Both ways in from inside.
  const pale = [0x9790a6, 0x8c849c, 0x857e98];
  const wider = (bow: Bow, by: number, over: number): Bow => ({
    ...bow,
    ...{ wide: bow.wide + by, high: bow.high + over },
  });
  order(m, (u, y, into) => [u, y, 166 + into], great, wider(great, 1.05, 0.62), {
    ...{ front: 0.56, deep: 0.62, paints: pale, wide: [1, 1.9], seed: 8 },
  });
  order(m, (u, y, into) => [252 + into, y, 372 - u], low, wider(low, 0.85, 0.9), {
    ...{ front: 0.56, deep: 2.4, paints: pale, wide: [0.9, 1.6], seed: 9 },
  });
}

/** A line of metal let in along a curve. */
export function thread(m: Mason, from: number, to: number, on: (t: number) => Vec3, many = 26) {
  let last = on(from);
  for (let i = 1; i <= many; i++) {
    const next = on(mix(from, to, i / many));
    m.rod(last, next, 0.045, tone.alloy, { sides: 5 });
    last = next;
  }
}

/** The hall under the roof court: three long vaults like waves, on two rows of leaning arches. */
export function buildNave(m: Mason) {
  vaults(m);
  for (const [n, { x, piers }] of arcades.entries()) arcade(m, x, piers, n);
  walls(m);
  portal(m);
}
