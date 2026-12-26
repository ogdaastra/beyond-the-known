import type { Vec2, Vec3 } from '../../contracts';
import { hoop } from '../city/hoop';
import type { Mason } from '../city/mason';
import { beside, skin, strap, track, voussoirs, type Outline, type Track } from '../city/voussoirs';
import { drowned, ledges, ribs, type Rib } from './plan';
import { old, pick } from './stone';

const { abs, atan2, cos, exp, floor, hypot, max, min, PI, sin } = Math;
const [ax, , az] = drowned.at;
const [dx, dy, dz] = drowned.dish;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** What lives on it and is long dead. */
const lime = 0xa9a896;

/** Metres under the bed that every foot goes on. */
const ROOT = 1.3;

/** Up out of the ground, nearly straight at first, and over towards its neighbour. */
function path({ along, side, bed, tip, sweep }: Rib): Track {
  const [low, high] = [0.17, 1.36];
  const rise = tip - bed;
  const over = 4.75;
  const points: Vec3[] = [[ax + side * 5.62, bed - ROOT, az + along]];
  const n = 26;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const a = mix(low, high, t);
    points.push([
      ax + side * (5.4 - (over * (cos(low) - cos(a))) / (cos(low) - cos(high))),
      bed + (rise * (sin(a) - sin(low))) / (sin(high) - sin(low)),
      az + along - sweep * t ** 2.3,
    ]);
  }
  // The blade turns its edge into the sweep as it goes up.
  return track(points, [0, 0, -side], (t) => -side * 0.1 * sweep * t * t);
}

/** A keel to the outside, round flanks, and a flat face inside with a channel for the metal. */
const keel: readonly Vec2[] = [
  [1, 0],
  [0.66, 0.46],
  [0.16, 0.86],
  [-0.46, 1],
  [-0.93, 0.7],
  [-1, 0.24],
  [-0.88, 0.19],
  [-0.88, -0.19],
  [-1, -0.24],
  [-0.93, -0.7],
  [-0.46, -1],
  [0.16, -0.86],
  [0.66, -0.46],
];
const [IN, LIP] = [0.88, 0.19];

function girth(long: number) {
  return (metres: number): readonly [deep: number, broad: number] => {
    const t = max(0, min(1, metres / long));
    const flare = exp(-max(0, metres - ROOT) * 0.6);
    // It swells a little at the shoulder, and is worn thin just over the sand.
    const worn = 0.07 * exp(-(((metres - ROOT - 0.95) / 0.45) ** 2));
    const swell = 0.09 * exp(-(((t - 0.4) / 0.2) ** 2));
    return [
      mix(0.78, 0.52, t) + 0.5 * flare + swell - worn,
      mix(0.48, 0.2, t) + 0.3 * flare + 0.5 * swell - worn,
    ];
  };
}

