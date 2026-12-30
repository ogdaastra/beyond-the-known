import { Matrix3, Matrix4, SphereGeometry, type BufferGeometry } from 'three';
import { podInside, type Inside } from './cabin-passages';
import { Forge } from './forge';
import { around, Batch, casing, cover, passage, strut, type Parts } from './habitat-models';
import { POD } from './habitat-shapes';
import { showerFitting } from './shower';
import { pipe, turned } from './yard-machines';

/** What a small home far from anywhere is made of. */
type Triple = readonly [number, number, number];

const dark = 0x1c2731;
const steel = 0x7d8a92;
const cream = 0xd8d0ba;
const pale = 0xe9e3d0;
const seam = 0x5c625f;
const orange = 0xe8703a;

/** The middle of the chamber. Its door is where every other airlock has one. */
const middle = (POD.x0 + POD.x1) / 2;
/** Two finished parts as one, with the second set down somewhere else. */
function join(
  a: BufferGeometry | undefined,
  b: BufferGeometry | undefined,
  matrix: Matrix4,
  channels: 3 | 4 = 3,
): BufferGeometry {
  const still = new Matrix4();
  const joined = new Batch(channels)
    .add(a, still, new Matrix3())
    .add(b, matrix, new Matrix3().getNormalMatrix(matrix))
    .build();
  a?.dispose();
  b?.dispose();
  return joined;
}

/** The lever of the pump, from what it turns about at its top: it hangs, and is pulled out. */
export const pumpAt = [0.62, 1.41, 0.92] as const;
export const pumpTurn = (wet: number): number => 0.3 + 0.55 * wet;
export const pumpLever = (): BufferGeometry =>
  new Forge(0)
    .panel(orange, [0.05, 0.3, 0.045], { at: [0, -0.14, 0], grain: 0 }, 0.012)
    .tube(steel, 0.022, 0.022, 0.12, 10, { turn: [0, 0, Math.PI / 2], grain: 0 })
    .buildSmooth(0);

/** One chamber that is airlock, shelter and store, and all that is fixed to its inside. */
interface Room {
  readonly hull: Forge;
  readonly inside: Inside;
}
function chamber(): Room {
  const reach = (POD.x1 - POD.x0) / 2;
  return {
    hull: new Forge().graft(passage(reach, 0).hull, ([x, y, z]) => [x + middle, y, z]),
    inside: podInside(reach, middle, (j) => {
      showerFitting(j, 'pod');
    }),
  };
}

/** The same, finished. The far end is a wall with a window in it. */
function closed({ hull, inside: { cabin, glow } }: Room): Parts {
  const end = cover();
  const back = new Matrix4().makeRotationY(Math.PI).setPosition(POD.x0, 0, 0);
  return {
    hull: join(hull.buildSmooth(0), end.hull, back),
    cabin: join(cabin, end.cabin, back),
    glow: join(glow.build(0.001), end.glow, back),
    ...(end.glass && { glass: join(undefined, end.glass, back, 4) }),
  };
}

/** Light enough to be dropped anywhere that a pod can stand. */
export function pod(): Parts {
  const room = chamber();
  const { hull } = room;
  const { glow } = room.inside;
  for (const x of [-2.2, -1.1, 0, 1])
    hull.loft(
      [
        casing(x - 0.08, 0.02),
        casing(x - 0.05, 0.1),
        casing(x + 0.05, 0.1),
        casing(x + 0.08, 0.02),
      ],
      around,
      () => (x > 0.5 || x < -2 ? orange : seam),
    );
  for (const side of [-1, 1]) {
    // Its air, in two long bottles, and the skids it was dropped on.
    hull.tube(cream, 0.17, 0.17, 2.1, 12, {
      at: [-0.6, 0.5, side * 1.36],
      turn: [0, 0, Math.PI / 2],
      tip: pale,
      grain: 0,
    });
    for (const x of [-1.68, 0.48])
      hull.rock(orange, 0.17, { at: [x, 0.5, side * 1.36], grain: 0 }, 1);
    strut(hull, steel, [-2.6, -0.3, side * 0.95], [1.5, -0.3, side * 0.95], 0.12);
    hull.box(orange, [0.1, 2.7, 0.1], { at: [1.46, 1.1, side * 1.08], grain: 0 });
    glow.box(0xffdca8, [0.03, 1.5, 0.05], { at: [1.515, 1.2, side * 1.08], grain: 0 });
  }
  hull.box(orange, [0.1, 0.1, 2.26], { at: [1.46, 2.48, 0], grain: 0 });
  // A lifting eye, a hatch for the habitat builder and a stub of an aerial on the roof.
  hull.hoop(steel, 0.17, 0.035, 14, { at: [-0.6, 2.84, 0], turn: [0, Math.PI / 2, 0] });
  hull.panel(dark, [0.9, 0.08, 0.7], { at: [0.4, 2.64, 0] });
  hull.tube(steel, 0.02, 0.03, 0.9, 6, { at: [-1.9, 3.05, 0.4] });
  glow.rock(0xff9a4a, 0.045, { at: [-1.9, 3.52, 0.4] }, 1);
  return closed(room);
}

