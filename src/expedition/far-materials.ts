import type { BufferGeometry } from 'three';
import type { DepositModel } from './deposit-models';
import { Forge } from './forge';

const { cos, sin, sqrt, PI } = Math;
/** Turns by this much, one after another, never line up. */
const TURN = 2.39996;

/** Earth so full of iron that it went to stone in lenses, one on another. The cores still look hot. */
function emberOchre(gone: number): BufferGeometry {
  const f = new Forge(0.36);
  const lenses = [
    [0, 0.12, 0, 0.62],
    [0.24, 0.32, 0.1, 0.5],
    [-0.14, 0.52, -0.06, 0.47],
    [0.12, 0.72, 0.06, 0.38],
    [-0.04, 0.9, 0, 0.27],
  ] as const;
  for (const [i, [x, y, z, r]] of lenses.slice(0, 5 - gone).entries()) {
    const [a, tall] = [i * TURN, 0.17 + 0.05 * f.random()];
    f.tube(i % 2 ? 0x7e2a1a : 0x92341d, r * 0.82, r, tall, 7, {
      at: [x, y, z],
      turn: [0.09 * sin(a), a, 0.09 * cos(a)],
      tip: i % 2 ? 0xd8683a : 0xc4522e,
      grain: 0.14,
    });
    // Between two lenses there is a seam of the bright kind.
    f.tube(0xffa246, r * 0.72, r * 0.74, 0.045, 9, {
      at: [x, y + tall * 0.52, z],
      turn: [0.09 * sin(a), a, 0.09 * cos(a)],
      tip: 0xffd27a,
      grain: 0.05,
    });
  }
  for (let i = 0; i < 6 + gone * 5; i++) {
    const [a, far] = [i * TURN, 0.62 + 0.035 * i];
    f.rock(i % 3 ? 0x8a3220 : 0xd87a34, 0.05 + 0.05 * f.random(), {
      at: [cos(a) * far, 0.04, sin(a) * far * 0.9],
      scale: [1.3, 0.6, 1.1],
      turn: [0, a, 0],
      tip: 0xe08a50,
    });
  }
  return f.build(0.3);
}

/** What the wind leaves when a tether plant lets its float go: a tangle of its line, still pulling. */
function tetherSnarl(): BufferGeometry {
  const f = new Forge(0.24);
  f.tube(0x6d3a2a, 0.07, 0.13, 0.36, 6, { at: [0, 0.17, 0], tip: 0xb06a48, grain: 0.1 });
  for (let i = 0; i < 4; i++)
    f.hoop(i % 2 ? 0xffe6c4 : 0xf7c9a2, 0.2 - 0.02 * i, 0.028, 12, {
      at: [0.02 * sin(i * 2), 0.2 + 0.07 * i, 0.02 * cos(i * 2)],
      turn: [PI / 2 + 0.22 * sin(i * 1.7), 0.24 * cos(i * 2.3), i],
      tip: 0xffffff,
      grain: 0.04,
    });
  // The loose ends float up, as the whole line did.
  for (let i = 0; i < 18; i++) {
    const [a, tall] = [i * TURN, 0.55 + 0.8 * f.random()];
    f.leaf(
      0xe8a67c,
      i % 4 ? 0xfff3e0 : 0xffc58c,
      tall,
      0.026,
      0.12 + 0.36 * f.random(),
      { at: [cos(a) * 0.1, 0.34, sin(a) * 0.1], turn: [0, a, 0], grain: 0.03 },
      6,
    );
  }
  for (let i = 0; i < 3; i++)
    f.leaf(
      0xa84a34,
      0xf08a5a,
      0.3,
      0.2,
      0.24,
      { at: [0, 0.02, 0], turn: [0.5, i * 2.1, 0], grain: 0.08 },
      3,
    );
  return f.build(0.3);
}

