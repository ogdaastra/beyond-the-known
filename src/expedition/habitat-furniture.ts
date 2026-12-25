import { BufferGeometry, Float32BufferAttribute } from 'three';
import { Forge, type Lamp } from './forge';
import type { Parts } from './habitat-models';

/** What makes a home of a shelter: benches for its corners, and furniture for its floor. */
const dark = 0x1c2731;
const steel = 0x7d8a92;
const orange = 0xe8703a;
const blue = 0x3f6076;
const case_ = 0x9aa19b;
const light = 0xc6c2ac;
const cream = 0xd8d0ba;
const wood = { tip: 0xa89d7b, grain: 0.1 };
const timber = 0x8d8468;

const warm = 0xffc98a;
const fill = 0x6e685e;
/** In a corner, with its back to -X. */
const corner = { min: [-0.5, 0, -9], max: [9, 9, 9] } as const;
const bake = (f: Forge, ...lamps: Lamp[]) =>
  f.bakeRoom(
    [
      { at: [1.7, 2.5, 0], colour: warm, power: 1.75, reach: 1.7 },
      { at: [1.4, 0.9, 0], colour: 0xffd9a8, power: 0.5, reach: 1.6 },
      ...lamps,
    ],
    fill,
    corner,
  );
/** Out on the floor, under the ring of lamps. */
const open = { min: [-9, 0, -9], max: [9, 9, 9] } as const;
const bakeOpen = (f: Forge, ...lamps: Lamp[]) =>
  f.bakeRoom([{ at: [0.4, 2.5, 0.3], colour: warm, power: 1.9, reach: 1.7 }, ...lamps], fill, open);

/** Where salad grows: two trays, five plants in each. */
export const greensAt = Array.from({ length: 10 }, (_, i) => ({
  at: [-0.06 + (i % 2) * 0.1, i < 5 ? 0.62 : 1.32, -0.58 + (i % 5) * 0.29] as const,
  turn: i * 2.1,
  size: 0.8 + ((i * 5) % 4) * 0.1,
}));
/** A round head of broad leaves. */
export function greens(): BufferGeometry {
  const f = new Forge(0);
  for (let i = 0; i < 11; i++)
    f.leaf(0x2f6a34, i % 3 ? 0x9fdc6a : 0xc87a9a, 0.2 + (i % 4) * 0.035, 0.12, 0.13, {
      turn: [0, i * 2.4, 0],
      scale: 0.9,
    });
  return f.build(0.2);
}

export function garden(): Parts {
  const f = new Forge();
  const g = new Forge(0);
  for (const x of [-0.36, 0.3])
    for (const z of [-0.74, 0.74]) f.box(steel, [0.05, 1.96, 0.05], { at: [x, 0.98, z], grain: 0 });
  for (const [i, y] of [0.52, 1.22].entries()) {
    f.panel(light, [0.72, 0.16, 1.5], { at: [-0.03, y, 0], tip: cream, grain: 0 });
    f.box(0x4a3526, [0.62, 0.03, 1.38], { at: [-0.03, y + 0.08, 0], tip: 0x6b4c34, grain: 0.3 });
    f.box(orange, [0.012, 0.04, 1.3], { at: [0.335, y, 0], grain: 0 });
    f.panel(case_, [0.5, 0.06, 1.44], { at: [-0.05, y + 0.62, 0], grain: 0 });
    g.box(i ? 0xffe0f4 : 0xf3dcff, [0.36, 0.015, 1.3], { at: [-0.05, y + 0.582, 0], grain: 0 });
  }
  // A tank of water below, a hose, a pair of gloves and a small trowel.
  f.tube(0x5a7884, 0.2, 0.2, 1.1, 14, {
    at: [-0.06, 0.24, -0.1],
    turn: [Math.PI / 2, 0, 0],
    tip: 0x86a4ae,
    grain: 0,
  });
  for (let i = 0; i < 3; i++)
    f.hoop(0x4e7a5a, 0.11 - i * 0.01, 0.016, 14, {
      at: [0.34, 0.3 + i * 0.01, 0.58],
      turn: [0, Math.PI / 2, 0],
      grain: 0,
    });
  f.panel(orange, [0.1, 0.03, 0.16], { at: [0.16, 0.05, 0.6], turn: [0, 0.4, 0] });
  return {
    cabin: bake(
      f,
      { at: [0, 1.05, 0], colour: 0xe6c4ff, power: 1.3, reach: 0.5 },
      { at: [0, 1.76, 0], colour: 0xffc8f0, power: 1.3, reach: 0.5 },
    ),
    glow: g.build(0.001),
  };
}

