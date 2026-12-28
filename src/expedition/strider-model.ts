import { BufferGeometry, Euler, Float32BufferAttribute, Quaternion, Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Forge, sectionPoint, type Lamp, type Station } from './forge';
import { grip } from './manta-model';
import { AXLES, RADIUS, TRACK } from './strider';

type Triple = readonly [number, number, number];

/**
 * The Strider, authored with its nose along +X and the axles at 0, and turned to face -Z at the
 * end. Its cabin is a real room inside the hull: what is outside the window is really there.
 */
export interface StriderParts {
  readonly hull: BufferGeometry;
  readonly glass: BufferGeometry;
  /** Lamps, at the front and behind. */
  readonly lamps: BufferGeometry;
  /** What lights up behind when it slows down. */
  readonly brakes: BufferGeometry;
  /** The room, with its own light baked in. */
  readonly cabin: BufferGeometry;
  readonly glow: BufferGeometry;
  /** Hinged at its own origin, on the left as seen from behind. */
  readonly door: BufferGeometry;
  readonly doorInside: BufferGeometry;
  /** One wheel, turning about its own X axis, as built and with deep treads. */
  readonly wheel: BufferGeometry;
  readonly treads: BufferGeometry;
  /** From its pivot on the frame, at the origin, back to a wheel. */
  readonly arm: BufferGeometry;
  /** Either of the two columns that it is steered with, standing on its pivot. */
  readonly column: BufferGeometry;
  readonly lever: BufferGeometry;
  /** What moves under a hand: the drawer that is opened, and the light switch by the door. */
  readonly drawer: BufferGeometry;
  readonly rocker: BufferGeometry;
  /** Hangs from its own origin, and swings. */
  readonly lantern: BufferGeometry;
  readonly lanternGlow: BufferGeometry;
  /** Corners run left to right and bottom to top, for a drawn screen. */
  readonly screen: BufferGeometry;
  /** What modules add to the outside. */
  readonly rack: BufferGeometry;
  readonly snorkel: BufferGeometry;
  readonly bar: BufferGeometry;
  readonly barGlow: BufferGeometry;
  readonly film: BufferGeometry;
  /** Everything on the outside in one piece, for the habitat builder to show and to put together. */
  readonly whole: BufferGeometry;
}

const ivory = 0xe7dec3;
const pale = 0xf3ecd8;
const accent = 0xf47736;
const slate = 0x39505c;
const deep = 0x26363f;
const seal = 0x17222d;
const steel = 0x8b9aa2;
const cloth = 0x345368;
const cream = 0xd8d0ba;
const timber = 0x8d8468;

/** Metres above the axles that somebody inside stands on, and the lining over their head. */
export const FLOOR = 0.42;
export const CEILING = 2.64;
/** Half the width of the aisle, up to the lockers and the bunk. */
export const AISLE = 0.97;

/** Turns a place on the plan (+X forward, +Z right) into the rover's own frame (-Z forward). */
export const place = ([x, y, z]: Triple): Triple => [z, y, -x];

/** The driver's eyes, and the places that hands reach for. */
export const EYE = place([1.02, 1.8, 0]);
export const COLUMN: Triple = [1.47, 1.26, 0.33];
/** The drawer that opens when somebody looks into the hold, on the plan. */
export const DRAWER: Triple = [-1.16 + 0.46, 1.32, -0.985];
/** The switch of the lamps in the cabin, and the two pods beside the hood of the screen, on the plan. */
export const ROCKER: Triple = [-2.36, 1.62, -0.6];
export const PODS: Triple = [1.6, 1.39, 0.46];
export const LEVER = place([0.42, 1.06, 0.98]);
export const BUNK = place([-0.86, 1.08, 1.02]);
export const LOCKER = place([-0.56, 1.2, -0.98]);
export const CRADLE = place([-1.86, 1.2, -1.02]);
export const SWITCH = place([-2.3, 1.62, -0.66]);
export const DOOR = place([-2.42, 1.3, 0]);
export const SEAT = place([0.86, 1.12, 0]);
export const LANTERN = place([-0.35, CEILING, 0.52]);
/** Where feet go: inside the door, beside the seat, and down on the ground behind. */
export const THRESHOLD = place([-1.75, FLOOR, 0]);
/** The eyes of somebody who has their head out of the door. */
export const DOORWAY = place([-2.7, FLOOR + 1.25, 0]);
export const BESIDE = place([0.3, FLOOR, 0]);
export const OUTSIDE = place([-3.35, -RADIUS, 0]);
export const HINGE = place([-2.45, 0, -0.46]);
export const HEADLAMPS: readonly Triple[] = [place([2.55, 0.86, -0.78]), place([2.55, 0.86, 0.78])];
/** The foot of the radio mast on the roof, and how tall it stands. */
export const MAST = place([-2.05, 2.86, 0.8]);
export const MAST_TALL = 1.44;
/** Along the arm from its pivot to the wheel. */
export const ARM = 0.62;

