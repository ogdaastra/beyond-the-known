import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Matrix4,
  Quaternion,
  Vector3,
} from 'three';
import {
  audioCueId,
  entityId,
  SYSTEM_ORDER,
  type ColliderHandle,
  type GameServices,
  type GameSystem,
  type InteractionVerb,
  type EntityId,
  type Unsubscribe,
  type Vec3,
} from '../contracts';
import { feeds } from './charger';
import { chargerAt, ChargerDisplay, chargerShape, chargerShapes } from './charger-model';
import type { Bench, Expedition } from './expedition';
import { fabricatorShape, hatchAt } from './fabricator-shape';
import { Forge, type Lamp, type Paint, type Station } from './forge';
import type { Maker, OpenBench } from './bench-menu';
import type { Site } from './wall-projector';

/** Where the hull stands on the level landing. The bay opens to the west, towards the player. */
export const craftOrigin: Vec3 = [29, 8, 85.2];
/** Where its fabricator stands, which looks out of the open end. */
const fabricatorSite: Site = {
  frame: { position: new Vector3(...craftOrigin), turn: new Quaternion() },
  at: [0.505, 0.28, 0],
  angle: Math.PI,
  half: 0.75,
  // The machine stands 0.14 up in here, and its front is at 0.8 - hatchAt.face.
  hatch: { face: 0.505 - (0.8 - hatchAt.face), up: hatchAt.up + 0.14 - 0.28, aside: hatchAt.aside },
};
/** Its carriage waits here, over the plate. */
const headAt = [0.82, 1.84, 0.12] as const;
export const benchTarget = entityId('craft_fabricator');
export const lockerTarget = entityId('craft_locker');
export const chargerTarget = entityId('craft_charger');
/** Its battery charger hangs on the right, past the foot of the bunk. */
const chargerPlace: Vec3 = [-0.1, 0.2, -1.285];

/** Beside the ramp, relative to the craft. The recorder has been read here since the first save. */
const recorderAt: Vec3 = [-5, 0, -1.2];
const recorderTarget = entityId('basin_silent_craft');

const cream = 0xd8d0ba;
const pale = 0xe9e3d0;
const seam = 0x5c625f;
const belly = 0x36424d;
const dark = 0x1c2731;
const steel = 0x7d8a92;
const orange = 0xe8703a;
const blue = 0x3f6076;

const angles = Array.from({ length: 41 }, (_, i) => (i / 40) * Math.PI * 2);

// Bay lip to nose. Paired stations a few centimetres apart cut the panel lines.
const hull: readonly Station[] = [
  { x: -3.4, half: 1.98, low: 0.2, high: 3.12, square: 3.4 },
  { x: -3.28, half: 2.06, low: 0.12, high: 3.24, square: 3.4 },
  { x: -2.14, half: 2.13, low: 0.07, high: 3.36, square: 3.4 },
  { x: -2.12, half: 2.09, low: 0.11, high: 3.32, square: 3.4 },
  { x: -2.08, half: 2.09, low: 0.11, high: 3.32, square: 3.4 },
  { x: -2.06, half: 2.14, low: 0.06, high: 3.37, square: 3.4 },
  { x: -0.7, half: 2.17, low: 0.05, high: 3.42, square: 3.4 },
  { x: -0.68, half: 2.13, low: 0.09, high: 3.38, square: 3.4 },
  { x: -0.64, half: 2.13, low: 0.09, high: 3.38, square: 3.4 },
  { x: -0.62, half: 2.17, low: 0.05, high: 3.42, square: 3.4 },
  { x: 0.82, half: 2.13, low: 0.07, high: 3.37, square: 3.3 },
  { x: 0.84, half: 2.09, low: 0.11, high: 3.33, square: 3.3 },
  { x: 0.88, half: 2.09, low: 0.11, high: 3.33, square: 3.3 },
  { x: 0.9, half: 2.12, low: 0.08, high: 3.36, square: 3.3 },
  { x: 1.7, half: 1.96, low: 0.17, high: 3.12, square: 3.1 },
  { x: 2.3, half: 1.72, low: 0.31, high: 2.76, square: 2.9 },
  { x: 2.85, half: 1.37, low: 0.5, high: 2.32, square: 2.6 },
  { x: 3.25, half: 0.99, low: 0.72, high: 1.94, square: 2.4 },
  { x: 3.5, half: 0.6, low: 0.93, high: 1.66, square: 2.2 },
];
const room = { min: [-3.3, 0.28, -1.3], max: [1.2, 2.42, 1.3] } as const;
const liner: readonly Station[] = Array.from({ length: 22 }, (_, i) => ({
  x: -3.3 + (i * 4.5) / 21,
  half: 1.3,
  low: 0.28,
  high: 2.42,
  square: 12,
}));

