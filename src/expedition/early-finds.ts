import type { BufferGeometry } from 'three';
import {
  Carver,
  blend,
  curve,
  dice,
  dim,
  facing,
  lerp,
  lumps,
  shade,
  smooth,
  tipped,
  TAU,
  TURN,
  type Paint,
  type Placing,
  type Shade,
  type Triple,
} from './carve';

/** What the mounds of loose stuff have lying on them: the colours of it, and how thick it lies. */
export const sprinkle = (
  c: Carver,
  paints: readonly Paint[],
  count: number,
  seed: number,
  { from = 0.15, to = 1, size = 0.04, rise = () => 0 }: Sprinkle,
): void => {
  const roll = dice(seed);
  for (let i = 0; i < count; i++) {
    const a = roll(0, TAU);
    const r = lerp(from, to, Math.sqrt(roll()));
    const s = size * roll(0.5, 1.3);
    c.rock(paints[i % paints.length] ?? shade(0x888888), {
      at: [Math.cos(a) * r, rise(r) + s * 0.25, Math.sin(a) * r],
      turn: [0, roll(0, TAU), 0],
      size: [s, s * roll(0.5, 0.8), s * roll(0.7, 1)],
      seed: seed * 31 + i,
      cuts: 6,
      detail: 1,
      rough: 0,
    });
  }
};
interface Sprinkle {
  from?: number;
  to?: number;
  size?: number;
  rise?: (r: number) => number;
}

export function sandDrift(): BufferGeometry {
  const c = new Carver();
  const [pale, gold, damp, iron] = [0xecc98c, 0xd6ae70, 0xb48a56, 0x6f583d].map((t) => shade(t));
  if (!pale || !gold || !damp || !iron) throw new Error('No sand');
  // The wind or the swell left it in ripples, steep on one side, and they fork here and there.
  const ripple = (x: number, z: number) => {
    const at = x * 8.2 + z * 1.6 + 1.7 * lumps(x * 2.3 + 4, 1, z * 2.3) * 2;
    const part = at - Math.floor(at);
    return part < 0.68 ? smooth(part, 0, 0.68) : 1 - smooth(part, 0.68, 1);
  };
  const paint: Paint = ({ x, z, u, rise }) => {
    const crest = ripple(x, z);
    const sand = blend(blend(damp, gold, smooth(crest, 0, 0.5)), pale, smooth(crest, 0.4, 1));
    // Heavy dark grains are left behind in the troughs.
    const dark = smooth(lumps(x * 3 + 9, 5, z * 3) + 0.24 * (1 - crest), 0.16, 0.42);
    return dim(blend(sand, iron, 0.5 * dark), 1 + 0.12 * rise - 0.1 * u);
  };
  const waves = (x: number, z: number, t: number) => 0.022 * ripple(x, z) * (1 - t * t);
  c.bed(paint, 0.98, 0.23, 1, { rough: 0.02, rings: 26, sides: 60, over: waves });
  c.bed(paint, 0.52, 0.15, 2, {
    at: [0.58, 0.01, 0.3],
    rough: 0.02,
    rings: 14,
    sides: 36,
    over: waves,
  });
  // A few glassy grains catch the sun and set the drift apart from the ground.
  const roll = dice(5);
  for (let i = 0; i < 13; i++) {
    const [a, r] = [roll(0, TAU), roll(0.08, 0.62)];
    c.crystal(({ u }) => blend(shade(0xcfeaf0, 0.95), shade(0xffffff, 1), u), {
      at: [Math.cos(a) * r, 0.2 * (1 - smooth(r, 0.05, 0.95)), Math.sin(a) * r],
      turn: tipped(roll(0, TAU), roll(0.2, 1.1)),
      half: roll(0.012, 0.024),
      tall: roll(0.05, 0.095),
      seed: i + 3,
    });
  }
  return c.build(0.1, 0.2);
}

export function slateStack(): BufferGeometry {
  const c = new Carver();
  const roll = dice(11);
  const [deep, blue, grey] = [shade(0x4d5560, 0.1), shade(0x666f7b, 0.12), shade(0x828a93, 0.12)];
  const [rust, silt] = [shade(0xa8542f), shade(0x9b9a8a)];
  /** Split along its grain: the flat sides are bright, and the broken edges show the layers. */
  const sheet =
    (lean: number): Paint =>
    ({ x, y, z, up }) => {
      const layer = lumps(y * 60 + lean * 9, 3, lean);
      const flat = smooth(Math.abs(up), 0.55, 0.95);
      const face = blend(blue, grey, 0.5 + lumps(x * 3 + lean * 5, lean, z * 3));
      const edge = blend(deep, blue, 0.5 + layer);
      const stained = smooth(lumps(x * 2.4 + lean * 3, 8, z * 2.4), 0.12, 0.34);
      return blend(
        blend(blend(edge, face, flat), rust, 0.42 * stained),
        silt,
        0.35 * smooth(up, 0.8, 1),
      );
    };
  let y = 0;
  for (let i = 0; i < 11; i++) {
    const wide = 1.04 - i * 0.062 + roll(-0.05, 0.05);
    const thick = roll(0.034, 0.082);
    c.slab(sheet(i), [wide, thick, wide * roll(0.62, 0.86)], 20 + i, {
      at: [roll(-0.07, 0.07), y, roll(-0.05, 0.05)],
      turn: [roll(-0.035, 0.035), i * 0.27 + roll(-0.4, 0.4), roll(-0.045, 0.045)],
      corners: 6 + ((i * 5) % 4),
      bevel: 0.2,
    });
    y += thick * 0.9;
    // A rust line gives the metal away.
    if (i === 4 || i === 7)
      c.slab(dim(rust, 0.86), [wide * 0.9, 0.022, wide * 0.64], 50 + i, {
        at: [0.01, y - 0.004, 0],
        turn: [0, i * 0.27, 0],
        corners: 9,
      });
  }
  // Sheets have slipped off and lean against the pile.
  c.slab(sheet(20), [0.68, 0.05, 0.56], 71, { at: [0.5, 0.2, 0.26], turn: [0.62, 0.5, -0.86] });
  c.slab(sheet(23), [0.5, 0.036, 0.44], 72, { at: [-0.5, 0.15, 0.14], turn: [0.3, -0.4, 0.95] });
  c.slab(sheet(26), [0.4, 0.034, 0.32], 73, { at: [0.1, 0.01, 0.56], turn: [0.16, 1.1, 0.06] });
  for (let i = 0; i < 9; i++) {
    const a = roll(0, TAU);
    const s = roll(0.08, 0.17);
    c.slab(sheet(30 + i), [s, 0.02, s * 0.7], 80 + i, {
      at: [Math.cos(a) * roll(0.5, 0.74), 0.012, Math.sin(a) * roll(0.44, 0.6)],
      turn: [roll(-0.25, 0.25), a, roll(-0.25, 0.25)],
      corners: 5,
    });
  }
  return c.build(0.16);
}

