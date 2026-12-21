import type { BufferGeometry } from 'three';
import { Forge, type Lamp } from './forge';

/** Furniture and machines. Each stands with its back to -X and faces +X, on a floor at 0. */
interface Fitting {
  readonly cabin: BufferGeometry;
  readonly glow?: BufferGeometry;
}

const dark = 0x1c2731;
const steel = 0x7d8a92;
const orange = 0xe8703a;
const blue = 0x3f6076;
const case_ = 0x9aa19b;
const light = 0xc6c2ac;

const room = { min: [-0.5, 0, -9], max: [9, 9, 9] } as const;
/** The ceiling ring, seen from a corner of the room. */
const overhead: Lamp = { at: [1.7, 2.5, 0], colour: 0xffc98a, power: 1.75, reach: 1.7 };
const bounce: Lamp = { at: [1.4, 0.9, 0], colour: 0xffd9a8, power: 0.5, reach: 1.6 };
const bake = (f: Forge, ...lamps: Lamp[]) =>
  f.bakeRoom([overhead, bounce, ...lamps], 0x6e685e, room);

function fabricator(): Fitting {
  const f = new Forge();
  const g = new Forge(0);
  f.panel(0x8f9793, [0.72, 0.84, 1.5], { at: [-0.08, 0.42, 0], tip: 0xa9afa6, grain: 0 });
  for (const side of [-1, 1])
    f.panel(light, [0.03, 0.6, 0.66], { at: [0.29, 0.46, side * 0.36], grain: 0 });
  for (const z of [-0.08, 0.08]) f.box(dark, [0.04, 0.2, 0.04], { at: [0.315, 0.58, z] });
  f.panel(0x52646e, [0.76, 0.06, 1.52], { at: [-0.06, 0.87, 0], grain: 0 });
  f.panel(0x5a7884, [0.05, 0.9, 1.46], { at: [-0.4, 1.34, 0], grain: 0 });
  for (const side of [-1, 1])
    f.panel(case_, [0.68, 0.94, 0.1], { at: [-0.1, 1.34, side * 0.7], grain: 0 });
  f.panel(case_, [0.74, 0.32, 1.5], { at: [-0.08, 1.92, 0], tip: 0xb9bcae, grain: 0 });
  f.box(orange, [0.02, 0.05, 1.3], { at: [0.3, 1.81, 0], grain: 0 });
  f.tube(0x56656d, 0.3, 0.34, 0.05, 20, { at: [-0.02, 0.92, -0.12], grain: 0 });
  // The carriage waits over the plate.
  f.box(0x39474f, [0.05, 0.05, 1.28], { at: [-0.02, 1.68, 0], grain: 0 });
  f.box(0x5b6b74, [0.2, 0.1, 0.2], { at: [-0.02, 1.62, -0.12], grain: 0 });
  f.cone(light, 0.06, 0.16, 8, { at: [-0.02, 1.5, -0.12], turn: [Math.PI, 0, 0], grain: 0 });
  for (const [i, tint] of [0xbfeaf2, 0xe58a4e, 0xffcf7d].entries())
    f.tube(tint, 0.045, 0.045, 0.3, 10, { at: [-0.24, 1.06, 0.34 + i * 0.12], grain: 0 });
  g.box(0x8df1ff, [0.02, 0.22, 0.3], { at: [0.3, 1.95, 0.44], grain: 0 });
  for (let i = 0; i < 4; i++)
    g.box(0x0c3340, [0.004, 0.02, 0.08 + (i % 3) * 0.06], {
      at: [0.312, 1.88 + i * 0.045, 0.42],
      grain: 0,
    });
  for (let i = 0; i < 4; i++)
    g.box(i === 2 ? 0xffdc97 : 0x86f3c8, [0.02, 0.03, 0.03], {
      at: [0.3, 1.95, -0.1 - i * 0.09],
      grain: 0,
    });
  g.hoop(0x9ff3ff, 0.33, 0.012, 24, {
    at: [-0.02, 0.95, -0.12],
    turn: [Math.PI / 2, 0, 0],
    grain: 0,
  });
  return {
    cabin: bake(f, { at: [0, 1.4, 0], colour: 0x7fe9ff, power: 1.5, reach: 0.42 }),
    glow: g.build(0.001),
  };
}