const skin: Paint = (x, y, z) => {
  const groove = [-2.1, -0.66, 0.86].some((cut) => Math.abs(x - cut) < 0.03);
  if (groove) return seam;
  if (y < 0.62) return belly;
  if (y < 0.86) return seam;
  if (x > -2.06 && x < -0.7 && y > 1.3 && y < 1.72) return orange;
  if (x > 3.2) return dark;
  // Weather: the upper surfaces have bleached a little.
  return y > 2.7 && Math.abs(z) < 1.5 ? pale : cream;
};

function shell(): BufferGeometry {
  const f = new Forge();
  const [lip, second] = hull;
  const nose = hull[hull.length - 1];
  if (!lip || !second || !nose) throw new Error('Hull needs sections');
  f.loft(hull, angles, skin);
  // Thick, dark frame round the open bay, with an orange handling edge.
  f.collar(
    lip,
    { x: -3.4, half: 1.62, low: 0.24, high: 2.74, square: 6 },
    angles,
    () => orange,
    -1,
  );
  f.collar(
    { x: -3.4, half: 1.62, low: 0.24, high: 2.74, square: 6 },
    { x: -3.3, half: 1.3, low: 0.28, high: 2.42, square: 12 },
    angles,
    () => dark,
    -1,
  );
  f.collar(nose, { x: 3.62, half: 0.01, low: 1.29, high: 1.3 }, angles, () => steel, 1);

  // The door is a clamshell. Open, its upper half makes an awning over the ramp.
  const over = Array.from({ length: 25 }, (_, i) => Math.PI * (0.19 + (0.62 * i) / 24));
  const canopy = (inset: number): Station[] =>
    [
      { x: -3.36, half: 2.03, high: 3.26 },
      { x: -3.9, half: 2.0, high: 3.3 },
      { x: -4.45, half: 1.9, high: 3.27 },
      { x: -4.86, half: 1.74, high: 3.17 },
    ].map(({ x, half, high }) => ({
      x,
      half: half - inset,
      low: 0.2 + inset,
      high: high - inset,
      square: 3.4,
    }));
  const outer = canopy(0);
  const inner = canopy(0.07);
  f.loft([...outer].reverse(), over, (x) => (x < -4.72 ? orange : cream));
  f.loft([...inner].reverse(), over, () => 0x9aa39d, true);
  const [lipOut, lipIn] = [outer[3], inner[3]];
  if (lipOut && lipIn) f.collar(lipOut, lipIn, over, () => orange, -1);
  for (const side of [-1, 1]) {
    f.tube(steel, 0.028, 0.028, 1.3, 8, { at: [-4.0, 2.42, side * 1.66], turn: [0, 0, 1.12] });
    f.tube(dark, 0.048, 0.048, 0.62, 8, { at: [-3.7, 2.28, side * 1.66], turn: [0, 0, 1.12] });
  }

  recorder(f);

  // Inert drive pods, one along each flank, with their cold coils exposed.
  for (const side of [-1, 1]) {
    const z = side * 2.42;
    const along = { turn: [0, 0, Math.PI / 2] as const, grain: 0 };
    f.tube(belly, 0.4, 0.44, 2.3, 16, { ...along, at: [0.15, 1.62, z] });
    f.tube(cream, 0.33, 0.41, 0.4, 16, { ...along, at: [-1.18, 1.62, z] });
    f.tube(cream, 0.41, 0.3, 0.5, 16, { ...along, at: [1.52, 1.62, z] });
    f.tube(dark, 0.2, 0.24, 0.12, 12, { ...along, at: [-1.42, 1.62, z] });
    for (let i = 0; i < 6; i++)
      f.hoop(i % 2 ? 0x8a5a41 : 0x6b7a83, 0.43, 0.055, 18, {
        at: [-0.62 + i * 0.31, 1.62, z],
        turn: [0, Math.PI / 2, 0],
        grain: 0,
      });
    f.panel(seam, [1.5, 0.24, 0.5], { at: [0.15, 1.62, side * 2.08], grain: 0 });
    // Skids carry the weight. The pads have settled a little into the grit.
    f.panel(steel, [4.6, 0.12, 0.22], { at: [-0.3, 0.12, side * 1.72], grain: 0.04 });
    for (const x of [-2.1, 1.5]) {
      f.tube(steel, 0.07, 0.09, 0.9, 8, { at: [x, 0.42, side * 1.86], turn: [side * -0.42, 0, 0] });
      f.tube(dark, 0.3, 0.36, 0.1, 12, { at: [x, 0.05, side * 2.05], grain: 0.04 });
    }
    // Grab rails and a filler cap along the shoulder.
    f.tube(steel, 0.022, 0.022, 1.3, 6, { at: [-1.4, 2.98, side * 1.78], turn: [0, 0, 1.571] });
    f.tube(dark, 0.13, 0.13, 0.05, 12, { at: [0.2, 2.42, side * 2.16], turn: [1.571, 0, 0] });
  }

  // Roof: instrument fairing, mast, dish and a folded solar leaf.
  f.panel(belly, [1.5, 0.22, 0.9], { at: [-1.3, 3.44, 0.2], grain: 0 });
  f.panel(0x1f3c58, [1.32, 0.05, 0.74], { at: [-1.3, 3.58, 0.2], tip: 0x35688c, grain: 0.1 });
  for (let i = 0; i < 4; i++)
    f.box(steel, [0.014, 0.056, 0.74], { at: [-1.76 + i * 0.31, 3.583, 0.2] });
  f.tube(steel, 0.035, 0.05, 1.7, 8, { at: [0.35, 4.2, -0.7] });
  f.tube(steel, 0.015, 0.02, 1.1, 6, { at: [0.35, 5.4, -0.7] });
  f.part(dish(), cream, { at: [0.35, 4.72, -0.7], turn: [0.5, 0.4, -0.75], tip: pale, grain: 0 });
  f.rock(orange, 0.06, { at: [0.35, 5.98, -0.7] }, 1);
  f.tube(steel, 0.012, 0.02, 1.5, 5, { at: [1.35, 3.9, 0.62], turn: [0, 0, -0.25] });

  // Windscreen: a dark visor set into the brow, with two struts.
  const brow = hull.slice(13, 17).map((s) => ({
    ...s,
    half: s.half + 0.025,
    low: s.low - 0.02,
    high: s.high + 0.03,
  }));
  const visor = Array.from({ length: 13 }, (_, i) => Math.PI * (0.17 + (0.66 * i) / 12));
  f.loft(brow, visor, (x, y) => (y > 2.9 ? 0x2d5a6c : x > 2.4 ? 0x0a1c26 : 0x123040));
  for (const t of [0.36, 0.64]) {
    const strip = [t - 0.012, t + 0.012].map((a) => Math.PI * a);
    f.loft(
      brow.map((s) => ({ ...s, half: s.half + 0.02, high: s.high + 0.02 })),
      strip,
      () => steel,
    );
  }
  // Number bars and warning chevrons, the only livery.
  for (const side of [-1, 1])
    for (let i = 0; i < 4; i++)
      f.box(dark, [0.09, i === 2 ? 0.24 : 0.42, 0.02], {
        at: [0.05 + i * 0.17, 2.5, side * 2.11],
        turn: [side * -0.16, 0, 0],
      });

  // The ramp the player walks up.
  f.quad([-4.4, 0.01, 1.1], [-3.3, 0.285, 1.1], [-3.3, 0.285, -1.1], [-4.4, 0.01, -1.1], [belly]);
  for (let i = 0; i < 5; i++)
    f.box(i % 2 ? orange : steel, [0.05, 0.02, 1.9], {
      at: [-4.18 + i * 0.2, 0.072 + i * 0.05, 0],
      turn: [0, 0, 0.245],
    });
  for (const side of [-1, 1])
    f.quad(
      side > 0 ? [-4.4, 0, 1.1] : [-3.3, 0, -1.1],
      side > 0 ? [-3.3, 0, 1.1] : [-4.4, 0, -1.1],
      side > 0 ? [-3.3, 0.285, 1.1] : [-4.4, 0.01, -1.1],
      side > 0 ? [-4.4, 0.01, 1.1] : [-3.3, 0.285, -1.1],
      [dark],
    );
  // Field crates that came off first.
  f.panel(blue, [0.72, 0.5, 0.5], { at: [-2.55, 0.25, 2.98], turn: [0, 0.2, 0], tip: 0x5a8098 });
  f.panel(cream, [0.6, 0.4, 0.44], { at: [-2.5, 0.7, 2.96], turn: [0, -0.12, 0], tip: pale });
  f.box(orange, [0.74, 0.07, 0.52], { at: [-2.55, 0.33, 2.98], turn: [0, 0.2, 0] });
  f.panel(blue, [0.5, 0.42, 0.46], { at: [-1.7, 0.21, 3.0], turn: [0, -0.4, 0], tip: 0x5a8098 });
  return f.buildSmooth(0.5);
}