function rib(m: Mason, own: Rib) {
  const { along, side, lost, bare = [], slipped = 0, banded = true, capped = true } = own;
  const way = path(own);
  const size = girth(way.long);
  const outline: Outline = (metres) => {
    const [deep, broad] = size(metres);
    return keel.map(([a, b]) => [a * deep, b * broad]);
  };
  const end = way.long * (lost ?? 1);
  const crown = capped && !lost ? 0.3 : 0;
  // Long stones below, shorter ones where it bends, and no two pairs cut alike.
  const cuts = [0, ROOT + 0.35 + 0.3 * pick(along, side, 1)];
  for (let at = cuts[1] ?? 0; ;) {
    const t = at / way.long;
    at += mix(1.65, 0.95, t) * (0.84 + 0.34 * pick(at, along, side));
    if (at > end - crown - 0.55) break;
    cuts.push(at);
  }
  cuts.push(end - crown);
  const paints = [0x586770, 0x63727a, old.slate, 0x6c7b80];
  voussoirs(m, way, outline, {
    cuts,
    colour: (i) => paints[floor(pick(i, along, side) * 4)] ?? old.slate,
    ...(lost ? { broken: true, slant: 0.9 } : { slant: 0.62 }),
  });
  if (crown) {
    // A cap of metal sits on the slant of the head, and folds over its edges.
    m.within([ax + side, az + along], () => {
      const flat = outline(end - crown).filter((_, i) => i !== 6 && i !== 7);
      const reach = max(...flat.map(([u]) => abs(u)));
      const station = way.at(end - crown);
      const ring = (k: number, on: number) =>
        flat.map(([u, v]) => beside(station, [u * k, v * k], on + (0.62 * u) / reach));
      const rings = [
        [ring(0.97, -0.13), 0.6],
        [ring(1.07, -0.12), 0.9],
        [ring(1.09, 0.05), 1.02],
        [ring(1, 0.1), 1.06],
      ] as const;
      rings.forEach(([far, light], k) => {
        const near = rings[k - 1];
        if (near) skin(m, near[0], far, k === 2 ? old.alloy : old.bright, [near[1], light]);
      });
      m.face(rings[3][0], old.bright, [1.05]);
    });
  }
  // One line of metal in the channel, in lengths, from over the sand to the tip.
  const line = (from: number, to: number, torn: number) => {
    const many = max(2, Math.round((to - from) / 0.85));
    const ring = (metres: number, out = 0): Vec3[] => {
      const [deep, broad] = size(metres);
      const half = broad * LIP * 0.86;
      const [near, far] = [-deep * IN + 0.03, -deep * IN - 0.045];
      return (
        [
          [near, half],
          [far, half * 0.72],
          [far, -half * 0.72],
          [near, -half],
        ] as const
      ).map(([u, v]) => beside(way.at(metres), [u - out, v]));
    };
    const rings = Array.from({ length: many + 1 }, (_, i) =>
      ring(mix(from, to, i / many), i === many ? torn : 0),
    );
    if (torn) rings.push(ring(to + 0.32, torn * 2.8));
    m.chain(rings, () => (from > way.long * 0.5 ? old.alloy : old.bright), { loose: true });
  };
  let from = ROOT + 0.55;
  for (const [a, b] of bare) {
    line(from, a * way.long, 0.05);
    from = b * way.long;
  }
  line(from, end - crown - (lost ? 0.85 : 0.2), 0);
  const smooth: Outline = (metres) => outline(metres).filter((_, i) => i !== 6 && i !== 7);
  const shoulder = way.long * 0.375;
  if (banded) {
    strap(m, way, smooth, { at: shoulder, wide: 0.36, colour: old.alloy, tilt: slipped });
    strap(m, way, smooth, {
      ...{ at: shoulder + 0.02, wide: 0.1, thick: 0.085, colour: old.bright, tilt: slipped },
    });
  }
  // On the ledges a foot is held by the stones round it.
  const [x, , z] = way.at(ROOT).at;
  const turn = atan2(z - dz, x - dx);
  const held = turn > ledges.from && turn < ledges.to && hypot(x - dx, z - dz) < ledges.out;
  if (!held) shoe(m, own, way);
  crust(m, own, way, outline, end);
}

/** Stones packed round a foot, that stop it from spreading. The sand has got at most of them. */
function shoe(m: Mason, { along, side, bed }: Rib, way: Track) {
  const [x, , z] = way.at(ROOT).at;
  const many = 6;
  const gone = floor(pick(along, side, 9) * many * 1.5);
  for (let i = 0; i < many; i++) {
    if (i === gone) continue;
    const a = pick(along, side, 2) * 2 + (i * 2 * PI) / many;
    const chance = pick(along + i, side, 4);
    const top = bed + 0.1 + 0.34 * chance;
    const tilt = 0.16 * (chance - 0.5);
    hoop(
      m,
      (b, out, up) => {
        const far = out + 0.38;
        return [
          x + (0.98 + far) * cos(b),
          top - 0.62 + up - tilt * out - 0.18 * max(0, out) * (up > 0 ? 1 : 0),
          z + (0.68 + far) * sin(b),
        ];
      },
      {
        ...{ from: a + 0.03, to: a + (2 * PI) / many - 0.02 - 0.06 * chance, parts: 2 },
        ...{ thick: 0.38, wide: 0.62, bevel: 0.13 },
        colour: () => (chance > 0.6 ? old.mid : chance > 0.3 ? old.slate : old.deep),
      },
    );
  }
}