export function galley(): Parts {
  const f = new Forge();
  const g = new Forge(0);
  f.panel(0x8b938f, [0.7, 0.84, 1.54], { at: [-0.06, 0.42, 0], tip: 0xa9afa6, grain: 0 });
  for (const z of [-0.5, 0, 0.5]) {
    f.panel(cream, [0.03, 0.62, 0.44], { at: [0.29, 0.44, z], tip: 0xe9e3d0, grain: 0 });
    f.box(dark, [0.04, 0.03, 0.2], { at: [0.315, 0.68, z] });
  }
  f.panel(timber, [0.76, 0.06, 1.58], { at: [-0.05, 0.87, 0], ...wood });
  f.box(0xdfe4dc, [0.02, 0.5, 1.5], { at: [-0.4, 1.16, 0], tip: 0xc4d6d2, grain: 0.05 });
  // The hob, with a pot that is always on, and a kettle beside it.
  f.panel(dark, [0.5, 0.03, 0.66], { at: [-0.05, 0.91, 0.36], grain: 0 });
  for (const z of [0.2, 0.52])
    g.hoop(0xff8a4a, 0.1, 0.014, 18, { at: [-0.05, 0.93, z], turn: [Math.PI / 2, 0, 0], grain: 0 });
  f.tube(0xb0482e, 0.14, 0.13, 0.17, 16, { at: [-0.05, 1.02, 0.2], tip: 0xd4683e, grain: 0 });
  f.tube(0xd4683e, 0.145, 0.145, 0.02, 16, { at: [-0.05, 1.115, 0.2], grain: 0 });
  f.rock(dark, 0.025, { at: [-0.05, 1.14, 0.2] }, 1);
  f.tube(steel, 0.07, 0.11, 0.15, 14, { at: [-0.05, 1.01, 0.52], tip: 0xb9c4c8, grain: 0 });
  f.hoop(dark, 0.07, 0.012, 12, { at: [-0.05, 1.12, 0.52], grain: 0 });
  // A basin, a board with something half cut, cups on hooks, and a cupboard above.
  f.panel(steel, [0.4, 0.03, 0.4], { at: [-0.05, 0.9, -0.52], grain: 0 });
  f.box(dark, [0.3, 0.02, 0.3], { at: [-0.05, 0.915, -0.52], grain: 0 });
  f.tube(steel, 0.018, 0.018, 0.3, 8, { at: [-0.3, 1.04, -0.52], grain: 0 });
  f.tube(steel, 0.016, 0.016, 0.2, 8, {
    at: [-0.21, 1.19, -0.52],
    turn: [0, 0, Math.PI / 2],
    grain: 0,
  });
  f.panel(0xb98a56, [0.3, 0.03, 0.24], { at: [0.04, 0.915, -0.14], turn: [0, 0.2, 0] });
  f.rock(0x8fc05c, 0.05, { at: [0.04, 0.96, -0.12] }, 1);
  f.rock(0xe0703a, 0.035, { at: [0.09, 0.95, -0.2] }, 1);
  f.panel(cream, [0.36, 0.5, 1.5], { at: [-0.22, 1.78, 0], tip: 0xe9e3d0, grain: 0 });
  for (const z of [-0.38, 0.38]) f.box(orange, [0.012, 0.04, 0.5], { at: [-0.035, 1.6, z] });
  for (let i = 0; i < 4; i++)
    f.tube([0xe2dcc8, orange, 0x6fa0a6, 0xb98a3e][i] ?? cream, 0.04, 0.034, 0.075, 12, {
      at: [-0.16, 1.44, -0.56 + i * 0.13],
      grain: 0,
    });
  g.box(0xffe2b4, [0.05, 0.015, 1.2], { at: [-0.1, 1.522, 0], grain: 0 });
  return {
    cabin: bake(
      f,
      { at: [-0.05, 1.45, 0], colour: 0xffcf8a, power: 1.5, reach: 0.5 },
      { at: [0, 0.98, 0.36], colour: 0xff7a3a, power: 0.8, reach: 0.24 },
    ),
    glow: g.build(0.001),
  };
}

