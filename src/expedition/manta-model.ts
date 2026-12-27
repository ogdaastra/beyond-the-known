import {
  BufferAttribute,
  BufferGeometry,
  Color,
  Euler,
  Float32BufferAttribute,
  Quaternion,
  SphereGeometry,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Forge, sectionPoint, type Paint, type Station } from './forge';
import { fitOut } from './manta-fittings';
import { COMPASS } from './manta-mounts';

type Triple = readonly [number, number, number];

/**
 * The Manta, authored with its nose along +X and turned to face -Z at the end. The same hull is
 * drawn in the sea and around the pilot, so what is over the nose from the seat is really there.
 */
export interface MantaParts {
  /** Skin, wings, ducts and the canopy frame. */
  readonly hull: BufferGeometry;
  /** The same without its ducts, and each of them by itself, for a hull whose motors swivel. */
  readonly body: BufferGeometry;
  readonly starboard: BufferGeometry;
  readonly port: BufferGeometry;
  /** What a motor does to the water: the blur of its propeller, and the stream behind it. */
  readonly wash: BufferGeometry;
  /** Seat, consoles and everything else under the canopy. */
  readonly tub: BufferGeometry;
  /** One of the two control columns, on its pivot. */
  readonly column: BufferGeometry;
  readonly glow: BufferGeometry;
  readonly glass: BufferGeometry;
  /** One propeller, spinning about its own Z axis. */
  readonly rotor: BufferGeometry;
  /** Corners run left to right and bottom to top, for a drawn screen. */
  readonly screen: BufferGeometry;
}

const ivory = 0xe7dec3;
const pale = 0xf3ecd8;
const accent = 0xf47736;
const slate = 0x39505c;
const deep = 0x26363f;
const seal = 0x17222d;
const steel = 0x8b9aa2;
const cloth = 0x345368;

/** Metres from the middle of the hull, in its own frame with -Z forward. */
export const SEAT: Triple = [0, 0.62, -0.16];
export const LAMPS: readonly Triple[] = [
  [-0.92, -0.1, -1.3],
  [0.92, -0.1, -1.3],
];
export const DUCTS: readonly Triple[] = [
  [-0.92, 0.04, 1.42],
  [0.92, 0.04, 1.42],
];
/** Pivot of the right-hand column. */
export const GRIP: Triple = [0.33, 0.2, -0.62];

const ring = (from: number, to: number, steps: number): number[] =>
  Array.from({ length: steps + 1 }, (_, i) => from + ((to - from) * i) / steps);
const round = ring(0, Math.PI * 2, 32);
/** Skins sections listed from the nose back, with one flat tint to a cell so stripes stay crisp. */
function shell(
  f: Forge,
  stations: readonly Station[],
  angles: readonly number[],
  paint: Paint,
  inward = false,
): void {
  for (let row = 0; row + 1 < stations.length; row++)
    for (let column = 0; column + 1 < angles.length; column++) {
      const [fore, aft] = [stations[row], stations[row + 1]];
      const [from = 0, to = 0] = [angles[column], angles[column + 1]];
      if (!fore || !aft) continue;
      const a = sectionPoint(aft, from);
      const b = sectionPoint(aft, to);
      const c = sectionPoint(fore, to);
      const d = sectionPoint(fore, from);
      const mid = [0, 1, 2].map((i) => ((a[i] ?? 0) + (b[i] ?? 0) + (c[i] ?? 0) + (d[i] ?? 0)) / 4);
      const tint = [paint(mid[0] ?? 0, mid[1] ?? 0, mid[2] ?? 0, (from + to) / 2)];
      if (inward) f.quad(a, b, c, d, tint);
      else f.quad(a, d, c, b, tint);
    }
}