/** Everything in the cabin that stops a person, as boxes in the rover's own frame. */
export const solids: readonly { readonly at: Triple; readonly half: Triple }[] = (
  [
    // Floor, ceiling, sides, the rear wall and the dashboard.
    [-2.6, 2.6, FLOOR - 0.4, FLOOR, -1.6, 1.6],
    [-2.6, 2.6, CEILING, CEILING + 0.4, -1.6, 1.6],
    [-2.6, 2.6, FLOOR, CEILING, -1.6, -AISLE],
    [-2.6, 2.6, FLOOR, CEILING, AISLE, 1.6],
    [-2.9, -2.4, FLOOR, CEILING, -1.6, 1.6],
    [1.52, 2.6, FLOOR, CEILING, -1.6, 1.6],
    // The seat.
    [0.62, 1.12, FLOOR, 1.6, -0.27, 0.27],
  ] as const
).map(([x0, x1, y0, y1, z0, z1]) => ({
  at: place([(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2]),
  half: [(z1 - z0) / 2, (y1 - y0) / 2, (x1 - x0) / 2],
}));

// ------------------------------------------------------------------------------------ Shell

const SQUARE = 4.5;
/** The middle stretch, that every other section narrows from. */
const [LOW, HIGH, HALF] = [0.86, 2.76, 1.4];
const [MIDDLE, TALL] = [(LOW + HIGH) / 2, (HIGH - LOW) / 2];
const across = (y: number) => {
  const s = (y - MIDDLE) / TALL;
  return Math.asin(Math.sign(s) * Math.min(1, Math.abs(s)) ** (SQUARE / 2));
};
const along = (z: number) => Math.acos((z / HALF) ** (SQUARE / 2));
/** Round a section from the middle of the floor, up the right side, over and down the left. */
const right = [
  ...[0, 0.5, 1.0, 1.22].map((z) => -along(z)),
  ...[1.0, 1.1, 1.24, 1.34, 1.56, 1.8, 2.05, 2.28, 2.4, 2.52, 2.61].map(across),
  ...[1.12, 0.94, 0.7, 0.36, 0.13, 0].map(along),
];
const round = [
  ...right,
  ...right
    .slice(0, -1)
    .map((angle) => Math.PI - angle)
    .reverse(),
];

const section = (x: number, half: number, low: number, high: number, square = SQUARE): Station => ({
  x,
  half,
  low,
  high,
  square,
});
const cab: readonly Station[] = [
  section(2.62, 0.56, 0.74, 0.92, 2.4),
  section(2.58, 0.86, 0.68, 1.02, 2.8),
  section(2.46, 1.1, 0.68, 1.16, 3.4),
  section(2.32, 1.24, 0.74, 1.38, 3.8),
  section(2.12, 1.33, 0.82, 1.78, 4.2),
  section(1.9, 1.37, LOW, 2.14),
  section(1.66, 1.39, LOW, 2.42),
  section(1.4, HALF, LOW, 2.61),
  section(1.2, HALF, LOW, 2.7),
  section(1.0, HALF, LOW, 2.74),
  section(0.6, HALF, LOW, HIGH),
  section(0.2, HALF, LOW, HIGH),
  section(-0.2, HALF, LOW, HIGH),
  section(-0.36, HALF, LOW, HIGH),
  section(-0.8, HALF, LOW, HIGH),
  section(-1.24, HALF, LOW, HIGH),
  section(-1.4, HALF, LOW, HIGH),
  section(-1.9, HALF, LOW, HIGH),
  section(-2.2, 1.38, LOW, 2.73),
  section(-2.38, 1.33, 0.88, 2.66, 4.2),
  section(-2.48, 1.24, 0.92, 2.55, 4),
];
/** Its lining: the same sections, a wall's thickness further in. */
const WALL = 0.09;
const lining: readonly Station[] = cab.map((station) => ({
  ...station,
  x: station.x - (station.x > 2 ? 0.07 : 0),
  half: station.half - WALL,
  low: station.low + 0.06,
  high: station.high - WALL * 1.2,
}));

/** Which cells are glass. The windscreen runs from the shelf of the nose up over the driver. */
function open(row: number, angle: number): boolean {
  const front = cab[row];
  const back = cab[row + 1];
  if (!front || !back) return false;
  const x = (front.x + back.x) / 2;
  if (x > 1.42 && x < 2.4) return angle > across(1.8) && angle < Math.PI - across(1.8);
  const side = Math.abs(Math.cos(angle)) > 0.6;
  const y = MIDDLE + TALL * Math.sign(Math.sin(angle)) * Math.abs(Math.sin(angle)) ** (2 / SQUARE);
  if (!side || y < 1.34 || y > 2.28) return false;
  return (x > 0.6 && x < 1.2) || (x > 0.2 && x < 0.6) || (x > -1.24 && x < -0.36 && y > 1.56);
}

/** Stripes follow the lines of the hull down onto its nose, so they go by the middle section. */
function paint(x: number, _y: number, z: number, angle: number): number {
  const s = Math.sin(angle);
  const y = MIDDLE + TALL * Math.sign(s) * Math.abs(s) ** (2 / SQUARE);
  if (y < 1.0) return slate;
  if (x > 2.56) return seal;
  if (y < 1.1) return seal;
  if (y < 1.24) return accent;
  if (s > 0.9 && Math.abs(z) > 0.3 && Math.abs(z) < 0.72 && x < 1.1 && x > -2.1) return pale;
  if (x < -2.3) return seal;
  return y > 2.4 ? pale : ivory;
}

/** Skins sections listed from the nose back, with one flat tint to a cell so stripes stay crisp. */
function shell(
  f: Forge,
  stations: readonly Station[],
  angles: readonly number[],
  tint: (x: number, y: number, z: number, angle: number, row: number) => number | null,
  inward = false,
): void {
  for (let row = 0; row + 1 < stations.length; row++)
    for (let column = 0; column + 1 < angles.length; column++) {
      const [fore, aft] = [stations[row], stations[row + 1]];
      const [from = 0, to = 0] = [angles[column], angles[column + 1]];
      if (!fore || !aft) continue;
      const [a, b, c, d] = [
        sectionPoint(aft, from),
        sectionPoint(aft, to),
        sectionPoint(fore, to),
        sectionPoint(fore, from),
      ];
      const mid = [0, 1, 2].map((i) => ((a[i] ?? 0) + (b[i] ?? 0) + (c[i] ?? 0) + (d[i] ?? 0)) / 4);
      const colour = tint(mid[0] ?? 0, mid[1] ?? 0, mid[2] ?? 0, (from + to) / 2, row);
      if (colour === null) continue;
      if (inward) f.quad(a, b, c, d, [colour]);
      else f.quad(a, d, c, b, [colour]);
    }
}

const mix = (a: Triple, b: Triple, t: number): Triple => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

/** The thickness of the wall, all round every opening in it. */
function reveals(f: Forge, tint: number, from = 0, to = 1): void {
  const glass = (row: number, column: number) => {
    const [a = 0, b = 0] = [round[column], round[column + 1]];
    return row >= 0 && row + 1 < cab.length && open(row, (a + b) / 2);
  };
  const point = (row: number, column: number, depth: number): Triple => {
    const [outer, inner] = [cab[row], lining[row]];
    const angle = round[column] ?? 0;
    if (!outer || !inner) return [0, 0, 0];
    return mix(sectionPoint(outer, angle), sectionPoint(inner, angle), depth);
  };
  const wall = (a: readonly [number, number], b: readonly [number, number], flip: boolean) => {
    const [p, q] = [point(...a, from), point(...b, from)];
    const [r, s] = [point(...b, to), point(...a, to)];
    if (flip) f.quad(s, r, q, p, [tint]);
    else f.quad(p, q, r, s, [tint]);
  };
  for (let row = 0; row + 1 < cab.length; row++)
    for (let column = 0; column + 1 < round.length; column++) {
      if (!glass(row, column)) continue;
      if (!glass(row - 1, column)) wall([row, column], [row, column + 1], false);
      if (!glass(row + 1, column)) wall([row + 1, column], [row + 1, column + 1], true);
      if (!glass(row, column - 1)) wall([row, column], [row + 1, column], true);
      if (!glass(row, column + 1)) wall([row, column + 1], [row + 1, column + 1], false);
    }
}

/** A square bar from one point to another. */
function bar(f: Forge, tint: number, a: Triple, b: Triple, width: number, deepness = width): void {
  const [dx, dy, dz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const flat = Math.hypot(dx, dz);
  const turn = new Euler().setFromQuaternion(
    new Quaternion().setFromEuler(new Euler(0, -Math.atan2(dz, dx), Math.atan2(dy, flat), 'YZX')),
  );
  f.box(tint, [Math.hypot(flat, dy) + width * 0.3, deepness, width], {
    at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2],
    turn: [turn.x, turn.y, turn.z],
    grain: 0,
  });
}

/** Door opening in the rear wall. */
const doorway: Station = { x: -2.5, half: 0.46, low: FLOOR, high: 2.34, square: 9 };

function hull(): Forge {
  const f = new Forge(0);
  shell(f, cab, round, (x, y, z, angle, row) => (open(row, angle) ? null : paint(x, y, z, angle)));
  const nose = cab[0];
  if (nose) f.collar(nose, { ...nose, half: 0.01, low: 0.82, high: 0.84 }, round, () => seal, -1);
  reveals(f, seal, 0, 0.55);
  // The rear wall, round the door. Under the door it is the frame that closes it.
  const stern = cab.at(-1);
  const upper = round.filter((angle) => Math.sin(angle) > -0.75);
  if (stern) f.collar(stern, doorway, upper, (_x, y) => (y > 2.45 ? seal : slate), -1);

  // The frame below: a flat tub between the wheels, turned up at both ends.
  const tub: Station[] = [
    { x: 2.5, half: 0.7, low: 0.42, high: 0.72, square: 5 },
    { x: 2.36, half: 0.9, low: 0.16, high: 0.84, square: 5 },
    { x: 2.0, half: 1.0, low: -0.06, high: 0.9, square: 6 },
    { x: 1.4, half: 1.0, low: -0.14, high: 0.9, square: 6 },
    { x: -1.6, half: 1.0, low: -0.14, high: 0.9, square: 6 },
    { x: -2.16, half: 1.0, low: -0.02, high: 0.9, square: 6 },
  ];
  shell(f, tub, round, (x, y, z) => {
    // The room above is open down to its floor.
    if (y > 0.7 && x < 2.1 && Math.abs(z) < 0.99) return null;
    return y < 0.02 ? seal : y > 0.4 ? slate : deep;
  });
  const [bow] = tub;
  if (bow) f.collar(bow, { ...bow, half: 0.01, low: 0.56, high: 0.58 }, round, () => seal, -1);
  for (const side of [-1, 1]) {
    f.panel(slate, [0.12, 0.92, 0.52], { at: [-2.48, 0.47, side * 0.74], grain: 0 }, 0.05);
    // Tail lamps in their own housings, and a grab rail beside the door.
    f.panel(seal, [0.1, 0.5, 0.16], { at: [-2.48, 1.28, side * 1.05], grain: 0 }, 0.03);
    f.tube(steel, 0.018, 0.018, 0.9, 8, { at: [-2.58, 1.35, side * 0.6], grain: 0 });
    for (const y of [0.92, 1.78])
      f.box(steel, [0.12, 0.03, 0.03], { at: [-2.53, y, side * 0.6], grain: 0 });
  }
  f.panel(slate, [0.34, 0.42, 1.1], { at: [-2.28, 0.2, 0], grain: 0 }, 0.05);
  // Two steps up to the door.
  for (const [y, x] of [
    [0.12, -2.62],
    [-0.2, -2.72],
  ] as const) {
    f.panel(steel, [0.24, 0.04, 0.72], { at: [x, y, 0], grain: 0 }, 0.015);
    f.box(accent, [0.03, 0.045, 0.72], { at: [x - 0.115, y, 0], grain: 0 });
    for (const side of [-1, 1])
      bar(f, seal, [-2.4, y + 0.26, side * 0.34], [x, y, side * 0.34], 0.04);
  }
  // A rim round the doorway.
  const rim = Array.from({ length: 33 }, (_, i) => sectionPoint(doorway, (i / 32) * Math.PI * 2));
  for (let i = 0; i + 1 < rim.length; i++) {
    const [a, b] = [rim[i], rim[i + 1]];
    if (a && b) bar(f, seal, [a[0] - 0.02, a[1], a[2]], [b[0] - 0.02, b[1], b[2]], 0.05, 0.05);
  }

  // Pillars and a brow frame the windscreen, two struts between them.
  const edge = (across_: number) =>
    cab.slice(3, 8).map((station) => {
      const lower = across(1.8);
      return sectionPoint(station, lower + (Math.PI - 2 * lower) * across_);
    });
  for (const t of [0, 0.3, 0.7, 1]) {
    const line = edge(t);
    for (let i = 0; i + 1 < line.length; i++) {
      const [a, b] = [line[i], line[i + 1]];
      if (a && b) bar(f, seal, a, b, t % 1 ? 0.03 : 0.07, 0.05);
    }
  }
  const brow = cab[7];
  const sill = cab[3];
  for (const [station, wide] of [
    [brow, 0.09],
    [sill, 0.07],
  ] as const) {
    if (!station) continue;
    const arch = round.filter((angle) => angle >= across(1.8) && angle <= Math.PI - across(1.8));
    for (let i = 0; i + 1 < arch.length; i++)
      bar(
        f,
        seal,
        sectionPoint(station, arch[i] ?? 0),
        sectionPoint(station, arch[i + 1] ?? 0),
        wide,
        0.05,
      );
  }

  for (const side of [-1, 1]) {
    // Head lamps, eyebrows over the wheels, and rails along the roof.
    f.tube(seal, 0.17, 0.14, 0.24, 20, {
      at: [2.44, 0.86, side * 0.78],
      turn: [0, 0, -1.571],
      grain: 0,
    });
    f.hoop(steel, 0.165, 0.018, 22, {
      at: [2.56, 0.86, side * 0.78],
      turn: [0, 1.571, 0],
      grain: 0,
    });
    for (const x of AXLES) {
      const [cx, steps] = [-x, 10];
      for (let i = 0; i < steps; i++) {
        const angle = (t: number) => 0.66 + ((Math.PI - 1.32) * t) / steps;
        const at = (t: number): Triple => [
          cx + 0.86 * Math.cos(angle(t)),
          Math.min(0.84, 0.86 * Math.sin(angle(t)) + 0.06),
          side * 1.31,
        ];
        bar(f, seal, at(i), at(i + 1), 0.52, 0.05);
      }
    }
    f.tube(steel, 0.022, 0.022, 3.1, 8, {
      at: [-0.55, 2.86, side * 0.98],
      turn: [0, 0, 1.571],
      grain: 0,
    });
    for (const x of [-2.0, -1.0, 0, 0.9])
      f.box(seal, [0.05, 0.16, 0.05], { at: [x, 2.78, side * 0.98], grain: 0 });
    // Lockers and a filler cap low on the frame, between the wheels.
    f.panel(ivory, [0.52, 0.34, 0.1], { at: [0.92, 0.3, side * 1.0], grain: 0 }, 0.03);
    f.panel(ivory, [0.52, 0.34, 0.1], { at: [-0.92, 0.3, side * 1.0], grain: 0 }, 0.03);
    f.box(seal, [0.16, 0.03, 0.03], { at: [0.92, 0.36, side * 1.06], grain: 0 });
    f.box(seal, [0.16, 0.03, 0.03], { at: [-0.92, 0.36, side * 1.06], grain: 0 });
  }
  // A bumper with a winch in it.
  f.tube(steel, 0.05, 0.05, 1.5, 10, { at: [2.62, 0.5, 0], turn: [1.571, 0, 0], grain: 0 });
  for (const side of [-1, 1]) bar(f, seal, [2.62, 0.5, side * 0.6], [2.32, 0.5, side * 0.6], 0.07);
  f.tube(accent, 0.09, 0.09, 0.34, 14, { at: [2.58, 0.66, 0], turn: [1.571, 0, 0], grain: 0.04 });
  for (const side of [-1, 1])
    f.panel(seal, [0.16, 0.22, 0.05], { at: [2.56, 0.64, side * 0.2], grain: 0 }, 0.015);
  // The hatch over the cradle, beside the door.
  f.hoop(accent, 0.2, 0.022, 20, { at: [-2.5, 1.42, -0.86], turn: [0, 1.571, 0], grain: 0 });
  f.tube(deep, 0.19, 0.19, 0.03, 20, { at: [-2.49, 1.42, -0.86], turn: [0, 0, 1.571], grain: 0 });
  // Radio mast, with a small pennant so that it can be found again over a rise.
  f.tube(seal, 0.05, 0.06, 0.12, 10, { at: [-2.05, 2.8, 0.8], grain: 0 });
  f.tube(steel, 0.006, 0.014, 1.5, 6, { at: [-2.05, 3.55, 0.8], grain: 0 });
  f.quad(
    [-2.05, 4.27, 0.8],
    [-2.05, 4.03, 0.8],
    [-2.42, 4.13, 0.83],
    [-2.42, 4.17, 0.83],
    [accent],
  );
  f.quad(
    [-2.42, 4.17, 0.83],
    [-2.42, 4.13, 0.83],
    [-2.05, 4.03, 0.8],
    [-2.05, 4.27, 0.8],
    [accent],
  );
  return f;
}

function glass(): BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  for (let row = 0; row + 1 < cab.length; row++)
    for (let column = 0; column + 1 < round.length; column++) {
      const [from = 0, to = 0] = [round[column], round[column + 1]];
      if (!open(row, (from + to) / 2)) continue;
      const [fore, aft] = [cab[row], cab[row + 1]];
      const [inFore, inAft] = [lining[row], lining[row + 1]];
      if (!fore || !aft || !inFore || !inAft) continue;
      const corner = (outer: Station, inner: Station, angle: number) =>
        mix(sectionPoint(outer, angle), sectionPoint(inner, angle), 0.4);
      const corners = [
        corner(aft, inAft, from),
        corner(fore, inFore, from),
        corner(fore, inFore, to),
        corner(aft, inAft, to),
      ];
      const n = corners.map(([x, y, z]) =>
        new Vector3(x > 1.3 ? (x - 1.2) * 1.4 : 0, (y - 1.5) * 0.8, z).normalize(),
      );
      for (const i of [0, 1, 2, 0, 2, 3]) {
        positions.push(...(corners[i] ?? [0, 0, 0]));
        normals.push(...(n[i]?.toArray() ?? [0, 1, 0]));
      }
    }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  return geometry;
}