export interface Cell {
  readonly x: number;
  readonly z: number;
  /** How far it goes from its middle, in this direction. */
  readonly reach: (round: number) => number;
}
/** Ground that dried and cracked. Each piece ends half way to the next, less `gap`. */
export function cells(count: number, spread: number, gap: number, seed: number): Cell[] {
  const roll = dice(seed);
  const spots = Array.from({ length: count + 12 }, (_, i) => {
    const [a, r] = [i * TURN, spread * Math.sqrt(i) * roll(0.86, 1.12)];
    return [Math.cos(a) * r, Math.sin(a) * r] as const;
  });
  return spots.slice(0, count).map(([x, z], i) => {
    const near = spots
      .filter((_, k) => k !== i)
      .map(([ox, oz]) => {
        const far = Math.hypot(ox - x, oz - z);
        return [(ox - x) / far, (oz - z) / far, far / 2 - gap] as const;
      });
    const reach = (round: number) => {
      let sum = 0;
      for (const [nx, nz, d] of near) {
        const toward = (Math.cos(round) * nx + Math.sin(round) * nz) / Math.max(0.01, d);
        if (toward > 0) sum += toward ** 22;
      }
      return Math.min(spread * 1.25, sum ** (-1 / 22));
    };
    return { x, z, reach };
  });
}

/** A squared block that stands on its origin. None of its faces is quite true, and corners are off. */
export function block(
  c: Carver,
  paint: Paint,
  [wide, high, deep]: Triple,
  seed: number,
  { skew = 0.07, chips = 2, bevel = 0.05, ...placing }: Placing & BlockLook = {},
): void {
  const roll = dice(seed);
  const off = () => roll(-skew, skew);
  const way = (x: number, y: number, z: number, d: number) => {
    const far = Math.hypot(x, y, z);
    return { n: [x / far, y / far, z / far] as Triple, d };
  };
  const planes = [
    way(0, -1, 0, 0),
    way(off(), 1, off(), high),
    way(1, off(), off(), wide / 2),
    way(-1, off(), off(), wide / 2),
    way(off(), off(), 1, deep / 2),
    way(off(), off(), -1, deep / 2),
  ];
  for (let i = 0; i < chips; i++) {
    const [x, z] = [roll() < 0.5 ? -1 : 1, roll() < 0.5 ? -1 : 1];
    const corner = way(x * roll(0.5, 1), roll(0.2, 1), z * roll(0.5, 1), 0);
    const [nx, ny, nz] = corner.n;
    const out = (Math.abs(nx) * wide) / 2 + ny * high + (Math.abs(nz) * deep) / 2;
    planes.push({ n: corner.n, d: out * roll(0.84, 0.94) });
  }
  c.hewn(planes, Math.min(wide, high, deep) * bevel, paint, placing);
}
interface BlockLook {
  skew?: number;
  chips?: number;
  bevel?: number;
}

/** A sharp broken piece with flat faces all round. */
export function shard(
  c: Carver,
  paint: Paint,
  size: Triple,
  seed: number,
  placing: Placing = {},
): void {
  const roll = dice(seed);
  const planes = Array.from({ length: 11 }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / 11;
    return facing(i * TURN + roll(-0.4, 0.4), Math.asin(y), roll(0.72, 1));
  });
  const by = placing.scale ?? 1;
  const scale: Triple =
    typeof by === 'number'
      ? [size[0] * by, size[1] * by, size[2] * by]
      : [size[0] * by[0], size[1] * by[1], size[2] * by[2]];
  c.hewn(planes, 0.05, paint, { ...placing, scale });
}

/** Broken rock with the seabed in its hollows and on whatever looks up. */
export const bare =
  (tint: number, light: number, dust: number, settled = 0.5): Paint =>
  ({ up, rise }) => {
    const stone = blend(shade(tint), shade(light), 0.45 + 0.8 * rise);
    return blend(stone, shade(dust), settled * smooth(up - 0.5 * rise, 0.35, 1));
  };