function locker(): Fitting {
  const f = new Forge();
  for (let i = 0; i < 3; i++) {
    const z = (i - 1) * 0.52;
    f.panel(0xa9a894, [0.62, 2.04, 0.5], { at: [-0.12, 1.04, z], tip: 0xc3c0aa, grain: 0 });
    f.panel(light, [0.03, 1.18, 0.44], { at: [0.2, 1.38, z], tip: 0xd9d4be, grain: 0 });
    f.panel(0xb8b49e, [0.03, 0.62, 0.44], { at: [0.2, 0.42, z], grain: 0 });
    f.box(dark, [0.05, 0.22, 0.05], { at: [0.225, 1.24, z + 0.15] });
    f.box(dark, [0.05, 0.04, 0.2], { at: [0.225, 0.6, z] });
    f.box([orange, blue, 0x86a86a][i] ?? orange, [0.012, 0.07, 0.24], {
      at: [0.22, 1.8, z - 0.05],
      grain: 0,
    });
    for (let j = 0; j < 4; j++)
      f.box(0x6b7168, [0.012, 0.012, 0.2], { at: [0.218, 0.92 + j * 0.03, z], grain: 0 });
  }
  // Things put down on top and forgotten.
  f.panel(blue, [0.34, 0.2, 0.46], { at: [-0.1, 2.16, -0.42], turn: [0, 0.14, 0], tip: 0x5a8098 });
  f.tube(0xb0643e, 0.09, 0.09, 0.24, 10, { at: [-0.04, 2.18, 0.2] });
  return { cabin: bake(f) };
}

function bunk(): Fitting {
  const f = new Forge();
  const g = new Forge(0);
  f.panel(0x6e7b80, [0.84, 0.34, 1.62], { at: [0, 0.2, 0], grain: 0 });
  for (const z of [-0.4, 0.4]) {
    f.panel(0x8b938f, [0.02, 0.2, 0.7], { at: [0.425, 0.2, z], grain: 0 });
    f.box(dark, [0.03, 0.03, 0.2], { at: [0.44, 0.24, z] });
  }
  f.panel(0xcfc7b0, [0.8, 0.15, 1.58], { at: [0, 0.44, 0], tip: 0xe2dbc5, grain: 0 }, 0.05);
  f.panel(0x35566b, [0.84, 0.1, 1.02], { at: [0.01, 0.53, 0.26], tip: 0x4d7890 }, 0.045);
  f.panel(orange, [0.845, 0.11, 0.16], { at: [0.01, 0.535, -0.2], tip: 0xf59560 }, 0.045);
  f.panel(0xeee7d3, [0.5, 0.14, 0.34], { at: [-0.05, 0.57, -0.58], turn: [0.1, 0.1, 0] }, 0.06);
  // Its own headboard, shelf and reading lamp.
  f.panel(0x8d8468, [0.05, 0.62, 1.6], { at: [-0.42, 0.86, 0], tip: 0xa89d7b, grain: 0.06 });
  f.panel(0x8d8468, [0.2, 0.04, 1.5], { at: [-0.32, 1.42, 0], tip: 0xa89d7b, grain: 0.06 });
  for (const [i, tint] of [0x7d4634, 0x34566b, 0xb98a3e, 0x4e6a4a].entries())
    f.box(tint, [0.15, 0.2 + (i % 3) * 0.03, 0.045], {
      at: [-0.32, 1.54 + (i % 3) * 0.015, 0.42 + i * 0.055],
      grain: 0,
    });
  f.tube(0xe2dcc8, 0.045, 0.04, 0.1, 10, { at: [-0.3, 1.49, 0.1] });
  f.box(0xe6dcc0, [0.008, 0.3, 0.44], { at: [-0.45, 1.86, 0.16], grain: 0 });
  f.box(0x6fa0a6, [0.01, 0.17, 0.36], { at: [-0.448, 1.88, 0.16], grain: 0 });
  f.tube(steel, 0.012, 0.012, 0.2, 6, { at: [-0.3, 1.32, -0.6] });
  f.cone(cream(), 0.09, 0.12, 10, { at: [-0.3, 1.22, -0.6], grain: 0 });
  g.tube(0xffdba0, 0.05, 0.05, 0.02, 10, { at: [-0.3, 1.165, -0.6], grain: 0 });
  return {
    cabin: bake(f, { at: [-0.2, 1.1, -0.6], colour: 0xffb45c, power: 1.4, reach: 0.4 }),
    glow: g.build(0.001),
  };
}
const cream = () => 0xd8d0ba;

