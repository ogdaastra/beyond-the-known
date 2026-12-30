import type { Vec2 } from '../../contracts';
import { among, corner, laid, rows, type Surface } from './laid';
import { roll, tone, type Mason } from './mason';
import { bowed, order, type Bow } from './order';
import { pierced } from './pierced';
import { archive, backWay, quay, VAULT } from './plan';
import { traced } from './stair';

const { floor, hypot, max, min, PI, sin, cos } = Math;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const paints = [0x5f5a74, 0x69627e, 0x625b77, 0x716a87] as const;
const paint = (chance: number) => paints[floor(chance * 3.99)] ?? tone.slate;
const pale = [0x857e98, 0x7a738e, 0x8c849c];

const [qx, qy, qz] = quay.at;
/** How far its walls stand from the middle of the quay, a hand before the rock. */
const WALL = quay.half - 0.2;
/** The passage from wall to wall, and from its steps to the top of it. */
const bore: Bow = { middle: 0, foot: -0.6, wide: 2.84, high: 5.1, square: 3.4 };
const wider = (bow: Bow, by: number, over: number): Bow => ({
  ...bow,
  ...{ wide: bow.wide + by, high: bow.high + over },
});

/** The back passage is a vault of cut stone that climbs with its steps and turns with them. */
function passage(m: Mason) {
  const way = traced(backWay);
  const [from, to] = [qz + WALL - (backWay.at[0]?.[2] ?? 0), way.long - 5.72];
  const line = Array.from({ length: 23 }, (_, i) => bowed(bore, i / 22));
  const far = [0];
  line.forEach(([u, y], i) => {
    const last = line[i - 1];
    if (last) far.push((far[i - 1] ?? 0) + hypot(u - last[0], y - last[1]));
  });
  const long = far.at(-1) ?? 1;
  const inward = (i: number): Vec2 => {
    const [a, b] = [line[max(0, i - 1)], line[min(line.length - 1, i + 1)]];
    if (!a || !b) return [0, -1];
    const run = hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(b[1] - a[1]) / run, -(b[0] - a[0]) / run];
  };
  const face: Surface = (s, up, out) => {
    const next = far.findIndex((metres) => metres >= up - 1e-6);
    const i = next < 0 ? far.length - 1 : max(1, next);
    const [a = [0, 0], b = [0, 0]] = [line[i - 1], line[i]];
    const k = (up - (far[i - 1] ?? 0)) / ((far[i] ?? 1) - (far[i - 1] ?? 0) || 1);
    const [p, q] = [inward(i - 1), inward(i)];
    const c = max(0, min(1, k));
    const u = mix(a[0], b[0], k) + mix(p[0], q[0], c) * out;
    const y = mix(a[1], b[1], k) + mix(p[1], q[1], c) * out;
    const { at, way: on } = way.spot(s);
    return [at[0] - on[1] * u, at[1] + y, at[2] + on[0] * u];
  };
  const turns = way.spots.map(({ s }) => s).filter((s) => s > from && s < to);
  const courses = 11;
  laid(m, face, {
    ...{ from, to, wide: [1.3, 2.6], seed: 61, lost: 0, proud: 0.035 },
    rows: rows(...Array.from({ length: courses + 1 }, (_, i) => (long * i) / courses)).map(
      (row) => ({ ...row, bends: 1 }),
    ),
    bends: (a, b) => among(turns, a, b),
    colour: (row, chance) => paint(0.6 * chance + 0.4 * roll(row, 5, 1)),
  });
  // Where it comes out behind the archive, the wall stands across it.
  const end = way.spot(to).at;
  const inner: Bow = { middle: 186, foot: archive.floor - 0.2, wide: 2.3, high: 4.3, square: 4.4 };
  const outer: Bow = { ...bore, middle: end[2], foot: end[1] + bore.foot };
  order(m, (u, y, into) => [252 - into, y, u], inner, wider(outer, 0.35, 0.3), {
    ...{ front: 252 - end[0] - 0.05, deep: 0.1, paints: pale, wide: [0.9, 1.6], seed: 10 },
  });
}

