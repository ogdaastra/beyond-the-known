import type { BufferGeometry } from 'three';
import {
  Carver,
  blend,
  curve,
  dice,
  dim,
  lumps,
  shade,
  smooth,
  tipped,
  TAU,
  TURN,
  type Paint,
  type Triple,
} from './carve';
import type { DepositModel } from './deposit-models';
import { bare, sprinkle } from './early-finds';
import { pieces, rosette } from './material-models';

const { cos, sin, sqrt } = Math;

/** Earth so full of iron that it went to stone in lenses, one on another. The cores still look hot. */
function emberOchre(gone: number): BufferGeometry {
  const c = new Carver();
  const roll = dice(51);
  const [burnt, red, orange, gold] = [
    shade(0x4e180e),
    shade(0x9a3a20),
    shade(0xdc7440),
    shade(0xffbe62, 0.2),
  ];
  const lenses = [
    [0, 0.12, 0, 0.62],
    [0.24, 0.32, 0.1, 0.5],
    [-0.14, 0.52, -0.06, 0.47],
    [0.12, 0.72, 0.06, 0.38],
    [-0.04, 0.9, 0, 0.27],
  ] as const;
  for (const [i, [x, y, z, r]] of lenses.slice(0, 5 - gone).entries()) {
    const [a, tall] = [i * TURN, 0.2 + 0.05 * roll()];
    // Swollen in the middle and thin at the rim, with the bright kind in the seam on top of it.
    c.turned(
      ({ u, y: high, x: px, z: pz, up }) => {
        const bed = lumps(px * 2, high * 34, pz * 2) + 0.5 * lumps(px * 9, high * 9, pz * 9);
        const rind = blend(
          blend(burnt, red, 0.6 + bed),
          orange,
          0.55 * smooth(up, 0.25, 0.9) + 0.4 * bed,
        );
        return blend(gold, rind, smooth(u + 0.12 * bed, 0.3, 0.4));
      },
      [[0.6, 0.01], [0.6, 0.6], [0.56, 0.76], [0.44, 0.8], [0.4, 0.9], [0.16, 1.02], [-0.12, 1.04], [-0.42, 0.9], [-0.55, 0.6]].map(([h = 0, w = 0]) => [h * tall, w * r] as const), // prettier-ignore
      40,
      { steps: 20, uneven: 0.36, at: [x, y, z], turn: tipped(a, 0.09, a) },
    );
  }
  sprinkle(c, [bare(0x5e2013, 0xc8603a, 0xa8603c), shade(0xd87a34), orange], 16 + gone * 9, 6, {
    size: 0.075,
    from: 0.55,
    to: 0.92,
  });
  return c.build(0.26);
}

/** What the wind leaves when a tether plant lets its float go: a tangle of its line, still pulling. */
function tetherSnarl(): BufferGeometry {
  const c = new Carver();
  const roll = dice(53);
  c.turned(
    ({ u, rise }) => dim(blend(shade(0xc27f58, 0.2), shade(0x5a2c1e, 0.05), u), 1 + 0.2 * rise),
    [
      [0.38, 0.02],
      [0.37, 0.06],
      [0.3, 0.08],
      [0.15, 0.085],
      [0.05, 0.13],
      [-0.06, 0.24],
    ],
    30,
    { steps: 14, lobes: 5, depth: 0.12, uneven: 0.3 },
  );
  // The line is wound round it, over and under itself.
  const wound = Array.from({ length: 150 }, (_, i): Triple => {
    const t = i / 149;
    const a = t * TAU * 5.4;
    const r = 0.155 + 0.05 * sin(a * 0.37 + 1) + 0.022 * sin(a * 2.3);
    return [cos(a) * r, 0.14 + 0.24 * t + 0.045 * sin(a * 1.31), sin(a) * r];
  });
  c.tube(({ v, u }) => blend(shade(0xe6b088, 0.34), shade(0xfff4e6, 0.44), 0.5 + 0.5 * sin(v * TAU * 2 + u * 700)), wound, () => 0.021, 7); // prettier-ignore
  // The loose ends float up, as the whole line did.
  for (let i = 0; i < 30; i++) {
    const [a, tall] = [i * TURN, roll(0.45, 1.35)];
    const [x, z] = [cos(a), sin(a)];
    const [far, bend] = [roll(0.12, 0.48) * tall, roll(-0.14, 0.14)];
    const at = (out: number, y: number, aside: number): Triple => [
      x * (0.09 + out) - z * aside,
      0.3 + y,
      z * (0.09 + out) + x * aside, // prettier-ignore
    ];
    c.tube(
      ({ u }) => blend(shade(0xd98f63, 0.35), shade(i % 4 ? 0xfff3e0 : 0xffc58c, 0.46), u),
      curve([at(0, -0.04, 0), at(far * 0.2, tall * 0.35, bend), at(far * 0.5, tall * 0.7, -bend), at(far, tall, bend * 0.4)], 14), // prettier-ignore
      (t) => 0.0095 * (1 - t) ** 0.7 + 0.0015,
      4,
    );
  }
  rosette(c, [shade(0x8a3a28, 0.2), shade(0xf29a6a, 0.4)], 8, 5, { far: 0.36, high: 0.13, wide: 0.17 }); // prettier-ignore
  return c.build(0.26);
}

