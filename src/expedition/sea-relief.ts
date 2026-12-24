import { BufferAttribute, BufferGeometry, Color, Object3D, Sphere, Vector3 } from 'three';
import { CHARTED, type Anchorages } from './anchorages';
import { Slipway, evenly, tints, type Triple } from './horizon-hull';
import { built, place } from './horizon-plan';

/** Metres of sea to a cell of the model, how many there are, and where the first one begins. */
const PITCH = 12;
const { west: WEST, north: NORTH, wide: WIDE, deep: DEEP } = CHARTED;
const [COLUMNS, ROWS] = [WIDE / PITCH, DEEP / PITCH] as const;
const ACROSS = COLUMNS + 1;
const POINTS = ACROSS * (ROWS + 1);
/** Half of the paper that the tray takes, and metres of table to a metre of sea. */
const [ACROSS_PAPER, ALONG_PAPER] = [0.522, 0.53] as const;
const SCALE = 0.945 / WIDE;
/** Where the sea begins on the paper, from the middle of it. The key is printed abaft of it. */
const [LEFT, FORE] = [(-WIDE * SCALE) / 2, 0.018 - ALONG_PAPER] as const;
const AFT = FORE + DEEP * SCALE;
/** Metres above the floor of the tray: the paper that it all stands on, and the ship's waterline. */
const [SHEET, AFLOAT] = [0.002, 0.03] as const;
/** Cells along the side of the largest flat piece. Pieces are halved until they are flat. */
const BLOCK = 8;
/** Metres of model that the surroundings of one flat piece may differ by, for how dark it is. */
const EVEN = 0.0005;
/** Rows read, and blocks laid, in one slice. It keeps a slice to one or two milliseconds. */
const [READ, LAID] = [6, 8] as const;

/** From this height up, in metres, the next sheet of the model lies this high over the tray. */
interface Layer {
  readonly from: number;
  readonly top: number;
  readonly tint: number;
}
/**
 * The steps are close together where most of the sea bed is, and wide apart in the deep. Drawn to
 * scale it would be a flat board with a hole in it.
 */
const layers: readonly Layer[] = [
  { from: -Infinity, top: 0.0035, tint: 0x15344a },
  { from: -280, top: 0.0066, tint: 0x1d465f },
  { from: -180, top: 0.0097, tint: 0x285c78 },
  { from: -100, top: 0.0128, tint: 0x35728e },
  { from: -45, top: 0.0159, tint: 0x4588a1 },
  { from: -19, top: 0.019, tint: 0x5b9fb3 },
  { from: -11.5, top: 0.0221, tint: 0x7db9c4 },
  { from: -7.5, top: 0.0252, tint: 0xa0cfd2 },
  { from: -3.5, top: 0.0283, tint: 0xc4e3dc },
  { from: 0, top: 0.0325, tint: 0xdcc793 },
  { from: 5, top: 0.0365, tint: 0xe3d2a6 },
  { from: 13, top: 0.0405, tint: 0xe9dbb7 },
  { from: 24, top: 0.0449, tint: 0xefe5cc },
  { from: 42, top: 0.0502, tint: 0xf3ecdb },
  { from: 70, top: 0.0565, tint: 0xf8f4ea },
];
const COAST = layers.findIndex(({ from }) => from === 0);
/** Laid over the blue where she can only run on the surface, and where she cannot go at all. */
const [SHOAL, SHUT, HATCH] = [0xc3e2bd, 0xd8c79c, 0xb59b6c] as const;
const PAPER = tints.ivory;
const INK = tints.deep;
/** She is drawn a little longer than she would be, or nobody would find her. Metres of table. */
const SHIP = 0.05;
/** She is moved once she has gone this far: metres of table, and radians. */
const [NUDGE, TURNED] = [0.0004, 0.02] as const;

const lift = (height: number): number => {
  let k = 0;
  while ((layers[k + 1]?.from ?? Infinity) <= height) k++;
  return k;
};

/** What is known of a corner of the model, side by side, so that a cut edge can be found between two. */
const [X, Z, H, WALL, POOR, OVER, WASH, FIELDS] = [0, 1, 2, 3, 4, 5, 6, 7] as const;

