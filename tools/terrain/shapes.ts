import { blocks, clamp, cracks, mix, noise, roll, rough, smooth } from './noise';

const { abs, cos, hypot, max, min, sin, sqrt } = Math;

/** Least and most of x, y and z. */
export type Box = readonly [number, number, number, number, number, number];
/** What the surface is made of, where a shape knows better than the slope and the damp do. */
export const PAINTS = [
  'none',
  'sand',
  'gravel',
  'soil',
  'rock',
  'moss',
  'salt',
  'ash',
  'mud',
  // The smooth face of rock that is cut and not broken.
  'cut',
] as const;
export type Paint = (typeof PAINTS)[number];

/**
 * One piece of the land: rock put there, or rock taken away. `d` is in metres, below zero inside
 * the shape. Pieces apply in the order they are listed, so later ones win.
 */
export interface Piece {
  readonly add: boolean;
  /** Metres over which it runs into what is there already. */
  readonly k: number;
  readonly box: Box;
  readonly d: (x: number, y: number, z: number) => number;
  readonly paint?: Paint;
}
export type P3 = readonly [x: number, y: number, z: number];
export type P2 = readonly [x: number, z: number];

export function smin(a: number, b: number, k: number): number {
  if (k <= 0) return a < b ? a : b;
  const h = max(k - abs(a - b), 0) / k;
  return min(a, b) - h * h * k * 0.25;
}
export const smax = (a: number, b: number, k: number) => -smin(-a, -b, k);

/** Metres from the edge of an outline, below zero inside it. */
export function outline(edge: readonly P2[], x: number, z: number): number {
  let least = Infinity;
  let within = false;
  let [ax, az] = edge[edge.length - 1] ?? [0, 0];
  for (const [bx, bz] of edge) {
    const dx = bx - ax,
      dz = bz - az;
    const px = x - ax,
      pz = z - az;
    const t = clamp((px * dx + pz * dz) / (dx * dx + dz * dz));
    const ox = px - t * dx,
      oz = pz - t * dz;
    least = min(least, ox * ox + oz * oz);
    if (az > z !== bz > z && x < ax + ((z - az) / (bz - az)) * dx) within = !within;
    ax = bx;
    az = bz;
  }
  return within ? -sqrt(least) : sqrt(least);
}

/**
 * How a bare rock face stands in and out: hard beds jut over soft ones, and joints split them into
 * blocks. In metres, about -1 to 1. `soft` beds are the ones that caves and overhangs form in.
 */
export function face(x: number, y: number, z: number): number {
  const old = oldRock(x, y, z);
  if (old >= 1) return oldFace(x, y, z);
  const newer = laterFace(x, y, z);
  return old > 0 ? mix(newer, oldFace(x, y, z), old) : newer;
}

/** How much a place belongs to the dry land of the first region, 0 to 1. */
export function oldRock(x: number, y: number, z: number): number {
  // The rocks out in the bay belong to the sea, and a ship passes close by them.
  const north = x > -72 && x < 50 ? -32 : -118;
  if (y < -3.5 || x > 150 || z > 398 || x < -440 || z < north) return 0;
  return (
    smooth(y, -3.5, -0.5) *
    smooth(x, -440, -425) *
    (1 - smooth(x, 140, 150)) *
    smooth(z, north, north + 10) *
    (1 - smooth(z, 380, 398))
  );
}

/**
 * The beds of the first land, as [which one, how far up in it from 0 to 1]. No two are as thick as
 * each other. land-relief.ts draws the same beds, so that what stands out has a colour of its own.
 */
export function bedAt(x: number, y: number, z: number): readonly [bed: number, up: number] {
  const level = y + 0.05 * x - 0.07 * z + 0.5 * noise(x / 21, 5, z / 21);
  const count = level * 0.42 + 0.9 * sin(level * 0.23) + 0.32 * sin(level * 0.71 + 1.3);
  const bed = Math.floor(count);
  return [bed, count - bed];
}
/** How hard a bed is, 0 to 1. The same number picks its colour in land-relief.ts. */
export function hardness(bed: number): number {
  // Whole numbers in and nothing large in between, so that a graphics card gets the same.
  const v = bed * (bed * 0.1031 + 0.7549);
  return v - Math.floor(v);
}