/** Drips from the lamps of the deep, set in the cold like wax under a candle. */
function lampTallow(): BufferGeometry {
  const f = new Forge(0.12);
  f.tube(0x7aa694, 0.42, 0.56, 0.08, 11, { at: [0, 0.03, 0], tip: 0xcdf0d8, grain: 0.08 });
  const columns = [
    [0, 0, 0.62, 0.15],
    [0.22, 0.08, 0.4, 0.12],
    [-0.2, 0.12, 0.32, 0.12],
    [-0.06, -0.24, 0.46, 0.11],
    [0.18, -0.2, 0.24, 0.1],
    [0.36, -0.06, 0.16, 0.09],
    [-0.36, -0.08, 0.2, 0.09],
  ] as const;
  for (const [i, [x, z, tall, r]] of columns.entries()) {
    f.tube(0xa8d8c0, r * 0.62, r * 1.25, tall, 8, {
      at: [x, tall / 2, z],
      turn: [0.05 * sin(i), i, 0.05 * cos(i)],
      tip: 0xf4ffe8,
      grain: 0.05,
    });
    f.rock(0xf8ffe0, r * 0.66, {
      at: [x, tall, z],
      scale: [1, 0.72, 1],
      tip: 0xffffff,
      grain: 0.02,
    });
    for (let k = 0; k < 3; k++) {
      const a = i + k * 2.1;
      f.rock(0xd4f4dc, r * 0.26, {
        at: [x + cos(a) * r * 0.9, tall * (0.3 + 0.2 * k), z + sin(a) * r * 0.9],
        scale: [0.8, 1.7, 0.8],
        tip: 0xffffff,
      });
    }
  }
  return f.build(0.06);
}

/** Round stones, each as heavy as a person, in the nests that the slow water rolls them into. */
function fathomStone(gone: number): BufferGeometry {
  const f = new Forge(0.3);
  f.tube(0x1c2230, 0.6, 0.78, 0.14, 11, { at: [0, 0.03, 0], tip: 0x3c4660, grain: 0.14 });
  const stones = [
    [0, 0.56, 0.02, 0.27],
    [0.3, 0.26, 0.14, 0.25],
    [-0.28, 0.25, 0.18, 0.24],
    [0.02, 0.27, -0.32, 0.26],
  ] as const;
  for (const [i, [x, y, z, r]] of stones.slice(gone).entries()) {
    f.rock(0x2a3350, r, { at: [x, y, z], turn: [i, i * 2, 0], tip: 0x7e8fd0, grain: 0.03 }, 2);
    // It was laid down in skins, and a pale one runs round the middle.
    f.hoop(0xa9b8ff, r * 0.99, r * 0.055, 18, {
      at: [x, y, z],
      turn: [1.2 + i * 0.5, 0.4 * i, 0],
      tip: 0xe6ecff,
      grain: 0.02,
    });
  }
  for (let i = 0; i < 9; i++) {
    const [a, far] = [i * TURN, 0.2 + 0.17 * sqrt(i)];
    f.rock(
      0x39446a,
      0.04 + 0.03 * f.random(),
      { at: [cos(a) * far, 0.12, sin(a) * far], tip: 0x98a6e0 },
      1,
    );
  }
  return f.build(0.26);
}

/** Gold gum that wells out of the ground under the land, always on the side of the light. */
function heartResin(): BufferGeometry {
  const f = new Forge(0.1);
  f.rock(0x4a3a1c, 0.36, { at: [0, 0.05, 0], scale: [1.5, 0.5, 1.3], tip: 0x86703a });
  for (let i = 0; i < 12; i++) {
    const [a, far] = [i * TURN, 0.11 * sqrt(i)];
    const r = 0.2 - 0.011 * i;
    f.rock(
      i % 3 ? 0xe08a1c : 0xc86c14,
      r,
      {
        at: [cos(a) * far, 0.2 + 0.24 * (1 - far * 1.6), sin(a) * far],
        scale: [1, 1.24, 1],
        turn: [a, 0, 0],
        tip: 0xffe89a,
        grain: 0.03,
      },
      1,
    );
  }
  for (let i = 0; i < 5; i++) {
    const a = i * 1.257 + 0.4;
    f.leaf(
      0x6d7a34,
      0xe0d070,
      0.34,
      0.15,
      0.24,
      { at: [cos(a) * 0.3, 0.06, sin(a) * 0.3], turn: [0, PI / 2 - a, 0], grain: 0.06 },
      3,
    );
  }
  return f.build(0.05);
}

const pieces = (count: number, build: (gone: number) => BufferGeometry) =>
  Array.from({ length: count }, (_, gone) => () => build(gone));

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