/** The part of a flat shape whose height is on one side of a line, corner by corner. */
function cut(from: number[], to: number[], at: number, above: boolean): void {
  to.length = 0;
  for (let i = 0; i < from.length; i += FIELDS) {
    const next = (i + FIELDS) % from.length;
    const [a, b] = [from[i + H] ?? 0, from[next + H] ?? 0];
    if (a >= at === above) for (let c = 0; c < FIELDS; c++) to.push(from[i + c] ?? 0);
    if (a >= at === b >= at) continue;
    const t = (at - a) / (b - a);
    for (let c = 0; c < FIELDS; c++) {
      const [p, q] = [from[i + c] ?? 0, from[next + c] ?? 0];
      to.push(p + (q - p) * t);
    }
  }
}

const pointAt = (i: number, j: number): number =>
  Math.max(0, Math.min(ROWS, j)) * ACROSS + Math.max(0, Math.min(COLUMNS, i));

/** What there is to do, in this order. Each is called until it says that it is done. */
const work = ['read', 'soften', 'shade', 'mark', 'cast', 'print', 'lay', 'join'] as const;

/** The same small unevenness at the same place every time, 0 to 1. */
const speck = (i: number, j: number): number => {
  const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
  return s - Math.floor(s);
};

/**
 * The sea for the chart table: sheets cut along the lines of equal depth and stacked, tinted by
 * hand, with the light from the north-west as on every chart. A brass model of her stands on it.
 * It is put together a slice at a time, and once more whenever land has been seen that was blank.
 */
export class SeaRelief {
  /** What goes into the tray, in metres from the middle of its floor. The same one for good. */
  geometry: BufferGeometry | null = null;
  /** Stands where the brass ship does, in the frame of the room, for whatever belongs beside it. */
  readonly root = new Object3D();
  private readonly tray: Triple;
  private readonly heights = new Float32Array(POINTS);
  /** How much of the water round each point is shut to her, and how much is too shoal to dive in. */
  private readonly shut = new Float32Array(POINTS);
  private readonly shoal = new Float32Array(POINTS);
  /** How high the model stands round each point, and that towards the light. It keeps light off. */
  private readonly over = new Float32Array(POINTS);
  /** The sheet that each point is on, or -1 where nothing is known. */
  private readonly level = new Int8Array(POINTS);
  /** Points that some piece has a corner at. Its neighbours take them into their own edge. */
  private readonly corners = new Uint8Array(POINTS);
  private points = new Float32Array(1 << 17);
  private colours = new Float32Array(1 << 17);
  private filled = 0;
  private ship: Part | null = null;
  private paper: Part | null = null;
  private row = 0;
  private job = 0;
  private blanks = 0;
  private version = -1;
  private readonly put = { x: 0, z: 0, heading: 0 };
  private standing = { x: NaN, z: NaN, heading: NaN };

  constructor(
    private readonly heightAt: (x: number, z: number) => number | null,
    private readonly water: Anchorages,
  ) {
    const [x0, x1, , top, z0, z1] = built.chart;
    this.tray = place([(x0 + x1) / 2, top - 0.044, (z0 + z1) / 2]);
    this.root.name = 'chart-ship';
    this.root.position.set(...this.tray);
  }

  /** Where she is in the world, in metres, and her heading in radians: 0 is north, west is more. */
  place(x: number, z: number, heading: number): void {
    const { put } = this;
    put.x = x;
    put.z = z;
    put.heading = heading;
    this.stand();
  }

  /**
   * Does a slice of the work, a millisecond or two. True as soon as there is something to lay. It is
   * worth going on with while somebody is aboard, because blank land is filled in once it is known.
   */
  advance(): boolean {
    if (this.job === work.length && this.blanks) {
      // What was blank may have been loaded since. The soundings only say so to whoever asks.
      this.water.water(0, 0);
      if (this.water.version !== this.version) this.job = this.row = 0;
    }
    const job = work[this.job];
    if (job && this[job]()) {
      this.job++;
      this.row = 0;
    }
    return this.geometry !== null;
  }

  dispose(): void {
    this.geometry?.dispose();
    this.geometry = null;
    this.ship = this.paper = null;
    this.root.removeFromParent();
    this.filled = 0;
    this.job = this.row = 0;
  }

  // ------------------------------------------------------------------------------ Soundings