/**
 * The faces of the first land. A few hard beds stand out as ledges, and the soft ones between them
 * have gone back. Along a wall the ledges come and go, and wide joints part it into buttresses.
 */
function oldFace(x: number, y: number, z: number): number {
  const [bed, up] = bedAt(x, y, z);
  const own = hardness(bed),
    under = hardness(bed - 1);
  const hard = mix(under, own, smooth(up, 0, 0.22));
  const ledges = smooth(noise(x / 26, 6 + y / 40, z / 26), -0.45, 0.35);
  const block = blocks((0.82 * x + 0.57 * z) / 5.6, y / 9.5, (0.82 * z - 0.57 * x) / 7.2);
  return (
    (0.5 + 1.5 * ledges) * (0.5 - hard) +
    0.7 * (0.5 - block) +
    0.7 * rough(x / 12, y / 17, z / 12) +
    // Thin sheets inside the beds, where the ledges are.
    0.3 * (0.4 + ledges) * noise(x / 15, 2.1 * (y + 0.05 * x - 0.07 * z), z / 15)
  );
}

/** And those of everything that was found after it. */
function laterFace(x: number, y: number, z: number): number {
  const level = y + 0.05 * x - 0.07 * z + 1.3 * noise(x / 37, 5, z / 37);
  const bed = level / 3.4;
  const part = bed - Math.floor(bed);
  // A thick bed, then a thinner one that weathers back.
  const jut = smooth(part, 0.02, 0.1) * (1 - smooth(part, 0.62, 0.72));
  const block = blocks((0.82 * x + 0.57 * z) / 3.1, y / 4.2, (0.82 * z - 0.57 * x) / 4.3);
  return 0.62 * (0.55 - jut) + 0.85 * (0.5 - block) + 0.55 * rough(x / 7, y / 9, z / 7);
}

const pad = ([a, b, c, d, e, f]: Box, by: number): Box => [
  a - by,
  b - by,
  c - by,
  d + by,
  e + by,
  f + by,
];
function around(
  points: readonly (readonly (number | undefined)[])[],
  reach: (i: number) => number,
): Box {
  const box: [number, number, number, number, number, number] = [
    Infinity,
    Infinity,
    Infinity,
    -Infinity,
    -Infinity,
    -Infinity,
  ];
  points.forEach((p, i) => {
    const r = reach(i);
    for (const k of [0, 1, 2] as const) {
      box[k] = min(box[k], (p[k] ?? 0) - r);
      box[k + 3] = max(box[k + 3] ?? 0, (p[k] ?? 0) + r);
    }
  });
  return box;
}

/**
 * How the edge of a big block of rock strays from a drawn line, in metres. Rock parts along two sets
 * of joints, so whole buttresses stand proud and whole bays are missing, with corners in between.
 * Water widens some of the joints into clefts.
 */
function ragged(x: number, z: number): number {
  const u = 0.91 * x + 0.42 * z + 3 * noise(x / 23, 12, z / 23),
    v = 0.91 * z - 0.42 * x + 3 * noise(x / 23, 13, z / 23);
  const buttress = blocks(u / 17, 0.5, v / 12) - 0.5;
  const cleft = smooth(abs(noise(u / 24, 14, v / 31)), 0.1, 0);
  return 5 * rough(x / 52, 3, z / 52) + 6.4 * buttress + 3.4 * cleft;
}

