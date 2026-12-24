import { BoxGeometry, type BufferGeometry } from 'three';
import type { DepositModel } from './deposit-models';
import { Forge } from './forge';

const { cos, sin, sqrt, PI } = Math;
/** Turns by this much, one after another, never line up. */
const TURN = 2.39996;

/** Crystals that grew in moving water, every one of them bent the way that it goes. +Z is that way. */
function leaningSpar(gone: number): BufferGeometry {
  const f = new Forge(0.3);
  f.rock(0x39424c, 0.42, { at: [0, 0.03, -0.04], scale: [1.35, 0.42, 1.1], tip: 0x6f7f8c });
  const spars = [
    [0, -0.08, 0.13, 1.25, 0.62],
    [0.2, 0.02, 0.1, 0.92, 0.7],
    [-0.21, 0, 0.105, 1.02, 0.74],
    [0.09, 0.2, 0.08, 0.66, 0.86],
    [-0.11, 0.22, 0.07, 0.52, 0.92],
    [0.33, -0.12, 0.07, 0.6, 0.66],
    [-0.35, -0.13, 0.065, 0.56, 0.72],
  ] as const;
  for (const [i, [x, z, r, tall, lean]] of spars.entries()) {
    // The tall ones come away first, and leave their stumps.
    const broken = i < gone * 2;
    const placing = {
      at: [x, 0.07, z],
      turn: [lean, i * 0.7, 0.05 * sin(i * 2)],
      grain: 0.07,
    } as const;
    if (broken)
      f.tube(0x7ea2b4, r * 0.95, r, 0.16, 6, { ...placing, at: [x, 0.13, z], tip: 0xe4f8ff });
    else f.spar(0x6f93a8, 0xeafaff, r, tall, placing);
  }
  for (let i = 0; i < 7 + gone * 5; i++) {
    const [a, far] = [i * TURN, 0.34 + 0.06 * sqrt(i)];
    f.gem(0x8fb4c6, 0.03 + 0.035 * f.random(), {
      at: [cos(a) * far, 0.05, sin(a) * far + 0.16],
      turn: [0.8, a, 0],
      tip: 0xf0fcff,
    });
  }
  return f.build(0.22);
}

/** Grains that something sticky has caught as they ran past, and built up into a comb of arches. */
function sandLace(): BufferGeometry {
  const f = new Forge(0.2);
  f.rock(0xa98f64, 0.4, { at: [0, 0, 0], scale: [1.4, 0.26, 1], tip: 0xdcc48e });
  const fans = [
    [0, 0, 0.58, 0],
    [0.24, 0.14, 0.42, 0.7],
    [-0.27, 0.1, 0.46, -0.6],
    [0.06, -0.25, 0.36, 1.4],
    [-0.12, 0.31, 0.28, 0.2],
  ] as const;
  for (const [i, [x, z, r, a]] of fans.entries()) {
    const lean = 0.16 * cos(i * 2.2);
    for (let k = 0; k < 4; k++) {
      const each = r * (1 - 0.23 * k);
      f.hoop(k % 2 ? 0xd9bf88 : 0xc4a870, each, 0.017 + 0.004 * k, 18, {
        at: [x, 0.02, z],
        turn: [lean, a, 0],
        tip: 0xfff3d2,
        grain: 0.1,
      });
    }
    // Ribs from the foot to the rim, and a bead of sand wherever two of them cross.
    for (let k = 0; k < 7; k++) {
      const t = (0.16 + (0.68 * k) / 6) * PI;
      const [dx, dy] = [cos(t) * r, sin(t) * r];
      f.tube(0xcdb27c, 0.009, 0.014, r * 0.98, 5, {
        at: [x + dx * 0.5 * cos(a), dy * 0.5 + 0.02, z - dx * 0.5 * sin(a)],
        turn: [lean, a, t - PI / 2],
        tip: 0xfff0ca,
        grain: 0.06,
      });
      f.gem(0xe8d29e, 0.026, {
        at: [x + dx * cos(a), dy + 0.02 + lean * 0.02, z - dx * sin(a)],
        tip: 0xffffff,
      });
    }
  }
  return f.build(0.2);
}