/** Where the plants stand. They are drawn separately, because they grow. */
export const sprouts = Array.from({ length: 8 }, (_, i) => ({
  at: [-0.18 + (i % 2) * 0.3, 0.78, -0.56 + Math.floor(i / 2) * 0.37] as const,
  turn: i * 1.7,
  size: 0.85 + ((i * 7) % 5) * 0.08,
}));
export function sprout(): BufferGeometry {
  const f = new Forge();
  for (let i = 0; i < 6; i++)
    f.leaf(0x6a4a34, 0xe0a070, 0.5 + (i % 3) * 0.1, 0.1, 0.16, {
      turn: [0, i * 1.05, 0],
      tip: 0xffc890,
    });
  return f.build(0.2);
}

function planter(): Fitting {
  const f = new Forge();
  const g = new Forge(0);
  f.panel(0x8b938f, [0.78, 0.5, 1.6], { at: [-0.02, 0.27, 0], tip: 0xa9afa6, grain: 0 });
  f.box(orange, [0.02, 0.05, 1.5], { at: [0.38, 0.44, 0], grain: 0 });
  for (const side of [-1, 1]) {
    f.panel(light, [0.8, 0.24, 0.07], { at: [-0.02, 0.64, side * 0.78], grain: 0 });
    f.panel(light, [0.07, 0.24, 1.6], { at: [side * 0.37 - 0.02, 0.64, 0], grain: 0 });
    f.tube(steel, 0.022, 0.022, 1.3, 6, { at: [-0.4, 1.32, side * 0.7], grain: 0 });
  }
  f.box(0x4a3526, [0.68, 0.04, 1.5], { at: [-0.02, 0.73, 0], tip: 0x6b4c34, grain: 0.3 });
  for (let i = 0; i < 24; i++)
    f.rock(0x5c4230, 0.035 + f.random() * 0.03, {
      at: [-0.3 + f.random() * 0.56, 0.75, -0.7 + f.random() * 1.4],
      tip: 0x8a6647,
    });
  f.panel(case_, [0.5, 0.08, 1.56], { at: [-0.16, 1.98, 0], grain: 0 });
  g.box(0xf0d8ff, [0.34, 0.02, 1.4], { at: [-0.12, 1.93, 0], grain: 0 });
  return {
    cabin: bake(f, { at: [-0.1, 1.8, 0], colour: 0xe6c4ff, power: 1.6, reach: 0.8 }),
    glow: g.build(0.001),
  };
}

function battery(): Fitting {
  const f = new Forge();
  const g = new Forge(0);
  f.panel(0x55646c, [0.7, 0.16, 1.56], { at: [-0.08, 0.08, 0], grain: 0 });
  for (let i = 0; i < 4; i++) {
    const z = (i - 1.5) * 0.37;
    f.panel(0x3c5058, [0.52, 1.36, 0.32], { at: [-0.12, 0.86, z], tip: 0x4d656e, grain: 0 });
    f.tube(steel, 0.09, 0.09, 0.08, 10, { at: [-0.12, 1.58, z], grain: 0 });
    f.tube(orange, 0.022, 0.022, 0.4, 6, { at: [-0.12, 1.66, z + 0.18], turn: [1.571, 0, 0] });
    f.box(dark, [0.02, 0.9, 0.12], { at: [0.145, 0.9, z], grain: 0 });
    for (let j = 0; j < 6; j++)
      g.box(j > 4 ? 0xffdc97 : 0x7fe0c0, [0.02, 0.1, 0.09], {
        at: [0.15, 0.53 + j * 0.145, z],
        grain: 0,
      });
  }
  f.panel(case_, [0.6, 0.1, 1.56], { at: [-0.1, 1.76, 0], grain: 0 });
  return {
    cabin: bake(f, { at: [0.5, 0.9, 0], colour: 0x7fe0c0, power: 0.5, reach: 0.4 }),
    glow: g.build(0.001),
  };
}

