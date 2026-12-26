import { Forge } from './forge';

const dark = 0x1c2731;
const steel = 0x7d8a92;
const orange = 0xe8703a;
const light = 0xc6c2ac;
const cream = 0xd8d0ba;
const glass = 0x0b2f38;
const lit = 0x8df1ff;
/** Lying down along X, and along Z. */
const out = [0, 0, 1.571] as const;
const across = [1.571, 0, 0] as const;

/** Where the plate is on which things are made, and the middle of its top. */
const plateAt = [-0.02, 0.92, -0.12] as const;
export const bedAt = [plateAt[0], plateAt[1] + 0.038, plateAt[2]] as const;
/** The height of the rails that the head runs on, and where along them it waits in its dock. */
export const railAt = 1.72;
export const dockAt = 0.54;
/**
 * Where the projector's two hatches are in the front of the hood: the face that they are set in,
 * the height of their middle, and how far each is from the middle of the machine.
 */
export const hatchAt = { face: 0.29, up: 1.93, aside: 0.62 } as const;
/** How far left the dials and the screen stand, to leave the hatches room. */
const inboard = -0.09;
/** What it is made from, in the order of the canisters. */
const feeds = [0xbfeaf2, 0xe58a4e, 0xffcf7d];

/**
 * The machine that makes things: a service hatch and three canisters below, a chamber with a round
 * plate, and a hood with its screen. It stands on a floor at 0 with its back to -X. `glow` is what
 * shines by itself. The head that prints is not in it (`Printer`). It waits in its dock, unseen.
 */