  private sound(x: number, z: number): number {
    const depth = this.water.depth(x, z);
    if (depth) return -depth;
    // A sounding is kept after the land has gone again, but only says that it was dry.
    return this.heightAt(x, z) ?? (depth === 0 ? 2 : NaN);
  }
  private read(): boolean {
    const { heights, shut, shoal, water } = this;
    if (!this.row) {
      this.blanks = 0;
      water.water(0, 0);
      this.version = water.version;
    }
    const until = Math.min(ROWS + 1, this.row + READ);
    for (; this.row < until; this.row++)
      for (let i = 0; i < ACROSS; i++) {
        const cell = this.row * ACROSS + i;
        // A little inside at the edges, where there is no land beyond.
        const x = Math.max(WEST + 3, Math.min(WEST + WIDE - 3, WEST + i * PITCH));
        const z = Math.max(NORTH + 3, Math.min(NORTH + DEEP - 3, NORTH + this.row * PITCH));
        let [sum, closed, thin] = [0, 0, 0];
        for (let k = 0; k < 4; k++) {
          const [px, pz] = [x + (k & 1 ? 2 : -2), z + (k & 2 ? 2 : -2)];
          sum += this.sound(px, pz);
          const kind = water.water(px, pz);
          if (kind === 'shut') closed += 0.25;
          if (kind === 'shoal') thin += 0.25;
        }
        heights[cell] = sum / 4;
        shut[cell] = closed;
        shoal[cell] = thin;
        if (Number.isNaN(sum)) this.blanks++;
      }
    return this.row > ROWS;
  }

  /** Rubs off what is smaller than the saw could follow, and finds the sheet for every point. */
  private soften(): boolean {
    const { heights, level } = this;
    const raw = heights.slice();
    for (let j = 0; j <= ROWS; j++)
      for (let i = 0; i <= COLUMNS; i++) {
        const cell = pointAt(i, j);
        const own = raw[cell] ?? NaN;
        let sum = own * 4;
        for (const { over } of sides) {
          const near = raw[pointAt(i + over[0], j + over[1])] ?? NaN;
          sum += Number.isNaN(near) ? own : near;
        }
        heights[cell] = sum / 8;
        level[cell] = Number.isNaN(own) ? -1 : lift(sum / 8);
      }
    return true;
  }
  /** Sees how high the model stands all round each point, and most of all towards the light. */
  private shade(): boolean {
    const { level, over } = this;
    const at = (i: number, j: number) => layers[level[pointAt(i, j)] ?? -1]?.top ?? SHEET;
    for (let j = 0; j <= ROWS; j++)
      for (let i = 0; i <= COLUMNS; i++) {
        const near =
          (at(i - 1, j) + at(i + 1, j) + at(i, j - 1) + at(i, j + 1)) / 8 +
          (at(i - 2, j) + at(i + 2, j) + at(i, j - 2) + at(i, j + 2)) / 8;
        const lee = (at(i - 1, j - 1) + at(i - 2, j - 2) + at(i - 3, j - 3)) / 3;
        over[pointAt(i, j)] = near * 0.5 + lee * 0.5;
      }
    this.corners.fill(0);
    this.filled = 0;
    return true;
  }

  /** Whether one sheet covers all of this square, in one tint and as light at every corner. */
  private flat(i: number, j: number, size: number): boolean {
    const { level, over, shut, shoal } = this;
    const first = j * ACROSS + i;
    const k = level[first] ?? -1;
    if (k < 0) return false;
    const poor = shoal[first] ?? 0;
    let [low, high] = [Infinity, -Infinity];
    for (let dj = 0; dj <= size; dj++)
      for (let di = 0; di <= size; di++) {
        const cell = first + dj * ACROSS + di;
        if (level[cell] !== k) return false;
        if (k < COAST && ((shut[cell] ?? 0) > 0 || shoal[cell] !== poor)) return false;
        low = Math.min(low, over[cell] ?? 0);
        high = Math.max(high, over[cell] ?? 0);
        if (high - low > EVEN) return false;
      }
    return true;
  }
  /** Halves a square until it is flat or a single cell. First only its corners are marked. */
  private divide(i: number, j: number, size: number, laying: boolean): void {
    if (size > 1 && !this.flat(i, j, size)) {
      const half = size / 2;
      for (const di of [0, half])
        for (const dj of [0, half]) this.divide(i + di, j + dj, half, laying);
      return;
    }
    if (laying) {
      if (size === 1) this.single(i, j);
      else this.plain(i, j, size);
      return;
    }
    const first = j * ACROSS + i;
    for (const corner of [0, size, size * ACROSS, size * ACROSS + size])
      this.corners[first + corner] = 1;
  }

  // --------------------------------------------------------------------------------- Sheets