export function lab(): Parts {
  const f = new Forge();
  const g = new Forge(0);
  f.panel(0xcfd4cc, [0.7, 0.06, 1.58], { at: [-0.05, 0.87, 0], tip: 0xe6e9e0, grain: 0 });
  for (const z of [-0.52, 0.52])
    f.panel(0x8f9793, [0.62, 0.84, 0.5], { at: [-0.08, 0.42, z], tip: 0xa9afa6, grain: 0 });
  for (const z of [-0.52, 0.52])
    for (const y of [0.24, 0.48, 0.72]) {
      f.panel(light, [0.03, 0.2, 0.44], { at: [0.235, y, z], grain: 0 });
      f.box(dark, [0.03, 0.02, 0.14], { at: [0.255, y + 0.04, z] });
    }
  // A stool pushed under the bench.
  f.tube(blue, 0.17, 0.17, 0.06, 14, { at: [0.06, 0.52, 0], tip: 0x5a8098, grain: 0 });
  f.tube(steel, 0.025, 0.025, 0.46, 8, { at: [0.06, 0.26, 0], grain: 0 });
  f.tube(dark, 0.16, 0.18, 0.03, 12, { at: [0.06, 0.02, 0], grain: 0 });
  // The microscope: a heavy foot, an arm that bends over the stage, and a nose with three lenses.
  f.panel(dark, [0.21, 0.035, 0.17], { at: [-0.03, 0.918, 0], grain: 0 }, 0.016);
  for (const [x, y, turn, long] of [
    [-0.115, 0.995, 0.04, 0.15],
    [-0.108, 1.105, -0.12, 0.11],
    [-0.083, 1.185, -0.62, 0.09],
  ] as const)
    f.panel(
      cream,
      [0.045, long, 0.055],
      { at: [x, y, 0], turn: [0, 0, turn], tip: 0xe9e3d0, grain: 0 },
      0.018,
    );
  f.panel(dark, [0.13, 0.016, 0.13], { at: [-0.02, 1.005, 0], grain: 0 }, 0.006);
  f.box(0xdfeef0, [0.03, 0.004, 0.09], { at: [0, 1.015, 0], grain: 0 });
  f.tube(cream, 0.036, 0.036, 0.06, 20, { at: [-0.012, 1.2, 0], tip: 0xe9e3d0, grain: 0 });
  f.tube(dark, 0.038, 0.03, 0.022, 20, { at: [-0.012, 1.16, 0], grain: 0 });
  for (const [i, long] of [0.075, 0.045, 0.058].entries()) {
    const a = (i / 3) * Math.PI * 2;
    f.tube(i ? steel : orange, 0.011, 0.008, long, 12, {
      at: [-0.012 + Math.cos(a) * 0.019, 1.15 - long / 2, Math.sin(a) * 0.019],
      turn: [-Math.sin(a) * 0.22, 0, Math.cos(a) * 0.22],
      grain: 0,
    });
  }
  // Two eyepieces, tipped towards whoever sits there, and the wheel that brings it into focus.
  f.panel(cream, [0.07, 0.05, 0.09], { at: [0, 1.243, 0], grain: 0, tip: 0xe9e3d0 }, 0.018);
  for (const z of [-0.026, 0.026]) {
    f.tube(cream, 0.016, 0.018, 0.09, 16, { at: [0.045, 1.285, z], turn: [0, 0, -0.75], grain: 0 });
    f.tube(dark, 0.019, 0.016, 0.03, 16, { at: [0.083, 1.32, z], turn: [0, 0, -0.75], grain: 0 });
  }
  f.tube(dark, 0.026, 0.026, 0.1, 20, {
    at: [-0.115, 1.04, 0],
    turn: [Math.PI / 2, 0, 0],
    grain: 0,
  });
  f.tube(steel, 0.013, 0.013, 0.125, 16, {
    at: [-0.115, 1.04, 0],
    turn: [Math.PI / 2, 0, 0],
    grain: 0,
  });
  g.tube(0xdff6ff, 0.022, 0.022, 0.01, 16, { at: [-0.01, 0.94, 0], grain: 0 });
  // Tubes in a rack, a dish of something under a dome, and a lamp on an arm.
  f.box(timber, [0.1, 0.02, 0.36], { at: [-0.14, 0.98, 0.42], ...wood });
  for (let i = 0; i < 6; i++) {
    const tint = [0x62f2d0, 0xffad42, 0x59b8ff, 0xf0c63c, 0xd98a56, 0xbfeaf2][i] ?? 0xbfeaf2;
    f.tube(0xdfeef0, 0.018, 0.018, 0.1, 8, { at: [-0.14, 1.05, 0.28 + i * 0.056], grain: 0 });
    g.tube(tint, 0.017, 0.017, 0.07, 8, { at: [-0.14, 0.965, 0.28 + i * 0.056], grain: 0 });
  }
  f.tube(0xdfe4dc, 0.09, 0.09, 0.02, 16, { at: [0.08, 0.91, 0.4], grain: 0 });
  f.gem(0x59b8ff, 0.045, { at: [0.08, 0.96, 0.4], tip: 0xd6f3ff });
  // The screen that draws what the bench has found.
  f.panel(dark, [0.05, 0.5, 0.62], { at: [-0.36, 1.36, -0.42], grain: 0 });
  g.box(0x0d3a44, [0.01, 0.42, 0.54], { at: [-0.33, 1.36, -0.42], grain: 0 });
  for (let i = 0; i < 9; i++)
    g.box(i % 4 === 2 ? 0xffdc97 : 0x7fe9d0, [0.012, 0.05 + ((i * 7) % 5) * 0.055, 0.03], {
      at: [-0.324, 1.21 + ((i * 7) % 5) * 0.0275, -0.64 + i * 0.055],
      grain: 0,
    });
  f.panel(0x5a7884, [0.05, 0.9, 1.5], { at: [-0.41, 1.34, 0], grain: 0 });
  f.panel(timber, [0.24, 0.035, 0.74], { at: [-0.28, 1.5, 0.36], ...wood });
  // Jars of what was brought home, no two filled as high, each with a lid and a paper label.
  for (const [i, tint] of [0x7a5f86, 0xc98a4a, 0x4e6a4a, 0xb98a3e, 0x34566b].entries()) {
    const z = 0.09 + i * 0.135;
    const [wide, high] = i % 2 ? [0.038, 0.16] : [0.05, 0.12];
    const full = high * ([0.7, 0.45, 0.8, 0.6, 0.35][i] ?? 0.5);
    const foot = 1.518;
    f.tube(tint, wide, wide, full, 18, { at: [-0.28, foot + full / 2, z], grain: 0 });
    f.tube(0xc4d9d8, wide * 0.96, wide * 0.96, high - full, 18, {
      at: [-0.28, foot + (high + full) / 2, z],
      grain: 0,
    });
    f.tube(i % 2 ? orange : dark, wide * 0.9, wide * 0.94, 0.022, 18, {
      at: [-0.28, foot + high + 0.011, z],
      grain: 0,
    });
    f.box(0xe9e3d0, [0.003, 0.04, wide * 0.9], {
      at: [-0.28 + wide, foot + high * 0.42, z],
      grain: 0,
    });
  }
  g.box(0xf0fbff, [0.05, 0.015, 1.3], { at: [-0.32, 1.76, 0], grain: 0 });
  return {
    cabin: bake(f, { at: [-0.1, 1.6, 0], colour: 0xcff2ff, power: 1.6, reach: 0.6 }),
    glow: g.build(0.001),
  };
}