/** The flight recorder stands outside on its field tripod, opened for reading. */
function recorder(f: Forge): void {
  const [x, , z] = recorderAt;
  for (let i = 0; i < 3; i++) {
    const a = 0.5 + (i * Math.PI * 2) / 3;
    const [dx, dz] = [Math.sin(a), Math.cos(a)];
    f.tube(steel, 0.018, 0.014, 0.78, 6, {
      at: [x + dx * 0.17, 0.36, z + dz * 0.17],
      turn: [-dz * 0.36, 0, dx * 0.36],
    });
    f.tube(dark, 0.045, 0.055, 0.03, 8, { at: [x + dx * 0.31, 0.015, z + dz * 0.31] });
  }
  f.tube(dark, 0.09, 0.07, 0.08, 10, { at: [x, 0.74, z], grain: 0 });
  f.panel(orange, [0.44, 0.2, 0.32], { at: [x, 0.88, z], tip: 0xf59560, grain: 0 });
  f.box(dark, [0.45, 0.03, 0.33], { at: [x, 0.83, z], grain: 0 });
  // The lid is up, with the readout inside it.
  f.panel(orange, [0.44, 0.3, 0.035], { at: [x, 1.12, z - 0.17], turn: [-0.24, 0, 0], grain: 0 });
  f.panel(cream, [0.36, 0.02, 0.22], { at: [x, 0.985, z + 0.02], grain: 0 }, 0.005);
  for (let i = 0; i < 5; i++)
    f.box(i === 2 ? orange : steel, [0.035, 0.02, 0.035], {
      at: [x - 0.13 + i * 0.065, 1.0, z + 0.06],
      grain: 0,
    });
  // Its lead runs back to the bay.
  for (let i = 0; i < 9; i++) {
    const t = (i + 0.5) / 9;
    f.tube(dark, 0.014, 0.014, 0.26, 6, {
      at: [x + 0.16 + t * 1.5, 0.02, z - 0.05 - 0.22 * Math.sin(t * Math.PI)],
      turn: [Math.PI / 2, 0, Math.PI / 2 - 0.45 * Math.cos(t * Math.PI)],
      grain: 0,
    });
  }
}