const garnet = 0x7a2036;
const spar = 0x9fc4d4;
/** The outside of a bell from its lip to its crown: height, and half its length and width there. */
const bellCurve = [
  [-0.24, 2.2, 1.78],
  [0.02, 2.14, 1.7],
  [0.32, 2.02, 1.53],
  [0.9, 1.98, 1.46],
  [1.6, 1.96, 1.42],
  [2.2, 1.9, 1.34],
  [2.62, 1.68, 1.14],
  [2.9, 1.22, 0.82],
  [3.02, 0.5, 0.4],
] as const;
/** Where its wheel turns, and always round a line that stands upright. */
export const bellHub = [middle, 3.36, 0] as const;

/** Cast in one piece round the same chamber, thick enough to be left at the bottom of everything. */
export function bell(): Parts {
  const room = chamber();
  const { hull } = room;
  const { glow } = room.inside;
  const sides = 40;
  const point = (row: number, turn: number, grow = 0): Triple => {
    const [y, long, wide] = bellCurve[row] ?? bellCurve[0];
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    const bend = (v: number) => Math.sign(v) * Math.abs(v) ** 0.62;
    return [middle + bend(c) * (long + grow), y, bend(s) * (wide + grow)];
  };
  const shades = [0x3a1420, 0x55182a, garnet, garnet, 0x86253c, garnet, 0x963049, 0xa84058, spar];
  for (let row = 0; row + 1 < bellCurve.length; row++)
    for (let i = 0; i < sides; i++) {
      const [p, q] = [(i / sides) * Math.PI * 2, ((i + 1) / sides) * Math.PI * 2];
      // The door goes straight through the side, and so does the window at the other end.
      const end = Math.max(Math.abs(Math.sin(p)), Math.abs(Math.sin(q))) < 0.42;
      if (end && row < 6) continue;
      const [low = garnet, high = garnet] = [shades[row], shades[row + 1]];
      hull.quad(point(row, p), point(row + 1, p), point(row + 1, q), point(row, q), [
        low,
        high,
        high,
        low,
      ]);
    }
  // Ribs of spar up the outside, from the lip to the crown, and two bands that hold them in.
  for (const turn of [0.55, 1.05, Math.PI / 2, 2.09, 2.59])
    for (const side of [-1, 1])
      for (let row = 0; row + 2 < bellCurve.length; row++)
        strut(
          hull,
          row < 2 ? steel : spar,
          point(row, turn * side, 0.03),
          point(row + 1, turn * side, 0.03),
          0.11,
        );
  for (const [row, tint] of [
    [1, dark],
    [5, 0xc8a24c],
  ] as const)
    for (let i = 0; i < sides; i++) {
      const [p, q] = [(i / sides) * Math.PI * 2, ((i + 1) / sides) * Math.PI * 2];
      if (row < 5 && Math.max(Math.abs(Math.sin(p)), Math.abs(Math.sin(q))) < 0.42) continue;
      strut(hull, tint, point(row, p, 0.05), point(row, q, 0.05), 0.13);
    }
  for (const side of [-1, 1]) {
    // Two lamps on each side, behind glass as thick as a hand.
    for (const x of [-1.35, 0.15]) {
      const at = [x, 1.5, side * 1.47] as const;
      hull.tube(0xc8a24c, 0.25, 0.3, 0.16, 18, { at, turn: [side * (Math.PI / 2), 0, 0] });
      glow.tube(0xffe0ac, 0.19, 0.19, 0.02, 18, {
        at: [x, 1.5, side * 1.555],
        turn: [side * (Math.PI / 2), 0, 0],
        grain: 0,
      });
    }
    // The frame of the door, and a strip of light down it to come home to.
    hull.box(0xc8a24c, [0.16, 2.74, 0.16], { at: [1.45, 1.12, side * 1.12], grain: 0 });
    glow.box(0xffdca8, [0.03, 1.7, 0.06], { at: [1.54, 1.2, side * 1.12], grain: 0 });
    // Four feet as wide as it is, because it weighs what a house does.
    for (const x of [-2.1, 0.9]) {
      strut(hull, dark, [x, 0.2, side * 1.45], [x, -0.42, side * 1.62], 0.22);
      hull.tube(steel, 0.2, 0.32, 0.12, 10, { at: [x, -0.42, side * 1.62] });
    }
  }
  hull.box(0xc8a24c, [0.16, 0.16, 2.4], { at: [1.45, 2.5, 0], grain: 0 });
  hull.tube(spar, 0.36, 0.56, 0.16, 18, { at: [middle, 3.02, 0], grain: 0 });
  // The spindle of the wheel, in a cage that keeps whatever drifts past out of it.
  hull.tube(steel, 0.07, 0.16, 0.5, 10, { at: [middle, 3.16, 0], grain: 0 });
  hull.hoop(steel, 1.02, 0.035, 28, { at: [middle, 3.36, 0], turn: [Math.PI / 2, 0, 0] });
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    strut(
      hull,
      steel,
      [middle + Math.cos(a) * 1.02, 3.36, Math.sin(a) * 1.02],
      [middle + Math.cos(a) * 0.98, 2.76, Math.sin(a) * 0.78],
      0.05,
    );
  }
  return closed(room);
}