  private readonly corner = (i: number, j: number, out: number[]): void => {
    const cell = j * ACROSS + i;
    out.push(
      LEFT + i * PITCH * SCALE,
      FORE + j * PITCH * SCALE,
      this.heights[cell] ?? NaN,
      this.shut[cell] ?? 0,
      this.shoal[cell] ?? 0,
      this.over[cell] ?? 0,
      // Paint dries unevenly: over a hand's width, and from grain to grain.
      0.955 +
        0.05 * Math.sin(i * 0.21 + 2.1 * Math.sin(j * 0.13)) * Math.cos(j * 0.17 + i * 0.05) +
        0.045 * speck(i, j),
    );
  };

  private readonly whole: number[] = [];
  private readonly upper: number[] = [];
  private readonly sheet: number[] = [];
  /** Finds out how every square of the chart has to be divided, before any of it is laid. */
  private mark(): boolean {
    return this.blocks(4 * LAID, false);
  }
  private lay(): boolean {
    return this.blocks(LAID, true);
  }
  private blocks(count: number, laying: boolean): boolean {
    const across = COLUMNS / BLOCK;
    const all = (ROWS / BLOCK) * across;
    for (const until = Math.min(all, this.row + count); this.row < until; this.row++)
      this.divide(
        (this.row % across) * BLOCK,
        Math.floor(this.row / across) * BLOCK,
        BLOCK,
        laying,
      );
    return this.row === all;
  }
  /** One cell, through which any number of sheets may be cut. */
  private single(i: number, j: number): void {
    if (this.blank(i, j)) return;
    const { whole } = this;
    // Always halved the same way, so that the hatching runs straight through.
    for (const far of [0, 1] as const) {
      whole.length = 0;
      this.corner(i + far, j + far, whole);
      this.corner(i, j + 1, whole);
      this.corner(i + 1, j, whole);
      if (far) this.swap(whole);
      this.stack(whole, (i + j + far) % 3 === 0);
    }
    this.rim(i, j);
  }
  /** Where the model ends, or the land beyond is not known, a cell shows its cut side. */
  private rim(i: number, j: number): void {
    const { whole } = this;
    for (const { over, from, to } of sides) {
      const [ni, nj] = [i + over[0], j + over[1]];
      if (ni >= 0 && nj >= 0 && ni < COLUMNS && nj < ROWS && !this.blank(ni, nj)) continue;
      whole.length = 0;
      this.corner(i + from[0], j + from[1], whole);
      this.corner(i + to[0], j + to[1], whole);
      this.edge(whole);
    }
  }
  /** A flat square, as a fan round its middle that meets every corner of its neighbours. */
  private plain(i: number, j: number, size: number): void {
    const { whole, corners } = this;
    whole.length = 0;
    this.corner(i + size / 2, j + size / 2, whole);
    const add = (di: number, dj: number) => {
      if (corners[(j + dj) * ACROSS + i + di]) this.corner(i + di, j + dj, whole);
    };
    for (let n = 0; n < size; n++) add(0, n);
    for (let n = 0; n < size; n++) add(n, size);
    for (let n = size; n > 0; n--) add(size, n);
    for (let n = size; n > 0; n--) add(n, 0);
    const k = lift(whole[H] ?? 0);
    const top = layers[k]?.top ?? 0;
    const count = whole.length / FIELDS;
    for (let n = 1; n < count; n++)
      for (const at of [0, n, n === count - 1 ? 1 : n + 1])
        this.tint(whole, at * FIELDS, k, top, false);
    for (let dj = 0; dj < size; dj++)
      for (let di = 0; di < size; di++)
        if (!di || !dj || di === size - 1 || dj === size - 1) this.rim(i + di, j + dj);
  }
  private swap(corners: number[]): void {
    for (let c = 0; c < FIELDS; c++) {
      const kept = corners[FIELDS + c] ?? 0;
      corners[FIELDS + c] = corners[2 * FIELDS + c] ?? 0;
      corners[2 * FIELDS + c] = kept;
    }
  }
  private blank(i: number, j: number): boolean {
    const { level } = this;
    const cell = j * ACROSS + i;
    return (
      Math.min(
        level[cell] ?? -1,
        level[cell + 1] ?? -1,
        level[cell + ACROSS] ?? -1,
        level[cell + ACROSS + 1] ?? -1,
      ) < 0
    );
  }