function dish(): BufferGeometry {
  const f = new Forge();
  const rim = Array.from({ length: 17 }, (_, i) => (i / 16) * Math.PI * 2);
  const ring = (x: number, r: number): Station => ({
    x,
    half: r,
    low: -r,
    high: r,
    square: 2,
  });
  const bowl = [ring(0.02, 0.02), ring(0.05, 0.16), ring(0.11, 0.29), ring(0.2, 0.4)];
  f.loft(bowl, rim, () => 0xffffff);
  f.loft(bowl, rim, () => 0xffffff, true);
  return f.buildSmooth();
}

const lamps: readonly Lamp[] = [
  { at: [-2.1, 2.3, 0], colour: 0xffc98a, power: 1.15, reach: 0.95 },
  { at: [-0.4, 2.3, 0], colour: 0xffc07a, power: 1.25, reach: 0.95 },
  { at: [0.72, 1.6, 0], colour: 0x7fe9ff, power: 1.7, reach: 0.42 },
  { at: [0.1, 2.2, 0], colour: 0xffd9a8, power: 0.9, reach: 0.7 },
  { at: [-1.5, 1.62, -1.05], colour: 0xffb45c, power: 0.65, reach: 0.4 },
  // Daylight spills in from the open end.
  { at: [-4.6, 2.1, 0], colour: 0xcfe4f2, power: 1.5, reach: 1.1 },
];