/** Shells in clusters: thick on the side that the sea comes from, and low down. */
function crust(m: Mason, { along, side }: Rib, way: Track, outline: Outline, end: number) {
  const many = 2 + floor(pick(along, 5, side) * 3);
  for (let i = 0; i < many; i++) {
    const t = pick(i, along, side) ** 1.7;
    const metres = ROOT + 0.3 + t * (min(end - 0.6, way.long * 0.72) - ROOT - 0.8);
    const around = 1 + floor(pick(i, side, along + 2) * 4) + (pick(i, 8, along) > 0.7 ? 7 : 0);
    cluster(m, way, outline, metres, around, 0.75 + 0.7 * pick(i, along, 6), i + along);
  }
}

function cluster(
  m: Mason,
  way: Track,
  outline: Outline,
  metres: number,
  around: number,
  size: number,
  seed: number,
) {
  const many = 5 + floor(5 * pick(seed, 1, 1));
  const foot = way.at(metres).at;
  m.within([foot[0], foot[2]], () => {
    for (let k = 0; k < many; k++) {
      const far = size * 0.34 * pick(k, seed, 2) ** 0.6;
      const turn = 6.28 * pick(k, seed, 3);
      const up = metres + far * sin(turn) * 1.5;
      const points = outline(up);
      const [p, q] = [points[around], points[(around + 1) % points.length]];
      if (!p || !q) continue;
      const long = hypot(q[0] - p[0], q[1] - p[1]) || 1;
      const t = 0.5 + (far * cos(turn)) / long;
      const spot: Vec2 = [mix(p[0], q[0], t), mix(p[1], q[1], t)];
      const out: Vec2 = [(q[1] - p[1]) / long, -(q[0] - p[0]) / long];
      const across: Vec2 = [-out[1], out[0]];
      const station = way.at(up);
      const r = size * (0.055 + 0.075 * pick(k, seed, 4));
      const high = r * (0.9 + 0.7 * pick(k, seed, 5));
      const ring = (wide: number, h: number) =>
        Array.from({ length: 5 }, (_, j): Vec3 => {
          const a = (j * 2 * PI) / 5 + k;
          const w = wide * (1 + 0.16 * sin(j * 2.7 + k));
          return beside(
            station,
            [
              spot[0] + out[0] * h + across[0] * w * cos(a),
              spot[1] + out[1] * h + across[1] * w * cos(a),
            ],
            // Seen from outside, along the way is to the left of across.
            -w * sin(a) * -1,
          );
        });
      const [low, top] = [ring(r, -0.05), ring(r * 0.52, high)];
      skin(m, low, top, lime, [0.62, 1.05], true);
      m.face(top, 0x2a3036, [0.8], true);
    }
  });
}

/** What is left of a paved way down the middle. The sand comes up through it more and more. */
function paving(m: Mason) {
  const levels = [-12.97, -13.15, -13.31, -13.37, -13.57, -13.87, -14.16];
  const bed = (z: number) => {
    const t = max(0, min(5.99, (-60 - z) / 4));
    const i = floor(t);
    return mix(levels[i] ?? 0, levels[i + 1] ?? 0, t - i);
  };
  const corner = (i: number, j: number): Vec2 => [
    ax - 2.9 + j * 1.45 + 0.42 * (pick(i, j, 11) - 0.5) + 0.3 * sin(i * 0.7),
    -62.4 - i * 1.32 - 0.4 * (pick(i, j, 12) - 0.5),
  ];
  for (let i = 0; i < 15; i++)
    for (let j = 0; j < 4; j++) {
      const chance = pick(i, j, 13);
      const edge = j === 0 || j === 3;
      if (chance < (edge ? 0.42 : 0.16) + 0.02 * abs(i - 9)) continue;
      const wide = [corner(i, j), corner(i + 1, j), corner(i + 1, j + 1), corner(i, j + 1)];
      const [cx, cz] = [0, 1].map((k) => wide.reduce((sum, at) => sum + (at[k] ?? 0), 0) / 4) as [
        number,
        number,
      ];
      // The first ledge takes over from here.
      if (hypot(cx - dx, cz - dz) < ledges.out + 1) continue;
      const [tu, tv] = [0.1 * (pick(i, j, 14) - 0.5), 0.1 * (pick(i, j, 15) - 0.5)];
      const top = 0.1 + 0.1 * (pick(i, j, 16) - 0.4);
      const ring = (inset: number, h: number) =>
        wide.flatMap(([x, z], k): Vec3[] => {
          // Every corner is worn off by a different amount.
          const [p, q] = [wide[(k + 3) % 4] ?? [x, z], wide[(k + 1) % 4] ?? [x, z]];
          const cut = 0.1 + 0.2 * pick(k, i, j);
          return [p, q].map(([u, v]) => {
            const [px, pz] = [mix(x, u, cut), mix(z, v, cut)];
            const t = 1 - (inset + 0.02) / hypot(px - cx, pz - cz);
            const [ex, ez] = [mix(cx, px, t), mix(cz, pz, t)];
            return [ex, bed(ez) + h + tu * (ex - cx) + tv * (ez - cz), ez];
          });
        });
      m.loft(
        [ring(0, -0.4), ring(0, top - 0.05), ring(0.06, top)],
        [chance > 0.7 ? old.mid : chance > 0.4 ? old.floor : 0x55615f],
      );
    }
}

