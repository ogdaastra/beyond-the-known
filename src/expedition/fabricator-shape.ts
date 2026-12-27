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

/**
 * The middle of the plate on which things are made. It lies at the foot of the hologram and a
 * little behind it, so that whoever looks at the one has the other before their eyes.
 */
export const bedAt = [-0.1, 1.434, 0] as const;
/** How far the plate goes round that. */
export const bedWide = 0.25;
/** The height of the rails that the head runs on, and where along them it waits in its dock. */
export const railAt = 2.084;
export const dockAt = 0.56;
/** How high a thing may be to pass under the head, and how far from its middle to turn round there. */
export const bedRoom = { high: 0.5, round: 0.25 } as const;
/**
 * The middle of its hologram, which stands upright before the plate and looks straight out, and how
 * wide and high it is. The whole top of the machine is there to hold both.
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
 * The machine that makes things. Below, a cabinet, and on that the three tanks with what it makes
 * them from. On top a deep stage with a round plate, where things are made at the height of the
 * eyes. Its hologram stands in the mouth of that, over a slot of light. It has a floor at 0 and its
 * back to -X. `glow` is what shines by itself. The head that prints is not in it (`Printer`). It
 * waits in its dock, unseen.
 */
export function fabricatorShape<Body extends Forge>(
  body: Body,
): { readonly body: Body; readonly glow: Forge } {
  const glow = new Forge(0);
  cabinet(body);
  store(body, glow);
  stage(body, glow);
  frame(body, glow);
  return { body, glow };
}

/** What it stands on. */
function cabinet(f: Forge): void {
  f.panel(dark, [0.62, 0.07, 1.36], { at: [-0.1, 0.035, 0], grain: 0 });
  f.panel(0x8f9793, [0.7, 0.42, 1.38], { at: [-0.09, 0.27, 0], tip: 0xa9afa6, grain: 0 }, 0.03);
  // Two hatches, held by quarter-turn screws, with slots for the warm air under a pull bar.
  for (const [z, wide] of [
    [0.22, 0.8],
    [-0.44, 0.44],
  ] as const) {
    f.panel(light, [0.03, 0.33, wide], { at: [0.262, 0.27, z], tip: cream, grain: 0 }, 0.012);
    for (const y of [0.14, 0.4])
      for (const side of [-1, 1]) {
        const at = z + side * (wide / 2 - 0.05);
        f.tube(steel, 0.016, 0.016, 0.012, 14, { at: [0.279, y, at], turn: out, grain: 0 });
        f.box(dark, [0.004, 0.005, 0.021], { at: [0.286, y, at], turn: [0.8, 0, 0], grain: 0 });
      }
  }
  for (let i = 0; i < 4; i++)
    f.panel(dark, [0.012, 0.014, 0.44], { at: [0.277, 0.25 - i * 0.034, 0.22], grain: 0 }, 0.004);
  f.panel(orange, [0.026, 0.026, 0.34], { at: [0.305, 0.36, 0.22], grain: 0 }, 0.01);
  for (const z of [0.08, 0.36]) f.box(dark, [0.036, 0.018, 0.018], { at: [0.287, 0.36, z] });
}