export function fabricatorShape(): { readonly body: Forge; readonly glow: Forge } {
  const f = new Forge();
  const g = new Forge(0);
  // The housing, on a dark foot that is set back.
  f.panel(dark, [0.64, 0.14, 1.4], { at: [-0.1, 0.07, 0], grain: 0 });
  f.panel(0x8f9793, [0.72, 0.76, 1.5], { at: [-0.08, 0.47, 0], tip: 0xa9afa6, grain: 0 }, 0.05);
  // One hatch, held by four quarter-turn screws, with slots for the warm air under a pull bar.
  f.panel(light, [0.03, 0.56, 0.86], { at: [0.287, 0.48, -0.24], tip: cream, grain: 0 }, 0.012);
  for (const y of [0.25, 0.71])
    for (const z of [-0.62, 0.14]) {
      f.tube(steel, 0.02, 0.02, 0.012, 14, { at: [0.305, y, z], turn: out, grain: 0 });
      f.box(dark, [0.004, 0.006, 0.026], { at: [0.312, y, z], turn: [0.8, 0, 0], grain: 0 });
    }
  for (let i = 0; i < 5; i++)
    f.panel(
      dark,
      [0.012, 0.018, 0.5 - i * 0.07],
      { at: [0.302, 0.44 - i * 0.042, -0.3 - i * 0.035], grain: 0 },
      0.004,
    );
  f.panel(orange, [0.03, 0.03, 0.34], { at: [0.33, 0.61, -0.24], grain: 0 }, 0.012);
  for (const z of [-0.38, -0.1]) f.box(dark, [0.04, 0.02, 0.02], { at: [0.312, 0.61, z] });
  // The bay for what it makes things from, and a clamp over the three canisters.
  f.panel(dark, [0.02, 0.6, 0.44], { at: [0.276, 0.48, 0.47], grain: 0 }, 0.008);
  for (const [i, tint] of feeds.entries()) {
    const z = 0.34 + i * 0.13;
    f.tube(tint, 0.052, 0.052, 0.36, 18, { at: [0.27, 0.45, z], grain: 0 });
    f.tube(cream, 0.054, 0.054, 0.09, 18, { at: [0.27, 0.42, z], grain: 0 });
    f.tube(steel, 0.03, 0.054, 0.04, 18, { at: [0.27, 0.65, z], grain: 0 });
    f.tube(dark, 0.02, 0.02, 0.06, 12, { at: [0.27, 0.69, z], grain: 0 });
    // Its hose goes up the back of the chamber.
    f.tube(tint, 0.011, 0.011, 0.86, 8, { at: [-0.355, 1.33, 0.42 + i * 0.06], grain: 0 });
  }
  f.panel(steel, [0.03, 0.035, 0.42], { at: [0.325, 0.56, 0.47], grain: 0 }, 0.012);

  // The chamber, and the two rods and two screws that the head runs on.
  f.panel(0x52646e, [0.76, 0.06, 1.52], { at: [-0.06, 0.87, 0], grain: 0 }, 0.02);
  f.panel(0x47636e, [0.05, 0.9, 1.46], { at: [-0.4, 1.34, 0], grain: 0 });
  for (let i = 0; i < 6; i++)
    f.box(0x3a535d, [0.012, 0.84, 0.02], { at: [-0.372, 1.33, -0.6 + i * 0.16], grain: 0 });
  for (const side of [-1, 1]) {
    f.panel(0x9aa19b, [0.68, 0.94, 0.1], { at: [-0.1, 1.34, side * 0.7], grain: 0 }, 0.03);
    f.tube(steel, 0.016, 0.016, 0.84, 10, { at: [-0.22, 1.33, side * 0.6], grain: 0 });
    f.tube(0xb9c4c8, 0.014, 0.014, 1.3, 10, {
      at: [-0.02 + side * 0.13, railAt, 0],
      turn: across,
      grain: 0,
    });
  }
  // The dock at one end of the rods, with a brush at its mouth.
  f.panel(
    light,
    [0.46, 0.2, 0.2],
    { at: [-0.02, 1.665, dockAt + 0.005], tip: cream, grain: 0 },
    0.022,
  );
  f.panel(dark, [0.4, 0.15, 0.012], { at: [-0.02, 1.66, dockAt - 0.097], grain: 0 }, 0.004);
  f.panel(orange, [0.008, 0.02, 0.13], { at: [0.212, 1.7, dockAt], grain: 0 }, 0.003);
  g.box(lit, [0.004, 0.01, 0.05], { at: [0.213, 1.64, dockAt], grain: 0 });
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

  // The hood. Its edge is round, and its stripe is the one that runs through every room.
  f.panel(0x9aa19b, [0.74, 0.34, 1.5], { at: [-0.08, 1.93, 0], tip: 0xb9bcae, grain: 0 }, 0.07);
  f.panel(orange, [0.02, 0.035, 1.36], { at: [0.287, 1.81, 0], grain: 0 }, 0.006);
  // What it is about to make, drawn on a dark screen, with what is left of its charge under it.
  f.panel(dark, [0.03, 0.22, 0.56], { at: [0.288, 1.95, 0.36 + inboard], grain: 0 }, 0.012);
  g.box(glass, [0.006, 0.17, 0.5], { at: [0.303, 1.95, 0.36 + inboard], grain: 0 });
  const on = 0.308;
  for (const [r, thick] of [
    [0.05, 0.0035],
    [0.022, 0.0028],
  ] as const)
    g.hoop(lit, r, thick, 28, { at: [on, 1.963, 0.5 + inboard], turn: [0, 1.571, 0], grain: 0 });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    g.box(lit, [0.004, 0.018, 0.009], {
      at: [on, 1.963 + Math.sin(a) * 0.058, 0.5 + inboard + Math.cos(a) * 0.058],
      turn: [Math.PI / 2 - a, 0, 0],
      grain: 0,
    });
  }
  for (const [i, long] of [0.17, 0.11, 0.14].entries())
    g.box(i ? 0x4fa9b4 : lit, [0.004, 0.011, long], {
      at: [on, 2.0 - i * 0.032, 0.39 + inboard - long / 2],
      grain: 0,
    });
  g.box(0x1d5662, [0.004, 0.012, 0.42], { at: [on, 1.886, 0.36 + inboard], grain: 0 });
  g.box(0xffcf7d, [0.005, 0.012, 0.29], { at: [on, 1.886, 0.425 + inboard], grain: 0 });
  // A knob to turn it down, and three lamps.
  f.tube(dark, 0.05, 0.05, 0.02, 24, { at: [0.292, 1.95, -0.02 + inboard], turn: out, grain: 0 });
  f.tube(cream, 0.034, 0.038, 0.035, 24, {
    at: [0.314, 1.95, -0.02 + inboard],
    turn: out,
    grain: 0,
  });
  f.box(orange, [0.006, 0.026, 0.006], {
    at: [0.332, 1.964, -0.011 + inboard],
    turn: [0.6, 0, 0],
    grain: 0,
  });
  for (const [i, tint] of [0x86f3c8, 0x86f3c8, 0xffdc97].entries()) {
    const z = -0.17 + inboard - i * 0.075;
    f.tube(dark, 0.021, 0.021, 0.016, 16, { at: [0.292, 1.95, z], turn: out, grain: 0 });
    g.tube(tint, 0.012, 0.012, 0.012, 14, { at: [0.3, 1.95, z], turn: out, grain: 0 });
  }
  // The hatches that the projector folds away behind, shut until it is wanted.
  for (const side of [-1, 1]) {
    const [x, y, z] = [hatchAt.face, hatchAt.up, side * hatchAt.aside];
    f.box(dark, [0.004, 0.108, 0.133], { at: [x + 0.001, y, z], grain: 0 });
    f.box(light, [0.006, 0.09, 0.115], { at: [x + 0.003, y, z], grain: 0 });
    f.box(steel, [0.003, 0.012, 0.04], { at: [x + 0.0065, y - 0.028, z], grain: 0 });
  }
  return { body: f, glow: g };
}