/** Where the canopy opening starts, as an angle round a section. */
const EDGE = 0.7;
const pod: readonly Station[] = [
  { x: 2.3, half: 0.05, low: -0.2, high: -0.12, square: 2 },
  { x: 2.24, half: 0.22, low: -0.3, high: -0.02, square: 2.1 },
  { x: 2.05, half: 0.42, low: -0.4, high: 0.08, square: 2.2 },
  { x: 1.7, half: 0.6, low: -0.5, high: 0.2, square: 2.3 },
  { x: 1.3, half: 0.72, low: -0.57, high: 0.32, square: 2.4 },
  { x: 0.8, half: 0.8, low: -0.61, high: 0.42, square: 2.5 },
  { x: 0.2, half: 0.84, low: -0.63, high: 0.47, square: 2.5 },
  { x: -0.4, half: 0.83, low: -0.62, high: 0.52, square: 2.5 },
  { x: -0.62, half: 0.82, low: -0.61, high: 0.43, square: 2.4 },
  { x: -0.95, half: 0.76, low: -0.57, high: 0.34, square: 2.3 },
  { x: -1.4, half: 0.6, low: -0.46, high: 0.25, square: 2.2 },
  { x: -1.62, half: 0.5, low: -0.385, high: 0.205, square: 2.15 },
  { x: -1.85, half: 0.38, low: -0.3, high: 0.16, square: 2.1 },
  { x: -2.15, half: 0.16, low: -0.14, high: 0.08, square: 2 },
];
const podHalf = (x: number): number => {
  const next = pod.findIndex((station) => station.x <= x);
  const [a, b] = [pod[Math.max(0, next - 1)], pod[next]];
  if (!a || !b) return 0;
  return a === b ? a.half : b.half + ((a.half - b.half) * (x - b.x)) / (a.x - b.x);
};
/** The nose is rounded off, and the tail closes round the foot of its boom. */
const noseCap: readonly Station[] = [
  { x: 2.343, half: 0.001, low: -0.161, high: -0.159, square: 2 },
  { x: 2.338, half: 0.018, low: -0.174, high: -0.146, square: 2 },
  { x: 2.323, half: 0.037, low: -0.19, high: -0.13, square: 2 },
  { x: 2.3, half: 0.05, low: -0.2, high: -0.12, square: 2 },
];
const tailCap: readonly Station[] = [
  { x: -2.15, half: 0.16, low: -0.14, high: 0.08, square: 2 },
  { x: -2.18, half: 0.125, low: -0.125, high: 0.065, square: 2 },
  { x: -2.2, half: 0.085, low: -0.105, high: 0.045, square: 2 },
  { x: -2.205, half: 0.04, low: -0.07, high: 0.01, square: 2 },
];
const FRONT = 4;
const BACK = 8;

/** Where the glass ends, behind the seat. It lies over a closed deck there. */
const STERN = -1.62;

/** The canopy: height of its crown over the rim, along the opening and on over the deck. */
const crown = (x: number): number => {
  if (x < -0.62) {
    // It falls away behind the seat, so that whoever follows it can see who sits there.
    const back = (-0.62 - x) / (-0.62 - STERN);
    return 0.62 * (1 - 0.44 * back - 0.56 * back * back);
  }
  const t = (x + 0.62) / 1.92;
  // Highest over the pilot, then a long clear slope down to the nose.
  return t < 0.36
    ? 0.62 + 0.12 * Math.sin((t / 0.36) * Math.PI * 0.5)
    : 0.74 * Math.cos((t - 0.36) * 2.42) ** 0.8;
};
function canopyPoint(x: number, across: number): Triple {
  const index = pod.findIndex((station) => station.x <= x);
  const a = pod[Math.max(0, index - 1)];
  const b = pod[index < 0 ? pod.length - 1 : index];
  if (!a || !b) return [x, 0, 0];
  const t = a.x === b.x ? 0 : (a.x - x) / (a.x - b.x);
  const [, ya, za] = sectionPoint(a, EDGE);
  const [, yb, zb] = sectionPoint(b, EDGE);
  const y = ya + (yb - ya) * t;
  const z = za + (zb - za) * t;
  const turn = across * Math.PI;
  return [x, y + Math.max(0.01, crown(x)) * Math.sin(turn) ** 0.86, z * Math.cos(turn)];
}

/** Half the width of the cabin at a height, `along` metres ahead of the middle. 0 outside it. */
export function cabinHalf(along: number, y: number): number {
  if (along > 1.28 || along < -0.6 || y < -0.5) return 0;
  const [, rim, wide] = canopyPoint(along, 0);
  if (y <= rim) return wide * Math.sqrt(Math.max(0, 1 - ((rim - y) / (rim + 0.62)) ** 3));
  const share = (y - rim) / Math.max(0.01, crown(along));
  return share >= 1 ? 0 : wide * Math.cos(Math.asin(share ** (1 / 0.86)));
}

/**
 * Where a wing starts to lift, by how much for each square metre out from there, and how much of its
 * half span lies inside the stripe on its edge.
 */
export const WING = { root: 0.75, lift: 0.13, stripe: 0.944 } as const;
/** How far it is swept back, for each square metre out from there. */
export const wingSweep = 0.12;
/** Wings lift towards their tips, as if caught in a slow stroke. */
const lift = ([x, y, z]: Triple): Triple => {
  const out = Math.max(0, Math.abs(z) - WING.root);
  return [x - out * out * wingSweep, y + out * out * WING.lift, z];
};