// ------------------------------------------------------------------------------------- Room

const cabinLamps: readonly Lamp[] = [
  { at: [0.1, 2.5, 0], colour: 0xffc98a, power: 1.5, reach: 1.5 },
  { at: [-1.5, 2.5, 0], colour: 0xffc98a, power: 1.3, reach: 1.4 },
  { at: [-0.4, 1.0, 0], colour: 0xffd9a8, power: 0.45, reach: 1.5 },
  { at: [1.4, 1.5, 0], colour: 0x9fe6ea, power: 0.45, reach: 0.6 },
  { at: [-1.55, 1.75, 1.1], colour: 0xffb45c, power: 1.2, reach: 0.35 },
];
const space = { min: [-2.4, FLOOR, -1.35], max: [2.5, CEILING, 1.35] } as const;
const bake = (f: Forge) => f.bakeRoom(cabinLamps, 0x7a7468, space);

function cabin(): Forge {
  const f = new Forge();
  const shelf = -along(1.0);
  const aisle = (angle: number) =>
    Math.sin(angle) < 0 && Math.abs(Math.cos(angle)) < Math.cos(shelf);
  shell(
    f,
    lining,
    round,
    (x, y, z, angle, row) => {
      if (open(row, angle) || aisle(angle)) return null;
      if (Math.sin(angle) > 0.93) return Math.abs(z) < 0.36 ? cream : 0xbfb9a4;
      if (x > 1.42) return seal;
      if (y < 1.0) return timber;
      return y < 1.24 ? cloth : cream;
    },
    true,
  );
  reveals(f, 0x33434c, 0.4, 1);
  // Floor: slats down the middle, kick boards up to the shelves.
  f.box(0x4a5a62, [4.2, 0.04, 2 * AISLE], { at: [-0.35, FLOOR - 0.02, 0], grain: 0 });
  for (let i = 0; i < 13; i++)
    f.panel(
      i % 2 ? 0x5b6b72 : 0x63747b,
      [0.24, 0.02, 1.3],
      { at: [-2.18 + i * 0.27, FLOOR + 0.004, 0], grain: 0 },
      0.008,
    );
  for (const side of [-1, 1]) {
    f.box(0x6e7b80, [4.1, 0.52, 0.03], { at: [-0.35, FLOOR + 0.25, side * AISLE], grain: 0 });
    f.box(accent, [4.1, 0.03, 0.035], { at: [-0.35, 0.93, side * (AISLE - 0.002)], grain: 0 });
    for (const x of [-1.7, -0.9, -0.1, 0.7]) {
      f.panel(0x8b938f, [0.62, 0.34, 0.02], { at: [x, 0.66, side * (AISLE - 0.02)], grain: 0 });
      f.box(seal, [0.16, 0.025, 0.03], { at: [x, 0.76, side * (AISLE - 0.035)], grain: 0 });
    }
    // A rail to hold on to overhead.
    f.tube(steel, 0.016, 0.016, 2.6, 8, {
      at: [-0.7, 2.48, side * 0.74],
      turn: [0, 0, 1.571],
      grain: 0,
    });
    for (const x of [-1.9, -0.7, 0.5])
      f.box(steel, [0.03, 0.14, 0.03], { at: [x, 2.55, side * 0.74], grain: 0 });
  }
  // Rear wall, round the door.
  const back = lining.at(-1);
  const inner = { ...doorway, x: -2.4 };
  if (back)
    f.collar(
      { ...back, x: -2.4 },
      inner,
      round.filter((angle) => Math.sin(angle) > -0.75),
      (_x, y) => (y < 1.2 ? cloth : cream),
    );
  for (const side of [-1, 1])
    f.box(cloth, [0.03, 0.55, 0.54], { at: [-2.4, 0.68, side * 0.72], grain: 0 });
  f.loft(
    [doorway, inner].map((station) => ({ ...station, half: 0.46 })),
    Array.from({ length: 33 }, (_, i) => (i / 32) * Math.PI * 2),
    () => seal,
    true,
  );

  // Dashboard: a deep shelf under the glass, a hooded screen and two banks of switches.
  f.panel(seal, [0.86, 0.06, 2.3], { at: [1.96, 1.2, 0], turn: [0, 0, -0.1], grain: 0 }, 0.02);
  f.box(deep, [0.05, 0.82, 1.94], { at: [1.56, 0.82, 0], grain: 0 });
  f.panel(slate, [0.1, 0.24, 1.94], { at: [1.53, 1.14, 0], turn: [0, 0, -0.35], grain: 0 }, 0.03);
  f.panel(seal, [0.2, 0.32, 0.5], { at: [1.64, 1.31, 0], turn: [0, 0, -0.3], grain: 0 }, 0.04);
  for (const side of [-1, 1]) {
    // It stops at the hood, or it would run across the screen.
    f.box(accent, [0.02, 0.018, 0.72], {
      at: [1.505, 1.265, side * 0.61],
      turn: [0, 0, -0.35],
      grain: 0,
    });
    f.panel(
      deep,
      [0.03, 0.16, 0.42],
      { at: [1.475, 1.15, side * 0.66], turn: [0, 0, -0.35], grain: 0 },
      0.01,
    );
    for (let i = 0; i < 5; i++)
      f.tube(i === 2 ? accent : steel, 0.012, 0.015, 0.035, 8, {
        at: [1.455, 1.13 + (i % 2) * 0.05, side * (0.51 + i * 0.075)],
        turn: [0, 0, 1.2],
        grain: 0,
      });
  }
  // Beside the hood, a pod on either side with a switch on it that is really used.
  for (const side of [-1, 1]) {
    const [x, y, z] = PODS;
    f.panel(slate, [0.1, 0.2, 0.15], { at: [x + 0.03, y - 0.1, z * side], grain: 0 }, 0.02);
    f.panel(
      seal,
      [0.1, 0.02, 0.13],
      { at: [x, y - 0.006, z * side], turn: [0, 0, 0.6], grain: 0 },
      0.008,
    );
    f.tube(steel, 0.013, 0.016, 0.012, 12, {
      at: [x, y + 0.006, z * side],
      turn: [0, 0, 0.6],
      grain: 0,
    });
  }
  // Things that live on a dashboard: a folded chart, and three stones somebody liked.
  f.box(0xe6dcc0, [0.26, 0.012, 0.36], { at: [1.86, 1.252, 0.72], turn: [0, 0.3, -0.1], grain: 0 });
  f.box(0x6fa0a6, [0.16, 0.014, 0.2], { at: [1.86, 1.254, 0.72], turn: [0, 0.3, -0.1], grain: 0 });
  for (const [i, tint] of [0x9c5f46, 0x6f8f8a, 0xc9b06a].entries())
    f.rock(tint, 0.045 - i * 0.008, { at: [1.82 + i * 0.03, 1.28, -0.66 - i * 0.11] }, 1);

  // The driver's seat, on a sprung post.
  f.tube(steel, 0.07, 0.12, 0.34, 14, { at: [0.88, FLOOR + 0.17, 0], grain: 0 });
  f.panel(seal, [0.56, 0.14, 0.54], { at: [0.9, FLOOR + 0.42, 0], grain: 0 }, 0.05);
  f.panel(cloth, [0.5, 0.08, 0.46], { at: [0.92, FLOOR + 0.5, 0], tip: 0x4d7890, grain: 0 }, 0.04);
  f.panel(seal, [0.15, 0.78, 0.54], { at: [0.66, 1.26, 0], turn: [0, 0, 0.12], grain: 0 }, 0.06);
  f.panel(cloth, [0.1, 0.66, 0.4], { at: [0.72, 1.26, 0], turn: [0, 0, 0.12], grain: 0 }, 0.04);
  f.panel(seal, [0.12, 0.2, 0.32], { at: [0.6, 1.74, 0], turn: [0, 0, 0.12], grain: 0 }, 0.05);
  f.box(accent, [0.02, 0.05, 0.4], { at: [0.592, 1.5, 0], turn: [0, 0, 0.12], grain: 0 });
  for (const side of [-1, 1])
    f.panel(seal, [0.36, 0.05, 0.08], { at: [0.92, 1.14, side * 0.31], grain: 0 }, 0.02);

  // On the right, a bunk over the wheel boxes, with a lamp to read by.
  f.panel(cream, [1.9, 0.12, 0.3], { at: [-0.92, 1.05, 1.1], tip: 0xe2dbc5, grain: 0 }, 0.05);
  f.panel(0x35566b, [1.16, 0.08, 0.32], { at: [-0.62, 1.12, 1.1], tip: 0x4d7890 }, 0.035);
  f.panel(accent, [0.14, 0.09, 0.325], { at: [-1.2, 1.12, 1.1], tip: 0xf59560 }, 0.035);
  f.panel(0xeee7d3, [0.34, 0.12, 0.28], { at: [-1.62, 1.15, 1.1], turn: [0.1, 0.1, 0] }, 0.05);
  f.cone(cream, 0.07, 0.1, 10, { at: [-1.62, 1.82, 1.18], grain: 0 });
  f.box(timber, [0.7, 0.03, 0.14], { at: [-1.74, 1.98, 1.2], tip: 0xa89d7b, grain: 0.06 });
  for (const [i, tint] of [0x7d4634, 0x34566b, 0xb98a3e, 0x4e6a4a, 0x8a5a7a].entries())
    f.box(tint, [0.04, 0.17 + (i % 3) * 0.025, 0.11], {
      at: [-1.98 + i * 0.05, 2.09 + (i % 3) * 0.012, 1.2],
      grain: 0,
    });
  // The lever that holds a course, on its own pedestal in front of the bunk.
  f.panel(slate, [0.3, 0.14, 0.2], { at: [0.42, 0.98, 1.04], grain: 0 }, 0.03);
  f.box(seal, [0.22, 0.012, 0.05], { at: [0.42, 1.054, 1.0], grain: 0 });
  for (const [i, tint] of [accent, 0x86f3c8].entries())
    f.box(tint, [0.03, 0.014, 0.05], { at: [0.33 + i * 0.18, 1.056, 1.0], grain: 0 });
  f.tube(0xe2dcc8, 0.045, 0.04, 0.1, 12, { at: [0.66, 0.985, 1.1], grain: 0 });

  // On the left, the lockers: drawers behind a net, and a case strapped on top.
  for (let i = 0; i < 3; i++) {
    const x = -1.16 + i * 0.46;
    f.panel(0xa9a894, [0.43, 0.48, 0.24], { at: [x, 1.24, -1.09], tip: 0xc3c0aa, grain: 0 });
    for (const y of [1.08, 1.32]) {
      // The one that opens is drawn by itself.
      if (i !== 1 || y !== DRAWER[1]) front(f, [x, y, -0.985], i, y > 1.2);
    }
  }
  f.panel(0x3f6076, [0.42, 0.18, 0.22], { at: [0.06, 1.08, -1.08], tip: 0x5a8098 }, 0.03);
  f.box(seal, [0.03, 0.19, 0.23], { at: [0.06, 1.08, -1.08], grain: 0 });
  // A small plant in a tin, wedged where it cannot fall.
  f.tube(0xb0482e, 0.075, 0.06, 0.13, 12, { at: [0.42, 1.0, -1.1], tip: 0xd4683e, grain: 0 });
  for (let i = 0; i < 8; i++)
    f.leaf(0x2f6a34, i % 3 ? 0x9fdc6a : 0xc87a9a, 0.2 + (i % 3) * 0.04, 0.06, 0.12, {
      at: [0.42, 1.05, -1.1],
      turn: [0, i * 2.4, 0],
    });
  // The cradle, with two forks that hold a drive, in front of its hatch.
  f.panel(slate, [0.5, 0.1, 0.24], { at: [-1.86, 0.98, -1.06], grain: 0 }, 0.03);
  for (const side of [-1, 1]) {
    f.box(steel, [0.05, 0.26, 0.05], { at: [-1.86 + side * 0.17, 1.12, -1.1], grain: 0 });
    f.box(accent, [0.055, 0.03, 0.14], { at: [-1.86 + side * 0.17, 1.25, -1.08], grain: 0 });
  }
  f.hoop(seal, 0.2, 0.025, 20, { at: [-2.385, 1.42, -0.86], turn: [0, 1.571, 0], grain: 0 });
  // Switches by the door, a coat hook, and a notice nobody reads any more.
  f.panel(seal, [0.03, 0.26, 0.16], { at: [-2.385, 1.62, -0.6], grain: 0 }, 0.01);
  f.box(0xe6dcc0, [0.008, 0.2, 0.15], { at: [-2.384, 1.98, 0.74], grain: 0 });
  for (let i = 0; i < 4; i++)
    f.box(0x6b7168, [0.01, 0.008, 0.1], { at: [-2.378, 2.04 - i * 0.03, 0.74], grain: 0 });
  // The housing of the ceiling lights.
  for (const x of [0.1, -1.5])
    f.panel(0x8b938f, [0.7, 0.05, 0.26], { at: [x, CEILING - 0.03, 0], grain: 0 }, 0.02);
  return f;
}