function interior(): BufferGeometry {
  const f = new Forge();
  const trim: Paint = (x, y, z) => {
    if (y < 0.3) return Math.abs(z) > 1.12 ? dark : 0x6d787d;
    if (y > 2.4) return 0x9ba19c;
    if (y < 0.72) return 0x55646c;
    if (y > 1.02 && y < 1.1) return orange;
    return Math.round(x / 0.9) % 2 ? 0xb7b19e : 0xc2bca8;
  };
  f.loft(liner, angles, trim, true);
  const end = liner[liner.length - 1];
  if (end)
    for (let i = 0; i < 4; i++) {
      const at = (t: number): Station => ({
        x: 1.2,
        half: 1.3 * t,
        low: 1.35 - 1.07 * t,
        high: 1.35 + 1.07 * t,
        square: 12,
      });
      f.collar(at(1 - i / 4), at(Math.max(0.002, 0.75 - i / 4)), angles, () => 0x8b9896, -1);
    }
  // Floor grating and ribs.
  for (let i = 0; i < 14; i++)
    f.box(i % 7 === 0 ? 0x8d979b : 0x4d5a62, [0.05, 0.02, 1.7], { at: [-3.1 + i * 0.3, 0.29, 0] });
  for (const x of [-2.3, -0.85, 0.42])
    for (const side of [-1, 1]) {
      f.panel(0x8b938f, [0.12, 2.1, 0.09], { at: [x, 1.35, side * 1.26], grain: 0 });
      f.panel(0x8b938f, [0.12, 0.08, 0.5], { at: [x, 2.37, side * 1.02], grain: 0 });
    }
  // Ceiling trunking either side of the light strips.
  for (const side of [-1, 1]) {
    f.tube(0x7a868c, 0.045, 0.045, 4.2, 8, {
      at: [-1.1, 2.3, side * 0.74],
      turn: [0, 0, 1.571],
      grain: 0,
    });
    f.tube(orange, 0.022, 0.022, 4.2, 6, { at: [-1.1, 2.27, side * 0.87], turn: [0, 0, 1.571] });
  }

  // Lockers fill the left wall.
  for (let i = 0; i < 3; i++) {
    const x = -1.86 + i * 0.56;
    f.panel(0xa9a894, [0.54, 1.98, 0.42], { at: [x, 1.27, 1.08], tip: 0xc3c0aa, grain: 0 });
    f.panel(0xc6c2ac, [0.47, 1.12, 0.03], { at: [x, 1.6, 0.86], tip: 0xd9d4be, grain: 0 });
    f.panel(0xb8b49e, [0.47, 0.62, 0.03], { at: [x, 0.66, 0.86], grain: 0 });
    f.box(dark, [0.05, 0.22, 0.05], { at: [x + 0.16, 1.45, 0.835] });
    f.box(dark, [0.2, 0.04, 0.05], { at: [x, 0.84, 0.835] });
    f.box([orange, blue, 0x86a86a][i] ?? orange, [0.24, 0.07, 0.012], {
      at: [x - 0.06, 2.0, 0.84],
    });
    for (let j = 0; j < 4; j++)
      f.box(0x6b7168, [0.2, 0.012, 0.012], { at: [x, 1.12 + j * 0.03, 0.842] });
  }

  // A bunk on the right, made up, with a shelf of ordinary things above it.
  f.panel(0x6e7b80, [1.86, 0.3, 0.68], { at: [-1.5, 0.44, -0.95], grain: 0 });
  f.panel(0xcfc7b0, [1.8, 0.13, 0.62], { at: [-1.5, 0.65, -0.95], tip: 0xe2dbc5, grain: 0 }, 0.05);
  f.panel(0x35566b, [1.12, 0.09, 0.66], { at: [-1.76, 0.73, -0.94], tip: 0x4d7890 }, 0.04);
  f.panel(orange, [0.16, 0.1, 0.665], { at: [-1.24, 0.735, -0.94], tip: 0xf59560 }, 0.04);
  f.panel(0xeee7d3, [0.36, 0.13, 0.46], { at: [-0.82, 0.77, -0.98], turn: [0, 0.12, 0.1] }, 0.05);
  f.panel(0x8d8468, [1.5, 0.045, 0.24], { at: [-1.5, 1.72, -1.16], tip: 0xa89d7b, grain: 0.1 });
  f.box(0x8d8468, [1.5, 0.07, 0.02], { at: [-1.5, 1.77, -1.045] });
  const books = [0x7d4634, 0x34566b, 0xb98a3e, 0x4e6a4a, 0x59495f, 0xa8a18a];
  for (const [i, tint] of books.entries()) {
    const high = 0.21 + ((i * 2) % 3) * 0.03;
    const turn = [0, 0, i === 5 ? -0.22 : 0] as const;
    const x = -2.12 + i * 0.055;
    f.panel(tint, [0.045, high, 0.16], { at: [x, 1.755 + high / 2, -1.17], turn }, 0.01);
    // A paper label on each back, not all at one height, and two gilt lines on the thick ones.
    f.box(pale, [0.03, 0.045, 0.004], {
      at: [x, 1.755 + high * (i % 2 ? 0.7 : 0.62), -1.089],
      turn,
      grain: 0,
    });
    if (i % 3 === 0)
      for (const y of [0.18, 0.28])
        f.box(0xd2b06a, [0.044, 0.005, 0.004], {
          at: [x, 1.755 + high * y, -1.089],
          turn,
          grain: 0,
        });
  }
  f.tube(0xe2dcc8, 0.045, 0.04, 0.1, 10, { at: [-1.55, 1.795, -1.15] });
  f.hoop(0xe2dcc8, 0.03, 0.009, 8, { at: [-1.5, 1.795, -1.15] });
  // The one plant from home.
  f.tube(0xb0643e, 0.075, 0.055, 0.12, 8, { at: [-1.02, 1.8, -1.15] });
  for (let i = 0; i < 9; i++)
    f.leaf(0x3f6a35, 0x8fc05c, 0.17 + (i % 3) * 0.05, 0.07, 0.09, {
      at: [-1.02, 1.85, -1.15],
      turn: [0, i * 0.7, 0],
    });
  // Pinned chart and two photographs above the pillow.
  f.box(0xe6dcc0, [0.5, 0.34, 0.008], { at: [-2.02, 1.38, -1.292] });
  f.box(0x6fa0a6, [0.42, 0.2, 0.01], { at: [-2.02, 1.4, -1.29] });
  f.box(0xd2c08e, [0.2, 0.1, 0.011], { at: [-1.96, 1.37, -1.289] });
  f.box(0xefe8d6, [0.13, 0.16, 0.008], { at: [-0.95, 1.38, -1.29], turn: [0, 0, 0.08] });
  f.box(0x4f7b8a, [0.1, 0.1, 0.01], { at: [-0.95, 1.395, -1.288], turn: [0, 0, 0.08] });

  f.graft(fabricatorShape().body, inCraft);
  f.graft(chargerShape().body, onWall);
  return f.bakeRoom(lamps, 0x6e685e, room);
}