/** Broad ledges, struck from the middle of the dish, that go down between the last of the ribs. */
function steps(m: Mason) {
  const { many, out, in: inner, high, low, from, to } = ledges;
  const tread = (out - inner) / many;
  const fall = (high - low) / (many - 1);
  const middle = 0.6;
  for (let k = 0; k < many; k++) {
    const far = out - tread * k;
    const near = far - tread;
    const top = high - fall * k;
    const long = (to - from) * far;
    const parts = max(3, Math.round(long / 1.9));
    const at = (n: number) => {
      if (n === 0) return from - 0.02 * pick(k, 0, 5);
      if (n === parts) return to + 0.02 * pick(k, 1, 5);
      return (
        from + ((to - from) * (n + 0.32 * (pick(n, k, 6) - 0.5) + 0.25 * ((k % 2) - 0.5))) / parts
      );
    };
    for (let n = 0; n < parts; n++) {
      const [a, b] = [at(n), at(n + 1)];
      const chance = pick(n, k, 7);
      const sunk = 0.05 * chance + (chance > 0.9 ? 0.12 : 0);
      const lean = 0.05 * (pick(n, k, 8) - 0.5);
      hoop(
        m,
        (turn, side, up) => {
          // Worn hollow where everybody walked, and its edge most of all.
          const trod = exp(-(((turn - middle) * far) ** 2) / 3.4);
          const nose = side < 0 ? 1 : 0.35;
          const wear = up > 0 ? 0.13 * trod * nose : 0;
          const r = (near + far) / 2 + side - 0.06 * chance;
          return [
            dx + r * cos(turn),
            top - 0.75 + up - wear - sunk + lean * (turn - a) * far,
            dz + r * sin(turn),
          ];
        },
        {
          ...{ from: a + 0.006 / far, to: b - 0.022 / far, parts: 2 },
          // Each goes under the one above it.
          ...{ thick: tread / 2 + 0.16, wide: 0.75, bevel: 0.055 },
          colour: () => (chance > 0.66 ? 0x849190 : chance > 0.33 ? 0x748386 : 0x67767c),
        },
      );
    }
  }
  for (const turn of [from - 0.045, to + 0.05]) cheek(m, turn, tread, fall);
}

/** The low wall at either end of the ledges, with a rounded top. */
function cheek(m: Mason, turn: number, tread: number, fall: number) {
  const { out, in: inner, high } = ledges;
  const points: Vec3[] = [];
  for (let r = out + 0.7; r > inner + 0.5; r -= 0.5) {
    const level = high - fall * max(0, (out - r) / tread - 0.5);
    points.push([dx + r * cos(turn), level + 0.02, dz + r * sin(turn)]);
  }
  const foot = points.at(-1);
  if (!foot) return;
  // It runs out level on the sand, and its head is cut on a slant like the ribs.
  for (const [on, up] of [
    [0.4, -0.12],
    [1.05, -0.17],
  ] as const)
    points.push([foot[0] - on * cos(turn), foot[1] + up, foot[2] - on * sin(turn)]);
  const way = track(points, [sin(turn), 0, -cos(turn)]);
  const at = way.at(1);
  // The side that looks up is +U or -U, as the wall runs.
  const up = at.u[1] > 0 ? 1 : -1;
  const section: readonly Vec2[] = [
    [-0.85, 0.3],
    [0.12, 0.3],
    [0.3, 0.24],
    [0.39, 0.1],
    [0.39, -0.1],
    [0.3, -0.24],
    [0.12, -0.3],
    [-0.85, -0.3],
  ];
  const outline: Outline = (metres) => {
    const k = 1 + 0.22 * max(0, metres / way.long - 0.82);
    return section.map(([u, v]) => [up * u * k, -v * k * up]);
  };
  const cuts = [0];
  while ((cuts.at(-1) ?? 0) < way.long - 2.2)
    cuts.push((cuts.at(-1) ?? 0) + 1.35 + 0.5 * pick(cuts.length, turn, 1));
  cuts.push(way.long);
  voussoirs(m, way, outline, {
    ...{ cuts, bends: 2, slant: -0.3 * up },
    colour: (i) => (i % 2 ? 0x63727a : 0x6f7e83),
  });
}