/** Sections of both wings in one, before they are lifted. */
const wing: readonly Station[] = [
  { x: 1.62, half: 0.5, low: -0.16, high: -0.08, square: 2 },
  { x: 1.5, half: 0.78, low: -0.24, high: 0.0, square: 2 },
  { x: 1.2, half: 1.08, low: -0.29, high: 0.08, square: 2 },
  { x: 0.7, half: 1.5, low: -0.29, high: 0.14, square: 2 },
  { x: 0.1, half: 2.02, low: -0.25, high: 0.16, square: 2 },
  { x: -0.35, half: 2.32, low: -0.2, high: 0.15, square: 2 },
  { x: -0.7, half: 2.42, low: -0.16, high: 0.13, square: 2 },
  { x: -1.0, half: 2.36, low: -0.12, high: 0.1, square: 2 },
  { x: -1.2, half: 2.1, low: -0.09, high: 0.07, square: 2 },
  { x: -1.36, half: 1.55, low: -0.06, high: 0.04, square: 2 },
  { x: -1.44, half: 1.1, low: -0.02, high: 0.0, square: 2 },
];
/** Half the span at a station, before the sweep, from its nose at +X. */
export function wingHalf(x: number): number {
  const index = wing.findIndex((station) => station.x <= x);
  const [fore, aft] = [wing[index - 1], wing[index]];
  if (!fore || !aft) return 0;
  return aft.half + ((fore.half - aft.half) * (x - aft.x)) / (fore.x - aft.x);
}

/**
 * How low and how high the hull reaches at a place in its own frame, `x` to starboard and `z`
 * astern, or null where there is only water. For whoever swims round it, so it is a little generous.
 */
export function hullOver(x: number, z: number): readonly [low: number, high: number] | null {
  const across = Math.abs(x);
  const out = Math.max(0, across - WING.root);
  let [low, high] = [Infinity, -Infinity];
  const add = (row: readonly Station[], x: number, up: number) => {
    if (x > (row[0]?.x ?? 0) || x < (row.at(-1)?.x ?? 0)) return;
    const section = sectionAt(row, x);
    if (across >= section.half) return;
    const middle = (section.low + section.high) / 2;
    const thick = section.high - middle;
    const half = thick * reach(across / section.half, section.square ?? 3);
    low = Math.min(low, middle - half + up);
    high = Math.max(high, middle + half + up);
  };
  add(wing, -z + out * out * wingSweep, out * out * WING.lift);
  add(pod, -z, 0);
  // The glass.
  if (across < 0.72 && z > -1.3 && z < 1.62) high = Math.max(high, 1.12);
  for (const [dx, dy, dz] of DUCTS)
    if (Math.abs(x - dx) < 0.4 && Math.abs(z - dz) < 0.56) {
      low = Math.min(low, dy - 0.4);
      high = Math.max(high, dy + 0.4);
    }
  return low < high ? [low, high] : null;
}

function wings(): Forge {
  const f = new Forge(0);
  shell(f, wing, ring(0, Math.PI * 2, 56), (x, _y, z, angle) => {
    // Columns follow the outline, so a stripe along the leading edge is a pair of columns.
    const rise = Math.sin(angle);
    if (x < -1.25) return rise > 0 ? seal : slate;
    if (rise < -0.12) return slate;
    if (rise < 0.12) return seal;
    if (rise < 0.36) return accent;
    return Math.abs(z) > 1.9 ? pale : ivory;
  });
  // Nothing of the wing crosses the cabin: it ends between the skin of the pod and its lining.
  const root = (x: number) => podHalf(x) - 0.025;
  const outer = new Forge(0).graft(f, (point) =>
    Math.abs(point[2]) < root(point[0]) ? null : point,
  );
  return new Forge(0).graft(outer, ([x, y, z]) => {
    const wide = Math.max(root(x), Math.abs(z));
    const section = wing.find((station) => station.x === x);
    if (!section || wide === Math.abs(z) || wide > section.half) return lift([x, y, z]);
    // It stays on the wing on its way out there, or the skin would have a fold in it.
    const { low, high, half } = section;
    const thick = ((high - low) / 2) * Math.sqrt(1 - (wide / half) ** 2);
    const middle = (low + high) / 2;
    return lift([x, middle + Math.sign(y - middle) * thick, Math.sign(z) * wide]);
  });
}

