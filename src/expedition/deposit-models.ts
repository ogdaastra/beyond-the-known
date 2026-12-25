import type { BufferGeometry } from 'three';
import { cityModels } from './city-deposits';
import type { Vec3 } from '../contracts';
import type { Skin } from './ember-vent';
import { Forge } from './forge';
import { greatSeams } from './great-seams';
import { farMaterials } from './far-materials';
import { materialModels } from './material-models';
import { soundingMaterials } from './sounding-materials';

export interface DepositModel {
  readonly geometry: () => BufferGeometry;
  /** Every look it has, when there is more than one: with nothing gone and then a piece at a time. */
  readonly looks?: readonly (() => BufferGeometry)[];
  /** How it is shaped at any moment between tight shut, which is 0, and wide open. */
  readonly opens?: (open: number) => BufferGeometry;
  /** Paint that moves by itself. Everything else is painted with its plain colours. */
  readonly skin?: () => Skin;
  /** It stands there as before once something has been taken from it. */
  readonly stays?: boolean;
  /** Runs across a rock face. +Y points out of the rock and X lies level. */
  readonly seam?: boolean;
  /** Metres across, and solid. The middle of each piece, in the order that they come away. */
  readonly great?: readonly Vec3[];
  /** Own light, as a fraction of the surface colour. Most sites have none. */
  readonly glow?: number;
  /** Own light in step with its painted colours, so that dark parts stay dark. */
  readonly light?: number;
  /** That light rises and falls with everything else here that keeps time. */
  readonly pulse?: boolean;
  /** Metres that the top moves in wind or current. */
  readonly sway?: number;
  /** Every one of them is turned so that its +Z points at this place. */
  readonly faces?: readonly [x: number, z: number];
  readonly material: 'stone' | 'plant' | 'crystal' | 'grain';
  /** Colour of the fragments that come loose. */
  readonly chips: number;
  /** Height of the part the player aims at. */
  readonly aim: number;
}

const TAU = Math.PI * 2;

function sandDrift(): BufferGeometry {
  const f = new Forge(0.12);
  f.part(mound(0.95, 0.24, 9), 0xe5cf98, { tip: 0xfff0c4, grain: 0.05 });
  f.part(mound(0.52, 0.2, 7), 0xecd9a8, { at: [0.62, 0, 0.28], tip: 0xfff5d2, grain: 0.05 });
  // A few glassy grains catch the sun and set the drift apart from the ground.
  for (let i = 0; i < 9; i++) {
    const a = f.random() * TAU;
    const r = 0.15 + f.random() * 0.62;
    f.gem(0xffffff, 0.028 + f.random() * 0.026, {
      at: [Math.cos(a) * r, 0.25 * (1 - r) + 0.05, Math.sin(a) * r],
      tip: 0xdff8ff,
    });
  }
  return f.build(0.16);
}

function mound(radius: number, height: number, sides: number): BufferGeometry {
  const f = new Forge(0);
  f.tube(0xffffff, radius * 0.62, radius, height * 0.55, sides, { at: [0, height * 0.275, 0] });
  f.cone(0xffffff, radius * 0.62, height * 0.45, sides, { at: [0, height * 0.775, 0] });
  return f.build();
}

function slateStack(): BufferGeometry {
  const f = new Forge();
  const tints = [0x4d5a6c, 0x5f6e83, 0x768599, 0x566477];
  let y = 0;
  for (let i = 0; i < 6; i++) {
    const w = 0.98 - i * 0.1;
    const h = 0.09 + f.random() * 0.05;
    f.panel(
      tints[i % 4] ?? 0x5f6e83,
      [w, h, w * 0.72],
      {
        at: [(f.random() - 0.5) * 0.16, y + h / 2, (f.random() - 0.5) * 0.12],
        turn: [(f.random() - 0.5) * 0.1, i * 0.32, (f.random() - 0.5) * 0.12],
        tip: 0x93a2b4,
        grain: 0.12,
      },
      0.018,
    );
    y += h * 0.92;
  }
  // Two sheets have slipped off and lean against the pile.
  f.panel(0x6b7a8f, [0.6, 0.55, 0.06], { at: [0.52, 0.22, 0.24], turn: [0.1, 0.7, 0.58] }, 0.014);
  f.panel(0x55637a, [0.44, 0.42, 0.05], { at: [-0.5, 0.17, 0.12], turn: [0.2, -0.5, -0.7] }, 0.014);
  // A rust line gives the metal away.
  f.box(0xb0633f, [0.62, 0.022, 0.5], { at: [0.02, y * 0.52, 0], turn: [0, 0.9, 0] });
  return f.build(0.2);
}