/** The dish on a laboratory, and where whatever is being tried hangs over it. */
export const dishAt = [0.08, 0.98, 0.4] as const;
export const trialAt = [0.08, 1.2, 0.4] as const;

/** Light that stands up out of something: brightest at its foot, and gone at the top. */
function pillar(foot: number, top: number, high: number, level: number): BufferGeometry {
  const positions: number[] = [];
  const colours: number[] = [];
  const steps = 24;
  const put = (step: number, up: boolean, inner: number) => {
    const angle = (step / steps) * Math.PI * 2;
    const r = (up ? top : foot) * inner;
    const l = up ? 0 : level;
    positions.push(Math.cos(angle) * r, up ? high : 0, Math.sin(angle) * r);
    colours.push(l, l, l);
  };
  for (const inner of [1, 0.55])
    for (let i = 0; i < steps; i++) {
      put(i, false, inner);
      put(i + 1, false, inner);
      put(i + 1, true, inner);
      put(i, false, inner);
      put(i + 1, true, inner);
      put(i, true, inner);
    }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colours, 3));
  return geometry;
}
/** Over the dish of a laboratory. */
export const shaft = () => pillar(0.07, 0.12, 0.46, 0.13);
/** Over a hologram table. */
export const holoLight = () => pillar(0.06, 0.4, 0.5, 0.075);

/** The middle of whatever is on show in a display case. */
export const showAt = [-0.02, 1.32, 0] as const;