/** Drips from the lamps of the deep, set in the cold like wax under a candle. */
function lampTallow(): BufferGeometry {
  const c = new Carver();
  const roll = dice(57);
  const [old, wax, fresh] = [shade(0x6f9c8a, 0.36), shade(0xb4e2ca, 0.44), shade(0xfaffea, 0.56)];
  c.bed(({ u, rise }) => blend(blend(wax, old, u), fresh, 0.5 * rise), 0.62, 0.09, 6, {
    rough: 0.03,
    rings: 12,
    sides: 46,
  });
  const columns = [
    [0, 0, 0.62, 0.15],
    [0.22, 0.08, 0.4, 0.12],
    [-0.2, 0.12, 0.32, 0.12],
    [-0.06, -0.24, 0.46, 0.11],
    [0.18, -0.2, 0.24, 0.1],
    [0.36, -0.06, 0.16, 0.09],
    [-0.36, -0.08, 0.2, 0.09],
  ] as const;
  for (const [x, z, tall, r] of columns) {
    // Every drip ran down over the ones before it, and stopped a little higher or lower.
    c.turned(
      ({ u, rise }) => blend(blend(fresh, wax, smooth(u, 0.05, 0.4)), old, smooth(u, 0.4, 1) * (0.75 - 0.4 * rise)), // prettier-ignore
      [[1.06, 0.01], [1.05, 0.34], [1, 0.62], [0.9, 0.72], [0.7, 0.68], [0.45, 0.8], [0.2, 1.05], [0.04, 1.7], [-0.04, 2.1]].map(([h = 0, w = 0]) => [h * tall, w * r] as const), // prettier-ignore
      32,
      { steps: 22, lobes: 7, depth: 0.09, uneven: 0.34, at: [x, 0, z], turn: [0, roll(0, 6), 0] },
    );
    for (let k = 0; k < 5; k++) {
      const [a, y, d] = [k * 1.31 + x * 9, tall * roll(0.25, 0.85), r * roll(0.14, 0.24)];
      const out = r * 0.74;
      c.turned(
        ({ u }) => blend(wax, fresh, u),
        [[5 * d, 0.001], [2.4 * d, 0.5 * d], [0.3 * d, d], [-0.8 * d, 0.8 * d], [-1.2 * d, 0.001]], // prettier-ignore
        9,
        { steps: 9, at: [x + cos(a) * out, y, z + sin(a) * out] },
      );
    }
  }
  return c.build(0.05);
}