/** The heaviest grains, dropped first and all in one place, in ridges as sharp as a dune. */
function winnowedGarnet(): BufferGeometry {
  const f = new Forge(0.16);
  f.tube(0xa88f6a, 0.6, 1.02, 0.08, 14, { at: [0, 0.01, 0], tip: 0xd6bf90, grain: 0.06 });
  for (let i = 0; i < 5; i++) {
    const [z, wide] = [0.5 - 0.25 * i, 0.8 - 0.1 * Math.abs(i - 1.8)];
    for (let k = 0; k < 13; k++) {
      const t = k / 6 - 1;
      const tall = (0.15 + 0.05 * f.random()) * (1 - t * t * 0.84);
      f.cone(k % 3 ? 0x5c0f22 : 0x7e1a2e, 0.12, tall, 5, {
        at: [t * wide, 0.05 + tall / 2, z - 0.22 * t * t + 0.04 * f.random()],
        turn: [0.16, k * 1.3, 0],
        scale: [1.25, 1, 1],
        tip: 0xd8405a,
        grain: 0.18,
      });
    }
  }
  for (let i = 0; i < 26; i++) {
    const [a, far] = [i * TURN, 0.16 * sqrt(i)];
    f.gem(i % 4 ? 0xa8203c : 0xff8a7a, 0.018 + 0.022 * f.random(), {
      at: [cos(a) * far, 0.1 + 0.07 * f.random(), sin(a) * far * 0.8],
      tip: 0xffb4a8,
    });
  }
  return f.build(0.12);
}

/** Floats that came off the ropes overhead, holding on to the floor by what is left of them. */
function bladderSkin(): BufferGeometry {
  const f = new Forge(0.14);
  const floats = [
    [0, 0, 0.92, 0.25],
    [0.24, 0.1, 0.6, 0.18],
    [-0.22, 0.14, 0.7, 0.2],
    [0.04, -0.24, 0.44, 0.15],
  ] as const;
  for (const [i, [x, z, tall, r]] of floats.entries()) {
    f.tube(0x4d5a44, 0.014, 0.03, tall, 5, {
      at: [x * 0.7, tall / 2, z * 0.7],
      turn: [z * 0.5, 0, -x * 0.5],
      tip: 0x93a878,
    });
    const at = [x, tall + r * 0.7, z] as const;
    f.rock(
      0x7fa892,
      r,
      { at, scale: [0.9, 1.22, 0.9], turn: [0, i, 0.1], tip: 0xe9fff2, grain: 0.03 },
      2,
    );
    // Seams from pole to pole, as on a lantern.
    for (let k = 0; k < 3; k++)
      f.hoop(0x5f8068, r * 1.0, 0.009, 18, {
        at,
        turn: [0, i + (k * PI) / 3, 0],
        scale: [0.9, 1.23, 0.9],
        tip: 0xc4e4cc,
        grain: 0.04,
      });
  }
  // One has burst, and lies open.
  for (let i = 0; i < 6; i++)
    f.leaf(
      0x86a88e,
      0xf2fff6,
      0.3,
      0.17,
      0.24,
      { at: [0.36, 0.02, -0.2], turn: [0.7, i * 1.05, 0], grain: 0.05 },
      3,
    );
  for (let i = 0; i < 7; i++)
    f.leaf(
      0x3a4a38,
      0x6f8a5c,
      0.22 + 0.16 * f.random(),
      0.05,
      0.2,
      { at: [0.06 * cos(i), 0, 0.06 * sin(i)], turn: [0, i * TURN, 0] },
      3,
    );
  return f.build(0.2);
}

