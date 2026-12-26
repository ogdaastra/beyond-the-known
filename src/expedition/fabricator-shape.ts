import { ExtrudeGeometry, Shape } from 'three';
import type { Vec3 } from '../contracts';
import { Forge } from './forge';

const dark = 0x1c2731;
const navy = 0x243743;
const steel = 0x7d8a92;
const orange = 0xe8703a;
const light = 0xc6c2ac;
const cream = 0xd8d0ba;
const lit = 0x8df1ff;
/** Lying down along X, and along Z. */
const out = [0, 0, 1.571] as const;
const across = [1.571, 0, 0] as const;

/** Where the plate is on which things are made, and the middle of its top. */
const plateAt = [-0.02, 0.52, 0] as const;
export const bedAt = [plateAt[0], plateAt[1] + 0.038, plateAt[2]] as const;
/** The height of the rails that the head runs on, and where along them it waits in its dock. */
export const railAt = 1.262;
export const dockAt = 0.54;
/**
 * The middle of its hologram, which stands upright over the chamber and looks straight out, and how
 * wide and high it is. The whole top of the machine is there to hold it.
 */
export const sheetAt: Vec3 = [-0.02, 1.775, 0];
export const sheetSize = [1.36, 0.68] as const;
/** Its height, half its width, and how far its feet and its worktop stand out in front. */
export const fabricatorSize = { tall: 2.17, half: 0.75, front: 0.36 } as const;
/** What it is made from, in the order of the canisters. */
const feeds = [0xbfeaf2, 0xe58a4e, 0xffcf7d];

/** A cut-out board, drawn from the side (out, up) and `thick` along the machine from `from`. */
function board(
  f: Forge,
  tint: number,
  outline: readonly (readonly [x: number, y: number, round?: number])[],
  from: number,
  thick: number,
  tip = tint,
): void {
  const shape = new Shape();
  const count = outline.length;
  for (const [i, [x, y, round = 0]] of outline.entries()) {
    const [px, py] = outline[(i + count - 1) % count] ?? [x, y];
    const [nx, ny] = outline[(i + 1) % count] ?? [x, y];
    const toward = (ax: number, ay: number) => {
      const share = Math.min(0.5, round / Math.hypot(ax - x, ay - y));
      return [x + (ax - x) * share, y + (ay - y) * share] as const;
    };
    const [start, end] = [toward(px, py), toward(nx, ny)];
    if (i) shape.lineTo(...start);
    else shape.moveTo(...start);
    if (round) shape.quadraticCurveTo(x, y, ...end);
  }
  f.part(
    new ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false, curveSegments: 6 }),
    tint,
    { at: [0, 0, from], tip, grain: 0 },
  );
}

/**
 * The machine that makes things. Below, a cabinet with its canisters. Over that an open chamber
 * with a round plate, and on top a deep frame with a slot of light at its foot, in which its
 * hologram stands. It has a floor at 0 and its back to -X. `glow` is what shines by itself. The
 * head that prints is not in it (`Printer`). It waits in its dock, unseen.
 */
export function fabricatorShape<Body extends Forge>(
  body: Body,
): { readonly body: Body; readonly glow: Forge } {
  const glow = new Forge(0);
  cabinet(body);
  chamber(body, glow);
  frame(body, glow);
  return { body, glow };
}

/** What it stands on, with what it makes things from behind a bar. */
function cabinet(f: Forge): void {
  f.panel(dark, [0.62, 0.07, 1.36], { at: [-0.1, 0.035, 0], grain: 0 });
  f.panel(0x8f9793, [0.7, 0.42, 1.38], { at: [-0.09, 0.27, 0], tip: 0xa9afa6, grain: 0 }, 0.03);
  // One hatch, held by four quarter-turn screws, with slots for the warm air under a pull bar.
  f.panel(light, [0.03, 0.33, 0.8], { at: [0.262, 0.27, 0.22], tip: cream, grain: 0 }, 0.012);
  for (const y of [0.14, 0.4])
    for (const z of [-0.13, 0.57]) {
      f.tube(steel, 0.016, 0.016, 0.012, 14, { at: [0.279, y, z], turn: out, grain: 0 });
      f.box(dark, [0.004, 0.005, 0.021], { at: [0.286, y, z], turn: [0.8, 0, 0], grain: 0 });
    }
  for (let i = 0; i < 4; i++)
    f.panel(dark, [0.012, 0.014, 0.44], { at: [0.277, 0.25 - i * 0.034, 0.22], grain: 0 }, 0.004);
  f.panel(orange, [0.026, 0.026, 0.34], { at: [0.305, 0.36, 0.22], grain: 0 }, 0.01);
  for (const z of [0.08, 0.36]) f.box(dark, [0.036, 0.018, 0.018], { at: [0.287, 0.36, z] });
  // The bay on the right, with a bar over the three canisters.
  f.panel(dark, [0.02, 0.35, 0.46], { at: [0.255, 0.27, -0.44], grain: 0 }, 0.008);
  for (const [i, tint] of feeds.entries()) {
    const z = -0.31 - i * 0.13;
    f.tube(tint, 0.05, 0.05, 0.2, 20, { at: [0.255, 0.22, z], grain: 0 });
    f.tube(cream, 0.052, 0.052, 0.06, 20, { at: [0.255, 0.2, z], grain: 0 });
    f.tube(steel, 0.028, 0.05, 0.035, 20, { at: [0.255, 0.337, z], grain: 0 });
    f.tube(dark, 0.017, 0.017, 0.06, 12, { at: [0.255, 0.38, z], grain: 0 });
    // Its hose goes up the back of the chamber.
    f.tube(tint, 0.011, 0.011, 0.8, 8, { at: [-0.345, 0.9, -0.44 - i * 0.06], grain: 0 });
  }
  f.panel(steel, [0.024, 0.028, 0.44], { at: [0.312, 0.27, -0.44], grain: 0 }, 0.01);
}