function bloomCrust(): BufferGeometry {
  const f = new Forge();
  f.rock(0x5b4a45, 0.46, { at: [0, 0.18, 0], scale: [1.2, 0.72, 1], turn: [0.2, 0.4, 0] });
  f.rock(0x6a5650, 0.28, { at: [0.45, 0.1, 0.18], scale: [1.1, 0.8, 1] });
  for (let i = 0; i < 13; i++) {
    const a = i * 2.4;
    const r = 0.12 + (i % 5) * 0.085;
    const size = 0.075 + f.random() * 0.075;
    f.rock(i % 4 === 3 ? 0xd9703f : 0x1f8f7b, size, {
      at: [Math.cos(a) * r * 1.15, 0.5 - r * 0.62, Math.sin(a) * r],
      tip: i % 4 === 3 ? 0xffb27a : 0x7ff0cf,
      turn: [a, a, 0],
    });
  }
  return f.build(0.2);
}

function saltPlates(): BufferGeometry {
  const f = new Forge(0.2);
  for (let i = 0; i < 9; i++) {
    const a = i * 2.17;
    const r = 0.12 + (i % 4) * 0.17;
    const s = 0.22 + f.random() * 0.2;
    f.tube(0xd9dcd2, s, s * 0.9, 0.035, 6, {
      at: [Math.cos(a) * r, 0.05 + f.random() * 0.1, Math.sin(a) * r],
      turn: [(f.random() - 0.5) * 0.9, a, (f.random() - 0.5) * 0.9],
      tip: 0xffffff,
      grain: 0.05,
    });
  }
  for (let i = 0; i < 5; i++)
    f.gem(0xf6fbff, 0.07, {
      at: [Math.cos(i * 1.3) * 0.32, 0.12, Math.sin(i * 1.3) * 0.32],
      scale: [0.6, 1.5, 0.6],
      turn: [0.3, i, 0.2],
    });
  return f.build(0.12);
}

function hornPlant(): BufferGeometry {
  const f = new Forge();
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU + 0.2;
    const lean = 0.34 + (i % 3) * 0.13;
    f.leaf(0x6d3a2e, i % 2 ? 0xffc98a : 0xf08c4f, 0.92 + (i % 3) * 0.2, 0.2, lean, {
      turn: [0, a, 0],
    });
  }
  for (let i = 0; i < 4; i++)
    f.leaf(0x7a4b33, 0xd9a36b, 0.5, 0.15, 0.5, { turn: [0, i * 1.6 + 0.7, 0] }, 3);
  f.rock(0x59342c, 0.17, { at: [0, 0.07, 0], scale: [1.2, 0.8, 1.2] });
  return f.build(0.32);
}

function resinPod(): BufferGeometry {
  const f = new Forge();
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU;
    f.leaf(
      0x3b4a34,
      0x8aa05c,
      0.42,
      0.3,
      0.32,
      { at: [Math.cos(a) * 0.1, 0, Math.sin(a) * 0.1], turn: [0, Math.PI / 2 - a, 0] },
      3,
    );
  }
  const pod = (x: number, z: number, s: number) => {
    f.rock(0x8d4a1c, 0.3 * s, { at: [x, 0.26 * s, z], scale: [1, 1.15, 1], tip: 0xffb13d }, 1);
    f.rock(0xffd27a, 0.11 * s, { at: [x, 0.58 * s, z], tip: 0xfff0bd });
  };
  pod(0, 0, 1);
  pod(0.36, 0.16, 0.68);
  pod(-0.22, 0.32, 0.56);
  // Slow beads run down the side that faces the light.
  for (const [x, y, z] of [
    [0.24, 0.3, -0.16],
    [0.1, 0.17, -0.27],
    [-0.21, 0.33, -0.17],
  ] as const)
    f.rock(0xffb43c, 0.055, { at: [x, y, z], scale: [0.8, 1.5, 0.8], tip: 0xffe29a });
  return f.build(0.22);
}

function sparCluster(base: number, tint: number, tip: number, count: number, tall: number) {
  const f = new Forge(0.3);
  f.rock(base, 0.42, { at: [0, 0.08, 0], scale: [1.3, 0.55, 1.1] });
  f.rock(base, 0.26, { at: [0.42, 0.05, 0.2], scale: [1.2, 0.6, 1] });
  for (let i = 0; i < count; i++) {
    const a = i * 2.39996;
    const r = i === 0 ? 0 : 0.12 + 0.052 * i;
    const h = tall * (i === 0 ? 1 : 0.4 + 0.42 * f.random());
    const lean = i === 0 ? 0.06 : 0.22 + 0.055 * i;
    f.spar(tint, tip, 0.05 + 0.075 * (h / tall), h, {
      at: [Math.cos(a) * r, 0.1, Math.sin(a) * r],
      turn: [Math.sin(a) * lean, a, -Math.cos(a) * lean],
      grain: 0.14,
    });
  }
  return f.build(0.25);
}