export function bloomCrust(): BufferGeometry {
  const c = new Carver();
  const roll = dice(4);
  const stone = bare(0x4b3b37, 0x806a60, 0x9c8a74, 0.35);
  c.rock(stone, { at: [0, 0.17, 0], size: [0.58, 0.34, 0.48], seed: 3, detail: 4, cuts: 13 });
  c.rock(stone, { at: [0.46, 0.07, 0.2], size: [0.32, 0.2, 0.27], seed: 7 });
  c.rock(stone, { at: [-0.44, 0.03, 0.26], size: [0.2, 0.12, 0.17], seed: 8 });
  // It grew in round buds, one on another, and each of them is banded like the ring of a tree.
  const bud = (at: Triple, s: number, orange: boolean) => {
    const [low, mid, high] = orange
      ? [shade(0x7e2f18, 0.2), shade(0xd9703f, 0.3), shade(0xffc08a, 0.34)]
      : [shade(0x0c4a42, 0.2), shade(0x1f9a83, 0.3), shade(0x8df2d4, 0.36)];
    c.rock(
      ({ u, x, z }) => {
        const ring = 0.5 + 0.5 * Math.sin(u * 26 + 5 * lumps(x * 9, 1, z * 9));
        return blend(
          blend(low, mid, smooth(u, 0.15, 0.6)),
          high,
          smooth(u, 0.55, 1) * (0.45 + 0.55 * ring),
        );
      },
      {
        at,
        size: [s, s * 0.86, s],
        seed: at[0] * 90,
        cuts: 0,
        lump: 0.09,
        rough: 0.012,
        detail: 2,
      },
    );
  };
  const patch = (x: number, z: number, wide: number, count: number, orange: boolean) => {
    for (let i = 0; i < count; i++) {
      const [a, r] = [i * TURN + x, wide * Math.sqrt((i + 0.3) / count)];
      const [px, pz] = [x + Math.cos(a) * r, z + Math.sin(a) * r];
      const top = 0.17 + 0.32 * Math.sqrt(Math.max(0, 1 - (px / 0.56) ** 2 - (pz / 0.46) ** 2));
      bud([px, top - 0.02, pz], lerp(0.105, 0.045, r / wide) * roll(0.8, 1.25), orange);
    }
  };
  patch(0.02, 0.02, 0.36, 26, false);
  patch(-0.32, 0.2, 0.16, 9, false);
  patch(0.24, 0.27, 0.13, 9, true);
  patch(-0.16, -0.25, 0.1, 6, true);
  bud([0.5, 0.25, 0.2], 0.085, false);
  bud([0.58, 0.2, 0.27], 0.055, false);
  bud([0.42, 0.24, 0.29], 0.05, false);
  return c.build(0.2);
}

export function saltPlates(): BufferGeometry {
  const c = new Carver();
  const roll = dice(9);
  const [white, grey, rose] = [shade(0xfffaf0, 0.16), shade(0xd2cdbd, 0.05), shade(0xf0d8cf, 0.1)];
  const crust: Paint = ({ rise, u, x, z }) =>
    blend(
      blend(grey, white, 0.62 + 0.7 * rise - 0.3 * u),
      rose,
      0.5 * smooth(lumps(x * 3, 2, z * 3), 0, 0.3),
    );
  c.bed(crust, 0.76, 0.08, 4, { rough: 0.045, rings: 14, sides: 46 });
  // The crust dried, cracked, and pushed its own rims up as it grew.
  for (const { x, z, reach } of cells(15, 0.165, 0.004, 12))
    c.plate(
      ({ u, ...spot }) => blend(crust({ u: 0, ...spot }), white, smooth(u, 0.6, 0.95)),
      reach,
      {
        at: [x, 0.055 + 0.03 * roll(), z],
        turn: tipped(roll(0, TAU), roll(-0.02, 0.17)),
        curl: roll(0.9, 2.6),
        thick: 0.05,
      },
    );
  // Salt grows in cubes, one out of the side of the other.
  const cube = (at: Triple, s: number, turn: Triple, seed: number) => {
    const skew = dice(seed);
    const planes = [0, 1, 2, 3].map((k) => facing((k * TAU) / 4, 0, s * skew(0.8, 1.1)));
    planes.push({ n: [0, 1, 0], d: s * skew(0.7, 1.2) }, { n: [0, -1, 0], d: s });
    c.hewn(planes, s * 0.1, ({ u }) => blend(shade(0xb9cdd3, 0.8), shade(0xffffff, 0.92), u), {
      at,
      turn,
    });
  };
  for (const [x, z, s] of [
    [0.05, -0.06, 0.085],
    [-0.3, 0.2, 0.06],
    [0.34, 0.24, 0.07],
    [-0.2, -0.36, 0.055],
    [0.42, -0.2, 0.045],
  ] as const)
    // prettier-ignore
    for (let k = 0; k < 6; k++) {
      const [a, r] = [k * TURN, k ? s * roll(1, 1.7) : 0];
      cube(
        [x + Math.cos(a) * r, 0.1 + s * roll(0.1, 1), z + Math.sin(a) * r],
        s * (k ? roll(0.34, 0.75) : 1),
        [roll(-0.5, 0.5), roll(0, 1.5), roll(-0.5, 0.5)],
        k + x * 99,
      );
    }
  return c.build(0.08, 0.24);
}