/** The worktop with its plate, and the two rods that the head runs on. */
function chamber(f: Forge, g: Forge): void {
  board(
    f,
    0x4a5c66,
    [
      [-0.42, 0.46],
      [0.34, 0.46, 0.02],
      [0.36, 0.5, 0.035],
      [0.33, 0.515, 0.03],
      [-0.42, 0.515],
    ],
    -0.756,
    1.512,
    0x5a6d77,
  );
  // The back wall, darker towards the top, with ribs. In pieces, because light is kept by corner.
  const [low, high] = [0x4a6874, 0x1f313a];
  for (let i = 0; i < 6; i++) {
    const [left, right] = [0.68 - (i * 1.36) / 6, 0.68 - ((i + 1) * 1.36) / 6];
    f.quad(
      [-0.38, 0.51, left],
      [-0.38, 0.51, right],
      [-0.38, 1.31, right],
      [-0.38, 1.31, left],
      [low, low, high, high],
    );
  }
  for (let i = 0; i < 9; i++)
    f.box(0x2c444f, [0.012, 0.76, 0.016], {
      at: [-0.374, 0.9, -0.56 + i * 0.14],
      tip: 0x182830,
      grain: 0,
    });
  for (const side of [-1, 1]) {
    f.tube(steel, 0.016, 0.016, 0.78, 10, { at: [-0.24, 0.9, side * 0.635], grain: 0 });
    f.tube(0xb9c4c8, 0.014, 0.014, 1.36, 10, {
      at: [-0.02 + side * 0.13, railAt, 0],
      turn: across,
      grain: 0,
    });
  }
  // The dock at one end of the rods, with a brush at its mouth.
  f.panel(
    light,
    [0.46, 0.17, 0.2],
    { at: [-0.02, railAt - 0.045, dockAt + 0.02], tip: cream, grain: 0 },
    0.022,
  );
  f.panel(
    dark,
    [0.4, 0.13, 0.012],
    { at: [-0.02, railAt - 0.05, dockAt - 0.082], grain: 0 },
    0.004,
  );
  f.panel(
    orange,
    [0.008, 0.018, 0.12],
    { at: [0.212, railAt - 0.02, dockAt + 0.02], grain: 0 },
    0.003,
  );
  g.box(lit, [0.004, 0.01, 0.05], { at: [0.213, railAt - 0.075, dockAt + 0.02], grain: 0 });
  const [px, py, pz] = plateAt;
  f.tube(0x56656d, 0.33, 0.35, 0.05, 40, { at: [px, py, pz], grain: 0 });
  f.tube(0x74858d, 0.27, 0.27, 0.012, 40, { at: [px, py + 0.027, pz], grain: 0 });
  f.tube(0x56656d, 0.1, 0.1, 0.006, 28, { at: [px, py + 0.035, pz], grain: 0 });
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const long = i % 6 === 0 ? 0.05 : 0.022;
    f.box(i % 6 === 0 ? orange : cream, [long, 0.004, 0.006], {
      at: [px + Math.cos(a) * 0.235, py + 0.034, pz - Math.sin(a) * 0.235],
      turn: [0, a, 0],
      grain: 0,
    });
  }
  g.hoop(0x9ff3ff, 0.318, 0.009, 48, { at: [px, py + 0.028, pz], turn: across, grain: 0 });
}