/** Cut stone on the rock round the quay, as far as the channel. */
function walls(m: Mason) {
  const turn = 1.7;
  const [west, north] = [qx - WALL, qz - WALL];
  const start = 227.4;
  const path: Vec2[] = [
    [start, north],
    [qx + WALL, north],
    [qx + WALL, qz + WALL],
    [west, qz + WALL],
    [west, 146.9],
  ];
  /** Straight runs, and an arc at each corner between two of them. */
  const parts: { from: number; long: number; at: (s: number, off: number) => Vec2 }[] = [];
  const bends: number[] = [];
  let all = 0;
  path.slice(1).forEach((b, i) => {
    const a = path[i] ?? b;
    const run = hypot(b[0] - a[0], b[1] - a[1]);
    const [dx, dz] = [(b[0] - a[0]) / run, (b[1] - a[1]) / run];
    const [cut, stop] = [i ? turn : 0, i < path.length - 2 ? turn : 0];
    // The hall lies on the right-hand side of whoever walks along it.
    const long = run - cut - stop;
    parts.push({
      ...{ from: all, long },
      at: (s, off) => [a[0] + dx * (cut + s) - dz * off, a[1] + dz * (cut + s) + dx * off],
    });
    all += long;
    if (!stop) return;
    const bend = (turn * PI) / 2;
    const heart: Vec2 = [b[0] - dx * turn - dz * turn, b[1] - dz * turn + dx * turn];
    parts.push({
      ...{ from: all, long: bend },
      at: (s, off) => {
        const t = s / turn;
        const r = turn - off;
        return [
          heart[0] + r * (dz * cos(t) + dx * sin(t)),
          heart[1] + r * (-dx * cos(t) + dz * sin(t)),
        ];
      },
    });
    bends.push(...corner(all, bend, 5));
    all += bend;
  });
  const on = (s: number, off: number) => {
    const part = parts.findLast(({ from }) => s >= from - 1e-6) ?? parts[0];
    return part ? part.at(s - part.from, off) : ([0, 0] as Vec2);
  };
  const door = (parts[4]?.from ?? 0) + qx + WALL - turn - (backWay.at[0]?.[0] ?? 0);
  const splay = (y: number) => 0.2 * max(0, 1 - (y - qy) / 0.9) ** 2;
  const levels = [qy - 0.7, qy + 0.75, 3.3, 4.9, 6.1, 7.7, VAULT + 0.1];
  laid(
    m,
    (s, y, out) => {
      const [x, z] = on(s, splay(y) + out);
      return [x, y, z];
    },
    {
      ...{ from: 0, to: all, rows: rows(...levels), wide: [1.7, 3.4], seed: 71, lost: 0 },
      gaps: [{ from: door - 3, to: door + 3, low: -1, high: levels[4] ?? 6 }],
      bends: (a, b) => among(bends, a, b),
      colour: (row, chance) => paint(row ? chance : chance * 0.5),
    },
  );
  // A pier at both ends of it, where the channel comes in.
  for (const [i, s] of [0, all].entries()) {
    const [[x, z], [ox, oz]] = [on(s, 0), on(s, 1)];
    const [nx, nz] = [ox - x, oz - z];
    pierced(m, (u, y, v) => [x - nz * u + nx * v, y, z + nx * u + nz * v], {
      ...{ half: 0.95, deep: 0.42, foot: -5.5, skirt: 0.2, seed: 81 + i, wide: [0.9, 1.7] },
      ...{ top: () => VAULT + 0.1, levels: [-5.5, -3.2, -0.9, ...levels.slice(1)], paints: pale },
    });
  }
  // Two orders of stone round the mouth of the passage.
  const mouth: Bow = { ...bore, middle: 2 * qx - (backWay.at[0]?.[0] ?? 0), foot: qy + bore.foot };
  order(m, (u, y, into) => [2 * qx - u, y, qz + WALL - into], mouth, wider(mouth, 0.9, 0.95), {
    ...{ front: 0.24, deep: 0.6, paints: pale, wide: [0.9, 1.7], seed: 11 },
  });
}

/** What lines the rock round the quay, and in the passage from there up to the archive. */
export function buildLining(m: Mason) {
  walls(m);
  passage(m);
}