export function hornPlant(): BufferGeometry {
  const c = new Carver();
  const roll = dice(21);
  const [foot, flesh, warm, tip] = [
    shade(0x55271f, 0.12),
    shade(0xb5532f, 0.34),
    shade(0xf2904f, 0.42),
    shade(0xffe0a8, 0.46),
  ];
  /** Ringed like the horn of an ibex, broad across and thin, and it curls over at the end. */
  const horn = (a: number, tall: number, lean: number, wide: number, bend: number) => {
    const [ox, oz] = [Math.cos(a), Math.sin(a)];
    const at = (out: number, up: number, aside = 0): Triple => [
      ox * out - oz * aside,
      up,
      oz * out + ox * aside,
    ];
    const rings = Math.round(tall * 13);
    c.tube(
      ({ u, rise }) => {
        const ring = 0.5 + 0.5 * Math.cos(u * rings * TAU);
        const body = blend(blend(foot, flesh, smooth(u, 0, 0.24)), warm, smooth(u, 0.2, 0.62));
        return dim(blend(body, tip, smooth(u, 0.62, 1)), 0.8 + 0.2 * ring + 0.1 * rise);
      },
      curve(
        [
          at(0.05, -0.03),
          at(0.1 + lean * 0.16, tall * 0.3, bend * 0.2),
          at(0.12 + lean * 0.5, tall * 0.66, bend * 0.6),
          at(0.1 + lean, tall * 0.92, bend),
          at(0.06 + lean * 1.32, tall, bend * 1.25),
        ],
        rings * 3,
      ),
      (t) =>
        wide * (0.7 + 0.5 * smooth(t, 0, 0.2)) * (1 - t ** 1.7) *
          (1 + 0.075 * Math.cos(t * rings * TAU) * (1 - t)) + 0.002, // prettier-ignore
      12,
      { lobes: 2, depth: 0.26 },
    );
  };
  for (let i = 0; i < 8; i++)
    horn(
      (i / 8) * TAU + roll(-0.2, 0.2),
      roll(0.82, 1.24),
      roll(0.2, 0.44),
      roll(0.062, 0.084),
      roll(-0.16, 0.16),
    );
  for (let i = 0; i < 6; i++)
    horn(
      i * 1.05 + 0.5 + roll(-0.2, 0.2),
      roll(0.3, 0.56),
      roll(0.28, 0.46),
      roll(0.045, 0.06),
      roll(-0.08, 0.08),
    );
  // The dry skins of older ones are left round its foot.
  for (let i = 0; i < 9; i++) {
    const a = i * 0.7 + roll(-0.2, 0.2);
    const [x, z, far] = [Math.cos(a), Math.sin(a), roll(0.24, 0.36)];
    c.leaf(
      ({ u }) => blend(shade(0x6b4634, 0.05), shade(0xb08a63, 0.12), u),
      curve([[x * 0.06, 0.1, z * 0.06], [x * 0.2, 0.13, z * 0.2], [x * far, 0.02, z * far]], 6), // prettier-ignore
      { side: [-z, 0, x], width: (t) => 0.14 * (1 - t) ** 0.6 + 0.004, cup: 0.5 },
    );
  }
  c.rock(({ rise }) => dim(foot, 1.1 + rise), {
    at: [0, 0.03, 0],
    size: [0.19, 0.12, 0.19],
    seed: 5,
    cuts: 0,
  });
  return c.build(0.26);
}

export function resinPod(): BufferGeometry {
  const c = new Carver();
  const roll = dice(33);
  const pod = (x: number, z: number, s: number, seed: number) => {
    c.group(
      { at: [x, 0, z], turn: [roll(-0.12, 0.12), roll(0, TAU), roll(-0.12, 0.12)], scale: s },
      () => {
        const [rind, amber, gold] = [
          shade(0x6b3214, 0.3),
          shade(0xc86f1d, 0.5),
          shade(0xffc659, 0.72),
        ];
        // Ripe ones are so full that the light comes through between the ribs.
        c.turned(
          ({ u, rise, y }) => {
            const between = smooth(-rise, -0.2, 0.9);
            const body = blend(
              rind,
              blend(amber, gold, smooth(y, 0.1, 0.5)),
              0.25 + 0.75 * between,
            );
            return blend(body, rind, 0.8 * smooth(1 - u, 0.9, 1) + 0.5 * smooth(u, 0.86, 1));
          },
          [[0.64, 0.012], [0.615, 0.05], [0.575, 0.075], [0.53, 0.15], [0.41, 0.265], [0.25, 0.305], [0.1, 0.245], [-0.03, 0.1]], // prettier-ignore
          42,
          { steps: 24, lobes: 7, depth: 0.055, uneven: 0.16 },
        );
        // Its mouth has dried back into a small crown, with a bead that never drops.
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * TAU;
          const [px, pz] = [Math.cos(a), Math.sin(a)];
          c.leaf(
            ({ u }) => blend(shade(0x5c3a1c, 0.1), shade(0xb98a4a, 0.2), u),
            curve([[px * 0.05, 0.59, pz * 0.05], [px * 0.09, 0.66, pz * 0.09], [px * 0.15, 0.69, pz * 0.15]], 5), // prettier-ignore
            { side: [-pz, 0, px], width: (t) => 0.075 * (1 - t ** 2) + 0.003, cup: 0.5, across: 2 },
          );
        }
        c.rock(shade(0xffd98a, 0.95), {
          at: [0, 0.64, 0],
          size: [0.062, 0.07, 0.062],
          seed,
          cuts: 0,
          rough: 0,
          detail: 2,
        });
        // Slow beads run down its side.
        for (let i = 0; i < 4; i++) {
          const [a, y] = [roll(0, TAU), roll(0.16, 0.5)];
          const out = 0.3 * Math.sqrt(Math.max(0.1, 1 - ((y - 0.25) / 0.36) ** 2));
          const d = roll(0.024, 0.044);
          c.turned(
            shade(0xffb743, 0.95),
            [[1.9 * d, 0.001], [1.1 * d, 0.32 * d], [0.2 * d, 0.9 * d], [-0.6 * d, 0.85 * d], [-1.05 * d, 0.001]], // prettier-ignore
            10,
            { steps: 10, at: [Math.cos(a) * out, y, Math.sin(a) * out] },
          );
        }
      },
    );
  };
  pod(0, 0, 0.96, 1);
  pod(0.38, 0.17, 0.68, 2);
  pod(-0.23, 0.34, 0.56, 3);
  pod(-0.3, -0.2, 0.4, 4);
  for (let i = 0; i < 11; i++) {
    const a = i * TURN;
    const [x, z] = [Math.cos(a), Math.sin(a)];
    const [near, far, high] = [roll(0.1, 0.24), roll(0.46, 0.64), roll(0.1, 0.26)];
    c.leaf(
      ({ u, v }) =>
        dim(
          blend(shade(0x33452f, 0.3), shade(0x93a862, 0.42), smooth(u, 0, 0.9)),
          1.12 - 0.3 * (1 - smooth(Math.abs(v), 0, 0.14)),
        ),
      curve([[x * near, 0, z * near], [x * lerp(near, far, 0.4), high, z * lerp(near, far, 0.4)], [x * lerp(near, far, 0.8), high * 0.8, z * lerp(near, far, 0.8)], [x * far, 0.02, z * far]], 10), // prettier-ignore
      {
        side: [-z, 0, x],
        width: (t) => 0.24 * Math.sin(Math.PI * (0.12 + 0.88 * t)) ** 0.8 + 0.004,
        cup: 0.34,
        ripple: [2.5, 0.16],
        phase: i,
        across: 6,
      },
    );
  }
  return c.build(0.2);
}