function duct(): Forge {
  const f = new Forge(0);
  const radii: readonly (readonly [number, number])[] = [
    [0.52, 0.3],
    [0.48, 0.35],
    [0.36, 0.385],
    [0.05, 0.39],
    [-0.28, 0.35],
    [-0.42, 0.315],
  ];
  const outer = radii.map(([x, r]) => ({ x, half: r, low: -r, high: r, square: 2 }));
  shell(f, outer, round, (x, y) =>
    x > 0.4 ? accent : y < -0.12 ? slate : x < -0.3 ? seal : ivory,
  );
  const inner = radii.map(([x, r], i) => {
    const bore = i === 0 ? r - 0.005 : i === radii.length - 1 ? r - 0.012 : 0.3;
    return { x, half: bore, low: -bore, high: bore, square: 2 };
  });
  shell(f, inner, round, () => seal, true);
  const [lip] = outer;
  const [mouth] = inner;
  if (lip && mouth) f.collar(lip, mouth, round, () => accent);
  const [stern, bore] = [outer.at(-1), inner.at(-1)];
  if (stern && bore) f.collar(stern, bore, round, () => seal, -1);
  // The motor sits on three vanes behind the propeller.
  f.tube(deep, 0.05, 0.085, 0.42, 12, { at: [-0.14, 0, 0], turn: [0, 0, 1.571], grain: 0 });
  f.cone(steel, 0.05, 0.1, 12, { at: [-0.4, 0, 0], turn: [0, 0, 1.571], grain: 0 });
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.52;
    f.box(slate, [0.14, 0.02, 0.24], {
      at: [-0.2, 0.19 * Math.sin(a), 0.19 * Math.cos(a)],
      turn: [-a, 0, 0],
      grain: 0,
    });
  }
  return f;
}

/** A square bar from one point to another. */
function bar(f: Forge, tint: number, a: Triple, b: Triple, width: number): void {
  const [dx, dy, dz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const flat = Math.hypot(dx, dz);
  const turn = new Euler().setFromQuaternion(
    new Quaternion().setFromEuler(new Euler(0, -Math.atan2(dz, dx), Math.atan2(dy, flat), 'YZX')),
  );
  f.box(tint, [Math.hypot(flat, dy) + width * 0.4, width, width], {
    at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2],
    turn: [turn.x, turn.y, turn.z],
    grain: 0,
  });
}

function skin(): Forge {
  const f = new Forge(0);
  const paint = (x: number, y: number, z: number, angle: number): number => {
    const s = Math.sin(angle);
    if (s < -0.32) return slate;
    if (s < -0.22) return seal;
    const reach = Math.abs(z);
    if (x > 2.1) return seal;
    if (x > 1.86) return accent;
    if (x > 1.4 && s > 0.9 && reach < 0.16) return accent;
    if (x < -1.7) return seal;
    // The deck under the glass.
    if (x < -0.6 && s > 0.6) return reach < 0.1 ? accent : x > -1.5 ? deep : ivory;
    return y > 0.3 && x < -0.5 ? pale : ivory;
  };
  shell(f, pod.slice(0, FRONT + 1), round, paint);
  // The sides are cut otherwise than the tail is. It reaches under them, so that no crack shows.
  const seam = pod.slice(BACK, BACK + 1).map((station) => ({ ...station, x: station.x + 0.025 }));
  shell(f, [...seam, ...pod.slice(BACK)], round, paint);
  shell(f, noseCap, round, () => seal);
  shell(f, tailCap, round, (x) => (x < -2.17 ? steel : seal));
  // Between them the section is open at the top. The rim is a dark, padded roll.
  const open = ring(Math.PI - EDGE, Math.PI * 2 + EDGE, 26);
  shell(f, pod.slice(FRONT, BACK + 1), open, paint);
  const front = pod[FRONT];
  const back = pod[BACK];
  if (front) {
    // The shelf behind the glass, over the instruments.
    const [x, y] = sectionPoint(front, EDGE);
    f.box(seal, [0.03, 0.05, 1.06], { at: [x, y - 0.01, 0], grain: 0 });
  }
  const rim: Triple[] = [];
  for (const x of [1.3, 1.05, 0.8, 0.5, 0.2, -0.1, -0.4, -0.62, -0.95, -1.4, STERN])
    rim.push(canopyPoint(x, 0));
  for (let i = 0; i + 1 < rim.length; i++) {
    const [a, b] = [rim[i], rim[i + 1]];
    if (!a || !b) continue;
    for (const side of [1, -1])
      bar(f, seal, [a[0], a[1], a[2] * side], [b[0], b[1], b[2] * side], 0.055);
  }
  // Two bows, over the seat and behind it.
  for (const [x, width] of [
    [0.02, 0.042],
    [-0.6, 0.042],
  ] as const) {
    const steps = 18;
    for (let i = 0; i < steps; i++) {
      const a = canopyPoint(x, i / steps);
      const b = canopyPoint(x, (i + 1) / steps);
      const length = Math.hypot(b[1] - a[1], b[2] - a[2]);
      f.box(seal, [width, 0.03, length + 0.012], {
        at: [x, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2],
        turn: [Math.atan2(-(b[1] - a[1]), b[2] - a[2]), 0, 0],
        grain: 0,
      });
    }
  }
  for (const side of [0, 1]) {
    // Struts lead from the nose to the bow overhead, and frame the view between them.
    const steps = 9;
    const along = (t: number) => {
      const across = 0.05 + 0.27 * t;
      return canopyPoint(1.1 - 1.08 * t, side ? 1 - across : across);
    };
    for (let i = 0; i < steps; i++) bar(f, seal, along(i / steps), along((i + 1) / steps), 0.026);
    // Two more run from the bow behind the seat down to where the glass ends.
    const aft = (t: number) => {
      const across = 0.32 - 0.12 * t;
      return canopyPoint(-0.6 + (STERN + 0.6) * t, side ? 1 - across : across);
    };
    for (let i = 0; i < steps; i++) bar(f, seal, aft(i / steps), aft((i + 1) / steps), 0.026);
  }
  if (back) {
    // The wall behind the seat, from the floor up to the deck. It is seen from both sides.
    const x = -0.605;
    const middle: Triple = [x, 0, 0];
    const edge = round.map((angle): Triple => {
      const [, y, z] = sectionPoint(back, angle);
      return [x, y > 0 ? y : y * 0.97, z * 0.97];
    });
    for (let i = 0; i + 1 < edge.length; i++) {
      const [a, b] = [edge[i], edge[i + 1]];
      if (a && b) f.quad(middle, a, b, middle, [deep]).quad(middle, b, a, middle, [deep]);
    }
  }
  return f;
}