export function vitrine(): Parts {
  const f = new Forge();
  const g = new Forge(0);
  f.panel(timber, [0.62, 0.86, 0.9], { at: [-0.02, 0.43, 0], ...wood });
  f.panel(0x6b624c, [0.7, 0.06, 0.98], { at: [-0.02, 0.89, 0], ...wood });
  f.box(0xb98a3e, [0.012, 0.09, 0.3], { at: [0.297, 0.62, 0], tip: 0xe0bd74, grain: 0 });
  f.tube(0x22303a, 0.2, 0.22, 0.05, 20, { at: [-0.02, 0.945, 0], grain: 0 });
  for (const x of [-0.31, 0.27])
    for (const z of [-0.42, 0.42])
      f.box(0xb98a3e, [0.025, 0.86, 0.025], { at: [x, 1.35, z], tip: 0xe0bd74, grain: 0 });
  f.panel(0x6b624c, [0.66, 0.1, 0.94], { at: [-0.02, 1.82, 0], ...wood });
  g.tube(0xfff0cc, 0.13, 0.13, 0.015, 16, { at: [-0.02, 1.765, 0], grain: 0 });
  return {
    cabin: bake(f, { at: [-0.02, 1.7, 0], colour: 0xffe0a8, power: 1.6, reach: 0.5 }),
    glow: g.build(0.001),
  };
}

export function armchair(): Parts {
  const f = new Forge();
  const cloth = { tip: 0x5a8098, grain: 0.03 };
  f.panel(timber, [0.74, 0.1, 0.78], { at: [0, 0.16, 0], ...wood });
  for (const x of [-0.3, 0.3])
    for (const z of [-0.32, 0.32]) f.tube(dark, 0.025, 0.02, 0.12, 6, { at: [x, 0.06, z] });
  f.panel(blue, [0.62, 0.2, 0.56], { at: [0.05, 0.32, 0], ...cloth }, 0.08);
  f.panel(blue, [0.2, 0.74, 0.76], { at: [-0.3, 0.6, 0], turn: [0, 0, 0.16], ...cloth }, 0.09);
  for (const side of [-1, 1])
    f.panel(blue, [0.68, 0.34, 0.15], { at: [0.02, 0.4, side * 0.35], ...cloth }, 0.07);
  // A blanket over one arm, and a cushion that has been leaned on.
  f.panel(orange, [0.34, 0.37, 0.19], { at: [0.1, 0.42, 0.355], tip: 0xf59560 }, 0.07);
  f.panel(cream, [0.12, 0.34, 0.38], {
    at: [-0.15, 0.58, -0.04],
    turn: [0.1, 0.1, 0.3],
    tip: 0xeee7d3,
  });
  return { cabin: bakeOpen(f) };
}

export function chartTable(): Parts {
  const f = new Forge();
  const g = new Forge(0);
  f.panel(timber, [0.8, 0.06, 1.2], { at: [0, 0.74, 0], ...wood });
  for (const z of [-0.46, 0.46]) {
    f.box(0x6b624c, [0.56, 0.06, 0.07], { at: [0, 0.68, z], ...wood });
    for (const x of [-0.24, 0.24])
      f.box(0x6b624c, [0.06, 0.7, 0.06], { at: [x, 0.35, z], turn: [0, 0, x * -0.3], ...wood });
  }
  // The sheet lies over a plate of light. Coast, contours, and a pin for every camp.
  g.box(0xbfe4dc, [0.62, 0.012, 0.92], { at: [0, 0.776, 0], grain: 0 });
  f.box(0xe6dcc0, [0.64, 0.006, 0.94], { at: [0, 0.772, 0], grain: 0 });
  for (let i = 0; i < 4; i++)
    g.hoop(0x3f8a90, 0.09 + i * 0.055, 0.004, 22, {
      at: [0.03, 0.784, 0.1],
      turn: [Math.PI / 2, 0, 0],
      scale: [1, 1.5 - i * 0.1, 1],
      grain: 0,
    });
  for (const [x, z] of [
    [0.05, 0.12],
    [-0.16, -0.26],
    [0.2, 0.34],
    [0.14, -0.34],
  ] as const) {
    f.tube(steel, 0.005, 0.005, 0.07, 5, { at: [x, 0.815, z], grain: 0 });
    f.rock(orange, 0.018, { at: [x, 0.855, z], grain: 0 }, 1);
  }
  f.tube(0xe2dcc8, 0.045, 0.04, 0.09, 12, { at: [-0.3, 0.815, 0.48], grain: 0 });
  f.tube(0xd2a06e, 0.012, 0.012, 0.2, 6, { at: [0.3, 0.785, 0.44], turn: [1.4, 0, 0.6], grain: 0 });
  return {
    cabin: bakeOpen(f, { at: [0, 1, 0], colour: 0xaef0e0, power: 0.7, reach: 0.3 }),
    glow: g.build(0.001),
  };
}