interface SparLook {
  readonly base: readonly [dark: number, light: number, dust: number];
  readonly foot: number;
  readonly body: number;
  readonly tip: number;
  readonly count: number;
  readonly tall: number;
  readonly seed: number;
}
/** Six-sided crystals out of a broken rock: a few great ones, and a crowd of small ones at their feet. */
export function sparCluster({
  base,
  foot,
  body,
  tip,
  count,
  tall,
  seed,
}: SparLook): BufferGeometry {
  const c = new Carver();
  const roll = dice(seed);
  const stone = bare(...base, 0.4);
  c.rock(stone, { at: [0, 0.03, 0], size: [0.56, 0.24, 0.46], seed, detail: 4, cuts: 14 });
  c.rock(stone, { at: [0.46, 0.02, 0.2], size: [0.32, 0.15, 0.26], seed: seed + 1 });
  c.rock(stone, { at: [-0.42, 0, -0.22], size: [0.2, 0.12, 0.17], seed: seed + 2, detail: 2 });
  const paint: Paint = ({ u }) =>
    blend(
      blend(shade(foot, 0.62), shade(body, 0.95), smooth(u, 0.02, 0.45)),
      shade(tip, 1),
      smooth(u, 0.5, 1),
    );
  const grow = (a: number, r: number, half: number, high: number, lean: number, i: number) =>
    c.crystal(paint, {
      at: [Math.cos(a) * r, 0.16 - 0.24 * r, Math.sin(a) * r],
      turn: tipped(a, lean),
      half,
      tall: high,
      seed: seed * 40 + i,
      flat: roll(0.72, 1),
      snapped: i % 7 === 4,
      point: roll(0.95, 1.2),
    });
  for (let i = 0; i < count; i++) {
    const a = i * TURN + roll(-0.4, 0.4);
    const h = tall * (i === 0 ? 1 : lerp(0.82, 0.34, i / count) * roll(0.85, 1.15));
    grow(
      a,
      i ? 0.09 + 0.036 * i : 0,
      0.045 + 0.075 * (h / tall) * roll(0.8, 1.15),
      h,
      i ? 0.16 + 0.05 * i : 0.07,
      i,
    );
  }
  for (let i = 0; i < 22; i++) {
    const [a, r] = [roll(0, TAU), roll(0.16, 0.5)];
    grow(a, r, roll(0.014, 0.03), roll(0.08, 0.2), roll(0.2, 1.1), 60 + i);
  }
  return c.build(0.2);
}