/** One motor in its duct, with the keel fin that stands on it. The propeller turns at its middle. */
function nacelle(): Forge {
  const f = duct();
  f.panel(
    accent,
    [0.34, 0.34, 0.03],
    { at: [-0.2, 0.48, 0.08], turn: [0.32, 0, 0.42], grain: 0 },
    0.012,
  );
  f.panel(
    seal,
    [0.12, 0.36, 0.034],
    { at: [-0.32, 0.51, 0.09], turn: [0.32, 0, 0.42], grain: 0 },
    0.012,
  );
  return f;
}

/** Everything of the hull but its motors. */
function body(): Forge {
  const f = skin();
  f.graft(wings(), (point) => point);
  for (const side of [-1, 1]) {
    // Lamp pods at the wing roots.
    f.tube(seal, 0.13, 0.1, 0.24, 16, {
      at: [1.2, -0.1, side * 0.92],
      turn: [0, 0, -1.571],
      grain: 0,
    });
    f.hoop(steel, 0.125, 0.014, 18, {
      at: [1.32, -0.1, side * 0.92],
      turn: [0, 1.571, 0],
      grain: 0,
    });
    // Skids, so that it can sit on sand without grinding its belly.
    f.panel(seal, [1.5, 0.07, 0.1], { at: [0.1, -0.74, side * 0.5], grain: 0 }, 0.03);
    for (const x of [0.6, -0.4])
      f.box(steel, [0.08, 0.2, 0.05], {
        at: [x, -0.62, side * 0.48],
        turn: [side * -0.2, 0, 0],
        grain: 0,
      });
    // Hatches: the hold behind, and the module bay between the wing and the pod.
    f.panel(steel, [0.4, 0.02, 0.3], { at: [-0.72, 0.17, side * 1.15], grain: 0 }, 0.01);
    f.box(seal, [0.05, 0.03, 0.14], { at: [-0.58, 0.185, side * 1.15], grain: 0 });
  }
  // The tail is a long sounding boom.
  f.tube(seal, 0.02, 0.05, 0.8, 8, { at: [-2.5, -0.03, 0], turn: [0, 0, 1.571], grain: 0 });
  f.tube(accent, 0.045, 0.045, 0.07, 10, { at: [-2.46, -0.03, 0], turn: [0, 0, 1.571], grain: 0 });
  f.rock(steel, 0.045, { at: [-2.92, -0.03, 0], grain: 0 }, 1);
  return f;
}