/** Tall enough to be heard from the far side of the map, and guyed against the weather. */
export function mast(): Parts {
  const f = new Forge();
  const glow = new Forge(0);
  const top = 5.2;
  f.panel(0x36424d, [0.8, 0.16, 0.8], { at: [0, 0.08, 0] });
  f.panel(cream, [0.34, 0.6, 0.44], { at: [0.1, 0.46, 0], tip: pale, grain: 0 });
  f.box(orange, [0.35, 0.06, 0.45], { at: [0.1, 0.62, 0], grain: 0 });
  // Three legs that close as they climb, tied together by rungs.
  const leg = (i: number, t: number): Triple => {
    const turn = (i * Math.PI * 2) / 3;
    const reach = 0.26 - 0.2 * t;
    return [Math.cos(turn) * reach - 0.06, 0.1 + t * top, -Math.sin(turn) * reach];
  };
  for (let i = 0; i < 3; i++) {
    strut(f, steel, leg(i, 0), leg(i, 1), 0.045);
    for (let n = 0; n < 9; n++) {
      strut(f, seam, leg(i, n / 9), leg((i + 1) % 3, n / 9), 0.022);
      strut(f, seam, leg(i, n / 9), leg((i + 1) % 3, (n + 1) / 9), 0.018);
    }
    const turn = ((i + 0.5) * Math.PI * 2) / 3;
    strut(f, dark, [-0.06, 3.6, 0], [Math.cos(turn) * 0.62, 0.04, -Math.sin(turn) * 0.62], 0.014);
  }
  // A shallow dish that looks to the horizon, and a whip above the lamp.
  turned(
    f,
    pale,
    [
      [0, 0],
      [0.16, 0.02],
      [0.32, 0.085],
      [0.44, 0.17],
      [0.46, 0.17],
      [0.45, 0.15],
      [0.32, 0.055],
      [0.16, -0.012],
      [0, -0.03],
    ]
      .map(([out = 0, up = 0]) => [out, -up] as const)
      .reverse(),
    { at: [0.12, 4.35, 0], turn: [0, 0, Math.PI / 2] },
    36,
  );
  f.tube(orange, 0.02, 0.02, 0.36, 6, { at: [0.42, 4.35, 0], turn: [0, 0, Math.PI / 2] });
  f.part(new SphereGeometry(0.045, 14, 10), dark, { at: [0.6, 4.35, 0], grain: 0 });
  f.tube(steel, 0.008, 0.014, 0.8, 5, { at: [-0.06, top + 0.6, 0] });
  f.box(dark, [0.16, 0.05, 0.16], { at: [-0.06, top + 0.12, 0], grain: 0 });
  glow.part(new SphereGeometry(0.07, 16, 10), 0xffb45c, {
    at: [-0.06, top + 0.2, 0],
    grain: 0,
  });
  glow.box(0x8df1ff, [0.02, 0.14, 0.2], { at: [0.28, 0.46, 0], grain: 0 });
  return { hull: f.buildSmooth(0.2), glow: glow.build(0.001) };
}