  /** One corner of a triangle, painted. */
  private dot(x: number, y: number, z: number, [r, g, b]: Triple, shade: number): void {
    const at = this.filled;
    if (at + 3 > this.points.length) {
      this.points = grown(this.points);
      this.colours = grown(this.colours);
    }
    const { points, colours } = this;
    points[at] = x;
    points[at + 1] = y;
    points[at + 2] = z;
    colours[at] = r * shade;
    colours[at + 1] = g * shade;
    colours[at + 2] = b * shade;
    this.filled = at + 3;
  }
  /** One corner of a sheet, darker the more the model stands over it. */
  private tint(sheet: readonly number[], at: number, k: number, top: number, hatched: boolean) {
    const lost = ((sheet[at + OVER] ?? 0) - top) * 38;
    this.dot(
      sheet[at + X] ?? 0,
      top,
      sheet[at + Z] ?? 0,
      this.paint(k, sheet, at, hatched),
      (sheet[at + WASH] ?? 1) * (1 - Math.max(-0.05, Math.min(0.5, lost))),
    );
  }

  private readonly mixed: [number, number, number] = [0, 0, 0];
  /** The colour of a sheet here: how deep it is, and what she can do with the water. */
  private paint(k: number, from: readonly number[], i: number, hatched: boolean): Triple {
    const { mixed } = this;
    const base = colourOf[k] ?? ink;
    const wet = k < COAST;
    const shut = wet ? Math.min(1, from[i + WALL] ?? 0) * 0.66 : 0;
    const poor = wet ? Math.min(1, from[i + POOR] ?? 0) * 0.5 : 0;
    const buff = hatched ? hatch : closed;
    for (let c = 0; c < 3; c++) {
      const blue = base[c] ?? 0;
      const pale = blue + ((shoals[c] ?? 0) - blue) * poor;
      mixed[c] = pale + ((buff[c] ?? 0) - pale) * shut;
    }
    return mixed;
  }

  /** One triangle of the chart, cut into as many flat sheets as it climbs through. */
  private stack(corners: number[], hatched: boolean): void {
    const { upper, sheet } = this;
    const [a, b, c] = [corners[H] ?? 0, corners[FIELDS + H] ?? 0, corners[2 * FIELDS + H] ?? 0];
    const [first, last] = [lift(Math.min(a, b, c)), lift(Math.max(a, b, c))];
    for (let k = first; k <= last; k++) {
      const from = layers[k];
      if (!from) continue;
      if (k > first) {
        cut(corners, upper, from.from, true);
        this.rise(corners, k);
      } else {
        upper.length = 0;
        for (const value of corners) upper.push(value);
      }
      const next = layers[k + 1];
      if (next && k < last) cut(upper, sheet, next.from, false);
      else {
        sheet.length = 0;
        for (const value of upper) sheet.push(value);
      }
      for (let i = FIELDS; i + FIELDS < sheet.length; i += FIELDS)
        for (const at of [0, i, i + FIELDS]) this.tint(sheet, at, k, from.top, hatched);
    }
  }
  /** The cut edge of sheet `k`, where the line of its depth crosses this triangle. */
  private rise(corners: readonly number[], k: number): void {
    const [low, sheet] = [layers[k - 1], layers[k]];
    if (!low || !sheet) return;
    const found = this.crossing;
    let n = 0;
    for (let i = 0; i < 3 && n < 4; i++) {
      const [p, q] = [i * FIELDS, ((i + 1) % 3) * FIELDS];
      const [a, b] = [corners[p + H] ?? 0, corners[q + H] ?? 0];
      if (a >= sheet.from === b >= sheet.from) continue;
      const t = (sheet.from - a) / (b - a);
      const [px, pz] = [corners[p + X] ?? 0, corners[p + Z] ?? 0];
      // Up at the first and down at the second, which has the deeper side on the left.
      const at = b >= sheet.from ? 0 : 2;
      found[at] = px + ((corners[q + X] ?? 0) - px) * t;
      found[at + 1] = pz + ((corners[q + Z] ?? 0) - pz) * t;
      n += 2;
    }
    if (n < 4) return;
    this.wall(low.top, sheet.top, this.paint(k, corners, 0, false));
  }
  private readonly crossing: [number, number, number, number] = [0, 0, 0, 0];
  /** An upright strip along the crossing, lit from the north-west. */
  private wall(foot: number, top: number, colour: Triple): void {
    const [ax, az, bx, bz] = this.crossing;
    const [dx, dz] = [bx - ax, bz - az];
    const long = Math.hypot(dx, dz);
    if (long < 1e-6) return;
    // It looks to the left of the way from the first to the second.
    const lit = (dx - dz) / (Math.SQRT2 * long);
    const shade = 0.6 + 0.24 * lit;
    const [low, high] = [shade * 0.72, shade];
    this.dot(ax, foot, az, colour, low);
    this.dot(bx, top, bz, colour, high);
    this.dot(bx, foot, bz, colour, low);
    this.dot(ax, foot, az, colour, low);
    this.dot(ax, top, az, colour, high);
    this.dot(bx, top, bz, colour, high);
  }
  /** The side of the model along one edge of a cell, down to the paper. */
  private edge(corners: readonly number[]): void {
    const [a, b] = [corners[H] ?? 0, corners[FIELDS + H] ?? 0];
    const [first, last] = [lift(Math.min(a, b)), lift(Math.max(a, b))];
    const cutting = this.crossing;
    const along = (height: number) => (a === b ? 0 : (height - a) / (b - a));
    for (let k = first; k <= last; k++) {
      const sheet = layers[k];
      if (!sheet) continue;
      const lower = k === first ? Math.min(a, b) : sheet.from;
      const higher = k === last ? Math.max(a, b) : (layers[k + 1]?.from ?? 0);
      const [s, t] = a <= b ? [along(lower), along(higher)] : [along(higher), along(lower)];
      const [from, to] = a === b ? [0, 1] : [s, t];
      for (const [i, way] of [from, to].entries()) {
        cutting[i * 2] = (corners[X] ?? 0) * (1 - way) + (corners[FIELDS + X] ?? 0) * way;
        cutting[i * 2 + 1] = (corners[Z] ?? 0) * (1 - way) + (corners[FIELDS + Z] ?? 0) * way;
      }
      this.wall(SHEET, sheet.top, this.paint(k, corners, 0, false));
    }
  }
  // ------------------------------------------------------------------------------ Together