/** Floor and side linings follow the pod, a little inside it. */
const lining: readonly Station[] = pod.slice(FRONT, BACK + 1).map((station) => ({
  ...station,
  half: station.half - 0.05,
  low: station.low + 0.08,
}));
/** A section somewhere between two others. */
function sectionAt(stations: readonly Station[], x: number): Station {
  const next = Math.max(
    1,
    stations.findIndex((station) => station.x <= x),
  );
  const [a, b] = [stations[next - 1], stations[next]];
  if (!a || !b) throw new Error('No section there');
  const t = Math.max(0, Math.min(1, (a.x - x) / (a.x - b.x)));
  const mix = (from: number, to: number) => from + (to - from) * t;
  return {
    x,
    half: mix(a.half, b.half),
    low: mix(a.low, b.low),
    high: mix(a.high, b.high),
    square: mix(a.square ?? 3, b.square ?? 3),
  };
}
/** How far a section goes one way, for how far off its middle a point is the other way. */
const reach = (off: number, square: number) =>
  Math.max(0, 1 - Math.min(1, Math.abs(off)) ** square) ** (1 / square);

const shape = {
  wall(x: number, y: number): number {
    const { half, low, high, square = 3 } = sectionAt(lining, x);
    return half * reach((y - (low + high) / 2) / ((high - low) / 2), square);
  },
  deck(x: number, z: number): number {
    const { half, low, high, square = 3 } = sectionAt(pod, x);
    return (low + high) / 2 + ((high - low) / 2) * reach(z / half, square);
  },
  canopy: canopyPoint,
};

/** The lining, the seat and the main console, before anything is fitted to them. */
function tub(): Forge {
  const f = new Forge(0);
  shell(
    f,
    lining,
    ring(Math.PI - EDGE, Math.PI * 2 + EDGE, 26),
    (_x, y) => (y > 0.16 ? cloth : y > 0.1 ? accent : deep),
    true,
  );
  const [bow] = lining;
  const point: Station = { x: 1.29, half: 0.01, low: -0.13, high: -0.11 };
  if (bow) f.collar({ ...bow, x: 1.29 }, point, round, () => deep, -1);
  // Seat.
  f.panel(
    seal,
    [0.14, 0.54, 0.46],
    { at: [-0.37, 0.06, 0], turn: [0, 0, 0.16], grain: 0.02 },
    0.06,
  );
  f.panel(
    cloth,
    [0.1, 0.44, 0.32],
    { at: [-0.29, 0.07, 0], turn: [0, 0, 0.16], grain: 0.02 },
    0.04,
  );
  // Low behind the neck, so that it does not hide the head from behind.
  f.panel(seal, [0.07, 0.09, 0.2], { at: [-0.44, 0.52, 0], turn: [0, 0, 0.16], grain: 0 }, 0.03);
  for (const side of [-1, 1])
    f.tube(steel, 0.009, 0.009, 0.22, 8, {
      at: [-0.417, 0.39, side * 0.06],
      turn: [0, 0, 0.16],
      grain: 0,
    });
  f.panel(cloth, [0.5, 0.14, 0.52], { at: [-0.04, -0.22, 0], turn: [0, 0, 0.1], grain: 0 }, 0.05);
  // Main console: a hooded face that leans away from the pilot and stays under the horizon.
  const lean = -0.62;
  f.panel(seal, [0.4, 0.045, 0.72], { at: [0.92, 0.315, 0], turn: [0, 0, -0.2], grain: 0 }, 0.02);
  f.box(accent, [0.012, 0.014, 0.44], { at: [0.722, 0.358, 0], grain: 0 });
  f.panel(deep, [0.07, 0.31, 0.5], { at: [0.765, 0.17, 0], turn: [0, 0, lean], grain: 0 }, 0.02);
  for (const side of [-1, 1])
    f.panel(
      slate,
      [0.1, 0.33, 0.05],
      { at: [0.75, 0.165, side * 0.255], turn: [0, 0, lean], grain: 0 },
      0.02,
    );
  f.panel(seal, [0.5, 0.36, 0.3], { at: [1.0, -0.04, 0], grain: 0 }, 0.05);
  return f;
}

/** A column to steer with. +X is still forward, and its pivot is at the origin. */
export function grip(): Forge {
  const f = new Forge(0);
  f.rock(seal, 0.05, { grain: 0 }, 1);
  f.tube(steel, 0.012, 0.016, 0.12, 8, { at: [0, 0.05, 0], grain: 0 });
  f.tube(seal, 0.02, 0.023, 0.13, 10, { at: [-0.005, 0.14, 0], turn: [0, 0, 0.1], grain: 0 });
  f.panel(accent, [0.03, 0.018, 0.026], { at: [-0.012, 0.212, 0], grain: 0 }, 0.006);
  return f;
}