function lanternBell(): BufferGeometry {
  const f = new Forge(0.4);
  const bell = (x: number, z: number, h: number, s: number, lean: number) => {
    f.tube(0x27525a, 0.025 * s, 0.045 * s, h, 5, {
      at: [x + lean * h * 0.5, h / 2, z],
      turn: [0, 0, -lean],
      tip: 0x49a79b,
    });
    const top = x + lean * h;
    f.cone(0x2fb8a4, 0.2 * s, 0.3 * s, 8, { at: [top, h + 0.05, z], tip: 0xc4fff0 });
    f.tube(0x7dffe0, 0.2 * s, 0.13 * s, 0.13 * s, 8, { at: [top, h - 0.16 * s, z], tip: 0x54ecc9 });
    f.rock(0xeafff8, 0.085 * s, { at: [top, h - 0.24 * s, z] });
  };
  bell(0, 0, 0.98, 1.1, 0.16);
  bell(0.24, 0.16, 0.66, 0.86, 0.3);
  bell(-0.24, 0.1, 0.74, 0.92, -0.22);
  bell(0.02, -0.27, 0.48, 0.7, 0.1);
  for (let i = 0; i < 6; i++)
    f.leaf(0x184048, 0x3f9a8c, 0.34, 0.12, 0.26, { turn: [0, i * 1.05, 0] }, 3);
  return f.build(0.3);
}

function shellBed(): BufferGeometry {
  const f = new Forge();
  for (let i = 0; i < 11; i++) {
    const a = i * 2.39996;
    const r = 0.09 + 0.055 * i;
    const s = 0.13 + 0.09 * f.random();
    const pink = i % 3 === 0;
    // Half domes, some open side up.
    f.cone(pink ? 0xd89c8d : 0xcbb9a5, s, s * 0.62, 9, {
      at: [Math.cos(a) * r, s * 0.24, Math.sin(a) * r],
      turn: [(f.random() - 0.5) * 1.3, a, (f.random() - 0.5) * 1.3],
      tip: 0xfff6ea,
      grain: 0.06,
    });
  }
  f.hoop(0xf3dccb, 0.15, 0.05, 10, { at: [0.12, 0.13, 0.06], turn: [1.2, 0.3, 0], tip: 0xffffff });
  return f.build(0.12);
}

function ribbonWeed(): BufferGeometry {
  const f = new Forge(0.42);
  for (let i = 0; i < 9; i++) {
    const a = i * 2.39996;
    const r = 0.05 + 0.03 * i;
    f.leaf(
      0x1f4a2a,
      i % 3 ? 0x9ddc6a : 0xd6f08c,
      1.25 + 0.6 * f.random(),
      0.15,
      0.24 + 0.24 * f.random(),
      { at: [Math.cos(a) * r, 0, Math.sin(a) * r], turn: [0, a, 0] },
      5,
    );
  }
  return f.build(0.4);
}

function noduleBed(): BufferGeometry {
  const f = new Forge();
  for (let i = 0; i < 12; i++) {
    const a = i * 2.39996;
    const r = 0.17 * Math.sqrt(i);
    const s = 0.1 + 0.1 * f.random();
    f.rock(
      0x2e2a38,
      s,
      {
        at: [Math.cos(a) * r, s * 0.62, Math.sin(a) * r],
        scale: [1.15, 0.85, 1],
        turn: [a, a * 2, 0],
        tip: 0x8d86a6,
        grain: 0.16,
      },
      1,
    );
  }
  return f.build(0.12);
}