function glow(): Forge {
  const f = new Forge(0);
  for (const x of [0.1, -1.5])
    f.box(0xffe2b4, [0.6, 0.02, 0.16], { at: [x, CEILING - 0.062, 0], grain: 0 });
  f.tube(0xffdba0, 0.045, 0.045, 0.02, 10, { at: [-1.62, 1.775, 1.18], grain: 0 });
  for (const side of [-1, 1])
    for (let i = 0; i < 3; i++)
      f.box(i === 2 ? 0xffb35c : 0x6fe8d2, [0.012, 0.012, 0.03], {
        at: [1.452, 1.215, side * (0.54 + i * 0.1)],
        turn: [0, 0, -0.35],
        grain: 0,
      });
  f.box(0x86f3c8, [0.012, 0.03, 0.05], { at: [-2.36, 1.71, -0.6], grain: 0 });
  return f;
}

function lamps(): Forge {
  const f = new Forge(0);
  for (const side of [-1, 1]) {
    f.tube(0xfff4dc, 0.15, 0.15, 0.012, 20, {
      at: [2.565, 0.86, side * 0.78],
      turn: [0, 0, 1.571],
      grain: 0,
    });
    f.box(0xff6a4a, [0.02, 0.18, 0.1], { at: [-2.532, 1.4, side * 1.05], grain: 0 });
    f.box(0xffc27a, [0.02, 0.1, 0.1], { at: [-2.532, 1.18, side * 1.05], grain: 0 });
    f.box(0xffc27a, [0.1, 0.05, 0.02], { at: [2.2, 1.12, side * 1.3], grain: 0 });
  }
  return f;
}