function cradle(): Fitting {
  const f = new Forge();
  const g = new Forge(0);
  f.panel(0x8f9793, [0.7, 0.72, 1.5], { at: [-0.08, 0.36, 0], tip: 0xa9afa6, grain: 0 });
  f.panel(0x52646e, [0.76, 0.06, 1.56], { at: [-0.06, 0.75, 0], grain: 0 });
  // Two padded forks the grips drop into, and a coiled lead.
  for (const z of [-0.42, 0.42]) {
    f.box(steel, [0.12, 0.34, 0.08], { at: [-0.05, 0.94, z], grain: 0 });
    for (const side of [-1, 1])
      f.panel(orange, [0.16, 0.2, 0.06], { at: [-0.05, 1.16, z + side * 0.1], grain: 0 });
  }
  f.panel(0x5a7884, [0.08, 0.72, 1.4], { at: [-0.4, 1.3, 0], grain: 0 });
  for (let i = 0; i < 4; i++)
    f.hoop(dark, 0.14 - i * 0.006, 0.018, 16, {
      at: [-0.33 + i * 0.012, 1.34, -0.42],
      turn: [0, Math.PI / 2, 0],
      grain: 0,
    });
  f.box(dark, [0.03, 0.36, 0.5], { at: [-0.35, 1.38, 0.3], grain: 0 });
  for (let i = 0; i < 5; i++)
    g.box(0xffb45c, [0.02, 0.05 + i * 0.045, 0.05], {
      at: [-0.332, 1.26 + i * 0.022, 0.14 + i * 0.08],
      grain: 0,
    });
  return {
    cabin: bake(f, { at: [0, 1.4, 0.3], colour: 0xffb45c, power: 0.8, reach: 0.4 }),
    glow: g.build(0.001),
  };
}

/** Inner water volume of the tank, for whatever swims in it. */
export const tankWater = { at: [-0.04, 1.2, 0], half: [0.24, 0.3, 0.62] } as const;
export function fish(): BufferGeometry {
  return new Forge(0)
    .rock(0xff9a5c, 0.05, { scale: [1.5, 0.75, 0.5], tip: 0xffe0a0 }, 1)
    .cone(0xff7a4a, 0.04, 0.07, 4, {
      at: [-0.09, 0, 0],
      turn: [0, 0, -Math.PI / 2],
      scale: [1, 1, 0.4],
    })
    .build(0.001);
}

function tank(): Fitting {
  const f = new Forge();
  const g = new Forge(0);
  f.panel(0x6e7b80, [0.7, 0.74, 1.54], { at: [-0.06, 0.37, 0], tip: 0x8b938f, grain: 0 });
  f.box(orange, [0.02, 0.05, 1.4], { at: [0.3, 0.62, 0], grain: 0 });
  // The back and floor of the reef, then its frame. The glass is a tint, not a pane.
  f.box(0x17414c, [0.03, 0.86, 1.44], { at: [-0.36, 1.2, 0], tip: 0x3f9aa4, grain: 0 });
  f.box(0xcdb98a, [0.6, 0.07, 1.44], { at: [-0.05, 0.8, 0], tip: 0xeadcb0, grain: 0.1 });
  for (let i = 0; i < 9; i++)
    f.rock([0x7d5a6a, 0x5a7a78, 0xa8765a][i % 3] ?? 0x7d5a6a, 0.07 + f.random() * 0.07, {
      at: [-0.22 + f.random() * 0.3, 0.86, -0.62 + i * 0.155],
      tip: 0xd9a58a,
    });
  for (let i = 0; i < 14; i++)
    f.leaf(0x1f7a5c, i % 3 ? 0x7fe0a0 : 0xe08ab0, 0.3 + f.random() * 0.26, 0.05, 0.12, {
      at: [-0.26 + f.random() * 0.36, 0.84, -0.62 + f.random() * 1.24],
      turn: [0, f.random() * 6, 0],
    });
  for (const [x, z] of [
    [0.27, -0.72],
    [0.27, 0.72],
    [-0.37, -0.72],
    [-0.37, 0.72],
  ] as const)
    f.box(light, [0.05, 0.9, 0.05], { at: [x, 1.2, z], grain: 0 });
  f.panel(case_, [0.74, 0.14, 1.54], { at: [-0.05, 1.7, 0], grain: 0 });
  g.box(0xd6fff4, [0.5, 0.02, 1.3], { at: [-0.05, 1.62, 0], grain: 0 });
  return {
    cabin: bake(f, { at: [0, 1.6, 0], colour: 0x8ff0e0, power: 2.2, reach: 0.7 }),
    glow: g.build(0.001),
  };
}