/** The worktop with its three tanks behind a bar. Their pipes go up to the head. */
function store(f: Forge, g: Forge): void {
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
  for (const [i, tint] of feeds.entries()) {
    const z = (1 - i) * 0.42;
    const x = -0.06;
    const ring = (y: number, high: number, wide = 0.152) =>
      f.tube(steel, wide, wide, high, 32, { at: [x, y, z], grain: 0 });
    f.tube(dark, 0.17, 0.18, 0.04, 32, { at: [x, 0.535, z], grain: 0 });
    f.tube(tint, 0.14, 0.14, 0.5, 32, { at: [x, 0.8, z], grain: 0 });
    ring(0.575, 0.045);
    f.tube(cream, 0.143, 0.143, 0.1, 32, { at: [x, 0.7, z], grain: 0 });
    ring(1.05, 0.03);
    // A shoulder, a neck, and the pipe from there up into the brow.
    f.tube(light, 0.06, 0.146, 0.07, 32, { at: [x, 1.1, z], tip: cream, grain: 0 });
    f.tube(dark, 0.04, 0.04, 0.05, 20, { at: [x, 1.155, z], grain: 0 });
    f.tube(tint, 0.022, 0.022, 0.16, 14, { at: [x, 1.24, z], grain: 0 });
    // How much there is in it.
    f.panel(dark, [0.012, 0.26, 0.032], { at: [x + 0.142, 0.89, z], grain: 0 }, 0.005);
    const full = [0.21, 0.15, 0.18][i] ?? 0.2;
    g.panel(tint, [0.008, full, 0.014], { at: [x + 0.147, 0.775 + full / 2, z], grain: 0 }, 0.003);
  }
  for (const y of [0.62, 1.0])
    f.tube(steel, 0.013, 0.013, 1.37, 12, { at: [0.2, y, 0], turn: across, grain: 0 });
}

/** The plate, and over it the two rods that the head runs on, with its dock at one end. */
function stage(f: Forge, g: Forge): void {
  const [x, y, z] = bedAt;
  for (const side of [-1, 1])
    f.tube(0xb9c4c8, 0.012, 0.012, 1.36, 12, {
      at: [x + side * 0.13, railAt, 0],
      turn: across,
      grain: 0,
    });
  // With a brush at its mouth.
  f.panel(
    light,
    [0.4, 0.17, 0.22],
    { at: [x, railAt - 0.052, dockAt + 0.02], tip: cream, grain: 0 },
    0.022,
  );
  f.panel(dark, [0.35, 0.13, 0.012], { at: [x, railAt - 0.057, dockAt - 0.092], grain: 0 }, 0.004);
  const face = x + 0.2;
  f.panel(
    orange,
    [0.008, 0.018, 0.12],
    { at: [face, railAt - 0.03, dockAt + 0.02], grain: 0 },
    0.003,
  );
  g.box(lit, [0.004, 0.01, 0.05], { at: [face + 0.001, railAt - 0.085, dockAt + 0.02], grain: 0 });
  f.tube(0x56656d, bedWide + 0.02, bedWide + 0.035, 0.026, 56, { at: [x, y - 0.017, z], grain: 0 });
  f.tube(0x74858d, bedWide, bedWide, 0.01, 56, { at: [x, y - 0.005, z], grain: 0 });
  g.hoop(0x9ff3ff, bedWide + 0.01, 0.005, 64, { at: [x, y - 0.004, z], turn: across, grain: 0 });
}

/** The brow over the tanks, and the frame round the stage where the hologram stands. */
function frame(f: Forge, g: Forge): void {
  const [deep] = sheetAt;
  const back = -0.365;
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
  // The brow. Its top slopes up to the slot of light, and goes on behind that as a floor.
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
  // The slot, let into a dark tray on both sides of the plate.
  const inner = bedWide + 0.045;
  for (const side of [-1, 1]) {
    const [long, z] = [0.684 - inner, (side * (0.684 + inner)) / 2];
    f.panel(dark, [0.075, 0.014, long], { at: [deep, 1.416, z], grain: 0 }, 0.005);
    g.panel(0xb8fbff, [0.014, 0.008, long - 0.03], { at: [deep, 1.423, z], grain: 0 }, 0.002);
  }
  // A dark wall behind the stage, full of small points. In pieces, as light is kept by corner.
  for (let i = 0; i < 6; i++) {
    const [left, right] = [0.69 - i * 0.23, 0.46 - i * 0.23];
    f.quad(
      [back, 1.41, left],
      [back, 1.41, right],
      [back, 2.13, right],
      [back, 2.13, left],
      [0x2a4652, 0x2a4652, 0x101b22, 0x101b22],
    );
  }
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