/** A round table with a lens let into it. What it shows stands over it, in light. */
export function holoTable(): Parts {
  const f = new Forge();
  const g = new Forge(0);
  const flat = { turn: [Math.PI / 2, 0, 0] as const, grain: 0 };
  f.tube(dark, 0.3, 0.36, 0.07, 28, { at: [0, 0.035, 0], grain: 0 });
  f.tube(0x8f9793, 0.15, 0.24, 0.5, 20, { at: [0, 0.32, 0], tip: 0xcfd4cc, grain: 0 });
  // Ribs that carry the ring.
  for (let i = 0; i < 6; i++) {
    const turn = (i / 6) * Math.PI * 2;
    f.box(orange, [0.2, 0.035, 0.03], {
      at: [Math.cos(turn) * 0.27, 0.59, -Math.sin(turn) * 0.27],
      turn: [0, turn, 0.5],
      grain: 0,
    });
  }
  f.tube(0xcfd4cc, 0.46, 0.37, 0.11, 36, { at: [0, 0.68, 0], tip: 0xe6e9e0, grain: 0 });
  f.tube(0x0c2028, 0.4, 0.4, 0.02, 36, { at: [0, 0.742, 0], tip: 0x15323c, grain: 0 });
  f.hoop(0x9aa7a4, 0.43, 0.018, 40, { at: [0, 0.745, 0], ...flat });
  g.hoop(0x7ff5e6, 0.385, 0.006, 40, { at: [0, 0.757, 0], ...flat });
  g.hoop(0x3fb7b0, 0.24, 0.003, 36, { at: [0, 0.755, 0], ...flat });
  g.tube(0xcffff6, 0.055, 0.055, 0.008, 20, { at: [0, 0.757, 0], grain: 0 });
  for (let i = 0; i < 24; i++) {
    const turn = (i / 24) * Math.PI * 2;
    g.box(i % 6 ? 0x3fb7b0 : 0xffc27a, [i % 6 ? 0.022 : 0.04, 0.003, 0.004], {
      at: [Math.cos(turn) * 0.33, 0.755, -Math.sin(turn) * 0.33],
      turn: [0, turn, 0],
      grain: 0,
    });
  }
  return {
    cabin: bakeOpen(f, { at: [0, 1.05, 0], colour: 0x7ff5e6, power: 0.9, reach: 0.4 }),
    glow: g.build(0.001),
  };
}