/** Round the pit stands a wall that sweeps up and down again, with pipes of stone let into it. */
const screen = { from: 2.03, to: 4.24, r: 6.55, thick: 0.34 } as const;
/** How high it stands, so far round. It fell away at one end, and nobody knows how high that was. */
const crest = (turn: number) => {
  const t = (turn - screen.from) / (screen.to - screen.from);
  return 1.15 + 3.35 * sin(PI * min(1, max(0, t)) ** 0.8) ** 1.25;
};
function wall(m: Mason) {
  const { from, to, r, thick } = screen;
  const base = dy - 0.5;
  const tall = 0.74;
  for (let row = 0; row < 7; row++) {
    const low = base + row * tall;
    let a = from + 0.05 * pick(row, 1, 1) - (row % 2 ? 0.1 : 0);
    while (a < to) {
      const b = min(to, a + 0.2 + 0.11 * pick(row, a, 2));
      const [start, end] = [max(from, a), b];
      a = b;
      const top = (turn: number) => min(low + tall, base + 0.5 + crest(turn));
      if (end - start < 0.03 || max(top(start), top(end)) - low < 0.12) continue;
      // Where no metal lies on top, only whole stones are left.
      if (start < from + 0.3 && min(top(start), top(end)) - low < 0.3) continue;
      const chance = pick(row, start, 3);
      hoop(
        m,
        (turn, out, up) => {
          const t = (up + 1) / 2;
          return [
            dx + (r + out + 0.03 * chance - 0.018 * row) * cos(turn),
            mix(low + 0.008, max(low + 0.06, top(turn) - 0.008), t),
            dz + (r + out + 0.03 * chance - 0.018 * row) * sin(turn),
          ];
        },
        {
          ...{ from: start + 0.0016, to: end - 0.0016, parts: 2, thick, wide: 1, bevel: 0.05 },
          colour: () => (chance > 0.7 ? 0x6c7b80 : chance > 0.35 ? old.mid : old.slate),
        },
      );
    }
  }
  // Metal along the top of it, but for the end that fell.
  hoop(
    m,
    (turn, out, up) => [
      dx + (r - 0.09 + out) * cos(turn),
      dy + crest(turn) + 0.02 + up * (1 - 0.4 * out),
      dz + (r - 0.09 + out) * sin(turn),
    ],
    {
      ...{
        from: from + 0.3,
        to: to - 0.02,
        parts: 22,
        thick: thick + 0.07,
        wide: 0.06,
        bevel: 0.3,
      },
      colour: (i) => (i % 7 === 3 ? old.bright : old.alloy),
    },
  );
}

