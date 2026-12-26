import type { Vec3 } from '../contracts';

const { abs, floor, hypot, max, min } = Math;

/** Metres between two columns. The narrowest caves are twice as wide. */
const PITCH = 2;
/** Metres that a way keeps from the ground and from the roof, where there is room for that. */
const CLEAR = 0.8;
/** Two gaps side by side are one place if so many metres of them are level with each other. */
const DOOR = 0.9;
/** Faces closer together than this are one, and no cave has more floors over each other. */
const THIN = 0.06;
const FLOORS = 8;
/** Columns that are remembered. */
const MOST = 9000;
/** Somebody who looks a little too eagerly towards the end gets there sooner. */
const EAGER = 1.1;
/** Measured in rays: a step over ground that is known, a new column, and each lower floor in it. */
const STEP = 0.4;
const READ = 0.3;
const UNDER = 0.8;
/** What a metre in the open counts, when all that is wanted is a place near to the end. */
const WALKED = 0.35;

/** What is open over one spot of the map, from the top down: a floor, its roof, the next floor, ... */
type Column = readonly number[];

/** Highest ground at a place that is not above `below`. */
export type Floor = (x: number, z: number, below: number) => number | null;
/** Metres from a point up to whatever is over it, or Infinity. */
export type Overhead = (from: Vec3) => number;

/** What is open between ground and roof, read from the shape of the land where somebody asks. */
export class Gaps {
  /** What it has cost to read the columns since the start, in rays of ordinary length. */
  spent = 0;
  private readonly columns = new Map<number, Column>();
  /** Columns in land that had not all arrived. */
  private vague: number[] = [];
  private i = NaN;
  private k = NaN;
  private turn = 0;

  constructor(
    private readonly floor: Floor,
    private readonly overhead: Overhead,
  ) {}

  at(i: number, k: number): Column {
    const key = (i + 4096) * 8192 + k + 4096;
    const known = this.columns.get(key);
    if (known) return known;
    this.spent += READ;
    const [x, z] = [i * PITCH, k * PITCH];
    const column: number[] = [];
    if (this.columns.size >= MOST) this.clear();
    this.columns.set(key, column);
    let ground = this.floor(x, z, Infinity);
    if (ground === null) {
      this.vague.push(key);
      return column;
    }
    // Over the highest ground there is only water and sky.
    let roof = Infinity;
    for (let n = 0; n < FLOORS; n++) {
      if (roof - ground > DOOR) column.push(ground, roof);
      ground = this.floor(x, z, ground - THIN);
      if (ground === null) break;
      this.spent += UNDER;
      roof = ground + THIN + this.overhead([x, ground + THIN, z]);
      // There is ground over it, so what is solid of that has not arrived either.
      if (roof === Infinity) {
        this.vague.push(key);
        break;
      }
    }
    return column;
  }

  /** Reads columns round here that nobody has asked for yet, the nearest first, for so many rays. */
  learn([x, , z]: Vec3, reach: number, rays: number): void {
    const [i, k] = [Math.round(x / PITCH), Math.round(z / PITCH)];
    if (i !== this.i || k !== this.k) {
      [this.i, this.k] = [i, k];
      this.turn = 0;
    }
    const until = this.spent + rays;
    for (let n = 0; n < 24 && this.spent < until; n++) {
      // Round and round, a little further out each time.
      const far = Math.sqrt(this.turn) * 0.56;
      if (far * PITCH > reach) return;
      const angle = this.turn++ * 2.39996;
      this.at(i + Math.round(far * Math.cos(angle)), k + Math.round(far * Math.sin(angle)));
    }
  }

  /** More of the land may be there by now. */
  renew(): void {
    if (!this.vague.length) return;
    for (const key of this.vague) this.columns.delete(key);
    this.vague = [];
    this.i = NaN;
  }

  clear(): void {
    this.columns.clear();
    this.vague = [];
    this.i = NaN;
  }

  get known(): number {
    return this.columns.size;
  }
}

interface Step {
  readonly i: number;
  readonly k: number;
  readonly level: number;
  y: number;
  /** Metres from the start, and to the end by way of here at the least. */
  walked: number;
  hope: number;
  before: Step | null;
  done: boolean;
}

const placeKey = (i: number, k: number, level: number): number =>
  ((i + 4096) * 8192 + k + 4096) * FLOORS + level;

export interface Place {
  readonly at: Vec3;
  readonly key: number;
}

/** Looks for a way through the gaps, a few steps at a time. */
export class Search {
  /** `lost` when there is none, or none that is short enough. */
  state: 'going' | 'there' | 'lost' = 'going';
  /** Steps taken, for whoever wants to know what this costs. */
  steps = 0;
  private readonly known = new Map<number, Step>();
  private readonly heap: Step[] = [];
  private last: Step | null = null;
  private near: Step | null = null;
  private least = Infinity;