export function lanternBell(): BufferGeometry {
  const c = new Carver();
  const roll = dice(14);
  const bell = (x: number, z: number, h: number, s: number, lean: number, to: number) => {
    const [ox, oz] = [Math.cos(to), Math.sin(to)];
    const [tx, tz] = [x + ox * lean * h, z + oz * lean * h];
    c.tube(
      ({ u }) => blend(shade(0x1c3f47, 0.25), shade(0x4fb3a3, 0.4), u),
      curve([[x * 0.3, -0.02, z * 0.3], [x, h * 0.36, z], [lerp(x, tx, 0.42), h * 0.8, lerp(z, tz, 0.42)], [lerp(x, tx, 0.86), h * 1.03, lerp(z, tz, 0.86)], [tx, h * 0.97, tz]], 18), // prettier-ignore
      (t) => s * (0.034 - 0.017 * t + 0.012 * smooth(t, 0.9, 1)),
      8,
    );
    c.group({ at: [tx, h * 0.97, tz], turn: tipped(to, 0.2), scale: s }, () => {
      // Thin skin over eight ribs, open below, with its hem turned out.
      c.turned(
        ({ u, rise }) => {
          const skin = blend(shade(0x1d7f78, 0.4), shade(0xbafbe9, 0.5), smooth(u, 0.1, 0.95));
          return blend(skin, shade(0x146058, 0.36), 0.55 * smooth(rise, 0.5, 1) * (1 - 0.5 * u));
        },
        [[0.05, 0.004], [0.035, 0.05], [-0.02, 0.11], [-0.11, 0.155], [-0.21, 0.168], [-0.275, 0.2], [-0.3, 0.25]], // prettier-ignore
        40,
        { steps: 18, lobes: 8, depth: 0.05 },
      );
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU;
        const [px, pz] = [Math.cos(a), Math.sin(a)];
        c.tube(
          ({ u }) => blend(shade(0x54ecc9, 0.45), shade(0xf2fffb, 0.5), u),
          curve([[0, -0.04, 0], [px * 0.035, -0.18, pz * 0.035], [px * 0.075, -0.33 - 0.04 * (i % 2), pz * 0.075]], 7), // prettier-ignore
          (t) => 0.006 + 0.016 * smooth(t, 0.7, 0.95),
          6,
        );
      }
      c.rock(shade(0xeafff8, 0.6), {
        at: [0, -0.19, 0],
        size: [0.07, 0.085, 0.07],
        seed: 3,
        cuts: 0,
        rough: 0,
        detail: 2,
      });
    });
  };
  bell(0.03, 0.01, 0.98, 1.1, 0.17, 0.3);
  bell(0.12, 0.09, 0.66, 0.86, 0.42, 0.9);
  bell(-0.12, 0.05, 0.76, 0.92, 0.34, 2.8);
  bell(0.01, -0.13, 0.5, 0.7, 0.42, 4.7);
  bell(-0.1, -0.08, 0.32, 0.5, 0.5, 3.8);
  for (let i = 0; i < 10; i++) {
    const a = i * TURN;
    const [x, z] = [Math.cos(a), Math.sin(a)];
    const [far, high] = [roll(0.26, 0.42), roll(0.14, 0.3)];
    c.leaf(
      ({ u, v }) =>
        dim(
          blend(shade(0x123239, 0.3), shade(0x3f9a8c, 0.42), u),
          1.1 - 0.25 * (1 - smooth(Math.abs(v), 0, 0.2)),
        ),
      curve([[x * 0.03, 0, z * 0.03], [x * far * 0.4, high, z * far * 0.4], [x * far, high * 0.62, z * far]], 9), // prettier-ignore
      {
        side: [-z, 0, x],
        width: (t) => 0.13 * Math.sin(Math.PI * (0.1 + 0.9 * t)) ** 0.7 + 0.003,
        cup: 0.4,
      },
    );
  }
  return c.build(0.24);
}

/** One valve: ribs run out from the hinge, and it is banded by the years. It lies hollow side down. */
export function valve(
  c: Carver,
  s: number,
  tints: readonly [Shade, Shade, Shade],
  ribs: number,
  placing: Placing,
): void {
  const [rows, wide] = [7, 4 * ribs + 1];
  const first = c.point(0, 0, 0, 0, 0.5, 0);
  for (let n = 1; n <= rows; n++)
    for (let i = 0; i < wide; i++) {
      const [t, v] = [n / rows, i / (wide - 1)];
      const round = (v - 0.5) * 2.5;
      const rib = Math.cos((v - 0.5) * ribs * TAU);
      // The rim is a scallop, and the two ears by the hinge are cut short.
      const r =
        s *
        t *
        (0.94 + 0.06 * Math.cos(round * 1.5) + 0.028 * rib * t) *
        (1 - 0.2 * Math.abs(round / 1.25) ** 4);
      const dome =
        0.46 * Math.sin(Math.PI * Math.min(1, 0.16 + 0.84 * t)) ** 0.75 * Math.cos(round * 0.92);
      const high = s * (dome + 0.022 * rib * t * smooth(t, 0, 0.4));
      c.point(Math.cos(round) * r, high, Math.sin(round) * r * 1.06, t, v, rib);
    }
  for (let i = 0; i + 1 < wide; i++) c.face(first, first + 1 + i, first + 2 + i);
  c.weave(first + 1, rows, wide);
  const [dark, light, inside] = tints;
  c.finish(({ u, rise }) => {
    const year = 0.5 + 0.5 * Math.sin(u * 21 + Math.sin(u * 47));
    return blend(
      blend(blend(dark, light, 0.25 + 0.75 * year), dark, 0.4 * smooth(-rise, 0, 1)),
      inside,
      smooth(1 - u, 0.7, 1),
    );
  }, placing);
}

/** A sea snail: a tube that grows as it winds down round its own middle. */
export function whelk(
  c: Carver,
  s: number,
  [dark, light, inside]: readonly [Shade, Shade, Shade],
  placing: Placing,
  sides = 11,
): void {
  const turns = 4.6;
  const line = Array.from({ length: 74 }, (_, i): Triple => {
    const t = i / 73;
    const [a, r] = [t * turns * TAU, s * 0.3 * Math.exp((t - 1) * 3.1)];
    return [Math.cos(a) * r, s * (1.1 - 1.12 * Math.exp((t - 1) * 2.7)), Math.sin(a) * r];
  });
  c.tube(
    ({ u, v }) =>
      blend(
        blend(dark, light, 0.5 + 0.5 * Math.sin(v * TAU * 2 + u * 90)),
        inside,
        smooth(u, 0.985, 1),
      ),
    line,
    (t) => s * 0.33 * Math.exp((t - 1) * 3),
    sides,
    placing,
  );
}