function brakes(): Forge {
  const f = new Forge(0);
  for (const side of [-1, 1])
    f.box(0xffffff, [0.024, 0.2, 0.115], { at: [-2.535, 1.4, side * 1.05], grain: 0 });
  f.box(0xffffff, [0.03, 0.035, 0.7], { at: [-2.545, 2.5, 0], grain: 0 });
  return f;
}

function door(): Forge {
  const f = new Forge(0);
  // The hinge is at the origin and the leaf reaches towards +Z.
  f.panel(ivory, [0.07, 1.86, 0.88], { at: [0, FLOOR + 0.95, 0.46], grain: 0 }, 0.03);
  f.panel(accent, [0.074, 0.16, 0.86], { at: [0, 1.16, 0.46], grain: 0 }, 0.02);
  f.hoop(seal, 0.2, 0.03, 22, { at: [-0.03, 1.82, 0.46], turn: [0, 1.571, 0], grain: 0 });
  f.tube(0x274b56, 0.19, 0.19, 0.076, 22, { at: [0, 1.82, 0.46], turn: [0, 0, 1.571], grain: 0 });
  f.box(seal, [0.07, 0.05, 0.2], { at: [-0.06, 1.36, 0.74], grain: 0 });
  return f;
}

/** One wheel, turning about its own Z axis on the plan. */
function wheel(tall: number): Forge {
  const f = new Forge(0);
  const face = { turn: [1.571, 0, 0] as const, grain: 0 };
  const tyre = RADIUS - tall;
  f.tube(0x1d262c, tyre, tyre, 0.36, 26, face);
  for (const side of [-1, 1]) {
    f.tube(0x242f36, side > 0 ? tyre - 0.05 : tyre, side > 0 ? tyre : tyre - 0.05, 0.05, 26, {
      ...face,
      at: [0, 0, side * 0.2],
    });
    f.tube(steel, 0.31, 0.31, 0.02, 20, { ...face, at: [0, 0, side * 0.218] });
    f.tube(deep, 0.27, 0.27, 0.024, 20, { ...face, at: [0, 0, side * 0.22] });
    f.tube(accent, 0.1, 0.12, 0.06, 12, { ...face, at: [0, 0, side * 0.235] });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      f.box(ivory, [0.2, 0.06, 0.03], {
        at: [0.19 * Math.cos(a), 0.19 * Math.sin(a), side * 0.226],
        turn: [0, 0, a],
        grain: 0,
      });
    }
  }
  const lugs = 18;
  for (let i = 0; i < lugs; i++)
    for (const side of [-1, 1]) {
      const a = ((i + (side > 0 ? 0.5 : 0)) / lugs) * Math.PI * 2;
      f.box(tall > 0.05 ? 0x313d44 : 0x2a353c, [tall + 0.02, 0.1, 0.24], {
        at: [(tyre + tall / 2) * Math.cos(a), (tyre + tall / 2) * Math.sin(a), side * 0.105],
        turn: [0, side * 0.0, a],
        grain: 0.1,
      });
    }
  return f;
}

