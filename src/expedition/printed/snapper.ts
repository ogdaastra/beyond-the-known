/**
 * The camera, in metres: Y up, the lens to -Z and whoever looks through the wire at +Z. Its two grips
 * stand either side of the origin.
 */
import {
  black,
  brass,
  brushed,
  chrome,
  dark,
  glass,
  gloss,
  iron,
  ivory,
  light,
  metal,
  navy,
  orange,
  rubber,
  steel,
  type Finish,
} from './finishes';
import { HALF, TAU, type Pair, type Smith, type Triple } from './smith';

const { cos, sin } = Math;

/** The wire that is looked through: its middle, and half of its width and height. */
export const WIRE = { up: 0.106, wide: 0.0652, high: 0.0489, z: -0.012 } as const;
/** How far out the grips stand, and how high their middle is. */
export const GRIP = { out: 0.118, up: -0.004, back: 0.012, thick: 0.0168 } as const;
/** What moves on it, by where it turns. */
export const LEVER: Triple = [0.041, 0.0428, 0.004];
export const DIAL: Triple = [0.041, 0.0478, 0.004];
export const VIAL: Triple = [-0.004, 0.0468, 0.0155];
/** The flash, and the way out of its dish. */
export const DISH: Triple = [-0.139, 0.062, -0.03];

/** A long oval seen from above, `wide` and `deep` from its middle. */
const oval = (wide: number, deep: number): (readonly [number, number, number])[] => [
  [-wide, -deep, deep * 0.96],
  [wide, -deep, deep * 0.96],
  [wide, deep, deep * 0.96],
  [-wide, deep, deep * 0.96],
];
const layer = (s: Smith, what: Finish, size: Pair, y: number, high: number, soft: number) =>
  s.slab(what, oval(...size), high, [0, y, 0], [HALF, 0, 0], soft);
/** Turned about the line that the lens looks along. */
const barrel = (s: Smith, what: Finish, outline: readonly Pair[], at: Triple = [0, 0, 0]) =>
  s.lathe(what, outline, at, [-HALF, 0, 0], 40);

function body(s: Smith): void {
  // Rubber hide between two caps of cream, and a seam of colour under the upper one.
  layer(s, ivory, [0.066, 0.0275], -0.0305, 0.013, 0.004);
  layer(s, rubber(0x2b3a44), [0.0654, 0.0268], -0.002, 0.047, 0.0016);
  layer(s, orange, [0.0664, 0.0278], 0.0212, 0.0036, 0.0012);
  layer(s, ivory, [0.066, 0.0275], 0.031, 0.018, 0.0062);
  for (const [x, y] of [
    [-0.052, 0.031],
    [0.052, 0.031],
    [-0.052, -0.0305],
    [0.052, -0.0305],
  ] as const) {
    s.screw(chrome, 0.0024, [x, y, 0.0272]);
    s.screw(chrome, 0.0024, [x, y, -0.0272], [0, Math.PI, 0]);
  }
  // Ribs in the hide, where thumbs would slip, and the clip that shuts the back.
  for (const side of [-1, 1])
    for (let i = 0; i < 5; i++)
      s.box(
        black,
        [0.0022, 0.03, 0.0024],
        [side * (0.03 + i * 0.0058), -0.002, 0.0266],
        undefined,
        0.001,
      );
  s.box(brushed(0xb4bfc2), [0.03, 0.011, 0.0044], [0, -0.004, 0.0285], undefined, 0.0018);
  s.rod(chrome, 0.0026, 0.026, [0, 0.0035, 0.0292], [0, 0, HALF]);
}

function lens(s: Smith): void {
  s.group([0, -0.001, 0], [0, 0, 0], 1, () => {
    barrel(s, iron, [
      [0, 0.024],
      [0.03, 0.024],
      [0.031, 0.026],
      [0.031, 0.031],
      [0.0295, 0.033],
      [0, 0.033],
    ]);
    barrel(s, dark, [
      [0, 0.03],
      [0.0262, 0.03],
      [0.0268, 0.032],
      [0.0268, 0.05],
      [0.0262, 0.052],
      [0, 0.052],
    ]);
    // Knurls all round it, for fingers in gloves.
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * TAU;
      s.box(
        black,
        [0.0028, 0.0024, 0.013],
        [cos(a) * 0.0268, sin(a) * 0.0268, -0.041],
        [0, 0, a + HALF],
        0.001,
      );
    }
    barrel(s, orange, [
      [0.0215, 0.0505],
      [0.0274, 0.0505],
      [0.0278, 0.052],
      [0.0278, 0.0545],
      [0.027, 0.056],
      [0.0215, 0.056],
      [0.0215, 0.0505],
    ]);
    barrel(s, metal(0x20292f, 0.3), [
      [0, 0.049],
      [0.0212, 0.049],
      [0.0212, 0.0552],
      [0.0205, 0.0552],
      [0.013, 0.0502],
      [0, 0.0502],
    ]);
    s.ball(gloss(0x16324a), [0.0125, 0.0125, 0.0034], [0, 0, -0.0508]);
    s.ball(glass(0x9fd6e6, 0.03), [0.0214, 0.0214, 0.0105], [0, 0, -0.0545]);
    // A knob on either side: how far, and how much light.
    for (const side of [-1, 1]) {
      s.rod(
        navy,
        [0.0074, 0.0066],
        0.0095,
        [side * 0.0345, 0, -0.041],
        [0, 0, side * -HALF],
        0.0014,
        24,
      );
      s.rod(brass, 0.0032, 0.0022, [side * 0.0398, 0, -0.041], [0, 0, side * -HALF], 0.0006);
    }
  });
}