/** From the machine's own space to where it stands in here, looking out of the open end. */
const inCraft = ([x, y, z]: Vec3): Vec3 => [0.8 - x, y + 0.14, -z];

/** From the charger's own space to its wall, facing across the cabin. */
const onWall = ([x, y, z]: Vec3): Vec3 => [
  chargerPlace[0] - z,
  chargerPlace[1] + y,
  chargerPlace[2] + x,
];

/** Light strips, dials and the machine's own lamps. Unlit, and slightly over white. */
function lights(): BufferGeometry {
  const f = new Forge(0);
  for (const x of [-2.1, -0.4])
    f.box(0xffe2b4, [1.15, 0.03, 0.16], { at: [x, 2.395, 0], grain: 0 });
  f.box(0xffcf90, [1.1, 0.02, 0.03], { at: [-1.5, 1.69, -1.09], grain: 0 });
  // Under the awning, so the way in reads from across the landing.
  f.box(0xffdca8, [0.05, 0.03, 1.5], { at: [-3.5, 2.72, 0], grain: 0 });
  const [rx, , rz] = recorderAt;
  f.box(0x0d3a45, [0.36, 0.22, 0.006], {
    at: [rx, 1.125, rz - 0.148],
    turn: [-0.24, 0, 0],
    grain: 0,
  });
  for (let i = 0; i < 12; i++) {
    const wave = 0.035 + 0.06 * Math.abs(Math.sin(i * 1.9));
    f.box(0x8df1ff, [0.012, wave, 0.006], {
      at: [rx - 0.15 + i * 0.027, 1.125, rz - 0.143],
      turn: [-0.24, 0, 0],
      grain: 0,
    });
  }
  f.graft(fabricatorShape().glow, inCraft);
  f.graft(chargerShape().glow, onWall);
  return f.build(0.001);
}

function contactShadow(): BufferGeometry {
  // The sun stands low in the north-east, so the darkness gathers to the south-west.
  const geometry = new BufferGeometry();
  const points: number[] = [];
  const alpha: number[] = [];
  const steps = 40;
  const edge = (i: number, grow: number) => {
    const a = (i / steps) * Math.PI * 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const x = 3.35 * Math.sign(c) * Math.abs(c) ** 0.6;
    const z = 2.25 * Math.sign(s) * Math.abs(s) ** 0.6;
    const drift = Math.max(0, s) * 1.6 * grow;
    return [x * (1 + 0.22 * grow) - 0.5 * grow, 0.018, z * (1 + 0.3 * grow) + drift] as const;
  };
  const rings = [0, 0.35, 1];
  const strength = [0.62, 0.4, 0];
  for (let i = 0; i < steps; i++) {
    points.push(0, 0.018, 0, ...edge(i + 1, 0), ...edge(i, 0));
    alpha.push(0.62, 0.62, 0.62);
    for (let r = 0; r < 2; r++) {
      const [g = 0, h = 0] = [rings[r], rings[r + 1]];
      const [p = 0, q = 0] = [strength[r], strength[r + 1]];
      points.push(...edge(i, g), ...edge(i + 1, g), ...edge(i + 1, h));
      points.push(...edge(i, g), ...edge(i + 1, h), ...edge(i, h));
      alpha.push(p, p, q, p, q, q);
    }
  }
  geometry.setAttribute('position', new Float32BufferAttribute(points, 3));
  geometry.setAttribute(
    'color',
    new Float32BufferAttribute(
      alpha.flatMap((a) => [0.02, 0.03, 0.07, a]),
      4,
    ),
  );
  return geometry;
}

interface Registrar {
  register(
    id: EntityId,
    verb: InteractionVerb,
    site?: undefined,
    label?: () => { readonly text: string; readonly blocked?: boolean },
  ): Unsubscribe;
  relabel(): void;
}

/** The explorer's own craft: shelter, storage and the first place to make things. */
export class SurveyCraft implements GameSystem {
  readonly id = 'survey-craft';
  readonly order = SYSTEM_ORDER.world + 5;
  private readonly root = new Group();
  private readonly colliders: ColliderHandle[] = [];
  private readonly off: Unsubscribe[] = [];
  private services: GameServices | null = null;
  private readonly head = new Group();
  private readonly beam = new Mesh(
    new Forge(0).cone(0xffffff, 0.09, 0.62, 10, { at: [0, -0.31, 0], grain: 0 }).build(0.001),
    new MeshBasicMaterial({
      color: 0x9ff3ff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: DoubleSide,
    }),
  );
  private readonly tip = new MeshBasicMaterial({ color: 0xff8a4a });

  constructor(
    private readonly interactions: Registrar,
    private readonly kit: Expedition,
    private readonly open: OpenBench,
    private readonly working: () => number,
    private readonly still: () => boolean = () => false,
  ) {}

  private get bench(): Bench {
    return this.kit.craft;
  }