/** Six-sided columns, cracked across where their own weight has settled them. */
function weightColumns(): BufferGeometry {
  const f = new Forge(0.1);
  const column = (x: number, z: number, radius: number, height: number, lean: number) => {
    const turn: [number, number, number] = [lean, x * 5 + z * 3, lean * 0.6];
    let y = 0;
    for (let i = 0; y < height; i++) {
      const drum = Math.min(height - y, 0.16 + f.random() * 0.12);
      const shade = i % 2 ? 0x4a3426 : 0x5c4130;
      f.tube(shade, radius * (0.93 + f.random() * 0.07), radius, drum, 6, {
        at: [x + lean * 0.4 * y, y + drum / 2, z + lean * y],
        turn,
        tip: 0xa8754a,
        grain: 0.12,
      });
      y += drum + 0.012;
    }
    // The worn top shows the metal.
    f.tube(0xe0a873, radius * 0.7, radius * 0.92, 0.035, 6, {
      at: [x + lean * 0.4 * y, y, z + lean * y],
      turn,
      tip: 0xffdcae,
    });
  };
  column(0, 0, 0.27, 0.78, 0.04);
  for (let i = 0; i < 7; i++) {
    const a = i * 0.9 + 0.3;
    const r = 0.44 + (i % 3) * 0.09;
    column(
      Math.cos(a) * r,
      Math.sin(a) * r,
      0.17 + f.random() * 0.07,
      0.2 + f.random() * 0.42,
      0.05 * Math.cos(a),
    );
  }
  // One has gone over.
  f.tube(0x5c4130, 0.17, 0.18, 0.62, 6, {
    at: [0.85, 0.15, 0.42],
    turn: [Math.PI / 2, 0.8, 0.12],
    tip: 0xa8754a,
    grain: 0.12,
  });
  return f.build(0.2);
}

function sulphurCrust(): BufferGeometry {
  const f = new Forge();
  f.tube(0x4a3c33, 0.17, 0.5, 0.42, 7, { at: [0, 0.2, 0], tip: 0x8a6a2f });
  for (let i = 0; i < 16; i++) {
    const a = i * 2.39996;
    const r = 0.16 + 0.027 * i;
    f.gem(0xd19a12, 0.06 + 0.055 * f.random(), {
      at: [Math.cos(a) * r, 0.46 - r * 0.78, Math.sin(a) * r],
      turn: [a, f.random() * 3, 0],
      tip: 0xffee78,
    });
  }
  return f.build(0.2);
}

const models: Readonly<Record<string, DepositModel>> = {
  sand_drift: { geometry: sandDrift, material: 'grain', chips: 0xf4e4b4, aim: 0.18 },
  slate_stack: { geometry: slateStack, material: 'stone', chips: 0x7e8da1, aim: 0.36 },
  bloom_crust: { geometry: bloomCrust, material: 'stone', chips: 0x4fd0b0, aim: 0.34 },
  salt_plates: { geometry: saltPlates, material: 'grain', chips: 0xffffff, aim: 0.14 },
  horn_plant: { geometry: hornPlant, material: 'plant', chips: 0xf0a066, aim: 0.5, sway: 0.05 },
  resin_pod: { geometry: resinPod, material: 'plant', chips: 0xffc35c, aim: 0.36 },
  clear_spar: {
    geometry: () => sparCluster(0x5a5f6c, 0x86aebd, 0xffffff, 8, 1.15),
    material: 'crystal',
    chips: 0xe6fbff,
    aim: 0.5,
    glow: 0.16,
  },
  charge_spar: {
    geometry: () => sparCluster(0x2a3446, 0x1f63d8, 0xaee9ff, 9, 0.98),
    material: 'crystal',
    chips: 0x7fd0ff,
    aim: 0.42,
    glow: 0.62,
  },
  lantern_bell: {
    geometry: lanternBell,
    material: 'plant',
    chips: 0x8dffe4,
    aim: 0.6,
    glow: 0.55,
    sway: 0.07,
  },
  shell_bed: { geometry: shellBed, material: 'grain', chips: 0xfff0e2, aim: 0.14 },
  ribbon_weed: {
    geometry: ribbonWeed,
    material: 'plant',
    chips: 0x9ddc6a,
    aim: 0.7,
    sway: 0.24,
    glow: 0.08,
  },
  nodule_bed: { geometry: noduleBed, material: 'stone', chips: 0x8d86a6, aim: 0.16, glow: 0.06 },
  weight_columns: {
    geometry: weightColumns,
    material: 'stone',
    chips: 0xe0a873,
    aim: 0.42,
    glow: 0.04,
  },
  sulphur_crust: {
    geometry: sulphurCrust,
    material: 'grain',
    chips: 0xffe45e,
    aim: 0.3,
    glow: 0.18,
  },
  ...materialModels,
  ...farMaterials,
  ...soundingMaterials,
  ...greatSeams,
  ...cityModels,
};

export function depositModel(name: string): DepositModel {
  const model = models[name];
  if (!model) throw new Error(`No model for gathering site "${name}"`);
  return model;
}
export const depositModelNames = Object.keys(models);