/** A tableland: an outline with a level top, sheer sides, and a softer bed that is worn back. */
export function mesa(
  edge: readonly P2[],
  {
    top,
    foot,
    soft = [],
    wander = 1,
    round = 1.2,
    k = 1.5,
    steep = 0.12,
    root = foot,
    broken,
    paint,
  }: {
    top: number | ((x: number, z: number) => number);
    foot: number;
    /** How far down it really goes, where the ground beside it has been lowered since. */
    root?: number;
    /** Beds worn back: level of the middle, half its height, and how many metres deep. */
    soft?: readonly (readonly [level: number, half: number, deep: number])[];
    /** How far the edge strays from its outline. */
    wander?: number;
    round?: number;
    k?: number;
    /** Metres that the side leans back for each metre up. */
    steep?: number;
    /** How far the beds step in and out where a joint runs down through them, which is a flat wall otherwise. */
    broken?: (x: number, y: number, z: number) => number;
    paint?: Paint;
  },
): Piece {
  const level = typeof top === 'number' ? () => top : top;
  let high = -Infinity;
  let [x0, z0, x1, z1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, z] of edge) {
    high = max(high, level(x, z));
    x0 = min(x0, x);
    x1 = max(x1, x);
    z0 = min(z0, z);
    z1 = max(z1, z);
  }
  high += 6;
  return {
    add: true,
    k,
    box: pad([x0, root, z0, x1, high, z1], 6 + 8 * wander),
    ...(paint && { paint }),
    d(x, y, z) {
      const step = broken?.(x, y, z) ?? 0;
      const out = step > 0 ? step * face(x, y, z) : 0;
      const flat = outline(edge, x, z) + wander * ragged(x + 0.49 * out, z + 1.33 * out);
      const over = y - level(x, z) - 0.35 * noise(x / 9, 1, z / 9) - 0.6 * noise(x / 27, 2, z / 27);
      if (flat > 14 || (flat < -14 && over < -9)) return max(flat, over);
      let side = flat + (y - foot) * steep;
      for (const [middle, half, deep] of soft) {
        const wave = 1 + 0.5 * noise(x / 19, 9, z / 19);
        side +=
          deep * wave * (1 - smooth(abs(y - middle - 0.8 * noise(x / 31, 7, z / 31)), 0, half));
      }
      side += face(x, y, z);
      return max(smax(side, over, round), root - y);
    },
  };
}

/**
 * What has come off a cliff and lies at the foot of it, on the open ground: fans where the wall is
 * broken, nothing at all where it is whole.
 */
export function scree(
  edge: readonly P2[],
  ground: (x: number, z: number) => number,
  {
    high,
    wander = 1,
    steep = 0.12,
    clear = () => 0,
    paint,
  }: {
    /** The highest that it reaches up the wall. */
    high: number;
    wander?: number;
    steep?: number;
    /** 1 where there must be none of it. */
    clear?: (x: number, z: number) => number;
    paint?: Paint;
  },
): Piece {
  let [x0, y0, z0, x1, y1, z1] = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (const [x, z] of edge) {
    const y = ground(x, z);
    [x0, y0, z0] = [min(x0, x), min(y0, y), min(z0, z)];
    [x1, y1, z1] = [max(x1, x), max(y1, y), max(z1, z)];
  }
  const LIES = 0.58;
  const known = new Map<number, number>();
  /** The level of its surface. */
  const top = (x: number, z: number) => {
    const out = outline(edge, x, z) + wander * ragged(x, z);
    if (out > high / LIES + 3) return -Infinity;
    const lie = ground(x, z);
    // A fan spreads from under every cleft. Between two of them there is a little at most.
    const fan = smooth(noise(x / 25, 51, z / 25) + 0.35 * noise(x / 9, 52, z / 9), -0.15, 0.5);
    const much = high * (0.12 + 0.88 * fan) * (1 - clear(x, z)) * smooth(lie, 0.6, 3);
    const far = max(0, out + 1.2 + steep * 3);
    // Steep under the wall, and it runs out flat.
    const rise = much - LIES * far + 0.012 * far * far;
    // None inside the rock, and none at all where it is clear.
    const none = 8 * max(smooth(-out, 3, 8), 1 - smooth(much, 0, 0.5));
    return (
      lie -
      0.9 -
      none +
      smax(0, rise + 0.9 * min(1, much), 1.6) +
      0.22 * rough(x / 4.2, 53, z / 4.2)
    );
  };
  return {
    add: true,
    k: 1.1,
    box: [
      x0 - high * 2 - 6,
      y0 - 8,
      z0 - high * 2 - 6,
      x1 + high * 2 + 6,
      y1 + high + 6,
      z1 + high * 2 + 6,
    ],
    ...(paint && { paint }),
    d(x, y, z) {
      const whole = Number.isInteger(x) && Number.isInteger(z);
      const key = (x + 4096) * 8192 + z + 4096;
      let level = whole ? known.get(key) : undefined;
      if (level === undefined) {
        level = top(x, z);
        if (whole) known.set(key, level);
      }
      return level === -Infinity ? 9 : max((y - level) * 0.87, level - 12 - y);
    },
  };
}

/** Points along the floor of a way: where it is, half its width, and its height where roofed. */
export type Step = readonly [x: number, y: number, z: number, half: number, high?: number];