/** Seen from the side: a cast arm from the frame back to the hub, and its damper. */
function arm(): Forge {
  const f = new Forge(0);
  f.tube(steel, 0.1, 0.1, 0.2, 14, { turn: [1.571, 0, 0], grain: 0 });
  f.panel(slate, [ARM, 0.13, 0.1], { at: [-ARM / 2, 0, 0], grain: 0 }, 0.03);
  f.tube(steel, 0.08, 0.08, 0.52, 12, { at: [-ARM, 0, 0], turn: [1.571, 0, 0], grain: 0 });
  bar(f, accent, [-ARM * 0.7, 0.05, 0.02], [-0.18, 0.4, 0.02], 0.07);
  return f;
}

/** The front of a drawer, with a bar to pull it by and a tab that says what is in it. */
function front(f: Forge, [x, y, z]: Triple, i: number, tab: boolean): Forge {
  f.panel(cream, [0.37, 0.2, 0.02], { at: [x, y, z], tip: 0xd9d4be, grain: 0 });
  f.box(seal, [0.12, 0.02, 0.025], { at: [x, y + 0.05, z + 0.01], grain: 0 });
  if (tab)
    f.box([accent, 0x3f6076, 0x86a86a][i] ?? accent, [0.1, 0.04, 0.01], {
      at: [x - 0.1, y - 0.05, z + 0.012],
      grain: 0,
    });
  return f;
}
function drawer(): Forge {
  const f = front(new Forge(), [0, 0, 0], 1, true);
  f.box(0xa9a894, [0.34, 0.16, 0.2], { at: [0, 0, -0.105], grain: 0 });
  return f;
}
function rocker(): Forge {
  return new Forge().box(cream, [0.03, 0.12, 0.05], { grain: 0 });
}