/** A limb of the wood overhead, come down after a long time. Ropes laid round ropes, all the way in. */
function hangwood(gone: number): BufferGeometry {
  const f = new Forge(0.36);
  const lengths = 3 - gone;
  for (let part = 0; part < 3; part++) {
    const x = (part - 1) * 0.58;
    if (part >= lengths) {
      // What was sawn off leaves its dust, and the hollow that it lay in.
      f.rock(0x8a7048, 0.2, {
        at: [x, 0, 0.02],
        scale: [1.2, 0.18, 0.8],
        tip: 0xc8aa72,
        grain: 0.14,
      });
      continue;
    }
    const y = 0.2 + 0.035 * sin(part * 2.4);
    f.tube(0x3b2f24, 0.15, 0.17, 0.6, 8, {
      at: [x, y, 0],
      turn: [0, 0, PI / 2 + 0.05 * sin(part * 3)],
      tip: 0x6a553c,
      grain: 0.12,
    });
    for (let k = 0; k < 6; k++) {
      const a = (k * PI) / 3 + part * 0.62;
      f.tube(k % 2 ? 0x59462f : 0x4a3a28, 0.05, 0.055, 0.64, 5, {
        at: [x, y + 0.15 * sin(a), 0.15 * cos(a)],
        turn: [0.26 * cos(a), 0.26 * sin(a), PI / 2],
        tip: 0x9a8056,
        grain: 0.12,
      });
    }
  }
  // The ends have come unlaid. The one that is still whole keeps its tuft.
  for (const side of lengths === 3 ? [-1, 1] : [-1]) {
    const x = side * 0.88;
    for (let i = 0; i < 9; i++)
      f.leaf(
        0x5a4630,
        0xc0a270,
        0.26 + 0.2 * f.random(),
        0.045,
        0.16 * f.random(),
        {
          at: [x, 0.2 + 0.1 * sin(i * 2.1), 0.1 * cos(i * 2.1)],
          turn: [0.5 * cos(i * 1.9), 0, (-side * PI) / 2 + 0.5 * sin(i * 1.9)],
        },
        3,
      );
  }
  // Something green got on with living on it.
  for (let i = 0; i < 5 * lengths; i++)
    f.rock(i % 2 ? 0x3f6a54 : 0x5b8a62, 0.05 + 0.03 * f.random(), {
      at: [-0.8 + 0.115 * i, 0.37, 0.06 * sin(i * 1.7)],
      scale: [1.3, 0.5, 1.1],
      tip: 0xa8d8a0,
    });
  return f.build(0.26);
}

/** Threads of glass, drawn out of the melt by the force of it and blown up here to snag on a stone. */
function kilnHair(): BufferGeometry {
  const f = new Forge(0.14);
  f.rock(0x2c2422, 0.34, { at: [0, 0.04, 0], scale: [1.4, 0.62, 1], tip: 0x5a4438 });
  f.rock(0x2c2422, 0.2, { at: [0.32, 0.04, 0.18], scale: [1.2, 0.8, 1], tip: 0x5a4438 });
  for (let i = 0; i < 46; i++) {
    const [a, tall] = [i * TURN, 0.4 + 0.62 * f.random()];
    const far = 0.24 * sqrt(f.random());
    f.leaf(
      i % 3 ? 0xb87a34 : 0x8f5426,
      i % 5 ? 0xffe6ae : 0xffffff,
      tall,
      0.013,
      0.5 + 0.5 * f.random(),
      { at: [cos(a) * far, 0.12, sin(a) * far], turn: [0, a * 0.42, 0.24 * sin(a)], grain: 0.04 },
      6,
    );
  }
  // A drop at the end of a thread is where it stopped.
  for (let i = 0; i < 9; i++) {
    const a = i * TURN;
    f.rock(
      0xe09a3c,
      0.022 + 0.014 * f.random(),
      { at: [cos(a) * 0.36, 0.16 + 0.05 * i, sin(a) * 0.36], tip: 0xfff2c8 },
      1,
    );
  }
  return f.build(0.05);
}