/** A pipe with a mouth, like the longest ones of an organ, and as many of them as still sound. */
function pipe(m: Mason, turn: number, r: number, high: number, broken = false) {
  const far = screen.r - screen.thick - 0.1 + r * 0.1;
  const [x, z] = [dx + far * cos(turn), dz + far * sin(turn)];
  /** Which way it looks: at the dish. */
  const face = atan2(-sin(turn), -cos(turn));
  const sides = 12;
  const ring = (
    y: number,
    wide: number,
    bent: (a: number) => readonly [number, number] = () => [0, 0],
  ) =>
    Array.from({ length: sides }, (_, i): Vec3 => {
      // Anticlockwise for whoever looks down on it.
      const a = -(i * 2 * PI) / sides;
      const [draw, up] = bent(a);
      const own = wide * (1 - draw);
      return [x + own * cos(face + a), y + up, z + own * sin(face + a)];
    });
  const front = (a: number) => max(0, cos(a) - 0.35) / 0.65;
  const mouth = dy + 0.3 + high * 0.24;
  const gape = 0.2 + r * 0.55;
  const lost = (a: number) => (broken ? 0.5 * pick(floor(a * 9), turn, 1) - 0.3 : 0);
  const slant = (a: number) => [0, broken ? lost(a) : -0.55 * r * 2 * cos(a) * 0.8] as const;
  const crown = dy + high;
  type Part = readonly [ring: Vec3[], colour: number | ((side: number) => number), light: number];
  const stone = pick(turn, r, 1) > 0.5 ? old.pale : 0x7c8887;
  /** Only what looks at the dish is cut open. */
  const cut = (i: number) => (front((-(i + 0.5) * 2 * PI) / sides) > 0.02 ? 0x1a2127 : stone);
  const parts: Part[] = [
    [ring(dy - 0.4, r * 1.3), old.mid, 0.6],
    [ring(dy + 0.16, r * 1.3), old.mid, 0.9],
    [ring(dy + 0.24, r * 1.16), old.mid, 1],
    [ring(dy + 0.27, r * 0.86), stone, 0.8],
    [ring(mouth, r), stone, 1],
    // The mouth is cut in at an angle, and has a lip of metal over it.
    [ring(mouth + 0.02, r, (a) => [0.42 * front(a), -0.05 * front(a)]), cut, 0.85],
    [ring(mouth + gape, r, (a) => [0.3 * front(a), 0]), cut, 0.8],
    [
      ring(mouth + gape + 0.02, r * 1.05, (a) => [-0.05 * front(a), -0.05 * front(a)]),
      old.bright,
      1,
    ],
    [ring(mouth + gape + 0.2, r * 1.04), old.bright, 1.05],
    [ring(mouth + gape + 0.21, r * 0.98), stone, 0.86],
    [ring(mix(mouth + gape + 0.2, crown, 0.55), r * 0.97), stone, 1],
    [ring(crown - 0.05, r * 0.95, slant), stone, 1.05],
    [ring(crown, r * 0.9, slant), stone, 1.1],
    [ring(crown, r * 0.68, slant), stone, 0.9],
    [ring(crown - 0.8, r * 0.62), 0x1a2127, 0.35],
  ];
  m.within([x, z], () => {
    parts.forEach(([far, colour, light], k) => {
      const near = parts[k - 1];
      if (near) skin(m, near[0], far, colour, [near[2], light]);
    });
    const floorOf = parts.at(-1);
    if (floorOf) m.face(floorOf[0], 0x12181d, [0.3]);
  });
}

function pipes(m: Mason) {
  const many = 11;
  for (let i = 0; i < many; i++) {
    const turn = mix(
      screen.from + 0.13,
      screen.to - 0.12,
      (i + 0.24 * (pick(i, 4, 4) - 0.5)) / (many - 1),
    );
    // One is gone, and the wall behind it shows where it stood.
    if (i === 7) continue;
    const high = crest(turn) + 0.35 + 0.2 * pick(i, 2, 2);
    pipe(m, turn, 0.19 + 0.052 * high, i === 2 ? high * 0.62 : high, i === 2);
  }
  // It lies in front of its place, in two pieces, half in the sand.
  const spots = [
    [-3.95, 2.35, 0.7, 0.05],
    [-4.35, 3.3, 1.15, 0.16],
  ] as const;
  for (const [u, v, a, up] of spots) {
    const long = 1.25;
    const way = track(
      [
        [dx + u, dy + up, dz + v],
        [dx + u + long * cos(a), dy + up + 0.12, dz + v + long * sin(a)],
      ],
      [0, 1, 0],
    );
    const outline: Outline = () =>
      Array.from({ length: 12 }, (_, i): Vec2 => [
        0.38 * cos((i * PI) / 6),
        0.38 * sin((i * PI) / 6),
      ]);
    voussoirs(m, way, outline, { cuts: [0, long], colour: () => old.pale, broken: true });
  }
}