/** The shade of a floor lamp. It is drawn apart, because its colour can be changed. */
export function lampShade(): BufferGeometry {
  return new Forge(0)
    .tube(0xffffff, 0.12, 0.21, 0.26, 16, { at: [0, 1.52, 0], tip: 0xd9d9d9, grain: 0 })
    .build(0.001);
}
export function floorLamp(): Parts {
  const f = new Forge();
  f.tube(dark, 0.15, 0.17, 0.04, 18, { at: [0, 0.02, 0], grain: 0 });
  f.tube(0xb98a3e, 0.014, 0.014, 1.42, 8, { at: [0, 0.74, 0], tip: 0xe0bd74, grain: 0 });
  f.hoop(0xb98a3e, 0.21, 0.008, 18, { at: [0, 1.39, 0], turn: [Math.PI / 2, 0, 0], grain: 0 });
  return { cabin: bakeOpen(f, { at: [0, 1.3, 0], colour: 0xffc880, power: 1.2, reach: 0.5 }) };
}
/** Warm stones in an iron bowl, behind bars. There is no flue, because nothing in it burns. */
export function hearth(): Parts {
  const f = new Forge();
  const g = new Forge(0);
  const iron = { tip: 0x46525c, grain: 0.03 };
  f.tube(0xb98a6a, 0.4, 0.42, 0.05, 24, { at: [0, 0.025, 0], tip: 0xc08a6c, grain: 0.05 });
  for (let i = 0; i < 4; i++) {
    const turn = (i / 4) * Math.PI * 2 + Math.PI / 4;
    f.tube(dark, 0.022, 0.03, 0.36, 8, {
      at: [Math.cos(turn) * 0.215, 0.21, -Math.sin(turn) * 0.215],
      turn: [Math.sin(turn) * -0.16, 0, Math.cos(turn) * -0.16],
    });
  }
  f.tube(0x2a343d, 0.36, 0.2, 0.24, 24, { at: [0, 0.42, 0], ...iron });
  f.hoop(0xb98a3e, 0.36, 0.022, 32, { at: [0, 0.545, 0], turn: [Math.PI / 2, 0, 0], grain: 0 });
  // Lumps of ochre, each with its seam showing.
  for (let i = 0; i < 13; i++) {
    const [turn, out] = [i * 2.4, i < 1 ? 0 : 0.1 + (i % 3) * 0.07];
    const at = [Math.cos(turn) * out, 0.55 + (i % 4) * 0.022, -Math.sin(turn) * out] as const;
    const size = 0.075 + (i % 3) * 0.012;
    f.rock(0x6a2c1c, size, { at, turn: [i, i * 1.7, 0], tip: 0xa8482a, grain: 0.2 }, 1);
    g.rock(
      i % 2 ? 0xff7a34 : 0xffa04a,
      size * 0.86,
      {
        at: [at[0], at[1] + 0.018, at[2]],
        turn: [i * 1.3, i, 0],
        scale: [1.08, 0.75, 0.5],
        grain: 0,
      },
      1,
    );
  }
  // A cage over it, for sleeves and elbows, and a rail to dry gloves on.
  for (let i = 0; i < 12; i++) {
    const turn = (i / 12) * Math.PI * 2;
    f.tube(dark, 0.009, 0.009, 0.36, 6, {
      at: [Math.cos(turn) * 0.32, 0.73, -Math.sin(turn) * 0.32],
      turn: [Math.sin(turn) * -0.24, 0, Math.cos(turn) * 0.24],
      grain: 0,
    });
  }
  f.hoop(dark, 0.277, 0.014, 28, { at: [0, 0.905, 0], turn: [Math.PI / 2, 0, 0], grain: 0 });
  f.tube(0x2a343d, 0.1, 0.27, 0.06, 24, { at: [0, 0.94, 0], ...iron });
  f.rock(0xb98a3e, 0.035, { at: [0, 0.99, 0], grain: 0 }, 1);
  f.panel(blue, [0.05, 0.13, 0.09], { at: [0.292, 0.83, 0.06], turn: [0, 0, 0.2], tip: 0x5a8098 });
  return {
    cabin: bakeOpen(f, { at: [0, 0.66, 0], colour: 0xff7a34, power: 2.2, reach: 0.34 }),
    glow: g.build(0.001),
  };
}
/** Light on the floor around a lamp, fading to nothing at its edge. */
export function lampPool(): BufferGeometry {
  const positions: number[] = [];
  const colours: number[] = [];
  const steps = 24;
  const rings = [0, 0.35, 0.8, 1.35];
  const level = [0.3, 0.22, 0.08, 0];
  const put = (ring: number, step: number) => {
    const angle = (step / steps) * Math.PI * 2;
    const r = rings[ring] ?? 0;
    const l = level[ring] ?? 0;
    positions.push(Math.cos(angle) * r, 0, Math.sin(angle) * r);
    colours.push(l, l, l);
  };
  for (let ring = 0; ring < rings.length - 1; ring++)
    for (let i = 0; i < steps; i++) {
      put(ring, i);
      put(ring + 1, i + 1);
      put(ring + 1, i);
      put(ring, i);
      put(ring, i + 1);
      put(ring + 1, i + 1);
    }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colours, 3));
  return geometry;
}

