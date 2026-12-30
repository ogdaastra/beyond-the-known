import type { Vec2, Vec3 } from '../../contracts';
import { among, laid, type Row, type Surface } from './laid';
import { carved, Mason, roll, tone, type CityServices } from './mason';
import { order, type Bow } from './order';
import { pierced } from './pierced';
import { crest, incline, ways } from './plan';
import { retaining } from './retaining';
import { traced } from './stair';
import { limb, slim, turned } from './turned';

const [ox, oy, oz] = crest.dome.at;
/** The dome springs from the top of a round wall. */
export const dome = { at: [ox, oy + 3.5, oz] as Vec3, radius: 10.6, slit: 1.25 } as const;

/** Where each thing on the crest stands. */
export const crestSites = {
  shutters: [
    [ox - 3.1, oy, oz + 3.4],
    [ox + 3.1, oy, oz + 3.4],
  ] as const satisfies readonly Vec3[],
  tube: [ox, oy, oz] as Vec3,
  tables: [ox - 8.1, oy, oz - 1] as Vec3,
  bar: [ox + 0.4, oy, oz - 6.8] as Vec3,
  prism: crest.prism.at,
  dish: crest.array.at,
  needle: [crest.array.at[0] - 4.4, crest.array.at[1], crest.array.at[2] + 5.4] as Vec3,
  racks: [crest.gallery.at[0] + 1, crest.gallery.at[1], crest.gallery.at[2] + 5.2] as Vec3,
} as const;