/** Cubes on black rock, each face with a film on it that is another colour from every side. */
function peacockOre(gone: number): BufferGeometry {
  const f = new Forge(0.3);
  f.rock(0x17141c, 0.46, {
    at: [0, 0.08, 0],
    scale: [1.35, 0.62, 1.1],
    tip: 0x3c3446,
    grain: 0.12,
  });
  const film = [0x1f7f8c, 0x6a3fa8, 0xa83a7c, 0xb8862c, 0x2a5fb0, 0x2f9a6a] as const;
  const sheen = [0x7ff4e4, 0xc79cff, 0xff9ad0, 0xffe07a, 0x8cc4ff, 0xa4ffc4] as const;
  const cubes = [
    [0, 0.42, 0, 0.36],
    [0.29, 0.31, 0.12, 0.27],
    [-0.28, 0.33, 0.06, 0.29],
    [0.08, 0.3, 0.31, 0.24],
    [-0.1, 0.28, -0.3, 0.25],
    [0.42, 0.17, -0.12, 0.19],
    [-0.44, 0.17, -0.1, 0.2],
    [-0.24, 0.16, 0.34, 0.17],
    [0.28, 0.15, -0.33, 0.18],
  ] as const;
  for (const [i, [x, y, z, size]] of cubes.entries()) {
    if (i < gone * 3) {
      f.box(0x241f2c, [size * 0.8, 0.05, size * 0.8], {
        at: [x, y * 0.62, z],
        turn: [0.1 * sin(i), i, 0.1],
        tip: 0x8a7a9c,
      });
      continue;
    }
    const placing = { at: [x, y, z], turn: [0.35 * sin(i * 2), i * 1.1, 0.3 * cos(i)] } as const;
    const tip = sheen[i % 6] ?? 0xffffff;
    f.panel(film[i % 6] ?? 0x1f7f8c, [size, size, size], { ...placing, tip, grain: 0.2 }, 0.012);
    // Steps on the faces, as a cube has that stopped and went on.
    f.box(film[(i + 2) % 6] ?? 0x6a3fa8, [size * 0.62, size * 1.07, size * 0.62], {
      ...placing,
      tip: sheen[(i + 1) % 6] ?? 0xffffff,
      grain: 0.16,
    });
  }
  return f.build(0.14);
}

/** Salt that comes out at the edge of the heavy water, plate on plate, until it has petals. */
function brineRose(): BufferGeometry {
  const f = new Forge(0.1);
  f.tube(0xb4a49c, 0.52, 0.72, 0.07, 11, { at: [0, 0.02, 0], tip: 0xf0dcd4, grain: 0.08 });
  const rose = (x: number, z: number, size: number, from: number) => {
    for (let ring = 0; ring < 3; ring++)
      for (let i = 0; i < 7 - ring; i++) {
        const a = from + ring * 0.5 + (i * PI * 2) / (7 - ring);
        const far = size * (0.44 - 0.14 * ring);
        // Each plate leans out from the middle, the outer ones furthest.
        const petal = new BoxGeometry(size * 0.56, size * 0.66, size * 0.05)
          .translate(0, size * 0.3, 0)
          .rotateX(1.08 - 0.36 * ring);
        f.part(petal, ring % 2 ? 0xe8a8a4 : 0xd88f94, {
          at: [x + sin(a) * far * 0.6, size * (0.06 + 0.1 * ring), z + cos(a) * far * 0.6],
          turn: [0, a, 0],
          tip: 0xfff4ee,
          grain: 0.08,
        });
      }
    f.gem(0xffc8b8, size * 0.2, { at: [x, size * 0.56, z], tip: 0xffffff });
  };
  rose(0, 0, 0.62, 0);
  rose(0.44, 0.2, 0.34, 1);
  rose(-0.36, 0.32, 0.28, 2);
  rose(-0.28, -0.4, 0.32, 0.4);
  for (let i = 0; i < 12; i++) {
    const [a, far] = [i * TURN, 0.42 + 0.02 * i];
    f.box(0xf0d8d0, [0.06, 0.05, 0.06], {
      at: [cos(a) * far, 0.07, sin(a) * far],
      turn: [0.4, a, 0.3],
      tip: 0xffffff,
    });
  }
  return f.build(0.06);
}