/** A shallow bowl of dark stones with metal run between them, and a rim that is still bright. */
function dish(m: Mason) {
  const level = (r: number) => dy - 0.06 + 0.42 * (r / 3.4) ** 2;
  const ring = (r: number, y: number, n: number, off = 0) =>
    Array.from({ length: n }, (_, i): Vec3 => {
      const a = -((i + off) * 2 * PI) / n;
      return [dx + r * cos(a), y, dz + r * sin(a)];
    });
  m.within([dx, dz], () => {
    // The bed of metal, which shows between the stones.
    const bed = [0.02, 1.2, 2.3, 3.5].map((r) => ring(r, level(r) - 0.035, 24));
    bed.forEach((far, i) => {
      const near = bed[i - 1];
      if (near) skin(m, far, near, old.alloy, [1, 1]);
    });
    // A boss in the middle, worn down to a shine.
    const boss = [
      ring(0.6, level(0.6) - 0.05, 20),
      ring(0.56, level(0) + 0.05, 20),
      ring(0.3, level(0) + 0.1, 20),
    ];
    boss.forEach((far, i) => {
      const near = boss[i - 1];
      if (near) skin(m, near, far, old.bright, [0.9, 1.05]);
    });
    m.face(boss[2] ?? [], old.bright, [1.08]);
    for (const [near, far, n, shift] of [
      [0.66, 1.92, 9, 0],
      [1.99, 3.36, 16, 0.4],
    ] as const)
      for (let i = 0; i < n; i++) {
        const [a, b] = [i + shift, i + 1 + shift].map((k) => (k * 2 * PI) / n) as [number, number];
        const chance = pick(i, n, 5);
        const cut = (inset: number, down: number) => {
          const point = (r: number, turn: number): Vec3 => [
            dx + r * cos(turn),
            level(r) - down - 0.012 * chance,
            dz + r * sin(turn),
          ];
          const [r0, r1] = [near + inset, far - inset];
          const [t0, t1] = [0.024 + inset, 0.024 + inset];
          const turns = (r: number, s: number) =>
            [0, 1, 2, 3].map((k) => mix(a + s / r, b - s / r, k / 3));
          return [
            ...turns(r1, t1).map((turn) => point(r1, turn)),
            ...turns(r0, t0)
              .reverse()
              .map((turn) => point(r0, turn)),
          ].reverse();
        };
        const [low, edge, top] = [cut(0, 0.06), cut(0, 0.018), cut(0.03, 0)];
        const colour = chance > 0.7 ? 0x6f7e83 : chance > 0.35 ? old.mid : 0x54626b;
        skin(m, low, edge, colour, [0.6, 0.9]);
        skin(m, edge, top, colour, [0.9, 1.04]);
        m.face(top, colour, [1.04]);
      }
  });
  // The rim is in four lengths. Outside of it a kerb of stones slopes down under the sand.
  for (let i = 0; i < 4; i++)
    hoop(
      m,
      (turn, out, up) => [
        dx + (3.6 + out) * cos(turn),
        dy + 0.33 + up - 0.1 * out,
        dz + (3.6 + out) * sin(turn),
      ],
      {
        ...{ from: (i * PI) / 2 + 0.4, to: ((i + 1) * PI) / 2 + 0.393, parts: 12 },
        ...{ thick: 0.23, wide: 0.15, bevel: 0.3 },
        colour: (k) => (k === 0 || k === 11 ? old.alloy : old.bright),
      },
    );
  const many = 19;
  for (let i = 0; i < many; i++) {
    const chance = pick(i, 3, 9);
    hoop(
      m,
      (turn, out, up) => [
        dx + (4.32 + out + 0.05 * chance) * cos(turn),
        dy - 0.22 + up - 0.2 * out - 0.05 * chance,
        dz + (4.32 + out + 0.05 * chance) * sin(turn),
      ],
      {
        ...{ from: (i * 2 * PI) / many + 0.004, to: ((i + 1) * 2 * PI) / many - 0.004, parts: 2 },
        ...{ thick: 0.47, wide: 0.5, bevel: 0.07 },
        colour: () => (chance > 0.6 ? old.mid : chance > 0.3 ? old.slate : old.deep),
      },
    );
  }
}

/** The ribs in the bay, the way between them, and the pit with the dish that it leads down to. */
export function buildBay(m: Mason) {
  m.mark('basin_sunken_rib_arch');
  for (const each of ribs) rib(m, each);
  paving(m);
  steps(m);
  m.mark('basin_submerged_vent_flute');
  wall(m);
  pipes(m);
  m.mark('basin_seabed_resonator');
  dish(m);
}