/** Leaves on a stem, standing on the soil of its pot. It is drawn apart, because it grows. */
export function houseplant(): BufferGeometry {
  const f = new Forge(0);
  f.tube(0x6b5a3a, 0.012, 0.02, 0.5, 6, { at: [0, 0.25, 0] });
  for (let i = 0; i < 14; i++)
    f.leaf(0x2f5f38, i % 4 ? 0x86c46a : 0xb8dc8a, 0.34 + (i % 3) * 0.07, 0.15, 0.22, {
      at: [0, 0.06 + i * 0.032, 0],
      turn: [0, i * 2.4, 0],
      scale: 1 - i * 0.03,
    });
  return f.build(0.2);
}
/** What it does once it has been looked after for long enough. */
export function blossom(): BufferGeometry {
  const f = new Forge(0);
  for (let i = 0; i < 7; i++) {
    const turn = i * 2.4;
    const at = [Math.cos(turn) * 0.15, 0.42 + i * 0.04, Math.sin(turn) * 0.15] as const;
    f.rock(0xffd9a0, 0.018, { at, grain: 0 }, 1);
    for (let j = 0; j < 5; j++)
      f.leaf(0xff9ab8, 0xffe4ec, 0.06, 0.045, 0.05, { at, turn: [0.3, j * 1.257, 0] }, 2);
  }
  return f.build(0.2);
}
export function pot(): Parts {
  const f = new Forge();
  f.tube(0xb0643e, 0.19, 0.14, 0.3, 14, { at: [0, 0.15, 0], tip: 0xd08a5c, grain: 0.03 });
  f.tube(0xc47850, 0.205, 0.205, 0.05, 14, { at: [0, 0.29, 0], grain: 0.03 });
  f.tube(0x4a3526, 0.18, 0.18, 0.02, 14, { at: [0, 0.305, 0], grain: 0.2 });
  f.tube(0x8a4a30, 0.19, 0.2, 0.025, 14, { at: [0, 0.012, 0], grain: 0 });
  return { cabin: bakeOpen(f) };
}

export function tapePlayer(): Parts {
  const f = new Forge();
  const g = new Forge(0);
  f.panel(timber, [0.42, 0.5, 0.96], { at: [0, 0.31, 0], ...wood });
  for (const z of [-0.36, 0.36])
    for (const x of [-0.14, 0.14]) f.tube(dark, 0.02, 0.016, 0.08, 6, { at: [x, 0.04, z] });
  f.panel(cream, [0.03, 0.36, 0.86], { at: [0.205, 0.32, 0], tip: 0xe9e3d0, grain: 0 });
  // Two cloth speakers with the reels between them.
  for (const z of [-0.29, 0.29]) {
    f.tube(0x5a4a3a, 0.12, 0.12, 0.02, 20, {
      at: [0.225, 0.32, z],
      turn: [0, 0, Math.PI / 2],
      grain: 0.1,
    });
    f.hoop(0xb98a3e, 0.125, 0.008, 20, { at: [0.232, 0.32, z], turn: [0, Math.PI / 2, 0] });
  }
  for (const y of [0.24, 0.4]) {
    f.tube(dark, 0.062, 0.062, 0.02, 16, {
      at: [0.226, y, 0],
      turn: [0, 0, Math.PI / 2],
      grain: 0,
    });
    f.tube(orange, 0.026, 0.026, 0.03, 10, {
      at: [0.23, y, 0],
      turn: [0, 0, Math.PI / 2],
      grain: 0,
    });
  }
  g.box(0xffd68a, [0.01, 0.03, 0.09], { at: [0.224, 0.485, 0], grain: 0 });
  // Tapes that did not go back in their boxes.
  for (let i = 0; i < 4; i++)
    f.box([0x7d4634, 0x34566b, 0xb98a3e, 0x4e6a4a][i] ?? blue, [0.16, 0.025, 0.11], {
      at: [-0.04, 0.575 + i * 0.026, 0.26],
      turn: [0, i * 0.3 - 0.4, 0],
      grain: 0,
    });
  return { cabin: bakeOpen(f), glow: g.build(0.001) };
}

/** The woven part of a rug, without its colour. */
export function weave(): BufferGeometry {
  const f = new Forge(0);
  f.box(0xffffff, [1.72, 0.004, 1.16], { at: [0, 0.013, 0], grain: 0 });
  for (const x of [-0.7, -0.62, 0.62, 0.7])
    f.box(0x8a8a8a, [0.03, 0.004, 1.1], { at: [x, 0.0165, 0], grain: 0 });
  for (let i = 0; i < 5; i++) {
    const at = (i - 2) * 0.22;
    f.gem(i % 2 ? 0x6e6e6e : 0xb0b0b0, 0.1, { at: [at, 0.0165, 0], scale: [1, 0.02, 2.6] });
  }
  return f.build(0.001);
}
export function rug(): Parts {
  const f = new Forge();
  f.box(0xd9d0b8, [1.86, 0.01, 1.2], { at: [0, 0.005, 0], grain: 0.04 });
  for (let i = 0; i < 19; i++)
    for (const side of [-1, 1])
      f.box(0xe6dcc0, [0.09, 0.006, 0.018], { at: [side * 0.97, 0.004, -0.56 + i * 0.062] });
  return { cabin: bakeOpen(f) };
}