/** Doors of the dome: the stair from the gallery, and the way on to the prism. */
const doors = [Math.atan2(13, 8), Math.atan2(-8, 10)] as const;
const { abs, asin, atan2, ceil, cos, floor, hypot, max, min, PI, sin, sqrt } = Math;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (from: number, to: number, x: number) => {
  const t = max(0, min(1, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
const apart = (a: number, b: number) => abs(atan2(sin(a - b), cos(a - b)));
const evenly = (from: number, to: number, many: number) =>
  Array.from({ length: many + 1 }, (_, i) => mix(from, to, i / many));
const FLOORING = [0x6f687c, 0x7b7488, 0x655e74] as const;
const outside = [tone.slate, 0x5f5a74, 0x69627e, 0x544f67] as const;
const within = [0x6f6884, 0x7a738e, 0x857e98] as const;
const one = (paints: readonly number[], chance: number) =>
  paints[floor(chance * paints.length * 0.999)] ?? tone.slate;

/** Where its lids meet, as angles from straight up. The first one begins at the slit. */
const lids = [0, 0.56, 0.94, 1.27, PI / 2] as const;
/** By how much the lower edge of a lid stands out over the next one. */
const LIP = 0.46;
const SHELL = 0.45;
/** Where the shell meets the rails on both sides of the slit. */
const RAIL = dome.slit + 0.13;

/**
 * The shell is an eye that looks straight up. Four lids of stone lie over each other on each side of
 * the slit, and all of them run together at both of its corners.
 */
function buildShell(m: Mason) {
  const [x, y, z] = dome.at;
  const { radius } = dome;
  const on = (side: number, turn: number, tip: number, r: number): Vec3 => [
    x + side * r * sin(turn) * sin(tip),
    y + r * sin(turn) * cos(tip),
    z + r * cos(turn),
  ];
  const first = asin((RAIL + 0.12) / radius);
  const long = (PI - 2 * first) * radius;
  const turned = (s: number) => first + s / radius;
  /** The slit is equally wide everywhere, so it cuts the lids off towards the corners. */
  const free = (turn: number, tip: number) =>
    max(tip, asin(min(1, RAIL / max(0.01, radius * sin(turn)))));
  const every = (many: number) => evenly(0, long, many).slice(1, -1);
  for (const side of [-1, 1]) {
    for (let i = 1; i < lids.length; i++) {
      // It begins a little under the one before.
      const [from, to] = [max(0, (lids[i - 1] ?? 0) - 0.03), lids[i] ?? 0];
      const wide = radius * (to - from);
      const face: Surface = (s, up, out) => {
        const turn = turned(s);
        const t = max(0, min(1, up / wide));
        const tip = mix(free(turn, from), free(turn, to), up < 0 ? up / wide : t);
        // It must stay under the shutters, that slide over it beside the slit.
        const proud = LIP * t ** 1.6 * ease(1.7, 3.2, radius * sin(turn) * sin(tip));
        // Its edge goes back in under it, a little further than the face of the next one.
        const r = radius + proud - (max(0, up - wide) / LIP) * (proud + 0.1);
        // Out of the shell on the lid, and down under the edge of it.
        const bent = max(0, min(1, (up - wide + 0.12) / 0.24)) * (PI / 2);
        const p = on(side, turn, tip, r + out * cos(bent));
        const down = (out * sin(bent)) / radius;
        const q = on(side, turn, tip + down, r + out * cos(bent));
        return bent > 0 ? q : p;
      };
      const many = i === 1 ? 4 : 3;
      laid(m, face, {
        ...{ from: 0, to: long, wide: [2.2, 3.9], seed: i * 2 + side, lost: 0, proud: 0.03 },
        rows: [
          ...evenly(0, wide, many)
            .slice(1)
            .map((high, k): Row => ({ low: (k * wide) / many, high })),
          { low: wide, high: wide + LIP + 0.04 },
        ],
        bends: (a, b) => among(every(18), a, b),
        hidden: (s, up) => {
          const turn = turned(s);
          return up > 0 && free(turn, to) - free(turn, from) < 0.004;
        },
        colour: (row, chance) =>
          row === many ? 0x857e98 : one(i % 2 ? outside : outside.slice(0, 3), chance),
      });
    }
    // The inside is smooth.
    const wide = (radius * PI) / 2;
    laid(
      m,
      (s, up, out) => {
        const turn = turned(s);
        const tip = mix(free(turn, 0), PI / 2, up / wide);
        return on(side, turn, tip, radius - SHELL - out);
      },
      {
        ...{ from: 0, to: long, wide: [2.4, 4.2], seed: 20 + side, lost: 0, proud: 0.03 },
        rows: evenly(0, wide, 9)
          .slice(1)
          .map((high, k): Row => ({ low: (k * wide) / 9, high })),
        bends: (a, b) => among(every(18), a, b),
        colour: (_, chance) => one(within, chance),
      },
    );
    // A rail of stone along the slit, with a line of metal on it.
    const along = evenly(0, PI, 28);
    const rail = (wide: number, low: number, high: number) =>
      along.map((turn) =>
        [
          [-wide, low],
          [wide, low],
          [wide, high],
          [-wide, high],
        ].map(([v = 0, r = 0]): Vec3 => {
          // Its feet spread out over the corners, where all the lids run together.
          const u = v > 0.1 ? v + 0.75 * Math.exp((-radius * sin(turn)) / 0.9) : v;
          const own = r + sqrt(radius * radius - RAIL * RAIL);
          return [x + side * (RAIL + 0.04 + u), y + own * sin(turn), z + own * cos(turn)];
        }),
      );
    m.chain(rail(0.17, -0.55, 0.13), (part) => (part % 2 ? 0x8c849c : 0x9790a6));
    m.chain(rail(0.05, 0.12, 0.16), () => tone.alloy, { loose: true });
  }
  // The sills at both corners of the eye.
  for (const end of [-1, 1])
    m.block([x, y - 0.02, z + end * (radius - 0.2)], [RAIL + 0.1, 0.1, 0.38], 0x7a738e, {
      bevel: 0.04,
    });
}

/** The round wall under it, and the two ways through that. */
function buildDrum(m: Mason) {
  const [x, , z] = dome.at;
  const base = oy - 0.15;
  const [inner, outer] = [dome.radius - 0.5, dome.radius + 0.18];
  const rows: readonly Row[] = [
    ...[base, oy + 1.05, oy + 2.2, oy + 3.32]
      .map((high, i, own): Row => ({ low: own[i - 1] ?? base, high }))
      .slice(1),
    { low: oy + 3.32, high: oy + 3.42, line: true, wide: [3, 6] },
    { low: oy + 3.42, high: oy + 3.56 },
  ];
  const long = 2 * PI * outer;
  /** It stands on a broad foot, but not beside the doors. */
  const foot = (a: number, y: number) =>
    1.25 *
    max(0, 1 - (y - oy) / 3.2) ** 2.4 *
    min(...doors.map((door) => ease(0.3, 0.75, apart(a, door))));
  for (const side of [-1, 1]) {
    const angle = (s: number) => (side > 0 ? -s : s) / outer;
    laid(
      m,
      (s, y, out) => {
        const a = angle(s);
        const r = side > 0 ? outer + foot(a, y) + out : inner - out;
        return [x + r * cos(a), y, z + r * sin(a)];
      },
      {
        ...{ from: 0, to: long, ring: true, rows, wide: [2, 3.6], seed: 50 + side, lost: 0 },
        bends: (a, b) => among(evenly(0, long, 40), a, b),
        gaps: doors.map((door) => {
          const middle = (((side > 0 ? -door : door) + 4 * PI) % (2 * PI)) * outer;
          return { from: middle - 2.12, to: middle + 2.12, low: base - 1, high: oy + 2.98 };
        }),
        colour: (row, chance) =>
          row === 3
            ? chance > 0.4
              ? tone.alloy
              : tone.bright
            : one(side > 0 ? outside : within, chance),
      },
    );
  }
  const bow: Bow = { middle: 0, foot: base, wide: 2.02, high: 3.08, square: 5 };
  const over: Bow = { ...bow, wide: 2.8, high: 3.44 };
  const pale = [0x9790a6, 0x8c849c, 0x857e98];
  for (const [i, door] of doors.entries())
    for (const side of [-1, 1])
      order(
        m,
        (u, y, into) => {
          const r = side > 0 ? outer + into : inner - into;
          const a = door - (side * u) / outer;
          return [x + r * cos(a), y, z + r * sin(a)];
        },
        bow,
        over,
        {
          ...{ front: 0.26, deep: side > 0 ? 1 : 0.3, paints: pale, seed: 4 * i + side },
          wide: [0.9, 1.7],
        },
      );
}

function buildDome(m: Mason) {
  buildDrum(m);
  buildShell(m);
  // The tube in the floor, with a round collar.
  const around = evenly(0, 2 * PI, 28);
  const collar = (line: readonly Vec2[]) =>
    around.map((a) => line.map(([r, h]): Vec3 => [ox + r * cos(a), oy + h, oz + r * sin(a)]));
  m.chain(
    collar([
      [1.14, -0.1],
      [1.72, -0.1],
      [1.6, 0.32],
      [1.44, 0.52],
      [1.22, 0.52],
      [1.14, 0.44],
    ]),
    (part) => (part % 4 < 2 ? 0x8c849c : 0x9790a6),
  );
  m.chain(
    collar([
      [1.29, 0.5],
      [1.38, 0.5],
      [1.38, 0.55],
      [1.29, 0.55],
    ]),
    () => tone.alloy,
    { loose: true },
  );
  m.post([ox, oy - 0.02, oz], 1.2, 1.2, 0.05, 0x100e18, 20);
}

/** Lines of marks that curve away from the straight ones between them. One stays where it is. */
function tables(m: Mason) {
  const r = dome.radius - 0.95;
  const place = (a: number, h: number): Vec3 => [
    ox + r * Math.cos(a),
    oy + h,
    oz + r * Math.sin(a),
  ];
  const from = 2.62;
  const to = 4.18;
  // The slab that they are cut in, bent like the wall behind it.
  const half = ((to - from) * r) / 2 + 0.25;
  pierced(
    m,
    (u, y, v) =>
      place((from + to) / 2 - u / r, y - oy).map((c, k) =>
        k === 1 ? c : c + ((k ? oz : ox) - c) * (v / r),
      ) as unknown as Vec3,
    {
      ...{ half, deep: 0.12, foot: oy, skirt: 0, seed: 5, head: 0x857e98 },
      top: (u) => oy + 3.1 + 0.12 * (u / half),
      levels: [oy, oy + 0.32, oy + 3.1],
      ...{ wide: [2.6, 4], paints: [0x4c475f, 0x534e67] },
    },
  );
  const near = (a: number, h: number): Vec3 => {
    const [x, y, z] = place(a, h);
    return [x - 0.21 * Math.cos(a), y, z - 0.21 * Math.sin(a)];
  };
  for (let line = -5; line <= 5; line++) {
    const start = 1.72 + line * 0.13;
    let last: Vec3 | null = null;
    for (let k = 0; k <= 22; k++) {
      const t = k / 22;
      const a = from + 0.05 + t * (to - from - 0.1);
      const drift = line === 0 ? 0 : line * 0.13 * t * t * (1 + 0.5 * Math.sin(line * 2.1));
      const h = start + drift;
      if (h > 3.05 || h < 0.42) break;
      const p = near(a, h);
      if (last)
        m.beam(last, p, 0.03, line === 0 ? 0.05 : 0.022, line === 0 ? tone.bright : tone.alloy, {
          loose: true,
        });
      if (line !== 0 && (k * 7 + line * 3) % 5 === 0)
        m.block(p, [0.045, 0.045, 0.045], tone.bone, { turn: -a, bevel: 0, loose: true });
      last = p;
    }
  }
}

/** How many metres a point lies outside of every stair. */
const offStairs = (x: number, z: number) =>
  Math.min(...ways.filter(({ stepped }) => stepped).map((way) => traced(way).beyond(x, z)));

/** From where to where round a terrace something is open, as angles, or closed. */
function stretches(open: (a: number) => boolean, wanted: boolean): Vec2[] {
  const many = 720;
  const step = (2 * PI) / many;
  const begin = Array.from({ length: many }, (_, i) => i).find(
    (i) => open(i * step) === wanted && open((i - 1) * step) !== wanted,
  );
  if (begin === undefined) return open(0) === wanted ? [[0, 2 * PI]] : [];
  const list: Vec2[] = [];
  let from: number | null = null;
  for (let i = begin; i <= begin + many; i++) {
    const own = open(i * step) === wanted && i < begin + many;
    if (own && from === null) from = i * step;
    if (!own && from !== null) {
      list.push([from, (i - 1) * step]);
      from = null;
    }
  }
  return list;
}

/** The side of every terrace that the wind comes from. */
const WINDWARD = PI * 0.93;
/** The wall under a terrace stands on a broader foot: how far out it is, so many metres down. */
const spread = (deep: number) => {
  const held = min(5.8, deep);
  return 0.36 + 0.02 * held * held + 0.09 * max(0, deep - 5.8);
};
/** Its courses, from the foot up. */
const courses = (y: number, foot: number) => {
  const levels = [y - foot, y - 5.8, y - 3.9, y - 2.3, y - 1, y + 0.05];
  while ((levels[1] ?? 0) - (levels[0] ?? 0) > 2.9) levels.splice(1, 0, (levels[1] ?? 0) - 2.2);
  return levels;
};
/**
 * The edge of a terrace, left out where a way comes in: courses that hold it up where the rock falls
 * away under it, and a low wall on them that rises against the wind like the side of a cup.
 */
function rim(
  m: Mason,
  [x, y, z]: Vec3,
  radius: number,
  gaps: readonly (readonly [toward: Vec2, half: number])[],
  /** How far down it goes, to where the rock is on its steepest side. */
  foot = 7.4,
) {
  const opened = (a: number) =>
    offStairs(x + radius * cos(a), z + radius * sin(a)) < 0.25 ||
    gaps.some(([[u, v], half]) => apart(a, atan2(v - z, u - x)) < half);
  const against = (a: number) => ((1 + cos(a - WINDWARD)) / 2) ** 2;
  const out = (level: number) => radius + spread(y - level);
  const levels = courses(y, foot);
  for (const [a, b] of stretches(opened, false)) {
    const long = (b - a) * radius;
    laid(
      m,
      (s, level, proud) => {
        const turn = b - s / radius;
        const r = out(level) + proud;
        return [x + r * cos(turn), level, z + r * sin(turn)];
      },
      {
        ...{ from: 0, to: long, wide: [1.7, 3.2], seed: x + a, lost: 0 },
        rows: levels.slice(1).map((high, i): Row => ({ low: levels[i] ?? 0, high })),
        bends: (from, to) => among(evenly(0, long, max(1, ceil(long / 1.5))), from, to),
        colour: (row, chance) => (row ? one(outside, chance) : tone.deep),
      },
    );
    // What can be seen of it from the side, where a way goes through.
    for (const [turn, way] of [
      [a, 1],
      [b, -1],
    ] as const)
      m.within([x + radius * cos(turn), z + radius * sin(turn)], () => {
        for (let i = 1; i < levels.length; i++) {
          const [low, high] = [levels[i - 1] ?? 0, levels[i] ?? 0];
          const at = (level: number, r: number): Vec3 => [
            x + r * cos(turn),
            level,
            z + r * sin(turn),
          ];
          m.outward(
            [at(low, radius - 1.4), at(low, out(low)), at(high, out(high)), at(high, radius - 1.4)],
            [
              x + radius * cos(turn + way * 0.1),
              (low + high) / 2,
              z + radius * sin(turn + way * 0.1),
            ],
            i % 2 ? tone.slate : 0x5f5a74,
            0.9,
          );
        }
      });
    const half = long / 2 + 0.1;
    const middle = (a + b) / 2;
    if (half < 0.7) continue;
    pierced(
      m,
      (u, level, v) => {
        const turn = middle - u / radius;
        const r = radius + 0.06 + 0.34 * against(turn) * ease(y, y + 1.3, level) + v;
        return [x + r * cos(turn), level, z + r * sin(turn)];
      },
      {
        ...{ half, deep: 0.26, foot: y - 0.15, skirt: 0.05, seed: x + a + 3 },
        top: (u) => y + 0.55 + 0.75 * against(middle - u / radius) * ease(half, half - 2, abs(u)),
        levels: [y - 0.15, y + 0.3, y + 0.55],
        ...{ wide: [1.4, 2.8], paints: outside, head: 0x8c849c, straight: min(1.7, radius / 5) },
      },
    );
  }
}

/** Radius of the wall under the gallery, how far down it goes, and how wide it is open for the rail. */
const under = { radius: crest.gallery.r - 0.5, foot: 13.4, half: 0.42 } as const;
/** The wall under the gallery goes in round the rail, and closes behind the head of it. */
function buildNotch(m: Mason) {
  const [x, y, z] = crest.gallery.at;
  const [hx, , hz] = incline.head;
  const toward = atan2(hz - z, hx - 0.4 - x);
  const side = incline.half + 0.36;
  const back = hx + incline.half + 0.32;
  const { radius, foot, half } = under;
  /** Its corners at this level: from the end of the round wall to the other one. */
  const corners = (level: number): Vec2[] => {
    const r = radius + spread(y - level);
    const lip = (v: number): Vec2 => [x - sqrt(r * r - (hz + v - z) ** 2), hz + v];
    const end = (a: number): Vec2 => [x + r * cos(a), z + r * sin(a)];
    return [
      ...[end(toward + half), lip(-side)],
      ...[[back, hz - side] as const, [back, hz + side] as const],
      ...[lip(side), end(toward - half)],
    ];
  };
  const levels = courses(y, foot).filter((level) => level < y - 0.5);
  retaining(m, corners, {
    ...{ levels: [...levels, y + 0.04], seed: 91 },
    colour: (row, chance) => (row ? one(outside, chance) : tone.deep),
  });
  // Its head beside the rail, as far as the paving.
  const top = corners(y - 0.1);
  for (const [i, j, a] of [
    [0, 1, toward + half],
    [5, 4, toward - half],
  ] as const) {
    const [end, lip] = [top[i] ?? [x, z], top[j] ?? [x, z]];
    const r = radius - 0.7;
    m.outward(
      [
        [end[0], y + 0.04, end[1]],
        [lip[0], y + 0.04, lip[1]],
        [x - sqrt(r * r - (lip[1] - z) ** 2), y + 0.04, lip[1]],
        [x + r * cos(a), y + 0.04, z + r * sin(a)],
      ],
      [x, y - 4, z],
      0x5f5a74,
    );
  }
}

/** The rail to the gallery: two bars on bowed sleepers of stone, between two blades at its foot. */
function buildRail(m: Mason) {
  const { foot, head, half } = incline;
  const [x, y, z] = foot;
  const [run, climb] = [head[0] - x, head[1] - y];
  const steep = atan2(climb, run);
  /** A place on the slope: metres along it, out of it and across it. */
  const on = (s: number, out: number, v: number): Vec3 => [
    x + 1.9 + s * cos(steep) - out * sin(steep),
    y - 0.9 + s * sin(steep) + out * cos(steep),
    z + v,
  ];
  const long = hypot(run, climb);
  for (const side of [-1, 1])
    m.chain(
      evenly(0, long, 12).map((s) =>
        (
          [
            [-0.12, -0.2],
            [0.12, -0.2],
            [0.17, 0.02],
            [0.12, 0.2],
            [-0.12, 0.2],
            [-0.17, 0.02],
          ] as const
        ).map(([v, out]) => on(s, out, side * (half - 0.5) + v)),
      ),
      (part) => (part % 3 ? tone.alloy : 0xa57b57),
    );
  const many = 26;
  for (let i = 0; i <= many; i++) {
    const wide = half - 0.12 + 0.16 * roll(i, 3, 1);
    // Its middle hangs lower than its ends, which are cut on the slant.
    m.chain(
      evenly(-1, 1, 6).map((t) => {
        const [thick, low] = [0.2 - 0.05 * t * t, -0.36 - 0.16 * (1 - t * t)];
        return slim(0.23 - 0.05 * t * t, thick).map(([a, b]) =>
          on((long * i) / many + a, low + b, t * wide),
        );
      }),
      () => outside[floor(roll(i, 1, 2) * 3.99)] ?? tone.slate,
    );
  }
  for (const side of [-1, 1]) {
    const place = (u: number, h: number, v: number): Vec3 => [
      x - 2.6 + u,
      y + h,
      z + side * (half + 0.9 + v),
    ];
    turned(
      m,
      place,
      [
        { wide: 0.62, deep: 0.3, up: -0.3 },
        { wide: 0.61, deep: 0.29, up: 0.12 },
        { wide: 0.55, deep: 0.2, up: 0.42, aside: 0.02 },
        { wide: 0.5, deep: 0.15, up: 1, aside: 0.08, on: 0.02 },
        { wide: 0.42, deep: 0.11, up: 1.75, aside: 0.2, on: 0.09, tilt: [0.34, 0] },
      ],
      [tone.deep, tone.slate, tone.slate, 0x5f5a74, tone.pale],
      { square: 7, sides: 20 },
    );
    // One thin line of metal runs up the edge that looks at the car.
    m.chain(
      evenly(0, 1, 5).map((t) =>
        (
          [
            [-0.03, 0.02],
            [-0.03, -0.02],
            [0.03, -0.02],
            [0.03, 0.02],
          ] as const
        ).map(([a, b]) =>
          place(
            mix(-0.42, -0.2, t) + a + 0.2 * t,
            0.55 + 0.95 * t,
            -mix(0.19, 0.045, t) - 0.012 + b,
          ),
        ),
      ),
      () => tone.bright,
      { loose: true },
    );
  }
}

export function buildObservatory(services: CityServices): () => void {
  const [m, flat] = [new Mason(), new Mason()];
  flat.floor(
    [ox - 14, oz - 14],
    [ox + 14, oz + 14],
    oy + 0.1,
    (u, v) => min(13.9 - hypot(u - ox, v - oz), hypot(u - ox, v - oz) - 1.5),
    { size: 1, colours: FLOORING },
  );
  buildDome(m);
  m.mark('city_star_drift_tables');
  tables(m);
  m.mark('city_steady_fundamental_bar');

  // A bar hung in a lyre of two horns. Nothing touches it but the cords.
  const [bx, by, bz] = crestSites.bar;
  pierced(m, (u, y, v) => [bx + u, y, bz - v], {
    ...{ half: 2.75, deep: 0.42, foot: by, skirt: 0.12, seed: 2, head: 0x9790a6 },
    ...{ top: () => by + 0.34, levels: [by, by + 0.34], wide: [1.4, 2.2], paints: within },
  });
  for (const s of [-1, 1]) {
    limb(
      m,
      evenly(0, 1, 10).map((t): Vec3 => [
        bx + s * (1.95 + 0.42 * sin(t * PI * 0.9) - 0.32 * t * t),
        by + 0.25 + 2.6 * t,
        bz + 0.16 * sin(t * PI),
      ]),
      (t) => [mix(0.17, 0.1, t), mix(0.2, 0.11, t)],
      [0, 0, 1],
      () => tone.alloy,
    );
    m.rod([bx + s * 1.3, by + 1.32, bz], [bx + s * 1.3, by + 2.66, bz], 0.012, tone.bone, {
      sides: 4,
    });
  }
  limb(
    m,
    evenly(-1, 1, 8).map((t): Vec3 => [bx + 1.95 * t, by + 2.68 + 0.14 * t * t, bz]),
    () => [0.08, 0.1],
    [0, 0, 1],
    () => tone.alloy,
  );
  m.rod([bx - 1.7, by + 1.3, bz], [bx + 1.7, by + 1.3, bz], 0.075, 0xf3cf9c, { sides: 12 });

  /** Round steps, one on the other. */
  const disc = ([x, y, z]: Vec3, steps: readonly Vec2[], sides = 24) => {
    let low = -0.05;
    for (const [i, [r, high]] of steps.entries()) {
      const ring = (by: number, h: number) =>
        evenly(0, 2 * PI, sides)
          .slice(1)
          .map((a): Vec3 => [x + by * cos(a), y + h, z - by * sin(a)]);
      m.loft(
        [ring(r + 0.05, low), ring(r, high - 0.05), ring(r - 0.06, high)],
        [i % 2 ? 0x9790a6 : 0x857e98],
      );
      low = high - 0.01;
    }
  };

  m.mark('city_veiled_sky_prism');
  // The prism stands between two horns of metal, on the narrowest ledge of the crest.
  const [px, py, pz] = crestSites.prism;
  disc(
    [px, py, pz],
    [
      [1.7, 0.3],
      [1.1, 0.5],
      [0.55, 1.12],
    ],
  );
  for (const s of [-1, 1])
    limb(
      m,
      evenly(0, 1, 9).map((t): Vec3 => [
        px - 0.35 * t * t,
        py + 1 + 2.1 * t,
        pz + s * (0.16 + 0.86 * sin(t * PI * 0.5) ** 0.8),
      ]),
      (t) => [mix(0.15, 0.07, t), mix(0.2, 0.09, t)],
      [1, 0, 0],
      () => tone.alloy,
    );
  m.mark(null);
  flat.floor(
    [px - 5, pz - 5],
    [px + 5, pz + 5],
    py + 0.12,
    (u, v) => min(crest.prism.r - 0.4 - hypot(u - px, v - pz), offStairs(u, v)),
    { size: 1.1, colours: FLOORING },
  );
  rim(m, crest.prism.at, crest.prism.r - 0.2, []);

  m.mark('city_contingency_transmitter');
  // The dish. It has never been turned away from straight up.
  const [dx, dy, dz] = crestSites.dish;
  disc(
    [dx, dy, dz],
    [
      [3, 0.32],
      [2.3, 0.58],
    ],
  );
  const bowl = (r: number, a: number, under = 0): Vec3 => [
    dx + r * cos(a),
    dy + 3.9 + 0.085 * r * r - under,
    dz + r * sin(a),
  ];
  // Three legs draw together under it, and open again to carry it.
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * 2 * PI + 0.9;
    limb(
      m,
      evenly(0, 1, 12).map((t): Vec3 => {
        const r = 0.42 + 1.45 * max(0, 1 - t / 0.55) ** 2 + 1.9 * max(0, (t - 0.45) / 0.55) ** 2;
        const turn = a + 0.5 * t;
        const high = 3.9 + 0.085 * 2.32 ** 2 - 0.22;
        return [
          dx + r * cos(turn),
          dy + 0.4 + (high - 0.4) * (1 - (1 - t) ** 1.5),
          dz + r * sin(turn),
        ];
      }),
      (t) => [mix(0.36, 0.2, t), mix(0.3, 0.2, t)],
      [-sin(a), 0, cos(a)],
      (part) => (part % 3 ? 0x6f6884 : 0x7a738e),
    );
  }
  const spokes = 36;
  const radii = [0.4, 1.4, 2.6, 3.8, 4.9, 5.7];
  m.within([dx, dz], () => {
    for (let i = 0; i < spokes; i++) {
      const [a, b] = [(i / spokes) * 2 * PI, ((i + 1) / spokes) * 2 * PI];
      for (let k = 1; k < radii.length; k++) {
        const [u, v] = [radii[k - 1] ?? 0, radii[k] ?? 0];
        const quad = (under: number) => [
          bowl(u, a, under),
          bowl(v, a, under),
          bowl(v, b, under),
          bowl(u, b, under),
        ];
        // Each of its twelve petals has weathered in its own way.
        const own = floor(i / 3) % 2;
        m.outward(quad(0.09), [dx, dy + 30, dz], own ? 0x8a6b52 : 0x7c6050, 0.75);
        m.outward(quad(0), [dx, dy - 30, dz], own ? tone.alloy : 0xc79a70, 1);
      }
    }
  });
  m.chain(
    evenly(0, 2 * PI, spokes).map((a) =>
      [
        [5.64, 0.14],
        [5.82, 0.08],
        [5.82, -0.07],
        [5.64, -0.05],
      ].map(
        ([r = 0, under = 0]): Vec3 =>
          bowl(5.7, a).map((c, k) =>
            k === 1 ? c - under : c + (r - 5.7) * (k ? sin(a) : cos(a)),
          ) as unknown as Vec3,
      ),
    ),
    () => tone.bright,
    { loose: true },
  );
  // One arm bends over it, and holds what it gathers to.
  const arm = 0.4;
  limb(
    m,
    evenly(0, 1, 12).map((t): Vec3 => {
      const [c, h] = [5.75 * cos((t * PI) / 2) ** 0.8, sin((t * PI) / 2)];
      return [dx + c * cos(arm), dy + 6.5 + 3.5 * h, dz + c * sin(arm)];
    }),
    (t) => [mix(0.24, 0.12, t), mix(0.2, 0.12, t)],
    [-sin(arm), 0, cos(arm)],
    () => tone.alloy,
  );
  m.post([dx, dy + 9.2, dz], 0.2, 0.34, 0.8, tone.bright, 12);
  const [nx, ny, nz] = crestSites.needle;
  pierced(m, (u, y, v) => [nx + u * cos(0.6) - v * sin(0.6), y, nz - u * sin(0.6) - v * cos(0.6)], {
    ...{ half: 0.62, deep: 0.42, foot: ny - 0.1, skirt: 0.1, seed: 3, head: 0x9790a6 },
    ...{ top: () => ny + 1.1, levels: [ny - 0.1, ny + 0.55, ny + 1.1], wide: [0.8, 1.4] },
    paints: within,
  });
  m.mark(null);
  const [ax, ay, az] = crest.array.at;
  const up = ways.find(({ id }) => id === 'array');
  flat.floor(
    [ax - 9, az - 9],
    [ax + 9, az + 9],
    ay + 0.12,
    (u, v) =>
      min(crest.array.r - 0.4 - hypot(u - ax, v - az), up ? traced(up).beyond(u, v) : Infinity),
    { size: 1.5, colours: FLOORING },
  );
  rim(m, crest.array.at, crest.array.r - 0.3, [[[355, 54], 0.3]]);

  // The gallery: a roof on blades, open on every side, with the tools laid away under it.
  const [gx, gy, gz] = crest.gallery.at;
  const [rx, ry, rz] = crestSites.racks;
  flat.floor(
    [gx - 10, gz - 10],
    [gx + 10, gz + 10],
    gy + 0.1,
    (u, v) =>
      min(
        8.9 - hypot(u - gx, v - gz),
        max(
          u - incline.head[0] - incline.half - 0.2,
          abs(v - incline.head[2]) - incline.half - 0.2,
        ),
      ),
    { size: 1.25 },
  );
  /** Its roof is a leaf of stone, blunt at one end and lifted at the other. */
  const leaf = (t: number) => 4.05 + 0.75 * max(0, t) ** 2.2 + 0.16 * t * t;
  for (const s of [-1, 1])
    for (const t of [-1, 1]) {
      const top = leaf((s * 4.6) / 5.9) + 0.06;
      limb(
        m,
        evenly(0, 1, 8).map((k): Vec3 => [
          rx + s * 4.6 + 0.5 * (k * k - 1) * 0.9,
          ry - 0.2 + (top + 0.2) * k,
          rz + t * (1.75 - 0.5 * k * k),
        ]),
        (k) => [mix(0.5, 0.32, k), mix(0.26, 0.14, k)],
        [0, 0, 1],
        (part) => one(outside, roll(part, s, t)),
      );
    }
  m.chain(
    evenly(-1, 1, 12).map((t) => {
      const wide = 2.95 * sqrt(1 - (t * (t < 0 ? 0.8 : 0.93)) ** 2);
      return [
        [-1, 0],
        [-0.55, -0.05],
        [0.55, -0.05],
        [1, 0],
        [0.94, 0.14],
        [0.5, 0.36],
        [0, 0.44],
        [-0.5, 0.36],
        [-0.94, 0.14],
      ].map(([v = 0, h = 0]): Vec3 => [rx + 5.9 * t, ry + leaf(t) + h, rz + v * wide]);
    }),
    (part) => [0x8c849c, 0x9790a6, 0x857e98][part % 3] ?? tone.pale,
  );
  m.mark('city_unhurried_tool_racks');
  for (let i = -1; i <= 1; i++) {
    const x = rx + i * 2.8;
    pierced(m, (u, y, v) => [x + u, y, rz + 0.5 - v], {
      ...{ half: 1.24, deep: 0.55, foot: ry, skirt: 0.1, seed: i + 5, wide: [1.2, 2] },
      ...{ top: () => ry + 0.9, levels: [ry, ry + 0.9], paints: within },
    });
    m.block([x, ry + 0.94, rz + 0.5], [1.25, 0.05, 0.6], tone.alloy);
    if (i === 0) {
      // Calipers, closed, and a fan of rods in order of length.
      for (const s of [-1, 1])
        m.beam(
          [x - 0.8, ry + 1.05, rz + 0.5 + s * 0.12],
          [x + 0.2, ry + 1.05, rz + 0.5 + s * 0.05],
          0.05,
          0.05,
          tone.bright,
          { loose: true },
        );
      for (let k = 0; k < 6; k++)
        m.rod(
          [x + 0.4 + k * 0.12, ry + 1.03, rz + 0.1],
          [x + 0.4 + k * 0.12, ry + 1.03, rz + 0.45 + k * 0.08],
          0.026,
          tone.bright,
        );
    } else {
      // A pale cover, drawn straight over whatever is under it.
      m.block([x, ry + 1.16, rz + 0.5], [1.12, 0.18, 0.5], 0xc3b7c2, { bevel: 0.14, taper: 0.08 });
      for (let k = 0; k < 4; k++)
        m.block([x - 0.84 + k * 0.56, ry + 1.05, rz - 0.02], [0.03, 0.09, 0.02], 0xa89cab, {
          loose: true,
        });
    }
    for (let k = 0; k < 7; k++)
      m.rod(
        [x - 0.9 + k * 0.3, ry + 1.6, rz + 1.5],
        [x - 0.9 + k * 0.3, ry + 2.25 + k * 0.12, rz + 1.5],
        0.04,
        tone.alloy,
      );
    m.block([x, ry + 1.52, rz + 1.5], [1.2, 0.06, 0.12], tone.pale);
    for (const s of [-1, 1])
      m.block([x + s * 1.06, ry + 0.76, rz + 1.5], [0.07, 0.74, 0.1], tone.slate, { taper: 0.2 });
  }
  m.mark(null);
  rim(
    m,
    crest.gallery.at,
    under.radius,
    [
      [[300, 100], 0.32],
      [[276, 95], under.half],
    ],
    under.foot,
  );
  buildNotch(m);
  rim(m, crest.dome.at, crest.dome.r - 0.4, [
    [[326, 79], 0.2],
    [[328, 58], 0.2],
  ]);

  buildRail(m);
  const off = [
    m.build('city-observatory', services, carved()),
    flat.build('city-observatory-floor', services),
  ];
  return () => {
    for (const release of off) release();
  };
}