  init(services: GameServices): void {
    if (this.services) throw new Error('Survey craft already placed');
    this.services = services;
    const { render, physics, bus } = services;
    const { root } = this;
    root.name = 'survey-craft';
    root.position.set(...craftOrigin);
    const paint = new MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.52,
      metalness: 0.08,
    });
    const baked = new MeshBasicMaterial({ vertexColors: true });
    const bright = new MeshBasicMaterial({ vertexColors: true });
    bright.color.setScalar(1.25);
    const shade = new MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const parts = [
      new Mesh(shell(), paint),
      new Mesh(interior(), baked),
      new Mesh(lights(), bright),
      new Mesh(contactShadow(), shade),
    ];
    for (const [i, name] of ['hull', 'cabin', 'lights', 'shadow'].entries()) {
      const part = parts[i];
      if (part) part.name = `survey-craft-${name}`;
    }
    const carriage = new Mesh(
      new Forge(0)
        .panel(0x5b6b74, [0.34, 0.1, 0.2], { grain: 0 }, 0.02)
        .tube(0xc9c4ae, 0.06, 0.03, 0.12, 20, { at: [0, -0.1, 0], grain: 0 })
        .build(0.001),
      baked,
    );
    this.head.add(carriage, this.beam);
    this.head.position.set(...headAt);
    const beacon = new Mesh(new Forge(0).rock(0xffffff, 0.075, {}, 1).build(0.001), this.tip);
    beacon.position.set(0.35, 5.98, -0.7);
    root.add(...parts, this.head, beacon);
    const shapes = { battery: chargerShapes.battery(), segment: chargerShapes.segment() };
    this.display = new ChargerDisplay(shapes, baked, bright, [
      new Matrix4().makeRotationY(-Math.PI / 2).setPosition(...chargerPlace),
    ]);
    root.add(this.display.batteries, this.display.meters);
    render.add(root, 'world');
    this.off.push(() => {
      render.remove(root);
      this.display?.dispose();
      this.display = null;
      for (const shape of Object.values(shapes)) shape.dispose();
      for (const part of [...parts, carriage, beacon]) part.geometry.dispose();
      for (const material of [paint, baked, bright, shade]) material.dispose();
    });

    const box = (
      [x, y, z]: Vec3,
      halfExtents: Vec3,
      userData?: EntityId,
      group: 'static' = 'static',
    ) => {
      const [ox, oy, oz] = craftOrigin;
      this.colliders.push(
        physics.addCollider({
          group,
          position: [ox + x, oy + y, oz + z],
          shape: { kind: 'box', halfExtents },
          userData: userData ?? entityId('basin_silent_craft'),
        }),
      );
    };
    box([-1.05, 0.14, 0], [2.25, 0.14, 1.34]);
    for (const side of [-1, 1]) {
      box([-1.05, 1.66, side * 1.72], [2.33, 1.62, 0.42]);
      box([0.15, 1.62, side * 2.44], [1.7, 0.42, 0.42]);
      box([-0.3, 0.12, side * 1.9], [2.3, 0.12, 0.3]);
    }
    box([-1.05, 2.92, 0], [2.33, 0.5, 1.7]);
    box([2.05, 1.6, 0], [0.86, 1.6, 1.95]);
    box([3.1, 1.35, 0], [0.42, 0.75, 1.0]);
    box([0.86, 1.25, 0], [0.34, 0.97, 0.76], benchTarget);
    box([0.95, 1.35, 0], [0.26, 1.07, 1.3]);
    box([-1.3, 1.27, 1.08], [0.86, 0.99, 0.22], lockerTarget);
    box([-1.5, 0.5, -0.96], [0.94, 0.24, 0.36]);
    box([-2.3, 0.45, 2.98], [0.85, 0.45, 0.32]);
    box([recorderAt[0], 0.6, recorderAt[2]], [0.22, 0.6, 0.18], recorderTarget);
    box(
      [chargerPlace[0], chargerPlace[1] + chargerAt.up, chargerPlace[2] + chargerAt.deep / 2],
      [chargerAt.wide, chargerAt.high, chargerAt.deep / 2],
      chargerTarget,
    );
    this.colliders.push(physics.addCollider(ramp()));
    this.off.push(
      this.interactions.register(benchTarget, 'use', undefined, () => ({ text: 'Fabricator' })),
      this.interactions.register(lockerTarget, 'use', undefined, () => ({ text: 'Locker' })),
      this.interactions.register(chargerTarget, 'use', undefined, () =>
        this.kit.chargerLabel(this.kit.charger, this.bench.power),
      ),
      bus.on('interaction:performed', ({ target }) => {
        if (target === benchTarget) this.open(this.bench, 'make', fabricatorSite);
        if (target === lockerTarget) this.open(this.bench, 'pack');
        if (target === chargerTarget) this.tend(services);
      }),
    );
  }

  /** Put batteries into the charger, or take them out. */
  private tend({ bus }: GameServices): void {
    const { kit } = this;
    const done = kit.tend(kit.charger);
    const refused = typeof done === 'string';
    if (refused) bus.emit('ui:notification', { kind: 'system', text: done });
    else kit.charger = done.cells;
    const [x, y, z] = [0, 1, 2].map((i) => (craftOrigin[i] ?? 0) + (chargerPlace[i] ?? 0));
    bus.emit('audio:cue', {
      cue: audioCueId(refused ? 'denied' : done.gained > 0 ? 'cell_out' : 'cell_fit'),
      position: refused ? null : [x ?? 0, (y ?? 0) + chargerAt.up, z ?? 0],
    });
    this.interactions.relabel();
    if (!refused) bus.emit('save:requested', { reason: 'checkpoint' });
  }

  /** Its fabricator, if that is what has this name. */
  maker(target: EntityId): Maker | null {
    return target === benchTarget ? { bench: this.bench, site: fabricatorSite } : null;
  }

  private display: ChargerDisplay | null = null;
  private relabelIn = 0;
  private sweep = 0;
  private readonly amber = new Color(0xff8a4a);
  update(dt: number): void {
    const { services } = this;
    if (!services) return;
    const { kit } = this;
    this.display?.update(services.clock.elapsed, this.still(), () => ({
      cells: kit.charger,
      fed: feeds(this.bench.power),
    }));
    // How far a battery has got is part of what the button says.
    this.relabelIn -= dt;
    if (this.relabelIn <= 0) {
      this.relabelIn = 1;
      const { x, z } = services.render.camera.position;
      if (Math.hypot(x - craftOrigin[0], z - craftOrigin[2]) < 4) this.interactions.relabel();
    }
    const work = this.working();
    if (work > 0 && !this.still()) this.sweep += dt * 5.2;
    this.head.position.z = headAt[2] + (work > 0 ? 0.2 * Math.sin(this.sweep) : 0);
    this.head.position.x = headAt[0];
    this.beam.material.opacity = work > 0 ? 0.55 : 0;
    this.beam.visible = work > 0;
    // A slow masthead lamp. It says that someone still lives here.
    const pulse = this.still()
      ? 0.8
      : 0.35 + 0.95 * Math.max(0, Math.sin(services.clock.elapsed * 1.6)) ** 6;
    this.tip.color.copy(this.amber).multiplyScalar(pulse);
  }

  dispose(): void {
    const { services } = this;
    if (!services) return;
    for (const collider of this.colliders.splice(0)) services.physics.removeCollider(collider);
    for (const off of this.off.splice(0)) off();
    this.beam.geometry.dispose();
    this.beam.material.dispose();
    this.tip.dispose();
    this.root.clear();
    this.services = null;
  }
}

