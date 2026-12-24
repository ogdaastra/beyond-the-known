import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { SEA, within } from '../../src/world/hollow/plan';
import { readTile } from '../../src/world/terrain/decode';

/**
 * Finds out where somebody on foot can get to from the landing, and whether they can get back. It
 * looks at one column of the land in every square metre, with all the floors and roofs in it, and
 * knows how far a player can step, drop, swim and pull themselves up.
 */

const tiles = join(import.meta.dirname, '../../public/streamed');
const WEST = -768,
  NORTH = -768,
  WIDE = 1536,
  DEEP = 1536;
/** An odd offset, so that few columns fall on the edge between two faces. */
const OFF = 0.413;

/** Room to crouch, and for somebody lying in the water. The depth that floats a swimmer, and the most they pull up over. */
const ROOM = 1.25;
const LOW_ROOM = 0.75;
const AFLOAT = -0.85;
const PULL_UP = 2.25;
const PULL_OUT = 1.2;

export interface Hollow {
  /** Level places in it, in square metres. */
  readonly level: number;
  readonly at: readonly [x: number, y: number, z: number];
}

/** Floors in every column from the lowest up: level, roof above, and how flat it is. */
async function columns() {
  // Every crossing of a column with a face: how high, how flat, and which column. There are millions,
  // so they are kept in plain rows of numbers, and each points at the one before it in its column.
  let [high, tilt, before] = [
    new Float64Array(2 ** 23),
    new Float64Array(2 ** 23),
    new Int32Array(2 ** 23),
  ];
  let many = 0;
  const last = new Int32Array(WIDE * DEEP).fill(-1);
  const larger = <T extends Float64Array | Int32Array>(old: T, into: T): T => {
    into.set(old);
    return into;
  };
  for (const file of readdirSync(tiles)) {
    const name = /^(?:land|under)_([ew])(\d+)_([ns])(\d+)\.bin$/.exec(file);
    if (!name) continue;
    const [, west, i, north, k] = name;
    const tx = Number(i) * (west === 'w' ? -128 : 128) - WEST - OFF,
      tz = Number(k) * (north === 'n' ? -128 : 128) - NORTH - OFF;
    const { positions, solid } = await readTile(gunzipSync(readFileSync(join(tiles, file))), false);
    if (!solid) continue;
    const at = (corner: number) => {
      const p = 3 * (solid[corner] ?? 0);
      return [
        (positions[p] ?? 0) + tx,
        positions[p + 1] ?? 0,
        (positions[p + 2] ?? 0) + tz,
      ] as const;
    };
    for (let f = 0; f < solid.length; f += 3) {
      const [ax, ay, az] = at(f),
        [bx, by, bz] = at(f + 1),
        [cx, cy, cz] = at(f + 2);
      const area = (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
      if (Math.abs(area) < 1e-9) continue;
      const up =
        area /
        Math.hypot(
          (by - ay) * (cz - az) - (bz - az) * (cy - ay),
          area,
          (bx - ax) * (cy - ay) - (by - ay) * (cx - ax),
        );
      const [x0, x1] = [Math.max(0, Math.ceil(Math.min(ax, bx, cx))), Math.max(ax, bx, cx)];
      const [z0, z1] = [Math.max(0, Math.ceil(Math.min(az, bz, cz))), Math.max(az, bz, cz)];
      for (let z = z0; z <= z1 && z < DEEP; z++)
        for (let x = x0; x <= x1 && x < WIDE; x++) {
          const u = ((z - az) * (cx - ax) - (x - ax) * (cz - az)) / area,
            v = ((bz - az) * (x - ax) - (bx - ax) * (z - az)) / area;
          if (u < 0 || v < 0 || u + v > 1) continue;
          if (many === high.length) {
            high = larger(high, new Float64Array(2 * many));
            tilt = larger(tilt, new Float64Array(2 * many));
            before = larger(before, new Int32Array(2 * many));
          }
          high[many] = ay + u * (by - ay) + v * (cy - ay);
          tilt[many] = up;
          before[many] = last[z * WIDE + x] ?? -1;
          last[z * WIDE + x] = many++;
        }
    }
  }
  const starts = new Int32Array(WIDE * DEEP + 1);
  const spans: number[] = [];
  const order: number[] = [];
  for (let column = 0; column < last.length; column++) {
    starts[column] = spans.length / 3;
    order.length = 0;
    for (let i = last[column] ?? -1; i >= 0; i = before[i] ?? -1) order.push(i);
    // As they were met, so that two at one height stay in that order.
    order.reverse().sort((a, b) => (high[a] ?? 0) - (high[b] ?? 0));
    let floor = -1;
    for (const i of order) {
      if ((tilt[i] ?? 0) > 0) floor = i;
      else if (floor >= 0) {
        spans.push(high[floor] ?? 0, high[i] ?? 0, tilt[floor] ?? 0);
        floor = -1;
      }
    }
    if (floor >= 0) spans.push(high[floor] ?? 0, Infinity, tilt[floor] ?? 0);
  }
  starts[WIDE * DEEP] = spans.length / 3;
  return { starts, spans: Float32Array.from(spans) };
}

export async function survey(landing: readonly [x: number, y: number, z: number]) {
  const { starts, spans } = await columns();
  const count = spans.length / 3;
  const floor = (i: number) => spans[3 * i] ?? 0,
    roof = (i: number) => spans[3 * i + 1] ?? 0,
    flat = (i: number) => spans[3 * i + 2] ?? 0;
  const home = new Int32Array(count);
  for (let c = 0; c < WIDE * DEEP; c++) home.fill(c, starts[c], starts[c + 1]);

  /** The water that lies over each floor, or would if it were lower. The hollow has a sea of its own. */
  const sea = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const c = home[i] ?? 0,
      y = floor(i);
    if (y < 0 && within([(c % WIDE) + WEST + OFF, y + 0.5, Math.floor(c / WIDE) + NORTH + OFF]))
      sea[i] = SEA;
  }

  /** Whether somebody at `a` can get to `b` in the next column. */
  function passes(a: number, b: number): boolean {
    // Every height is over the water that is there.
    const level = sea[a] ?? 0;
    const [fa, ra, fb, rb] = [floor(a) - level, roof(a) - level, floor(b) - level, roof(b) - level];
    if (rb - fb < (fb < AFLOAT ? LOW_ROOM : ROOM)) return false;
    if (ra - fa < (fa < AFLOAT ? LOW_ROOM : ROOM)) return false;
    const gap = Math.min(ra, rb) - Math.max(fa, fb);
    if (fa < AFLOAT) {
      if (fb < AFLOAT) return gap >= LOW_ROOM;
      if (ra < 0.5 || rb < Math.max(fb, 0) + ROOM) return false;
      return fb <= 0.35 || (fb <= PULL_OUT && flat(b) >= 0.72 && ra > fb + 1.3);
    }
    const rise = fb - fa;
    if (gap < ROOM) return false;
    if (rise <= 0.35) return true;
    if (rise <= 1 && (flat(a) > 0.66 || flat(b) > 0.72)) return true;
    return rise <= PULL_UP && flat(b) >= 0.72 && flat(a) >= 0.66 && ra > fb + 1.8;
  }
  /** Calls `visit` for every floor in the four columns round this one. */
  function beside(i: number, visit: (b: number) => void) {
    const c = home[i] ?? 0,
      x = c % WIDE;
    for (let side = 0; side < 4; side++) {
      if ((side === 0 && !x) || (side === 1 && x === WIDE - 1)) continue;
      const next = c + (side === 0 ? -1 : side === 1 ? 1 : side === 2 ? -WIDE : WIDE);
      if (next < 0 || next >= WIDE * DEEP) continue;
      const end = starts[next + 1] ?? 0;
      for (let b = starts[next] ?? 0; b < end; b++) visit(b);
    }
  }
  function spread(from: number, back: boolean): Uint8Array {
    const seen = new Uint8Array(count);
    const queue = new Int32Array(count);
    let tail = 1;
    queue[0] = from;
    seen[from] = 1;
    for (let head = 0; head < tail; head++) {
      const a = queue[head] ?? 0;
      beside(a, (b) => {
        if (seen[b] || !(back ? passes(b, a) : passes(a, b))) return;
        seen[b] = 1;
        queue[tail++] = b;
      });
    }
    return seen;
  }
  /** The floor that is highest without being above somebody's knees at `y`. */
  function under(x: number, y: number, z: number): number {
    const c = Math.round(z - NORTH - OFF) * WIDE + Math.round(x - WEST - OFF);
    let best = -1;
    for (let i = starts[c] ?? 0; i < (starts[c + 1] ?? 0); i++) if (floor(i) <= y + 0.8) best = i;
    return best;
  }

  const start = under(...landing);
  const there = spread(start, false),
    back = spread(start, true);

  /** Joins up the floors that `pick` takes, and gives those with at least `least` level metres. */
  function hollows(pick: (i: number) => boolean, least: number): Hollow[] {
    const seen = new Uint8Array(count);
    const out: Hollow[] = [];
    for (let first = 0; first < count; first++) {
      if (seen[first] || !pick(first)) continue;
      seen[first] = 1;
      const stack = [first];
      let level = 0,
        best = first;
      for (let a = stack.pop(); a !== undefined; a = stack.pop()) {
        if (flat(a) > 0.75) level++;
        if (flat(a) > flat(best)) best = a;
        const here = floor(a);
        beside(a, (b) => {
          if (seen[b] || !pick(b) || Math.abs(floor(b) - here) >= 2) return;
          seen[b] = 1;
          stack.push(b);
        });
      }
      const c = home[best] ?? 0;
      if (level >= least)
        out.push({
          level,
          at: [(c % WIDE) + WEST + OFF, floor(best), Math.floor(c / WIDE) + NORTH + OFF],
        });
    }
    return out.sort((a, b) => b.level - a.level);
  }

  return {
    /** Places to fall into that there is no way out of. */
    traps: (least: number) => hollows((i) => there[i] === 1 && back[i] === 0, least),
    /** Places to stand that nobody can get to. */
    missed: (least: number) =>
      hollows((i) => there[i] === 0 && flat(i) > 0.7 && roof(i) - floor(i) >= 1.3, least),
    /** Every floor there is, for a chart: whether it can be reached, and whether it can be left. */
    each(
      visit: (
        x: number,
        z: number,
        floor: number,
        roof: number,
        there: boolean,
        back: boolean,
      ) => void,
    ) {
      for (let i = 0; i < count; i++) {
        const c = home[i] ?? 0;
        visit(
          (c % WIDE) + WEST + OFF,
          Math.floor(c / WIDE) + NORTH + OFF,
          floor(i),
          roof(i),
          there[i] === 1,
          back[i] === 1,
        );
      }
    },
    /** Whether somebody can come within `near` metres of this point, and `tall` metres above or below, and go home again. */
    reaches(x: number, y: number, z: number, near = 2.5, tall = 2.6): boolean {
      for (let dz = -near; dz <= near; dz++)
        for (let dx = -near; dx <= near; dx++) {
          const i = under(x + dx, y + 0.6, z + dz);
          if (i < 0 || !there[i] || !back[i]) continue;
          // In the sea they can come to it from above.
          if (
            Math.abs(floor(i) - y) < tall ||
            (y < (sea[i] ?? 0) && roof(i) > y && floor(i) < y + 1)
          )
            return true;
        }
      return false;
    },
  };
}
