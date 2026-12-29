import { z } from 'zod';
import type { SaveSectionProvider, Vec2 } from '../contracts';

const { abs, ceil, cos, floor, hypot, max, min, PI, round, sin } = Math;

/** Metres across one cell, and cells along one side of a square. */
export const CELL = 0.5;
export const SIDE = 32;
export const SQUARE = CELL * SIDE;
/** Ground can be a little more than bare, so that a good path outlives a few days without anybody. */
export const MOST = 1.25;
/** What the weather and the plants take back in an hour of play. */
const REGROWS = 0.08;
/** Less than this is no trace of anything. */
const TRACE = 0.02;
/** So many squares are kept. Past that, the least worn of them is let go. */
export const KEPT = 120;
/** Metres to either side within which feet are drawn to where others went before, and how far. */
const FEELS = 0.55;
const DRAWN = 0.3;
/** Half of the map and more, in squares. */
const HALF = 512;

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const STEPS = LETTERS.length - 1;

export interface Square {
  readonly i: number;
  readonly j: number;
  readonly cells: Float32Array;
  /** Until when it has been given time to grow over. Null until somebody says what time it is. */
  since: number | null;
}
/** Cells from the first to the last, both of them included. */
export interface Patch {
  readonly from: Vec2;
  readonly to: Vec2;
}

export const keyOf = (i: number, j: number): number => (j + HALF) * 2 * HALF + i + HALF;

/**
 * One square as text: a letter for how worn each cell is, and a dot with a letter for a run of cells
 * that are not. A way across a square takes about two hundred letters.
 */
export function pack(cells: Float32Array): string {
  let text = '';
  let bare = 0;
  const flush = () => {
    for (; bare > 0; bare -= LETTERS.length)
      text += `.${LETTERS[min(bare, LETTERS.length) - 1] ?? 'A'}`;
    bare = 0;
  };
  for (const worn of cells) {
    const step = min(STEPS, round((worn / MOST) * STEPS));
    if (!step) {
      bare++;
      continue;
    }
    flush();
    text += LETTERS[step] ?? 'A';
  }
  // Nothing has to be said about the end of it.
  return text;
}
export function unpack(text: string): Float32Array {
  const cells = new Float32Array(SIDE * SIDE);
  let at = 0;
  for (let n = 0; n < text.length && at < cells.length; n++) {
    if (text[n] === '.') at += LETTERS.indexOf(text[++n] ?? 'A') + 1;
    else cells[at++] = (max(0, LETTERS.indexOf(text[n] ?? 'A')) / STEPS) * MOST;
  }
  return cells;
}

const place = z.number().int().min(-HALF).max(HALF);
const section = z.object({
  squares: z
    .array(
      z.tuple([
        place,
        place,
        z
          .string()
          .regex(/^[A-Za-z0-9+/.]*$/)
          .max(SIDE * SIDE * 2),
      ]),
    )
    .max(KEPT),
});
type WornSave = z.infer<typeof section>;

/**
 * How worn the ground is by whoever goes over it again and again, half a metre at a time. It says
 * nothing about what that looks like. Left alone, all of it slowly grows over.
 */
export class WornGround {
  readonly squares = new Map<number, Square>();
  /** Called when all of it is other than before. */
  renewed: (() => void) | null = null;
  private turn = 0;
  /** Squares that were let go, and that somebody may still see. */
  private readonly dropped: Square[] = [];

  /** From 0, untouched, to 1, bare. */
  at(x: number, z: number): number {
    // Between the middles of four cells, as it is drawn.
    const [u, v] = [x / CELL - 0.5, z / CELL - 0.5];
    const [c, r] = [floor(u), floor(v)];
    const [s, t] = [u - c, v - r];
    return min(
      1,
      (this.cell(c, r) * (1 - s) + this.cell(c + 1, r) * s) * (1 - t) +
        (this.cell(c, r + 1) * (1 - s) + this.cell(c + 1, r + 1) * s) * t,
    );
  }
  cell(c: number, r: number): number {
    const [i, j] = [floor(c / SIDE), floor(r / SIDE)];
    return this.squares.get(keyOf(i, j))?.cells[(r - j * SIDE) * SIDE + c - i * SIDE] ?? 0;
  }

  /**
   * Something came down here and pressed on everything within `reach` metres, by `weight` in the
   * middle. Returns the cells that it changed.
   */
  press(x: number, z: number, reach: number, weight: number, now: number): Patch {
    const [c0, c1] = [ceil((x - reach) / CELL - 0.5), floor((x + reach) / CELL - 0.5)];
    const [r0, r1] = [ceil((z - reach) / CELL - 0.5), floor((z + reach) / CELL - 0.5)];
    for (let r = r0; r <= r1; r++)
      for (let c = c0; c <= c1; c++) {
        const off = hypot((c + 0.5) * CELL - x, (r + 0.5) * CELL - z) / reach;
        if (off >= 1) continue;
        const [i, j] = [floor(c / SIDE), floor(r / SIDE)];
        const { cells } = this.square(i, j, now);
        const n = (r - j * SIDE) * SIDE + c - i * SIDE;
        cells[n] = min(MOST, (cells[n] ?? 0) + weight * (1 - off * off) ** 2);
      }
    return { from: [c0, r0], to: [c1, r1] };
  }