function nearest(points: readonly Step[], x: number, z: number, out: Float64Array): void {
  let least = Infinity;
  let previous = points[0];
  for (let i = 1; i < points.length; i++) {
    const a = previous,
      b = points[i];
    previous = b;
    if (!a || !b) continue;
    const dx = b[0] - a[0],
      dz = b[2] - a[2];
    const t = clamp(((x - a[0]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz || 1));
    const ox = x - a[0] - t * dx,
      oz = z - a[2] - t * dz;
    const off = sqrt(ox * ox + oz * oz);
    const half = mix(a[3], b[3], t);
    if (off - half < least) {
      least = off - half;
      out[0] = off;
      out[1] = mix(a[1], b[1], t);
      out[2] = half;
      out[3] = mix(a[4] ?? 3, b[4] ?? 3, t);
    }
  }
}
const found = new Float64Array(4);

/** A passage with a level floor and an arched roof. */
export function passage(
  points: readonly Step[],
  { wild = 0.7, k = 0.8, paint }: { wild?: number; k?: number; paint?: Paint } = {},
): Piece {
  const reach = points.map(([, , , half, high = 3]) => max(half, high) + 2 + wild);
  return {
    add: false,
    k,
    box: around(points, (i) => reach[i] ?? 0),
    ...(paint && { paint }),
    d(x, y, z) {
      nearest(points, x, z, found);
      const [off = 0, floor = 0, half = 1, high = 3] = found;
      const u = off / half,
        v = max(0, y - floor) / high;
      const ring = (u ** 2.6 + v ** 2.6) ** (1 / 2.6) - 1;
      let wall = ring * min(half, high);
      if (abs(wall) < 4 && wild > 0)
        wall += wild * (0.7 * rough(x / 4.6, y / 3.7, z / 4.6) + 0.5 * face(x, y, z));
      const bed = floor - y + 0.22 * wild * noise(x / 3.1, 4, z / 3.1);
      return smax(wall, bed, 0.5);
    },
  };
}

/** An open cutting: a level floor with sides that lean back, up to the sky. */
export function cutting(
  points: readonly Step[],
  {
    lean = 0.35,
    wild = 0.8,
    k = 0.8,
    top = 60,
    belly = 0,
    paint,
  }: {
    /** Metres that each side leans back for a metre up. Below zero it closes over. */
    lean?: number;
    wild?: number;
    k?: number;
    top?: number;
    /** Metres that running water has worn the sides back, just above the floor. */
    belly?: number;
    paint?: Paint;
  } = {},
): Piece {
  const [x0, y0, z0, x1, , z1] = around(points, () => 0);
  const most = max(...points.map(([, , , half]) => half));
  const wide = most + max(0, lean) * (top - y0) + belly + 3 + 2 * wild;
  return {
    add: false,
    k,
    box: [x0 - wide, y0 - 3, z0 - wide, x1 + wide, top, z1 + wide],
    ...(paint && { paint }),
    d(x, y, z) {
      nearest(points, x, z, found);
      const [off = 0, floor = 0, half = 1] = found;
      const up = y - floor;
      let wall = (off - half - max(0, up) * lean) / sqrt(1 + lean * lean);
      if (belly) wall -= belly * smooth(up, -1, 1) * (1 - smooth(up, 1.6, 4.6));
      if (abs(wall) < 5 && wild > 0) wall += wild * face(x, y, z);
      const bed = floor - y + 0.2 * wild * noise(x / 3.3, 4, z / 3.3);
      return smax(wall, bed, 0.6);
    },
  };
}

/** Rock heaped or left standing under a way, so that it carries across whatever is there. */
export function causeway(
  points: readonly Step[],
  {
    lean = 0.5,
    wild = 0.6,
    k = 0.9,
    foot = -60,
    paint,
  }: { lean?: number; wild?: number; k?: number; foot?: number; paint?: Paint } = {},
): Piece {
  const [x0, y0, z0, x1, y1, z1] = around(points, () => 0);
  const most = max(...points.map(([, , , half]) => half));
  const low = max(foot, y0 - 40);
  const wide = most + lean * (y1 - low) + 3;
  return {
    add: true,
    k,
    box: [x0 - wide, low - 1, z0 - wide, x1 + wide, y1 + 3, z1 + wide],
    ...(paint && { paint }),
    d(x, y, z) {
      nearest(points, x, z, found);
      const [off = 0, floor = 0, half = 1] = found;
      const down = max(0, floor - y);
      let side = (off - half - down * lean) / sqrt(1 + lean * lean);
      if (abs(side) < 4 && wild > 0) side += wild * smooth(down, 0.2, 1.6) * face(x, y, z);
      return max(smax(side, y - floor + 0.12 * wild * noise(x / 3, 4, z / 3), 0.5), low - y);
    },
  };
}

/** A path on open ground: whatever is above its floor is cut away, and gaps under it are filled. */
export function road(
  points: readonly Step[],
  options: { lean?: number; wild?: number; top?: number; fill?: number; paint?: Paint } = {},
): Piece[] {
  const { lean = 0.55, wild = 0.5, top = 60, fill = 0.7, paint } = options;
  const wider = points.map(([x, y, z, half]): Step => [x, y, z, half + 0.4]);
  return [
    causeway(wider, { lean: fill, wild, ...(paint && { paint }) }),
    cutting(points, { lean, wild, top, ...(paint && { paint }) }),
  ];
}

/** A round hollow or lump. */
export function blob(
  at: P3,
  [rx, ry, rz]: P3,
  {
    add = false,
    turn = 0,
    wild = 0.8,
    k = 1,
    floor = -Infinity,
    paint,
  }: {
    add?: boolean;
    turn?: number;
    wild?: number;
    k?: number;
    /** Level at which a hollow stops, for a floor to stand on. */
    floor?: number;
    paint?: Paint;
  } = {},
): Piece {
  const c = cos(turn),
    s = sin(turn);
  const flat = max(rx, rz) + 2 + wild,
    tall = ry + 2 + wild;
  const least = min(rx, ry, rz);
  return {
    add,
    k,
    box: [at[0] - flat, at[1] - tall, at[2] - flat, at[0] + flat, at[1] + tall, at[2] + flat],
    ...(paint && { paint }),
    d(x, y, z) {
      const px = x - at[0],
        pz = z - at[2];
      const u = (px * c - pz * s) / rx,
        v = (y - at[1]) / ry,
        w = (px * s + pz * c) / rz;
      const far = sqrt(u * u + v * v + w * w);
      // Close to the skin this is metres. Further off it only has to keep its sign.
      const slopeOf = sqrt((u / rx) ** 2 + (v / ry) ** 2 + (w / rz) ** 2) || 1;
      let d = far < 0.2 ? -least * (1 - far) : ((far - 1) * far) / slopeOf;
      if (abs(d) < 4 && wild > 0)
        d += wild * (0.8 * rough(x / 5.2, y / 4.4, z / 5.2) + 0.45 * face(x, y, z));
      return floor === -Infinity ? d : smax(d, floor - y + 0.18 * noise(x / 3.3, 6, z / 3.3), 0.6);
    },
  };
}

/** A hole straight down, wider or narrower at the top than at the bottom. */
export function shaft(
  [x0, z0]: P2,
  {
    floor,
    top,
    low,
    high,
    wild = 1,
    k = 1,
    paint,
  }: {
    floor: number;
    top: number;
    /** Radius at the floor and at the top. */
    low: number;
    high: number;
    wild?: number;
    k?: number;
    paint?: Paint;
  },
): Piece {
  const wide = max(low, high) + 3 + 2 * wild;
  return {
    add: false,
    k,
    box: [x0 - wide, floor - 3, z0 - wide, x0 + wide, top + 1, z0 + wide],
    ...(paint && { paint }),
    d(x, y, z) {
      const t = clamp((y - floor) / (top - floor));
      const turn = noise((x - x0) / 9 + x0, 8, (z - z0) / 9);
      let side = hypot(x - x0, z - z0) - mix(low, high, t) * (1 + 0.16 * turn);
      if (abs(side) < 5) side += wild * face(x, y, z);
      return max(smax(side, floor - y + 0.2 * noise(x / 3, 4, z / 3), 0.7), y - top);
    },
  };
}

/** A round tunnel through anything, at any slope. */
export function bore(
  points: readonly (readonly [x: number, y: number, z: number, r: number])[],
  { wild = 0.6, k = 0.8, paint }: { wild?: number; k?: number; paint?: Paint } = {},
): Piece {
  return {
    add: false,
    k,
    box: around(points, (i) => (points[i]?.[3] ?? 0) + 2 + wild),
    ...(paint && { paint }),
    d(x, y, z) {
      let least = Infinity;
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1],
          b = points[i];
        if (!a || !b) continue;
        const dx = b[0] - a[0],
          dy = b[1] - a[1],
          dz = b[2] - a[2];
        const t = clamp(
          ((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / (dx * dx + dy * dy + dz * dz),
        );
        least = min(
          least,
          hypot(x - a[0] - t * dx, y - a[1] - t * dy, z - a[2] - t * dz) - mix(a[3], b[3], t),
        );
      }
      if (abs(least) < 4 && wild > 0)
        least += wild * (0.7 * rough(x / 4.6, y / 4.6, z / 4.6) + 0.4 * face(x, y, z));
      return least;
    },
  };
}

/** A broken block of rock: a ball cut by flat planes, sunk a little into the ground. */
export function boulder(at: P3, size: number, seed: number, squat = 0.72): Piece {
  const planes: [number, number, number, number][] = [];
  for (let i = 0; i < 9; i++) {
    const y = 1 - (2 * (i + 0.5)) / 9;
    const a = i * 2.39996 + roll(seed, i) * 1.2,
      r = sqrt(1 - y * y);
    planes.push([r * cos(a), y, r * sin(a), 0.68 + 0.3 * roll(seed, i, 2)]);
  }
  const reach = size * 1.1 + 1;
  return {
    add: true,
    k: 0.25,
    box: [at[0] - reach, at[1] - reach, at[2] - reach, at[0] + reach, at[1] + reach, at[2] + reach],
    paint: 'rock',
    d(x, y, z) {
      const u = (x - at[0]) / size,
        v = (y - at[1]) / (size * squat),
        w = (z - at[2]) / size;
      let d = -1;
      for (const [a, b, c, off] of planes) d = max(d, a * u + b * v + c * w - off);
      return d * size * squat + 0.16 * rough(x / 2.3, y / 2.3, z / 2.3);
    },
  };
}

/** Rock split into a pavement of blocks, with cracks between them wide enough to look into. */
export function pavement(
  edge: readonly P2[],
  { top, deep, wide = 0.5, size = 9 }: { top: number; deep: number; wide?: number; size?: number },
): Piece {
  let [x0, z0, x1, z1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, z] of edge) {
    x0 = min(x0, x);
    x1 = max(x1, x);
    z0 = min(z0, z);
    z1 = max(z1, z);
  }
  return {
    add: false,
    k: 0.4,
    box: [x0, top - deep - 3, z0, x1, top + 9, z1],
    d(x, y, z) {
      const inside = outline(edge, x, z);
      const u = x + 1.6 * noise(x / 7, 1, z / 7),
        v = z + 1.6 * noise(x / 7, 2, z / 7);
      const gap = cracks((0.8 * u + 0.6 * v) / size, (0.8 * v - 0.6 * u) / (size * 1.5)) * size;
      const open = wide * (1 + 0.9 * noise(x / 13, 3, z / 13));
      const depth = deep * (0.6 + 0.6 * noise(x / 17, 6, z / 17));
      return max(gap * 0.5 - open, inside * 0.3 + 1, top - depth - y);
    },
  };
}

/** A room cut square, with a little to spare all round for the stones that line it. */
export function chamber(
  [x0, y0, z0]: P3,
  [x1, y1, z1]: P3,
  { spare = 0.5, k = 0.3, paint }: { spare?: number; k?: number; paint?: Paint } = {},
): Piece {
  const half = [(x1 - x0) / 2 + spare, (y1 - y0) / 2 + spare, (z1 - z0) / 2 + spare] as const;
  const at = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2] as const;
  return {
    add: false,
    k,
    box: pad([x0, y0, z0, x1, y1, z1], spare + 1.5),
    ...(paint && { paint }),
    d(x, y, z) {
      const a = abs(x - at[0]) - half[0],
        b = abs(y - at[1]) - half[1],
        c = abs(z - at[2]) - half[2];
      return min(max(a, b, c), 0) + hypot(max(a, 0), max(b, 0), max(c, 0));
    },
  };
}