  private cast(): boolean {
    this.ship ??= baked(brassShip());
    return true;
  }
  private print(): boolean {
    this.paper ??= baked(margin());
    return true;
  }
  private join(): boolean {
    const { ship, paper, filled } = this;
    if (!ship || !paper) return true;
    const count = ship.points.length + paper.points.length + filled;
    const [position, colour] = [new Float32Array(count), new Float32Array(count)];
    let n = 0;
    for (const { points, colours } of [
      ship,
      paper,
      { points: this.points.subarray(0, filled), colours: this.colours.subarray(0, filled) },
    ]) {
      position.set(points, n);
      colour.set(colours, n);
      n += points.length;
    }
    // They are only needed again if there is more to be seen.
    if (!this.blanks) this.points = this.colours = new Float32Array(0);
    const geometry = this.geometry ?? new BufferGeometry();
    // What was drawn before is let go of. Whoever has laid it goes on with the new one.
    geometry.dispose();
    geometry.setAttribute('position', new BufferAttribute(position, 3));
    geometry.setAttribute('color', new BufferAttribute(colour, 3));
    geometry.boundingSphere = new Sphere(new Vector3(0, AFLOAT, 0), 0.76);
    this.geometry = geometry;
    this.standing.x = NaN;
    this.stand();
    return true;
  }

  /** Puts the brass ship where she is. Only her own few corners are written again. */
  private stand(): void {
    const { put, standing, tray, geometry, ship } = this;
    const inside = (from: number, value: number, to: number) =>
      Math.max(from + 0.01, Math.min(to - 0.01, from + value * SCALE));
    const x = inside(LEFT, put.x - WEST, -LEFT);
    const z = inside(FORE, put.z - NORTH, AFT);
    this.root.position.set(tray[0] + x, tray[1] + AFLOAT, tray[2] + z);
    this.root.rotation.y = put.heading;
    if (!geometry || !ship) return;
    const turned = Math.abs(Math.sin((put.heading - standing.heading) / 2)) * 2;
    if (Math.hypot(x - standing.x, z - standing.z) < NUDGE && turned < TURNED) return;
    standing.x = x;
    standing.z = z;
    standing.heading = put.heading;
    const { points } = ship;
    const position = geometry.getAttribute('position');
    const [sin, cos] = [Math.sin(put.heading), Math.cos(put.heading)];
    for (let i = 0; i < points.length; i += 3) {
      const [px = 0, py = 0, pz = 0] = [points[i], points[i + 1], points[i + 2]];
      position.setXYZ(i / 3, x + cos * px + sin * pz, AFLOAT + py, z + cos * pz - sin * px);
    }
    if ('addUpdateRange' in position) {
      position.clearUpdateRanges();
      position.addUpdateRange(0, points.length);
    }
    position.needsUpdate = true;
  }
}