/** A real slope, so a player walks into the bay without a hop. */
function ramp() {
  const [x, y, z] = craftOrigin;
  const near = x - 4.4;
  const far = x - 3.28;
  const top = y + 0.28;
  const base = y - 0.3;
  const vertices = [
    [near, y, z - 1.1],
    [near, y, z + 1.1],
    [far, top, z - 1.1],
    [far, top, z + 1.1],
    [near, base, z - 1.1],
    [near, base, z + 1.1],
    [far, base, z - 1.1],
    [far, base, z + 1.1],
  ].flat();
  const faces = [
    [0, 1, 3, 2],
    [1, 5, 7, 3],
    [4, 0, 2, 6],
    [2, 3, 7, 6],
    [5, 4, 6, 7],
    [4, 5, 1, 0],
  ];
  return {
    group: 'static' as const,
    position: [0, 0, 0] as const,
    shape: {
      kind: 'trimesh' as const,
      vertices: new Float32Array(vertices),
      indices: new Uint32Array(faces.flatMap(([a = 0, b = 0, c = 0, d = 0]) => [a, b, c, a, c, d])),
    },
  };
}

/** Where to stand instead, when an older save holds a place that is now inside a wall. */
/** Standing room between the benches, just inside the ramp. */
export const cabinFeet: Vec3 = [craftOrigin[0] - 1.5, craftOrigin[1] + 0.3, craftOrigin[2]];

/** Under the craft's own roof, where the heating reaches. */
export function inCabin([x, y, z]: Vec3): boolean {
  const [ox, oy, oz] = craftOrigin;
  const dx = x - ox;
  return dx > -3.5 && dx < 0.7 && Math.abs(z - oz) < 1.4 && y > oy && y < oy + 3;
}

export function clearHull([x, y, z]: Vec3): [number, number, number] | null {
  const [ox, oy, oz] = craftOrigin;
  const dx = x - ox;
  const dz = Math.abs(z - oz);
  if (y > oy + 3.6 || y < oy - 1 || dx < -3.75 || dx > 3.9 || dz > 3.2) return null;
  const aisle = dx < 0.45 && dz < 0.6 && y > oy + 0.2;
  return aisle ? null : [ox - 5.6, oy, oz];
}