  /**
   * Nobody walks in exactly their own steps, but everybody keeps to the middle of a way that they can
   * see. Where a foot at `x`, `z` belongs that is going that way.
   */
  drawn(x: number, z: number, alongX: number, alongZ: number): Vec2 {
    const long = hypot(alongX, alongZ);
    if (long < 1e-6) return [x, z];
    const [sx, sz] = [-alongZ / long, alongX / long];
    const right = this.at(x + sx * FEELS, z + sz * FEELS);
    const left = this.at(x - sx * FEELS, z - sz * FEELS);
    const by = DRAWN * max(-1, min(1, (right - left) * 4));
    return [x + sx * by, z + sz * by];
  }

  private square(i: number, j: number, now: number): Square {
    const key = keyOf(i, j);
    const known = this.squares.get(key);
    if (known) return known;
    if (this.squares.size >= KEPT) this.drop(i, j);
    const made = { i, j, cells: new Float32Array(SIDE * SIDE), since: now };
    this.squares.set(key, made);
    return made;
  }
  /** Lets go of the least worn, but of nothing right beside this one. */
  private drop(i: number, j: number): void {
    let [least, found] = [Infinity, -1];
    for (const [key, one] of this.squares) {
      if (abs(one.i - i) < 3 && abs(one.j - j) < 3) continue;
      const sum = one.cells.reduce((all, worn) => all + worn, 0);
      if (sum < least) [least, found] = [sum, key];
    }
    const one = this.squares.get(found);
    if (one) this.dropped.push(one);
    this.squares.delete(found);
  }

  /** Let one square grow over for as long as it has been waiting. Returns it if anything changed. */
  regrow(now: number): Square | null {
    const lost = this.dropped.pop();
    if (lost) return lost;
    const all = [...this.squares.keys()];
    const key = all[this.turn++ % max(1, all.length)];
    const one = key === undefined ? undefined : this.squares.get(key);
    if (!one || key === undefined) return null;
    // A clock that went back has nothing to say about how long it was.
    const gone = one.since === null ? 0 : max(0, now - one.since);
    one.since = now;
    if (!gone) return null;
    let left = false;
    const by = (gone / 3600) * REGROWS;
    for (const [n, worn] of one.cells.entries()) {
      if (!worn) continue;
      const next = worn - by;
      one.cells[n] = next > TRACE ? next : 0;
      left ||= next > TRACE;
    }
    if (!left) this.squares.delete(key);
    return one;
  }

  /**
   * The way that is worn into the ground at `x`, `z`, for up to `metres` to either side of there. It
   * goes on for as long as it is worn at least that much.
   */
  way(x: number, z: number, metres: number, least = 0.55): Vec2[] {
    if (this.at(x, z) < least) return [];
    const step = 0.8;
    const ahead = (heading: number | null): [Vec2[], number | null] => {
      const points: Vec2[] = [];
      let [px, pz] = [x, z];
      let way = heading;
      let first: number | null = null;
      for (let far = 0; far < metres; far += step) {
        let [best, found] = [least, null as number | null];
        const wide = way === null ? 16 : 5;
        for (let n = 0; n < wide; n++) {
          const turn: number = way === null ? (n * PI) / 8 : way + (n - 2) * 0.32;
          // A good way straight on is better than a slightly better one to the side.
          const worth =
            this.at(px + sin(turn) * step, pz + cos(turn) * step) -
            (way === null ? 0 : 0.03 * abs(n - 2));
          if (worth > best) [best, found] = [worth, turn];
        }
        if (found === null) break;
        first ??= found;
        way = found;
        px += sin(found) * step;
        pz += cos(found) * step;
        points.push([px, pz]);
      }
      return [points, first];
    };
    const [on, first] = ahead(null);
    const [back] = first === null ? [[]] : ahead(first + PI);
    return [...back.reverse(), [x, z], ...on];
  }

  /** The most worn cell of a square, if that is worn at least that much. */
  crown({ i, j, cells }: Square, least: number): Vec2 | null {
    let [best, found] = [least, -1];
    for (const [n, worn] of cells.entries()) if (worn > best) [best, found] = [worn, n];
    if (found < 0) return null;
    return [
      (i * SIDE + (found % SIDE) + 0.5) * CELL,
      (j * SIDE + floor(found / SIDE) + 0.5) * CELL,
    ];
  }

  saveProvider(): SaveSectionProvider<WornSave> {
    return {
      key: 'worn_ground',
      version: 1,
      migrations: [],
      parse: (data) => section.parse(data),
      capture: () => ({
        squares: [...this.squares.values()].flatMap(({ i, j, cells }): WornSave['squares'] => {
          const text = pack(cells);
          return text ? [[i, j, text]] : [];
        }),
      }),
      restore: ({ squares }) => {
        this.squares.clear();
        for (const [i, j, text] of squares)
          this.squares.set(keyOf(i, j), { i, j, cells: unpack(text), since: null });
        this.renewed?.();
      },
      reset: () => {
        this.squares.clear();
        this.renewed?.();
      },
    };
  }
}

/** How much of the way from a first trace to a clear path this is, evenly from 0 to 1. */
export const paved = (worn: number): number => {
  const t = max(0, min(1, (worn - 0.15) / 0.8));
  return t * t * (3 - 2 * t);
};