/** The four sides of a cell: what lies over it, and the two corners with that on the left. */
const sides = [
  { over: [1, 0], from: [1, 0], to: [1, 1] },
  { over: [-1, 0], from: [0, 1], to: [0, 0] },
  { over: [0, 1], from: [1, 1], to: [0, 1] },
  { over: [0, -1], from: [0, 0], to: [1, 0] },
] as const;
const tone = (hex: number): Triple => {
  const { r, g, b } = new Color(hex);
  return [r, g, b];
};
const colourOf = layers.map(({ tint }) => tone(tint));
const [ink, shoals, closed, hatch] = [tone(INK), tone(SHOAL), tone(SHUT), tone(HATCH)];

/** The same numbers with as much room again after them. */
function grown(list: Float32Array): Float32Array<ArrayBuffer> {
  const longer = new Float32Array(Math.max(3 * 4096, list.length * 2));
  longer.set(list);
  return longer;
}

interface Part {
  readonly points: ArrayLike<number>;
  readonly colours: ArrayLike<number>;
}
/** Nothing lights the table but its own colours, so the light on these is painted on. */
function baked(f: Slipway): Part {
  const geometry = f.finish(0.7);
  const [points, normal, colour] = [
    geometry.getAttribute('position').array,
    geometry.getAttribute('normal'),
    geometry.getAttribute('color').array,
  ];
  const colours = new Float32Array(colour);
  const white = new Color(1, 0.95, 0.82);
  for (let i = 0; i < normal.count; i++) {
    const [x, y, z] = [normal.getX(i), normal.getY(i), normal.getZ(i)];
    // Flat print keeps its colour. The rest is lit from above and the north-west.
    const facing = Math.max(0, y * 0.72 - x * 0.45 - z * 0.52);
    const shade = y > 0.999 ? 1 : 0.34 + 0.72 * facing;
    const gleam = y > 0.999 ? 0 : 0.75 * Math.max(0, facing - 0.72) ** 1.5 * 6;
    for (const [c, part] of (['r', 'g', 'b'] as const).entries())
      colours[i * 3 + c] = Math.min(
        1,
        (colour[i * 3 + c] ?? 0) * shade + gleam * white[part] * 0.3,
      );
  }
  return { points, colours };
}

/** Her hull, sail and screws in brass, on a pin that goes down into the chart. */
function brassShip(): Slipway {
  const f = new Slipway();
  const long = SHIP / 2;
  const wide = SHIP * 0.105;
  f.sheet(
    (_u, v) => (v > 0.94 ? tints.accent : tints.brass),
    14,
    18,
    (u, v) => {
      const a = -u * Math.PI * 2;
      const along = -1 + 2 * v;
      const full = (1 - Math.abs(along) ** (along > 0 ? 2.6 : 2.1)) ** 0.55;
      return [Math.cos(a) * wide * full, 0.0052 + Math.sin(a) * wide * 0.82 * full, -along * long];
    },
  );
  f.block(tints.brass, [wide * 0.62, 0.007, SHIP * 0.13], { at: [0, 0.0122, SHIP * 0.09] }, 0.0012);
  f.rod(tints.brass, [0, 0.015, SHIP * 0.1], [0, 0.0205, SHIP * 0.1], 0.0004, 5);
  f.block(tints.brass, [wide * 2.7, 0.0008, 0.0045], { at: [0, 0.0052, long * 0.86] }, 0.0003);
  f.block(tints.brass, [0.0008, 0.0075, 0.0045], { at: [0, 0.0062, long * 0.86] }, 0.0003);
  f.rod(tints.steel, [0, -0.022, 0], [0, 0.002, 0], 0.0007, 6);
  return f;
}