/** One drop on another, for longer than there has been anybody to count, in a bowl that they wore. */
function slowPearl(): BufferGeometry {
  const f = new Forge(0.16);
  f.tube(0x596070, 0.44, 0.6, 0.2, 13, { at: [0, 0.08, 0], tip: 0x9aa4b8, grain: 0.08 });
  for (let i = 0; i < 4; i++)
    f.hoop(i % 2 ? 0xaeb8cc : 0x7c869c, 0.42 - 0.075 * i, 0.034, 16, {
      at: [0, 0.2 - 0.016 * i, 0],
      turn: [PI / 2, 0, i],
      tip: 0xe4ecff,
      grain: 0.05,
    });
  const pearls = [
    [0, 0.34, 0, 0.2],
    [0.21, 0.24, 0.1, 0.09],
    [-0.17, 0.24, 0.16, 0.075],
    [0.02, 0.23, -0.24, 0.085],
  ] as const;
  for (const [x, y, z, r] of pearls)
    f.rock(0xb8c4e0, r, { at: [x, y, z], tip: 0xffffff, grain: 0.015 }, 2);
  // The rock over it answers with a horn of its own, broken off long ago.
  f.cone(0x6c7488, 0.13, 0.4, 7, {
    at: [0.5, 0.16, -0.22],
    turn: [0.2, 0, -0.5],
    tip: 0xc4cee4,
  });
  f.cone(0x6c7488, 0.09, 0.28, 7, { at: [-0.5, 0.1, -0.16], turn: [0, 0, 0.6], tip: 0xc4cee4 });
  return f.build(0.05);
}

const pieces = (count: number, build: (gone: number) => BufferGeometry) =>
  Array.from({ length: count }, (_, gone) => () => build(gone));

/** What the rooms under the trench give, from the lip of the hole down. */
export const soundingMaterials: Readonly<Record<string, DepositModel>> = {
  leaning_spar: {
    geometry: () => leaningSpar(0),
    looks: pieces(3, leaningSpar),
    material: 'crystal',
    chips: 0xd8f2ff,
    aim: 0.42,
    light: 0.24,
    // The middle of the hole that all of it leans to.
    faces: [66, -474],
  },
  sand_lace: { geometry: sandLace, material: 'grain', chips: 0xf2dca8, aim: 0.3, light: 0.14 },
  winnowed_garnet: {
    geometry: winnowedGarnet,
    material: 'grain',
    chips: 0xd8405a,
    aim: 0.14,
    light: 0.34,
  },
  bladder_skin: {
    geometry: bladderSkin,
    material: 'plant',
    chips: 0xcfeedd,
    aim: 0.74,
    sway: 0.09,
    light: 0.16,
  },
  hangwood: {
    geometry: () => hangwood(0),
    looks: pieces(3, hangwood),
    material: 'plant',
    chips: 0xb89a66,
    aim: 0.24,
    light: 0.12,
  },
  kiln_hair: {
    geometry: kilnHair,
    material: 'crystal',
    chips: 0xffe0a0,
    aim: 0.42,
    sway: 0.05,
    light: 0.3,
  },
  peacock_ore: {
    geometry: () => peacockOre(0),
    looks: pieces(3, peacockOre),
    material: 'stone',
    chips: 0x9ae8e0,
    aim: 0.4,
    light: 0.32,
  },
  brine_rose: { geometry: brineRose, material: 'crystal', chips: 0xffd8cc, aim: 0.3, light: 0.3 },
  slow_pearl: { geometry: slowPearl, material: 'crystal', chips: 0xeaf0ff, aim: 0.32, light: 0.5 },
};