function tray(s: Smith): void {
  s.slab(
    brushed(0x8b979d),
    [
      [-0.139, -0.017, 0.012],
      [0.139, -0.017, 0.012],
      [0.139, 0.017, 0.012],
      [-0.139, 0.017, 0.012],
    ],
    0.0058,
    [0, -0.0535, 0.004],
    [HALF, 0, 0],
    0.0014,
  );
  s.rod(iron, 0.012, 0.014, [0, -0.0445, 0]);
  for (const side of [-1, 1]) {
    s.group([side * GRIP.out, GRIP.up, GRIP.back], [0, 0, 0], 1, () => {
      const t = GRIP.thick;
      const line: Pair[] = [[0, -0.0465]];
      // A hollow for each finger.
      for (let i = 0; i <= 32; i++)
        line.push([
          t + 0.0011 * cos((i / 32) * 4 * TAU) - (i % 32 ? 0 : 0.0022),
          -0.0465 + (i / 32) * 0.093,
        ]);
      s.lathe(dark, [...line, [0, 0.0465]], undefined, undefined, 36);
      s.rod(orange, t + 0.0022, 0.0052, [0, 0.0482, 0], undefined, 0.0014, 36);
      s.rod(ivory, [t + 0.0012, t - 0.0042], 0.009, [0, 0.055, 0], undefined, 0.0034, 36);
      s.rod(orange, t + 0.0022, 0.0044, [0, -0.0478, 0], undefined, 0.0014, 36);
    });
    s.screw(chrome, 0.0042, [side * GRIP.out, -0.0572, GRIP.back], [HALF, 0, 0]);
  }
  // The trigger lies under the first finger, with a cable to the body.
  s.rod(brass, 0.0044, 0.012, [GRIP.out - 0.002, 0.026, -0.0125], [HALF, 0, 0], 0.0014);
  s.hose(black, 0.0019, [
    [GRIP.out - 0.004, 0.055, -0.004],
    [0.098, 0.068, -0.012],
    [0.074, 0.058, -0.008],
    [0.058, 0.036, -0.004],
  ]);
}

function wire(s: Smith): void {
  const { up, wide, high, z } = WIRE;
  const r = 0.007;
  const ring: Triple[] = [];
  for (const [x, y, from] of [
    [1, 1, 0],
    [-1, 1, 1],
    [-1, -1, 2],
    [1, -1, 3],
  ] as const) {
    for (let i = 0; i <= 3; i++) {
      const a = (from + i / 3) * HALF;
      ring.push([x * (wide - r) + cos(a) * r, up + y * (high - r) + sin(a) * r, z]);
    }
    // Points along the straight stretch keep it straight.
    const [nx, ny] = from % 2 ? [x, 0] : [0, y];
    ring.push([nx * wide, up + ny * high, z]);
  }
  s.hose(steel, 0.00135, ring, undefined, undefined, true, 6);
  // A short mark in the middle of every side.
  for (const side of [-1, 1]) {
    s.rod(orange, 0.0011, 0.0075, [side * (wide - 0.0038), up, z], [0, 0, HALF], 0.0004);
    s.rod(orange, 0.0011, 0.0075, [0, up + side * (high - 0.0038), z], undefined, 0.0004);
    s.hose(steel, 0.0015, [
      [side * 0.036, 0.038, z],
      [side * 0.036, 0.048, z],
      [side * 0.036, up - high, z],
    ]);
    s.box(iron, [0.0085, 0.0045, 0.009], [side * 0.036, 0.0405, z], undefined, 0.0014);
  }
}

