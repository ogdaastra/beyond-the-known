import type { BufferGeometry } from 'three';
import type { DepositModel } from './deposit-models';
import { Forge } from './forge';

const TAU = Math.PI * 2;

/** Blocks that have split off the foot of a cliff along flat, dark faces. */
function ballastSplit(): BufferGeometry {
  const f = new Forge();
  const tints = [0x37334a, 0x46415a, 0x5a546c];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    const r = i ? 0.42 : 0;
    const h = i ? 0.34 + f.random() * 0.34 : 0.86;
    f.tube(tints[i % 3] ?? 0x46415a, 0.2, 0.24, h, 6, {
      at: [Math.cos(a) * r, h / 2 - 0.04, Math.sin(a) * r],
      turn: [(f.random() - 0.5) * 0.24, a, (f.random() - 0.5) * 0.24],
      tip: 0x9a90ab,
      grain: 0.1,
    });
  }
  // Where it has parted there is a thin pale seam.
  for (let i = 0; i < 4; i++)
    f.box(0xe2cdb6, [0.44, 0.018, 0.3], {
      at: [0, 0.2 + i * 0.18, 0],
      turn: [0.05, i * 1.1, 0.04],
      grain: 0,
    });
  f.rock(0x413c54, 0.18, { at: [0.52, 0.08, 0.4], turn: [0.4, 0.2, 0], tip: 0x867d97 });
  return f.build(0.24);
}

/** Cast-off wing skin, blown into the lee of a stone and wound round it. */
function silkSnag(): BufferGeometry {
  const f = new Forge();
  f.rock(0x554e69, 0.3, { at: [0, 0.16, 0], scale: [1.2, 0.9, 1], tip: 0x8b8299 });
  f.rock(0x4a445d, 0.2, { at: [0.36, 0.1, -0.14], tip: 0x7d758d });
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4;
    f.leaf(0xcdbbe8, i % 3 ? 0xf6ecff : 0xffd9bd, 0.6 + f.random() * 0.34, 0.24, 0.62, {
      at: [Math.cos(a) * 0.18, 0.2, Math.sin(a) * 0.18],
      turn: [0.1, a, 0],
    });
  }
  return f.build(0.2);
}

/** A stout cup under a lid that lifts at night. */
function lanternCup(): BufferGeometry {
  const f = new Forge();
  const cup = (x: number, z: number, s: number, lean: number) => {
    f.tube(0x6d5a55, 0.05 * s, 0.09 * s, 0.5 * s, 7, {
      at: [x, 0.25 * s, z],
      turn: [lean, 0, lean * 0.6],
      tip: 0xa98a76,
    });
    f.tube(0xb98a78, 0.21 * s, 0.09 * s, 0.24 * s, 9, { at: [x, 0.58 * s, z], tip: 0xe7b69a });
    f.tube(0xfff0c2, 0.17 * s, 0.19 * s, 0.03, 9, { at: [x, 0.7 * s, z], tip: 0xffffff, grain: 0 });
    for (let i = 0; i < 5; i++)
      f.leaf(0x8a6a86, 0xd9b0c8, 0.32 * s, 0.17 * s, 0.5, {
        at: [
          x + 0.15 * s * Math.cos((i / 5) * TAU),
          0.62 * s,
          z + 0.15 * s * Math.sin((i / 5) * TAU),
        ],
        turn: [0, -(i / 5) * TAU, 0],
      });
  };
  cup(0, 0, 1, 0.05);
  cup(0.36, 0.16, 0.7, -0.12);
  cup(-0.26, 0.28, 0.56, 0.16);
  for (let i = 0; i < 6; i++) f.leaf(0x5b5a4a, 0x9fa07c, 0.4, 0.2, 0.8, { turn: [0, i * 1.05, 0] });
  return f.build(0.3);
}

/** Warm, clouded crystal, growing down out of dark rock into the light. */
function veilQuartz(): BufferGeometry {
  const f = new Forge();
  f.rock(0x39344b, 0.44, { at: [0, 0.14, 0], scale: [1.3, 0.6, 1.1], tip: 0x6d6580 });
  for (let i = 0; i < 8; i++) {
    const a = i * 2.39996;
    const r = 0.06 + 0.045 * i;
    f.spar(0xc79a86, 0xfff1dd, 0.075 + 0.03 * f.random(), 0.86 - 0.07 * i, {
      at: [Math.cos(a) * r, 0.2, Math.sin(a) * r],
      turn: [0.5 * Math.sin(a) * r * 2, a, -0.5 * Math.cos(a) * r * 2],
    });
  }
  return f.build(0.16);
}

export const cityModels: Readonly<Record<string, DepositModel>> = {
  ballast_split: { geometry: ballastSplit, material: 'stone', chips: 0x8d83a0, aim: 0.44 },
  silk_snag: {
    geometry: silkSnag,
    material: 'plant',
    chips: 0xf3e6ff,
    aim: 0.4,
    sway: 0.09,
    glow: 0.1,
  },
  lantern_cup: {
    geometry: lanternCup,
    material: 'plant',
    chips: 0xffdca8,
    aim: 0.56,
    sway: 0.03,
    glow: 0.3,
  },
  veil_quartz: {
    geometry: veilQuartz,
    material: 'crystal',
    chips: 0xffe6cf,
    aim: 0.46,
    glow: 0.42,
  },
};