  constructor(
    private readonly gaps: Gaps,
    from: Vec3,
    private readonly to: Vec3,
    /** Ways longer than this are of no use, and nor is looking for more than so many steps. */
    private readonly most = Infinity,
    private readonly patience = 2500,
    /** Places that something stands in, which the land knows nothing about. */
    private readonly shut: ReadonlySet<number> = new Set(),
  ) {
    const [a, c] = [floor(from[0] / PITCH), floor(from[2] / PITCH)];
    for (const i of [a, a + 1]) for (const k of [c, c + 1]) this.enter(gaps.at(i, k), i, k, from);
    if (!this.heap.length) this.state = 'lost';
  }

  private enter(column: Column, i: number, k: number, from: Vec3): void {
    const y = from[1];
    for (let level = 0; 2 * level < column.length; level++) {
      const [ground = 0, roof = 0] = [column[2 * level], column[2 * level + 1]];
      if (y > ground - CLEAR && y < roof + CLEAR)
        this.meet(i, k, level, fit(y, ground, roof), null, from);
    }
  }

  private meet(
    i: number,
    k: number,
    level: number,
    y: number,
    before: Step | null,
    from: Vec3 | null,
  ): void {
    const { to, known } = this;
    const [x, z] = [i * PITCH, k * PITCH];
    const walked = before
      ? before.walked + hypot(x - before.i * PITCH, y - before.y, z - before.k * PITCH)
      : from
        ? hypot(x - from[0], y - from[1], z - from[2])
        : 0;
    const key = placeKey(i, k, level);
    const old = known.get(key);
    if (old && (old.done || old.walked <= walked)) return;
    const rest = hypot(x - to[0], y - to[1], z - to[2]);
    if (walked + rest > this.most || this.shut.has(key)) return;
    const step: Step = { i, k, level, y, walked, before, hope: walked + EAGER * rest, done: false };
    known.set(key, step);
    // The one that was longer stays in the heap, and is passed over when its turn comes.
    if (old) old.done = true;
    this.push(step);
    const close = WALKED * walked + rest;
    if (close >= this.least) return;
    this.least = close;
    this.near = step;
  }

  /** Goes on until this has cost as much as so many rays, or it is over. Returns what is left of them. */
  go(rays: number): number {
    const { gaps } = this;
    const [steps, spent] = [this.steps, gaps.spent];
    for (;;) {
      const left = rays - (this.steps - steps) * STEP - (gaps.spent - spent);
      if (left <= 0 || this.state !== 'going') return left;
      this.step();
    }
  }

  private step(): void {
    const { gaps, to } = this;
    for (;;) {
      const step = this.pop();
      if (!step || this.steps > this.patience) {
        this.state = 'lost';
        return;
      }
      if (step.done) continue;
      step.done = true;
      this.steps++;
      const { i, k, y, level } = step;
      const here = gaps.at(i, k);
      const base = here[2 * level] ?? 0;
      const top = here[2 * level + 1] ?? 0;
      if (
        max(abs(i * PITCH - to[0]), abs(k * PITCH - to[2])) <= PITCH &&
        to[1] > base - CLEAR &&
        to[1] < top + CLEAR
      ) {
        this.last = step;
        this.state = 'there';
        return;
      }
      for (let di = -1; di <= 1; di++)
        for (let dk = -1; dk <= 1; dk++) {
          if (!di && !dk) continue;
          const next = gaps.at(i + di, k + dk);
          for (let n = 0; n < next.length; n += 2) {
            const low = max(next[n] ?? 0, base);
            const high = min(next[n + 1] ?? 0, top);
            if (high - low >= DOOR) this.meet(i + di, k + dk, n / 2, fit(y, low, high), step, null);
          }
        }
      return;
    }
  }

  /** Every step of the way that was found, or of the way to the nearest place. */
  path(): Place[] {
    const list: Place[] = [];
    for (let step = this.last ?? this.near; step; step = step.before) {
      const { i, k, level, y } = step;
      list.unshift({ at: [i * PITCH, y, k * PITCH], key: placeKey(i, k, level) });
    }
    return list;
  }

  private push(step: Step): void {
    const { heap } = this;
    let at = heap.push(step) - 1;
    while (at > 0) {
      const up = (at - 1) >> 1;
      const over = heap[up];
      if (!over || over.hope <= step.hope) break;
      heap[at] = over;
      at = up;
    }
    heap[at] = step;
  }

  private pop(): Step | undefined {
    const { heap } = this;
    const [top] = heap;
    const last = heap.pop();
    if (!last || !heap.length) return top;
    let at = 0;
    for (;;) {
      const [left, right] = [heap[2 * at + 1], heap[2 * at + 2]];
      const less = right && left && right.hope < left.hope ? right : left;
      if (!less || less.hope >= last.hope) break;
      heap[at] = less;
      at = less === left ? 2 * at + 1 : 2 * at + 2;
    }
    heap[at] = last;
    return top;
  }
}

/** As high as before, if that is neither in the ground nor in the roof. */
function fit(y: number, ground: number, roof: number): number {
  const room = min(CLEAR, (roof - ground) / 2);
  return min(roof - room, max(ground + room, y));
}