/** Round stones, each as heavy as a person, in the nests that the slow water rolls them into. */
function fathomStone(gone: number): BufferGeometry {
  const c = new Carver();
  const roll = dice(59);
  const [night, blue, pale] = [shade(0x1a2140, 0.3), shade(0x5162a8, 0.42), shade(0xc6d2ff, 0.5)];
  c.bed(({ rise, u }) => blend(shade(0x141926), shade(0x4a5676), 0.35 + 0.7 * rise + 0.2 * u), 0.84, 0.1, 9, { rough: 0.05, rings: 11, sides: 42 }); // prettier-ignore
  const stones = [
    [0, 0.56, 0.02, 0.27],
    [0.3, 0.26, 0.14, 0.25],
    [-0.28, 0.25, 0.18, 0.24],
    [0.02, 0.27, -0.32, 0.26],
  ] as const;
  for (const [i, [x, y, z, r]] of stones.entries()) {
    if (i < gone) continue;
    // It was laid down in skins, and pale ones run round it like the bands of an agate.
    c.rock(
      ({ x: px, y: py, z: pz, up }) => {
        const wave = 0.05 * sin((px / r) * 3 + i) + 0.1 * lumps((px / r) * 2, i, (pz / r) * 2);
        const v = py / r + wave;
        const band = smooth(Math.abs(v - 0.05), 0.09, 0.05);
        const fine = 0.5 + 0.5 * sin(v * 38 + i * 2);
        const skin = blend(night, blue, 0.25 + 0.3 * fine + 0.3 * smooth(up, -0.2, 1));
        return blend(skin, pale, Math.max(band, 0.4 * smooth(Math.abs(v + 0.42), 0.04, 0.015)));
      },
      { at: [x, y, z], size: r, turn: [1.2 + i * 0.5, 0.4 * i, 0.5], seed: i, cuts: 0, lump: 0.03, rough: 0.004, detail: 4 }, // prettier-ignore
    );
  }
  for (let i = 0; i < 15; i++) {
    const [a, far, s] = [i * TURN, 0.2 + 0.14 * sqrt(i), roll(0.025, 0.065)];
    c.rock(({ up }) => blend(night, blue, 0.4 + 0.5 * up), { at: [cos(a) * far, 0.1 - 0.06 * far + s * 0.3, sin(a) * far], size: [s * 1.1, s * 0.8, s], seed: i, cuts: 0, detail: 2 }); // prettier-ignore
  }
  return c.build(0.22);
}

/** Gold gum that wells out of the ground under the land, always on the side of the light. */
function heartResin(): BufferGeometry {
  const c = new Carver();
  const roll = dice(61);
  c.rock(bare(0x3c2e16, 0x8a7238, 0x90804e), { at: [0, 0, 0], size: [0.56, 0.17, 0.48], seed: 5, detail: 3 }); // prettier-ignore
  const gum: Paint = ({ up, u }) =>
    blend(blend(shade(0xa8520c, 0.7), shade(0xf0a02c, 0.86), smooth(u, 0.05, 0.6)), shade(0xffeeb0, 0.95), smooth(up + u, 1, 2)); // prettier-ignore
  for (let i = 0; i < 17; i++) {
    const [a, far] = [i * TURN, 0.1 * sqrt(i)];
    const r = (0.21 - 0.0085 * i) * roll(0.88, 1.12);
    c.rock(gum, {
      at: [cos(a) * far, 0.18 + 0.24 * (1 - far * 1.7), sin(a) * far],
      size: [r, r * 1.18, r],
      seed: i,
      cuts: 0,
      lump: 0.08,
      rough: 0,
    });
  }
  // Some has run on down, and hangs there.
  for (let i = 0; i < 9; i++) {
    const [a, d] = [i * 0.71 + 0.3, roll(0.026, 0.045)];
    c.turned(
      gum,
      [
        [4 * d, 0.004],
        [2.2 * d, 0.45 * d],
        [0.4 * d, d],
        [-0.7 * d, 0.85 * d],
        [-1.1 * d, 0.001],
      ],
      11,
      { steps: 10, at: [cos(a) * 0.43, roll(0.08, 0.17), sin(a) * 0.38] },
    );
  }
  rosette(c, [shade(0x55612a, 0.3), shade(0xe0d070, 0.42)], 8, 4, { far: 0.62, high: 0.16, wide: 0.15, near: 0.3 }); // prettier-ignore
  return c.build(0.04);
}

/** What the last three regions give. */
export const farMaterials: Readonly<Record<string, DepositModel>> = {
  ember_ochre: {
    geometry: () => emberOchre(0),
    looks: pieces(3, emberOchre),
    material: 'stone',
    chips: 0xe07a40,
    aim: 0.5,
    light: 0.22,
  },
  tether_snarl: {
    geometry: tetherSnarl,
    material: 'plant',
    chips: 0xfff0dc,
    aim: 0.6,
    sway: 0.16,
    light: 0.1,
  },
  lamp_tallow: {
    geometry: lampTallow,
    material: 'crystal',
    chips: 0xe8ffe8,
    aim: 0.34,
    light: 0.9,
  },
  fathom_stone: {
    geometry: () => fathomStone(0),
    looks: pieces(3, fathomStone),
    material: 'stone',
    chips: 0x9fb0f0,
    aim: 0.4,
    light: 0.34,
  },
  heart_resin: {
    geometry: heartResin,
    material: 'crystal',
    chips: 0xffd67a,
    aim: 0.36,
    light: 0.8,
  },
};