function lever(): Forge {
  const f = new Forge();
  f.tube(steel, 0.012, 0.016, 0.24, 8, { at: [0, 0.12, 0], grain: 0 });
  f.tube(0xc9a24a, 0.022, 0.022, 0.13, 10, { at: [0, 0.25, 0], turn: [1.571, 0, 0], grain: 0 });
  f.rock(seal, 0.03, { grain: 0 }, 1);
  return f;
}

function lantern(): Forge {
  const f = new Forge();
  f.tube(steel, 0.004, 0.004, 0.2, 5, { at: [0, -0.1, 0], grain: 0 });
  f.cone(accent, 0.075, 0.06, 12, { at: [0, -0.22, 0], grain: 0 });
  f.tube(seal, 0.055, 0.055, 0.015, 12, { at: [0, -0.36, 0], grain: 0 });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    f.box(seal, [0.008, 0.12, 0.008], {
      at: [0.05 * Math.cos(a), -0.3, 0.05 * Math.sin(a)],
      grain: 0,
    });
  }
  return f;
}

/** A sloping pane on the dashboard, facing the driver. */
function screen(): BufferGeometry {
  const half = 0.205;
  const [lowX, lowY] = [1.489, 1.2];
  const [highX, highY] = [1.57, 1.462];
  const corners: readonly Triple[] = [
    [lowX, lowY, -half],
    [lowX, lowY, half],
    [highX, highY, half],
    [highX, highY, -half],
  ];
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(corners.flat(), 3));
  geometry.setAttribute('uv', new Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.computeVertexNormals();
  return geometry;
}

// ---------------------------------------------------------------------------------- Modules