function flash(s: Smith): void {
  s.hose(brushed(0x8b979d), 0.0042, [
    [-0.13, -0.052, -0.004],
    [-0.147, -0.03, -0.022],
    [-0.147, 0.02, -0.03],
    [-0.139, 0.052, -0.026],
  ]);
  s.group(DISH, [0, 0, 0], 1, () => {
    const cup: Pair[] = Array.from({ length: 13 }, (_, i) => {
      const a = (i / 12) * 1.25;
      return [sin(a) * 0.034, 0.034 * (1 - cos(a))];
    });
    const rim = cup.at(-1) ?? [0.032, 0.02];
    // One closed shell for the mirror and one for the back of it, well apart.
    const back = [...cup].reverse();
    barrel(s, metal(0xe6ebec, 0.12), [...cup, ...back.map(([r, y]): Pair => [r, y - 0.0012])]);
    barrel(s, ivory, [
      ...cup.map(([r, y]): Pair => [r, y - 0.0022]),
      ...back.map(([r, y]): Pair => [r + 0.0006 * (y / rim[1]), y - 0.0042]),
    ]);
    barrel(s, orange, [
      [rim[0] - 0.0012, rim[1] - 0.001],
      [rim[0] + 0.0022, rim[1] - 0.001],
      [rim[0] + 0.0022, rim[1] + 0.0022],
      [rim[0] - 0.0012, rim[1] + 0.0022],
      [rim[0] - 0.0012, rim[1] - 0.001],
    ]);
    s.rod(dark, [0.0078, 0.0092], 0.016, [0, 0, 0.0075], [-HALF, 0, 0], 0.002, 24);
    s.ball(light(0xf6f1dc, 0.25), [0.0072, 0.0072, 0.0098], [0, 0, -0.0125]);
  });
}

/** Everything on it that does not move. */
export function snapper(s: Smith): void {
  s.unit = 0.02;
  body(s);
  lens(s);
  tray(s);
  wire(s);
  flash(s);
  // What the counter and the lever turn on, and the knob on the other side.
  s.rod(iron, 0.0148, 0.0032, [DIAL[0], 0.0412, DIAL[2]], undefined, 0.0008, 36);
  s.group([-0.045, 0.0425, 0.003], [0, 0, 0], 1, () => {
    s.rod(navy, [0.0102, 0.0094], 0.0082, [0, 0.0012, 0], undefined, 0.0014, 32);
    s.round(18, () => s.box(navy, [0.0018, 0.0058, 0.002], [0, 0.0006, 0.0099], undefined, 0.0006));
    s.rod(chrome, 0.0042, 0.0016, [0, 0.0058, 0], undefined, 0.0005);
  });
  // The cradle for the level.
  const [x, y, z] = VIAL;
  for (const side of [-1, 1])
    s.box(orange, [0.0042, 0.0105, 0.0118], [x + side * 0.0192, y - 0.0012, z], undefined, 0.0018);
  s.box(iron, [0.036, 0.0022, 0.0088], [x, y - 0.0062, z], undefined, 0.0008);
}

/** The arm that winds the film on, from where it turns. At rest it points to whoever holds it. */
export function snapperLever(s: Smith): void {
  s.unit = 0.02;
  s.slab(
    brushed(0xc3ccd0),
    [
      [-0.006, -0.006, 0.006],
      [0.008, -0.0056, 0.005],
      [0.0285, -0.0034, 0.003],
      [0.0325, 0.0004, 0.004],
      [0.0285, 0.0036, 0.003],
      [0.008, 0.0056, 0.005],
      [-0.006, 0.006, 0.006],
    ],
    0.0022,
    undefined,
    [HALF, 0, 0],
    0.0006,
  );
  s.rod(dark, [0.0036, 0.0042], 0.0075, [0.0275, 0.0036, 0], undefined, 0.0012, 20);
}

/** The glass of the level, with its two lines. */
export function snapperVial(s: Smith): void {
  s.unit = 0.02;
  s.rod(glass(0xc8f07a, 0.05), 0.0046, 0.036, undefined, [0, 0, HALF], 0.0014, 24);
  for (const side of [-1, 1]) s.ring(black, 0.00475, 0.00032, [side * 0.0062, 0, 0], [0, 0, HALF]);
}

/** The whole of it, for the bodger to print. */
export function wholeSnapper(s: Smith): void {
  snapper(s);
  s.group(LEVER, [0, -0.6, 0], 1, () => {
    snapperLever(s);
  });
  s.group(VIAL, [0, 0, 0], 1, () => {
    snapperVial(s);
  });
  s.rod(ivory, 0.0132, 0.0024, DIAL, undefined, 0.0006, 36);
}