/** One section of the wings at any place along them, a little prouder than they are. */
function proud(x: number, by: number): Station {
  const aft = Math.max(
    1,
    wing.findIndex((station) => station.x <= x),
  );
  const [a, b] = [wing[aft - 1], wing[aft]];
  if (!a || !b) throw new Error('No wing there');
  const t = (a.x - x) / (a.x - b.x);
  const mix = (from: number, to: number) => from + (to - from) * t;
  return {
    x,
    half: mix(a.half, b.half) + by,
    low: mix(a.low, b.low) - by,
    high: mix(a.high, b.high) + by,
    square: 2,
  };
}
/** Where the lights of the wing tips begin and end, and how far they come up over the edge. */
const [TIP_FORE, TIP_AFT, TIP_OVER] = [-0.44, -0.92, 0.24];

function glowing(f: Forge): Forge {
  for (const side of [-1, 1]) {
    f.tube(0xfff4dc, 0.112, 0.112, 0.012, 18, {
      at: [1.318, -0.1, side * 0.92],
      turn: [0, 0, 1.571],
      grain: 0,
    });
    // Running lights at the wing tips, one colour each so that a turn can be read from outside.
    // They are let into the edge, so they run round with it and lie as steep as the wing does.
    const tip = new Forge(0);
    const along = ring(TIP_FORE, TIP_AFT, 8).map((x, i) => proud(x, i % 8 ? 0.012 : -0.01));
    const over = side > 0 ? ring(0, TIP_OVER, 4) : ring(Math.PI - TIP_OVER, Math.PI, 4);
    shell(tip, along, over, () => (side > 0 ? 0x7dffd0 : 0xff8a5c));
    f.graft(tip, lift);
  }
  f.box(0x6fe8d2, [0.05, 0.05, 0.05], { at: [-2.92, 0.02, 0], grain: 0 });
  return f;
}

function canopy(): BufferGeometry {
  const positions: number[] = [];
  // As far as the bow behind the seat, and on from there to the stern.
  const fore = 14;
  const rows = fore + 10;
  const columns = 24;
  const at = (row: number, column: number) =>
    canopyPoint(
      row <= fore
        ? 1.3 - (1.92 * row) / fore
        : -0.62 + ((STERN + 0.62) * (row - fore)) / (rows - fore),
      column / columns,
    );
  for (let row = 0; row < rows; row++)
    for (let column = 0; column < columns; column++) {
      const [a, b, c, d] = [
        at(row, column),
        at(row + 1, column),
        at(row + 1, column + 1),
        at(row, column + 1),
      ];
      positions.push(...a, ...c, ...b, ...a, ...d, ...c);
    }
  const pane = positions.length;
  // The bowl of the compass is of the same glass.
  const bowl = new SphereGeometry(COMPASS.bowl, 18, 9, 0, Math.PI * 2, 0, 2.05).toNonIndexed();
  positions.push(...bowl.translate(...COMPASS.at).getAttribute('position').array);
  bowl.dispose();
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  // Normals come from the shape itself, so that a dome of flat cells shades like one pane.
  const normals: number[] = [];
  for (let i = 0; i < positions.length; i += 3) {
    const [px = 0, py = 0, z = 0] = positions.slice(i, i + 3);
    const [cx, cy] = i < pane ? [0.25, 0.1] : COMPASS.at;
    const x = (px - cx) * (i < pane ? 0.42 : 1);
    const y = py - cy;
    const length = Math.hypot(x, y, z) || 1;
    normals.push(x / length, y / length, z / length);
  }
  geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  return geometry;
}

function rotor(): Forge {
  const f = new Forge(0);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    f.box(0xb9c6cc, [0.012, 0.22, 0.09], {
      at: [0, 0.17 * Math.cos(a), 0.17 * Math.sin(a)],
      turn: [a, 0.6, 0],
      grain: 0.03,
    });
  }
  f.rock(accent, 0.07, { grain: 0 }, 1);
  return f;
}

/** Metres that the stream behind a motor reaches at full power. */
const STREAM = 3.4;
/**
 * A disc where the blades are and a long open cone behind it, already facing -Z. The texture runs
 * round it and then along it. The disc has the first tenth of the way along to itself.
 */