function rack(): Forge {
  const f = new Forge(0);
  for (const x of [-1.9, -1.2, -0.5, 0.2])
    f.box(seal, [0.05, 0.04, 2.0], { at: [x, 2.9, 0], grain: 0 });
  const load: readonly (readonly [number, Triple, Triple, number])[] = [
    [0x3f6076, [0.62, 0.3, 0.8], [-1.5, 3.07, -0.4], 0.04],
    [0xa9a894, [0.5, 0.24, 0.66], [-1.5, 3.04, 0.42], -0.06],
    [accent, [0.54, 0.26, 0.5], [-0.72, 3.05, 0.5], 0.08],
    [0x5b6b4a, [0.7, 0.2, 0.74], [-0.66, 3.02, -0.36], -0.03],
  ];
  for (const [tint, size, at, turn] of load) {
    f.panel(tint, size, { at, turn: [0, turn, 0], grain: 0.03 }, 0.04);
    f.box(seal, [0.05, size[1] + 0.02, size[2] + 0.02], { at, turn: [0, turn, 0], grain: 0 });
  }
  f.tube(0x7d6a4a, 0.09, 0.09, 1.5, 12, { at: [0.1, 3.0, 0], turn: [1.571, 0, 0], grain: 0.06 });
  return f;
}
function snorkel(): Forge {
  const f = new Forge(0);
  f.tube(seal, 0.075, 0.075, 1.7, 12, { at: [1.28, 2.3, 1.42], grain: 0 });
  f.tube(seal, 0.075, 0.09, 0.2, 12, { at: [1.28, 1.36, 1.38], turn: [0.3, 0, 0], grain: 0 });
  f.tube(accent, 0.08, 0.08, 0.06, 12, { at: [1.28, 2.96, 1.42], grain: 0 });
  f.panel(seal, [0.24, 0.16, 0.18], { at: [1.34, 3.2, 1.42], grain: 0 }, 0.05);
  for (const y of [1.7, 2.5]) f.box(steel, [0.05, 0.05, 0.12], { at: [1.28, y, 1.38], grain: 0 });
  return f;
}
const bulbs = [-0.72, -0.36, 0, 0.36, 0.72];
function lightBar(): Forge {
  const f = new Forge(0);
  f.panel(seal, [0.1, 0.1, 1.9], { at: [1.12, 2.86, 0], grain: 0 }, 0.03);
  for (const z of bulbs)
    f.tube(seal, 0.12, 0.09, 0.16, 16, { at: [1.2, 2.94, z], turn: [0, 0, -1.571], grain: 0 });
  return f;
}
function barGlow(): Forge {
  const f = new Forge(0);
  for (const z of bulbs)
    f.tube(0xfff4dc, 0.105, 0.105, 0.012, 16, {
      at: [1.284, 2.94, z],
      turn: [0, 0, 1.571],
      grain: 0,
    });
  return f;
}
function film(): Forge {
  const f = new Forge(0);
  for (const x of [-1.62, -0.72, 0.18])
    for (const side of [-1, 1]) {
      const at: Triple = [x, 2.82, side * 0.45];
      f.panel(steel, [0.86, 0.025, 0.84], { at, turn: [side * 0.05, 0, 0], grain: 0 }, 0.01);
      for (let i = 0; i < 4; i++)
        f.box(i % 2 ? 0x1d3a66 : 0x244a7c, [0.19, 0.03, 0.78], {
          at: [x - 0.3 + i * 0.2, 2.823, side * 0.45],
          turn: [side * 0.05, 0, 0],
          grain: 0,
        });
    }
  return f;
}

// ------------------------------------------------------------------------------------ Whole

/** Turn from the plan to the rover's frame, once everything about it is worked out. */
function face(geometry: BufferGeometry): BufferGeometry {
  geometry.rotateY(Math.PI / 2);
  geometry.computeBoundingSphere();
  return geometry;
}
/** Anything that moves inside the room is baked where it stands, then moved back to its own pivot. */
function hung(f: Forge, [x, y, z]: Triple): BufferGeometry {
  const moved = new Forge();
  // `place` turned the plan into the frame, so this turns it back.
  moved.graft(f, ([px, py, pz]) => [px - z, py + y, pz + x]);
  const geometry = bake(moved);
  geometry.translate(z, -y, -x);
  return geometry;
}

let made: StriderParts | null = null;
/** Built on first use and shared by every Strider. */
/** The hull with its door shut and its wheels down. */
function whole(parts: Omit<StriderParts, 'whole'>): BufferGeometry {
  const list = [parts.hull, parts.lamps, parts.door.clone().translate(...HINGE)];
  for (const [i, at] of pivots.entries()) {
    const arm = parts.arm.clone();
    if (i < 2) arm.rotateY(Math.PI);
    list.push(arm.translate(...at));
    list.push(
      parts.wheel.clone().translate(Math.sign(at[0]) * TRACK, 0, AXLES[Math.floor(i / 2)] ?? 0),
    );
  }
  return mergeGeometries(list);
}

function build(): StriderParts {
  const parts = {
    hull: face(hull().buildSmooth(0, 0.62)),
    glass: face(glass()),
    lamps: face(lamps().build(0.0001)),
    brakes: face(brakes().build(0.0001)),
    cabin: face(bake(cabin())),
    glow: face(glow().build(0.0001)),
    door: face(door().buildSmooth(0, 0.6)),
    doorInside: face(
      (() => {
        const f = new Forge();
        f.panel(cream, [0.03, 1.8, 0.84], { at: [0.03, FLOOR + 0.94, 0.46], grain: 0 }, 0.012);
        f.panel(cloth, [0.034, 0.5, 0.84], { at: [0.03, 0.72, 0.46], grain: 0 }, 0.012);
        f.hoop(seal, 0.2, 0.03, 22, { at: [0.045, 1.82, 0.46], turn: [0, 1.571, 0], grain: 0 });
        f.tube(0x8fd0d4, 0.185, 0.185, 0.034, 22, {
          at: [0.034, 1.82, 0.46],
          turn: [0, 0, 1.571],
          grain: 0,
        });
        f.box(accent, [0.05, 0.05, 0.22], { at: [0.075, 1.36, 0.74], grain: 0 });
        const geometry = new Forge().graft(f, ([x, y, z]) => [x - 2.45, y, z - 0.46]);
        const baked = bake(geometry);
        baked.translate(2.45, 0, 0.46);
        return baked;
      })(),
    ),
    wheel: face(wheel(0.035).buildSmooth(0, 0.5)),
    treads: face(wheel(0.085).buildSmooth(0, 0.5)),
    arm: face(arm().buildSmooth(0, 0.6)),
    column: face(
      (() => {
        const [x, y, z] = COLUMN;
        const geometry = bake(
          new Forge().graft(grip(), ([px, py, pz]) => [px + x, py + y, pz + z]),
        );
        return geometry.translate(-x, -y, -z);
      })(),
    ),
    lever: face(hung(lever(), LEVER)),
    drawer: face(hung(drawer(), DRAWER)),
    rocker: face(hung(rocker(), ROCKER)),
    lantern: face(hung(lantern(), LANTERN)),
    lanternGlow: face(
      new Forge(0)
        .tube(0xffd694, 0.04, 0.04, 0.09, 10, { at: [0, -0.3, 0], grain: 0 })
        .build(0.0001),
    ),
    screen: face(screen()),
    rack: face(rack().buildSmooth(0, 0.6)),
    snorkel: face(snorkel().buildSmooth(0, 0.6)),
    bar: face(lightBar().buildSmooth(0, 0.6)),
    barGlow: face(barGlow().build(0.0001)),
    film: face(film().buildSmooth(0, 0.6)),
  };
  return { ...parts, whole: whole(parts) };
}
export const striderParts = (): StriderParts => (made ??= build());

export function releaseStrider(): void {
  if (made) for (const geometry of Object.values(made)) (geometry as BufferGeometry).dispose();
  made = null;
}

/** Where each wheel's arm is held on the frame, for the wheels in the order they are listed. */
export const pivots = AXLES.flatMap((z, i) =>
  // The front pair reaches forward and the others back, so that nothing hangs out at either end.
  [-TRACK, TRACK].map((x): Triple => [Math.sign(x) * 1.02, 0, z + (i ? -ARM : ARM)]),
);