/** The sheet that the model stands on, and what is printed round it. */
function margin(): Slipway {
  const f = new Slipway();
  const flat = (
    tint: number,
    [x0, x1]: readonly [number, number],
    [z0, z1]: readonly [number, number],
    y: number = SHEET,
  ) => f.quad([x0, y, z0], [x0, y, z1], [x1, y, z1], [x1, y, z0], [tint]);
  flat(PAPER, [-ACROSS_PAPER, ACROSS_PAPER], [-ALONG_PAPER, ALONG_PAPER]);
  // A grid of 128 m, for where there is nothing else to see.
  const line = 0.0004;
  for (let at = 0; at <= WIDE; at += 128) {
    const x = LEFT + at * SCALE;
    flat(0xb9b096, [x - line, x + line], [FORE, AFT], SHEET + 0.0004);
  }
  for (let at = 0; at <= DEEP; at += 128) {
    const z = FORE + at * SCALE;
    flat(0xb9b096, [LEFT, -LEFT], [z - line, z + line], SHEET + 0.0004);
  }
  // A frame of dark and light bars, 64 m to each.
  const [thin, bar] = [0.0035, 64 * SCALE] as const;
  const [x0, x1, z0, z1] = [LEFT - 0.0035, -LEFT + 0.0035, FORE - 0.0035, AFT + 0.0035];
  const y = SHEET + 0.0004;
  for (let i = 0; i < WIDE / 64; i++)
    for (const z of [z0 - thin, z1])
      if ((i + (z > 0 ? 1 : 0)) % 2)
        flat(INK, [LEFT + i * bar, LEFT + (i + 1) * bar], [z, z + thin], y);
  for (let i = 0; i < DEEP / 64; i++)
    for (const x of [x0 - thin, x1])
      if ((i + (x > 0 ? 1 : 0)) % 2)
        flat(INK, [x, x + thin], [FORE + i * bar, FORE + (i + 1) * bar], y);
  for (const z of [z0 - thin - 0.0016, z1 + thin + 0.0008])
    flat(INK, [x0 - thin - 0.0016, x1 + thin + 0.0016], [z, z + 0.0008], y);
  for (const x of [x0 - thin - 0.0016, x1 + thin + 0.0008])
    flat(INK, [x, x + 0.0008], [z0 - thin - 0.0016, z1 + thin + 0.0016], y);

  // What the tints mean, how far it is, and which way is north.
  const middle = (AFT + ALONG_PAPER) / 2 + 0.004;
  const down = { turn: [-Math.PI / 2, 0, 0] as Triple };
  const words = (text: string, x: number, z: number, tall = 0.0085) =>
    f.letters(
      text,
      INK,
      tall,
      { ...down, at: [x + text.length * tall * 0.45, y + 0.0002, z] },
      0.17,
    );
  let x = LEFT + 0.004;
  for (const [text, tint] of [
    ['DIVE', layers[5]?.tint ?? INK],
    ['SURFACE ONLY', SHOAL],
    ['TOO SHALLOW', SHUT],
  ] as const) {
    flat(INK, [x, x + 0.03], [middle - 0.009, middle + 0.009], y);
    flat(tint, [x + 0.0008, x + 0.0292], [middle - 0.0082, middle + 0.0082], y + 0.0002);
    if (tint === SHUT)
      for (const k of evenly(0, 3, 3))
        f.quad(
          [x + 0.003 + k * 0.0065, y + 0.0004, middle + 0.0082],
          [x + 0.0055 + k * 0.0065, y + 0.0004, middle + 0.0082],
          [x + 0.0095 + k * 0.0065, y + 0.0004, middle - 0.0082],
          [x + 0.007 + k * 0.0065, y + 0.0004, middle - 0.0082],
          [HATCH],
        );
    words(text, x + 0.038, middle);
    x += 0.062 + text.length * 0.0077;
  }
  const from = 0.12;
  for (let i = 0; i < 4; i++)
    flat(
      i % 2 ? PAPER : INK,
      [from + i * 50 * SCALE, from + (i + 1) * 50 * SCALE],
      [middle + 0.003, middle + 0.0068],
      y,
    );
  for (const z of [middle + 0.0024, middle + 0.0068])
    flat(INK, [from, from + 200 * SCALE], [z, z + 0.0006], y + 0.0002);
  words('0', from - 0.003, middle - 0.006, 0.007);
  words('100', from + 100 * SCALE - 0.0095, middle - 0.006, 0.007);
  words('200 M', from + 200 * SCALE - 0.0095, middle - 0.006, 0.007);

  // The rose: eight points, each half of ink and half of paper.
  const [rx, rz] = [0.425, middle] as const;
  for (let i = 0; i < 8; i++) {
    const long = i % 2 ? 0.014 : 0.026;
    const a = (i / 8) * Math.PI * 2;
    const point: Triple = [
      rx + Math.sin(a) * long,
      y + (i % 2 ? 0 : 0.0003),
      rz - Math.cos(a) * long,
    ];
    const [height, centre]: [number, Triple] = [point[1], [rx, point[1], rz]];
    for (const side of [1, -1] as const) {
      const b = a + (side * Math.PI) / 8;
      const waist: Triple = [rx + Math.sin(b) * 0.0072, height, rz - Math.cos(b) * 0.0072];
      const tint = side > 0 ? INK : 0xb89a5e;
      if (side > 0) f.quad(centre, waist, point, point, [tint]);
      else f.quad(centre, point, waist, waist, [tint]);
    }
  }
  words('N', rx + 0.0105, rz - 0.019, 0.011);
  return f;
}