function wash(): BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const steps = 28;
  const strip = (rings: readonly (readonly [radius: number, z: number, along: number])[]) => {
    for (let row = 0; row + 1 < rings.length; row++)
      for (let i = 0; i < steps; i++) {
        const corner = (turn: number, ring: (typeof rings)[number] | undefined) => {
          const [radius = 0, z = 0, along = 0] = ring ?? [];
          const angle = (turn / steps) * Math.PI * 2;
          positions.push(Math.cos(angle) * radius, Math.sin(angle) * radius, z);
          uvs.push(turn / steps, along);
        };
        const [near, far] = [rings[row], rings[row + 1]];
        corner(i, near);
        corner(i + 1, far);
        corner(i, far);
        corner(i, near);
        corner(i + 1, near);
        corner(i + 1, far);
      }
  };
  strip([
    [0.05, 0.03, 0],
    [0.17, 0.03, 0.05],
    [0.29, 0.03, 0.09],
  ]);
  strip(
    [0, 0.12, 0.28, 0.5, 0.75, 1].map((t) => [
      0.25 + 0.05 * Math.sin(t * 5) + 0.16 * t,
      0.34 + STREAM * t,
      0.1 + 0.9 * t,
    ]),
  );
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geometry.computeBoundingSphere();
  return geometry;
}

/** A sloping pane on the console, facing the pilot. */
function screen(): BufferGeometry {
  const half = 0.21;
  const [lowX, lowY] = [0.65, 0.088];
  const [highX, highY] = [0.807, 0.308];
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

/** The same part for the other side, still facing outwards. */
function mirror(source: BufferGeometry): BufferGeometry {
  const geometry = source.clone();
  for (const name of ['position', 'normal', 'color'] as const) {
    const from = source.getAttribute(name);
    const to = geometry.getAttribute(name);
    const flip = name === 'color' ? 1 : -1;
    for (let i = 0; i < from.count; i++) {
      const j = i - (i % 3) + ((3 - (i % 3)) % 3);
      to.setXYZ(i, from.getX(j) * flip, from.getY(j), from.getZ(j));
    }
  }
  geometry.computeBoundingSphere();
  return geometry;
}

/** What of it takes paint, by the colour that it left the yard in. 0 is left as it is. */
const COATS = [ivory, pale, accent].map((tint) => new Color(tint));
function primed(geometry: BufferGeometry): BufferGeometry {
  const colours = geometry.getAttribute('color');
  const coats = new Float32Array(colours.count);
  for (let i = 0; i < coats.length; i++)
    coats[i] =
      1 +
      COATS.findIndex(
        ({ r, g, b }) =>
          Math.abs(r - colours.getX(i)) +
            Math.abs(g - colours.getY(i)) +
            Math.abs(b - colours.getZ(i)) <
          1e-3,
      );
  geometry.setAttribute('coat', new BufferAttribute(coats, 1));
  return geometry;
}

const face = (geometry: BufferGeometry): BufferGeometry => {
  geometry.rotateY(Math.PI / 2);
  geometry.computeBoundingSphere();
  return geometry;
};
/** The cabin with nothing fitted to it, for a wreck. */
export const strippedCabin = (): BufferGeometry => face(tub().buildSmooth(0, 0.6));

let fitted: Pick<MantaParts, 'tub' | 'glow'> | null = null;
/** The first half of the work, for whoever does not want all of it in one frame. */
export function mantaCabin(): Pick<MantaParts, 'tub' | 'glow'> {
  if (fitted) return fitted;
  const [cabin, lights] = [tub(), new Forge(0)];
  fitOut(cabin, lights, shape);
  // Its smallest parts are a few millimetres across.
  fitted = {
    tub: face(cabin.buildSmooth(0, 0.6, 12)),
    glow: face(glowing(lights).buildSmooth(0, 0.6, 12)),
  };
  return fitted;
}

let made: MantaParts | null = null;
/** Built once, the first time a Manta is needed, and shared by every one of them. */
export function mantaParts(): MantaParts {
  if (made) return made;
  const bare = primed(face(body().buildSmooth(0, 0.7)));
  const starboard = primed(face(nacelle().buildSmooth(0, 0.7)));
  const port = mirror(starboard);
  const [portAt, starboardAt] = DUCTS;
  const placed = [
    port.clone().translate(...(portAt ?? [0, 0, 0])),
    starboard.clone().translate(...(starboardAt ?? [0, 0, 0])),
  ];
  const hull = mergeGeometries([bare, ...placed]);
  hull.computeBoundingSphere();
  for (const geometry of placed) geometry.dispose();
  made = {
    hull,
    body: bare,
    starboard,
    port,
    wash: wash(),
    ...mantaCabin(),
    column: face(grip().buildSmooth(0, 0.8)),
    glass: face(canopy()),
    rotor: primed(face(rotor().buildSmooth())),
    screen: face(screen()),
  };
  return made;
}
export function releaseManta(): void {
  if (made) for (const geometry of Object.values(made)) (geometry as BufferGeometry).dispose();
  made = fitted = null;
}