function shelf(): Fitting {
  const f = new Forge();
  const g = new Forge(0);
  const wood = { tip: 0xa89d7b, grain: 0.1 };
  for (const side of [-1, 1])
    f.panel(0x8d8468, [0.36, 1.9, 0.05], { at: [-0.24, 0.95, side * 0.74], ...wood });
  for (const y of [0.12, 0.62, 1.12, 1.62])
    f.panel(0x8d8468, [0.36, 0.045, 1.46], { at: [-0.24, y, 0], ...wood });
  f.box(0x6b624c, [0.02, 1.7, 1.46], { at: [-0.42, 0.95, 0], grain: 0.1 });
  const spines = [0x7d4634, 0x34566b, 0xb98a3e, 0x4e6a4a, 0x59495f, 0xa8a18a, 0x8a3f3a, 0x3d6a70];
  for (let i = 0; i < 9; i++)
    f.box(spines[i % 8] ?? 0x7d4634, [0.2, 0.24 + (i % 3) * 0.04, 0.05], {
      at: [-0.24, 1.27 + (i % 3) * 0.02, -0.62 + i * 0.058],
      turn: [i === 8 ? 0.24 : 0, 0, 0],
      grain: 0,
    });
  for (let i = 0; i < 5; i++)
    f.box(spines[(i * 3) % 8] ?? 0x34566b, [0.22, 0.05, 0.3], {
      at: [-0.24, 0.67 + i * 0.05, 0.36],
      turn: [0, (i % 3) * 0.12 - 0.1, 0],
      grain: 0,
    });
  // Finds, a mug, a lamp, one plant from home, and a drawing leaning at the back.
  f.gem(0x9fd8e8, 0.09, { at: [-0.2, 1.24, 0.2], scale: [0.8, 1.5, 0.8], tip: 0xeafcff });
  f.rock(0x7a5f86, 0.08, { at: [-0.2, 1.2, 0.42], tip: 0xc6a4d6 });
  f.tube(0xe2dcc8, 0.05, 0.044, 0.11, 12, { at: [-0.14, 0.7, -0.1], grain: 0 });
  f.box(0xe6dcc0, [0.012, 0.32, 0.46], { at: [-0.38, 1.82, 0.42], turn: [0, 0, 0.1], grain: 0 });
  f.box(0x6fa0a6, [0.014, 0.13, 0.38], { at: [-0.374, 1.85, 0.42], turn: [0, 0, 0.1], grain: 0 });
  f.box(0xd2a06e, [0.015, 0.08, 0.38], { at: [-0.37, 1.745, 0.42], turn: [0, 0, 0.1], grain: 0 });
  f.tube(0xb0643e, 0.1, 0.075, 0.15, 10, { at: [-0.24, 1.72, -0.46] });
  for (let i = 0; i < 12; i++)
    f.leaf(0x3f6a35, 0x8fc05c, 0.24 + (i % 4) * 0.06, 0.08, 0.14, {
      at: [-0.24, 1.78, -0.46],
      turn: [0, i * 0.9, 0],
    });
  f.tube(steel, 0.05, 0.07, 0.03, 10, { at: [-0.2, 0.66, -0.44], grain: 0 });
  f.tube(steel, 0.012, 0.012, 0.22, 6, { at: [-0.2, 0.77, -0.44], grain: 0 });
  f.cone(orange, 0.11, 0.12, 12, { at: [-0.2, 0.92, -0.44], grain: 0 });
  g.tube(0xffdba0, 0.075, 0.075, 0.015, 12, { at: [-0.2, 0.858, -0.44], grain: 0 });
  f.panel(blue, [0.3, 0.3, 0.5], { at: [-0.22, 0.31, -0.36], tip: 0x5a8098, grain: 0 });
  f.panel(cream(), [0.3, 0.24, 0.44], { at: [-0.22, 0.28, 0.34], grain: 0 });
  return {
    cabin: bake(f, { at: [-0.12, 0.8, -0.44], colour: 0xffb45c, power: 1.7, reach: 0.34 }),
    glow: g.build(0.001),
  };
}

export const fittings: Readonly<Record<string, () => Fitting>> = {
  fabricator,
  locker,
  bunk,
  planter,
  battery,
  cradle,
  tank,
  shelf,
};