export function shellBed(): BufferGeometry {
  const c = new Carver();
  const roll = dice(17);
  const [cream, sand] = [shade(0xf3e6d2, 0.05), shade(0xc0ab8d)];
  c.bed(({ rise, u }) => blend(sand, cream, 0.5 + 0.8 * rise - 0.2 * u), 0.72, 0.07, 8, {
    rough: 0.035,
    rings: 12,
    sides: 40,
  });
  const kinds: readonly (readonly [Shade, Shade, Shade])[] = [
    [shade(0xb0705f, 0.22), shade(0xf0c0ac, 0.3), shade(0xfff2ea, 0.42)],
    [shade(0x9c8468, 0.2), shade(0xe6d5bb, 0.28), shade(0xfffaf0, 0.42)],
    [shade(0x6d5a62, 0.24), shade(0xc6b0b0, 0.3), shade(0xf4eef4, 0.45)],
  ];
  const kind = (i: number) => kinds[i % kinds.length] ?? ([sand, cream, cream] as const);
  for (let i = 0; i < 17; i++) {
    const [a, r] = [i * TURN, 0.06 + 0.6 * Math.sqrt(i / 17)];
    const s = lerp(0.31, 0.16, i / 17) * roll(0.8, 1.2);
    // Some lie open side up.
    const over = i % 4 === 2;
    valve(c, s, kind(i), i % 3 === 1 ? 5 : 9, {
      at: [
        Math.cos(a) * r - 0.5 * s * Math.cos(a),
        0.05 * (1 - r) + (over ? s * 0.5 : 0.012 + roll(0, 0.05)),
        Math.sin(a) * r,
      ],
      turn: over
        ? [Math.PI + roll(-0.4, 0.4), roll(0, TAU), roll(-0.4, 0.4)]
        : [roll(-0.4, 0.4), roll(0, TAU), roll(-0.35, 0.35)],
    });
  }
  whelk(c, 0.26, kind(1), { at: [0.16, 0.12, 0.1], turn: [1.35, 0.4, 0.5] });
  whelk(c, 0.19, kind(0), { at: [-0.34, 0.09, 0.3], turn: [1.5, 0, -1.9] });
  whelk(c, 0.14, kind(2), { at: [0.36, 0.07, -0.34], turn: [1.2, 1, 2.6] });
  sprinkle(c, [cream, sand, shade(0xe2b7a4, 0.1)], 26, 6, {
    size: 0.02,
    to: 0.7,
    rise: (r) => 0.06 * (1 - r),
  });
  return c.build(0.09, 0.3);
}

export function ribbonWeed(): BufferGeometry {
  const c = new Carver();
  const roll = dice(27);
  for (let i = 0; i < 15; i++) {
    const [a, r] = [i * TURN + roll(-0.3, 0.3), 0.03 + 0.2 * Math.sqrt(i / 15)];
    const tall = i < 9 ? roll(1.15, 1.8) : roll(0.45, 0.95);
    const lean = roll(0.12, 0.34) * tall;
    const bend = roll(-0.22, 0.22);
    const [ox, oz] = [Math.cos(a), Math.sin(a)];
    const at = (out: number, up: number, aside: number): Triple => [
      ox * (r + out) - oz * aside,
      up,
      oz * (r + out) + ox * aside, // prettier-ignore
    ];
    const [dark, green, lime] = [
      shade(0x1c4427, 0.34),
      shade(i % 3 ? 0x5fa544 : 0x86b84c, 0.4),
      shade(i % 3 ? 0xb4e67a : 0xe2f7a0, 0.44),
    ];
    const torn = i % 5 === 2;
    c.leaf(
      ({ u, v, rise }) => {
        const rib = 1 - smooth(Math.abs(v), 0.02, 0.2);
        const blade = blend(blend(dark, green, smooth(u, 0, 0.4)), lime, smooth(u, 0.35, 1));
        return dim(blend(blade, dark, 0.45 * rib * (1 - u)), 1 + 0.35 * rise);
      },
      curve([at(-r * 0.6, -0.03, 0), at(lean * 0.1, tall * 0.3, bend * 0.3), at(lean * 0.45, tall * 0.62, bend), at(lean * 0.8, tall * 0.9, bend * 0.5), at(lean * 1.3, tall * 0.98, bend * -0.3)], 26), // prettier-ignore
      {
        side: [-oz + 0.4 * bend, 0, ox],
        width: (t) =>
          (0.05 + 0.13 * smooth(t, 0.02, 0.4)) *
            (torn ? 1 - smooth(t, 0.86, 0.95) : (1 - t ** 5) ** 0.7) +
          0.003,
        cup: 0.22,
        ripple: [tall * 4.4, 0.34],
        phase: i * 1.7,
        across: 4,
      },
    );
  }
  // What holds it down: a knot of short roots over a stone.
  c.rock(bare(0x4d5148, 0x7c7f70, 0x8c8a70), {
    at: [0, -0.01, 0.02],
    size: [0.2, 0.08, 0.17],
    seed: 4,
  });
  for (let i = 0; i < 12; i++) {
    const a = i * 0.55;
    const far = roll(0.16, 0.25);
    const [x, z] = [Math.cos(a), Math.sin(a)];
    c.tube(
      ({ u }) => blend(shade(0x59482c, 0.1), shade(0x8f7a48, 0.2), u),
      curve([[x * 0.05, 0.09, z * 0.05], [x * far * 0.7, 0.075, z * far * 0.7], [x * far, -0.02, z * far]], 6), // prettier-ignore
      (t) => 0.016 - 0.009 * t,
      6,
    );
  }
  return c.build(0.36);
}