/** The brow over the chamber, and the frame round the place where the hologram stands. */
function frame(f: Forge, g: Forge): void {
  const [deep] = sheetAt;
  const back = deep - 0.1;
  // Both sides are one board each, from the floor to the top. They step back beside the hologram.
  for (const side of [-1, 1])
    board(
      f,
      0x9aa19b,
      [
        [-0.42, 0.02],
        [0.22, 0.02, 0.04],
        [0.3, 0.5],
        [0.3, 1.33, 0.05],
        [0.1, 1.45, 0.09],
        [0.05, 2.15, 0.07],
        [-0.42, 2.15],
      ],
      side > 0 ? 0.685 : -0.75,
      0.065,
      0xbdbfb0,
    );
  // The brow. What the head runs on is behind it, and its top slopes up to the slot of light.
  board(
    f,
    light,
    [
      [-0.42, 1.3],
      [0.26, 1.3, 0.03],
      [0.31, 1.335, 0.04],
      [0.27, 1.375, 0.03],
      [deep + 0.05, 1.415],
      [-0.42, 1.415],
    ],
    -0.685,
    1.37,
    cream,
  );
  f.panel(orange, [0.012, 0.016, 1.3], { at: [0.297, 1.337, 0], grain: 0 }, 0.004);
  // Set into the slope: what it is, how warm it runs, and three lamps. Then a seam at both ends.
  const slope = Math.atan2(0.04, 0.24);
  const on = (x: number, z: number, high = 0): Vec3 => [
    x,
    1.375 + (0.27 - x) * Math.tan(slope) + high,
    z,
  ];
  const tilt = [0, 0, -slope] as const;
  f.panel(navy, [0.11, 0.006, 0.3], { at: on(0.155, 0.44), turn: tilt, grain: 0 }, 0.002);
  for (const [x, z, long] of [
    [0.128, 0.44, 0.24],
    [0.158, 0.49, 0.14],
    [0.158, 0.38, 0.05],
    [0.184, 0.51, 0.1],
  ] as const)
    f.box(x < 0.13 ? orange : cream, [x < 0.13 ? 0.014 : 0.009, 0.002, long], {
      at: on(x, z, 0.0035),
      turn: tilt,
      grain: 0,
    });
  for (let i = 0; i < 7; i++)
    f.box(dark, [0.085, 0.003, 0.009], {
      at: on(0.155, -0.36 - i * 0.026, 0.0005),
      turn: tilt,
      grain: 0,
    });
  for (const [i, tint] of [0x86f3c8, 0x86f3c8, 0xffdc97].entries()) {
    f.tube(dark, 0.013, 0.013, 0.008, 16, { at: on(0.2, 0.05 - i * 0.05), turn: tilt, grain: 0 });
    g.tube(tint, 0.0075, 0.0075, 0.004, 14, {
      at: on(0.2, 0.05 - i * 0.05, 0.005),
      turn: tilt,
      grain: 0,
    });
  }
  for (const side of [-1, 1]) {
    f.box(0x8a8a7c, [0.24, 0.002, 0.004], { at: on(0.15, side * 0.645), turn: tilt, grain: 0 });
    for (const x of [0.08, 0.225])
      f.tube(steel, 0.009, 0.009, 0.004, 12, { at: on(x, side * 0.667), turn: tilt, grain: 0 });
  }
  // The slot, let into a dark tray.
  f.panel(dark, [0.075, 0.014, 1.368], { at: [deep, 1.416, 0], grain: 0 }, 0.005);
  g.panel(0xb8fbff, [0.014, 0.008, 1.33], { at: [deep, 1.423, 0], grain: 0 }, 0.002);
  // A dark plate behind the hologram, full of small points that carry it.
  f.quad(
    [back, 1.41, 0.69],
    [back, 1.41, -0.69],
    [back, 2.13, -0.69],
    [back, 2.13, 0.69],
    [0x2a4652, 0x2a4652, 0x101b22, 0x101b22],
  );
  for (let i = 0; i < 27; i++)
    for (let j = 0; j < 14; j++) {
      const [y, z] = [1.455 + j * 0.05, (i - 13) * 0.05];
      const s = 0.0035;
      const tone = [0x4a93a3, 0x428494, 0x3a7382, 0x32626f][Math.floor(j / 3)] ?? 0x32626f;
      f.quad(
        [back + 0.002, y - s, z + s],
        [back + 0.002, y - s, z - s],
        [back + 0.002, y + s, z - s],
        [back + 0.002, y + s, z + s],
        [tone],
      );
    }
  // The cap, with a second strip under its edge.
  board(
    f,
    0xb3b6a8,
    [
      [-0.42, 2.12],
      [0.09, 2.12, 0.02],
      [0.11, 2.145, 0.03],
      [0.07, 2.17, 0.03],
      [-0.42, 2.17],
    ],
    -0.75,
    1.5,
    cream,
  );
  g.panel(0x6fdff0, [0.012, 0.006, 1.33], { at: [deep, 2.118, 0], grain: 0 }, 0.002);
}