/** A drop that has never been dark, in a cage of leaves that turn their faces to it. */
export function daylight(): Parts {
  const f = new Forge();
  const glow = new Forge(0);
  const gold = 0xc8a24c;
  const [low, high] = [0.72, 2.24];
  turned(
    f,
    0x36424d,
    [
      [0.62, 0],
      [0.62, 0.05],
      [0.6, 0.09],
      [0.52, 0.14],
      [0.47, 0.16],
    ],
    {},
    44,
  );
  turned(
    f,
    gold,
    [
      [0.48, 0.15],
      [0.475, 0.19],
      [0.45, 0.205],
      [0.2, 0.215],
    ],
    {},
    44,
  );
  turned(f, steel, [
    [0.21, 0.2],
    [0.17, 0.26],
    [0.12, 0.38],
    [0.095, 0.52],
    [0.09, 0.69],
  ]);
  f.panel(orange, [0.24, 0.2, 0.24], { at: [0.16, 0.3, 0], grain: 0 }, 0.03);
  // Five leaves, bowed like cupped hands. Their cells are on the inside.
  const leaves = 5;
  for (let i = 0; i < leaves; i++) {
    const turn = (i / leaves) * Math.PI * 2 + 0.3;
    const at = (t: number, across: number, out = 0): Triple => {
      const reach = 0.16 + Math.sin(t * Math.PI * 0.86 + 0.22) * 0.38 + out;
      const wide = across * (0.05 + Math.sin(t * Math.PI) * 0.2);
      return [
        Math.cos(turn) * reach - Math.sin(turn) * wide,
        low + (high - low) * t,
        -Math.sin(turn) * reach - Math.cos(turn) * wide,
      ];
    };
    const rows = 14;
    for (let row = 0; row < rows; row++) {
      const [a, b] = [row / rows, (row + 1) / rows];
      const cell = (row >> 1) % 2 ? 0x2f6690 : 0x25506f;
      f.quad(at(a, 1), at(a, -1), at(b, -1), at(b, 1), [cell]);
      f.quad(at(a, -1, 0.03), at(a, 1, 0.03), at(b, 1, 0.03), at(b, -1, 0.03), [cream]);
    }
    // Its rims and its spine, each bent out of one piece.
    const line = (side: number, out: number) =>
      Array.from({ length: 9 }, (_, n) => at(n / 8, side, out));
    for (const side of [-1, 1]) pipe(f, gold, line(side, 0.015), 0.018, 24, 6);
    pipe(f, steel, line(0, 0.045), 0.02, 24, 6);
  }
  f.hoop(gold, 0.2, 0.025, 36, { at: [0, high, 0], turn: [Math.PI / 2, 0, 0], grain: 0 });
  // A cup that holds them all by the foot.
  turned(f, gold, [
    [0.09, 0.62],
    [0.16, 0.64],
    [0.23, 0.69],
    [0.275, 0.76],
    [0.26, 0.76],
    [0.21, 0.7],
    [0.1, 0.665],
  ]);
  // The drop, on a stalk.
  strut(f, steel, [0, 0.68, 0], [0, 1.06, 0], 0.03);
  turned(
    glow,
    0xffc24a,
    [
      [0, 1.1],
      [0.07, 1.115],
      [0.135, 1.17],
      [0.168, 1.26],
      [0.165, 1.35],
      [0.13, 1.46],
      [0.08, 1.57],
      [0.035, 1.68],
      [0, 1.76],
    ],
    { tip: 0xfff3c8 },
  );
  glow.box(0x86f3c8, [0.02, 0.05, 0.12], { at: [0.285, 0.32, 0], grain: 0 });
  return { hull: f.buildSmooth(0.2), glow: glow.build(0.001) };
}