export function noduleBed(): BufferGeometry {
  const c = new Carver();
  const roll = dice(8);
  const [pit, body, worn, silt] = [
    shade(0x17141d),
    shade(0x37323f, 0.08),
    shade(0x8f86a4, 0.2),
    shade(0x8c8494),
  ];
  c.bed(({ rise, u }) => dim(silt, 0.62 + 0.5 * rise + 0.1 * u), 0.76, 0.035, 5, {
    rough: 0.03,
    rings: 10,
    sides: 36,
  });
  for (let i = 0; i < 19; i++) {
    const [a, r] = [i * TURN, 0.165 * Math.sqrt(i)];
    const s = (i < 12 ? roll(0.1, 0.18) : roll(0.05, 0.09)) * 1.05;
    // Knobs all over, like a cauliflower. They are polished on top and black underneath.
    c.rock(
      ({ rise, up, x, y, z }) => {
        const knob = lumps((x / s) * 4.4 + i, (y / s) * 4.4, (z / s) * 4.4);
        return blend(
          blend(pit, body, smooth(knob + rise, -0.4, 0.2)),
          worn,
          smooth(knob + 0.6 * rise + 0.3 * up, 0.12, 0.6),
        );
      },
      {
        at: [Math.cos(a) * r, s * roll(0.32, 0.6), Math.sin(a) * r],
        size: [s * 1.15, s * 0.85, s],
        seed: 60 + i,
        cuts: 0,
        lump: 0.1,
        rough: 0.13,
        detail: s > 0.13 ? 3 : 2,
      },
    );
  }
  return c.build(0.1);
}

/** Six-sided columns, cracked across where their own weight has settled them. */
export function weightColumns(): BufferGeometry {
  const c = new Carver();
  const roll = dice(31);
  const [dark, brown, tan, metal] = [
    shade(0x3a281e),
    shade(0x6b4a36),
    shade(0xa97c55),
    shade(0xe9b984, 0.5),
  ];
  const column = (at: Triple, turn: Triple, half: number, tall: number, seed: number) => {
    const own = dice(seed);
    const start = own(0, TAU);
    const count = seed % 4 === 1 ? 5 : 6;
    const sides = Array.from({ length: count }, (_, i) => ({
      round: start + ((i + own(-0.14, 0.14)) / count) * TAU,
      d: half * own(0.82, 1),
    }));
    c.group({ at, turn }, () => {
      for (let y = 0, i = 0; y < tall; i++) {
        const drum = Math.min(tall - y, own(0.13, 0.27));
        const last = y + drum >= tall - 0.02;
        const shift = own(0.965, 1.02);
        const tone = own(0, 0.5);
        c.hewn(
          [
            { n: [0, -1, 0], d: 0 },
            facing(own(0, TAU), 1.571 - own(0, last ? 0.1 : 0.03), drum - 0.004),
            ...sides.map(({ round, d }) => facing(round, 0, d * shift)),
          ],
          half * 0.075,
          ({ up, u }) => {
            const wall = blend(blend(dark, brown, 0.35 + tone + 0.5 * u), tan, 0.35 * tone);
            // The worn top shows the metal.
            return last ? blend(wall, metal, smooth(up, 0.3, 0.8)) : wall;
          },
          { at: [own(-0.008, 0.008), y, own(-0.008, 0.008)] },
        );
        y += drum;
      }
    });
  };
  column([0, -0.03, 0], [0.04, 0, 0.02], 0.27, 0.82, 1);
  for (let i = 0; i < 9; i++) {
    const [a, ring] = [i * 0.72 + 0.3, 0.42 + (i % 3) * 0.1];
    column(
      [Math.cos(a) * ring, -0.03, Math.sin(a) * ring],
      tipped(a, roll(-0.02, 0.09)),
      roll(0.16, 0.22),
      roll(0.2, 0.64) * (1.1 - 0.3 * ring),
      2 + i,
    );
  }
  // One has gone over.
  column([0.62, 0.13, 0.22], tipped(0.8, 1.52), 0.16, 0.6, 21);
  const stone = bare(0x4a3426, 0x8a6547, 0x9a8468);
  sprinkle(c, [stone], 14, 12, { size: 0.055, from: 0.6, to: 0.86 });
  return c.build(0.2);
}

export function sulphurCrust(): BufferGeometry {
  const c = new Carver();
  const roll = dice(41);
  const [ash, ochre, lemon] = [shade(0x3f342d), shade(0x9a7527, 0.1), shade(0xf3d33a, 0.24)];
  // A little chimney of its own ash, with the yellow thickest round its mouth.
  c.turned(
    ({ u, rise, x, y, z }) => {
      const patch = lumps(x * 6, y * 6, z * 6);
      const bed = blend(ash, ochre, smooth(patch + 0.7 - u, 0, 0.5));
      return dim(blend(bed, lemon, smooth(patch + 0.62 - u * 1.1, 0.1, 0.45)), 1 + 0.1 * rise);
    },
    [[0.3, 0.02], [0.33, 0.07], [0.43, 0.1], [0.45, 0.15], [0.38, 0.22], [0.25, 0.3], [0.12, 0.42], [0.02, 0.54], [-0.05, 0.6]], // prettier-ignore
    44,
    { steps: 30, uneven: 0.42 },
  );
  for (let i = 0; i < 46; i++) {
    const a = i * TURN + roll(-0.4, 0.4);
    const t = roll();
    const [r, y] = [lerp(0.13, 0.46, t), lerp(0.42, 0.04, t ** 0.7)];
    const s = roll(0.02, 0.05) * lerp(1.25, 0.8, t);
    c.crystal(({ u }) => blend(shade(0xc88a10, 0.66), shade(0xffee78, 0.95), smooth(u, 0, 0.8)), {
      at: [Math.cos(a) * r, y - s * 0.4, Math.sin(a) * r],
      turn: tipped(a + roll(-0.7, 0.7), roll(0.1, 1.1)),
      half: s,
      tall: s * roll(2.4, 4.2),
      seed: i + 9,
      sides: 4,
      point: 1.2,
      bevel: s * 0.12,
    });
  }
  sprinkle(c, [lemon, ochre, ash], 18, 13, { size: 0.03, from: 0.42, to: 0.66 });
  return c.build(0.18);
}
