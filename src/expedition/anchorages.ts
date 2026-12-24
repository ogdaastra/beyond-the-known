import type { Vec3 } from '../contracts';
import { HAWSE, KEEL, sail, sections } from './horizon-plan';

/** What she can do with a piece of water. */
export type Water =
  /** Rock, a beach, or a sea too shallow or too narrow for her. */
  | 'shut'
  /** She can run on it, but not go under. */
  | 'shoal'
  /** She can run on it and dive in it. */
  | 'deep';

/** Metres between soundings, and the chart that they are taken over. */
const STEP = 4;
const [WEST, NORTH, EAST, SOUTH] = [-768, -768, 768, 768] as const;
const [WIDE, HIGH] = [(EAST - WEST) / STEP, (SOUTH - NORTH) / STEP] as const;
/** The same for whoever draws it: its north-west corner, and how many metres it is across. */
export const CHARTED = {
  west: WEST,
  north: NORTH,
  wide: EAST - WEST,
  deep: SOUTH - NORTH,
} as const;
/** An odd offset, so that few soundings fall on the edge between two faces of the land. */
const OFF = 0.413;

/** Metres of water that she floats in with a little to spare, and that she can go under in. */
export const FLOATS = -KEEL + 1;
export const DIVES = sail.top - KEEL + 2.6;
/** Half her width with room to steer, and half her length. */
const HALF = Math.max(...sections.map(({ half }) => half)) + 1.8;
const LONG = Math.max(...sections.map(({ x }) => Math.abs(x))) + 1;
/** An anchor holds in no more water than this. */
const HOLDS = 45;
/** Metres round a good anchorage in which nothing stands, so that she can swing. */
const ROOMY = 26;

/** Somewhere to lie: afloat, with her bow this way. */
export interface Mooring {
  readonly at: Vec3;
  readonly heading: number;
}

/**
 * Where a vessel of the Horizon's size can go, from nothing but the height of the land. It is read a
 * little at a time, and what has been read is kept, so the chart grows with what has been loaded.
 */
export class Anchorages {
  /** Metres of water at each sounding, 0 on land, and NaN where nothing is known. */
  private readonly depths = new Float32Array(WIDE * HIGH).fill(NaN);
  /** Metres from each sounding to the nearest that is too shallow to float in, or to dive in. */
  private readonly floating = new Float32Array(WIDE * HIGH);
  private readonly diving = new Float32Array(WIDE * HIGH);
  /** Which waters belong together. 0 is none. */
  private readonly waters = new Int32Array(WIDE * HIGH);
  private readonly queue = new Int32Array(WIDE * HIGH);
  private widest = 0;
  private at = 0;
  private fresh = false;
  private stale = true;
  /** Goes up whenever there is something new to draw. */
  version = 0;

  static readonly columns = WIDE;
  static readonly rows = HIGH;

  constructor(private readonly heightAt: (x: number, z: number) => number | null) {}

  /**
   * Takes some more soundings, and goes round again for places that were not loaded. Four thousand
   * take about two milliseconds, and thirty-six such calls cover the chart. Returns whether it has.
   */
  survey(soundings = 4096): boolean {
    const { depths } = this;
    for (let n = 0; n < soundings; n++) {
      const cell = this.at;
      this.at = (this.at + 1) % depths.length;
      if (!Number.isNaN(depths[cell])) continue;
      const height = this.heightAt(
        WEST + OFF + STEP * (cell % WIDE),
        NORTH + OFF + STEP * Math.floor(cell / WIDE),
      );
      if (height === null) continue;
      depths[cell] = Math.max(0, -height);
      this.fresh = true;
    }
    if (this.at >= soundings) return false;
    // It is only drawn again once the whole round is done, because that takes longer.
    this.stale ||= this.fresh;
    this.fresh = false;
    return true;
  }

  private cell(x: number, z: number): number {
    const i = Math.round((x - WEST - OFF) / STEP);
    const j = Math.round((z - NORTH - OFF) / STEP);
    return i < 0 || j < 0 || i >= WIDE || j >= HIGH ? -1 : j * WIDE + i;
  }

  /** Works out what the soundings mean: how wide each water is, and what it is joined to. */
  private draw(): void {
    if (!this.stale) return;
    this.stale = false;
    this.version++;
    this.spread(this.floating, FLOATS);
    this.spread(this.diving, DIVES);
    const { waters, queue, floating } = this;
    waters.fill(0);
    let [many, most] = [0, 0];
    for (let first = 0; first < waters.length; first++) {
      if (waters[first] || (floating[first] ?? 0) < HALF) continue;
      many++;
      let tail = 1;
      queue[0] = first;
      waters[first] = many;
      for (let head = 0; head < tail; head++) {
        const cell = queue[head] ?? 0;
        const column = cell % WIDE;
        for (const next of [
          column ? cell - 1 : -1,
          column < WIDE - 1 ? cell + 1 : -1,
          cell - WIDE,
          cell + WIDE,
        ]) {
          if (next < 0 || next >= waters.length) continue;
          if (waters[next] || (floating[next] ?? 0) < HALF) continue;
          waters[next] = many;
          queue[tail++] = next;
        }
      }
      if (tail <= most) continue;
      most = tail;
      this.widest = many;
    }
  }
  /** Two sweeps over the chart, there and back, each handing on how near the last shoal was. */
  private spread(out: Float32Array, least: number): void {
    const { depths } = this;
    const [straight, slant] = [STEP, STEP * Math.SQRT2];
    for (let i = 0; i < out.length; i++) out[i] = (depths[i] ?? 0) >= least ? 1e4 : 0;
    const near = (cell: number, column: number, way: 1 | -1) => {
      let far = out[cell] ?? 0;
      if (!far) return;
      const side = column - way;
      const [row, past] = [cell - way * WIDE, column + way];
      if (side >= 0 && side < WIDE) far = Math.min(far, (out[cell - way] ?? 0) + straight);
      if (row >= 0 && row < out.length) {
        far = Math.min(far, (out[row] ?? 0) + straight);
        if (side >= 0 && side < WIDE) far = Math.min(far, (out[row - way] ?? 0) + slant);
        if (past >= 0 && past < WIDE) far = Math.min(far, (out[row + way] ?? 0) + slant);
      }
      out[cell] = far;
    };
    for (let cell = 0; cell < out.length; cell++) near(cell, cell % WIDE, 1);
    for (let cell = out.length - 1; cell >= 0; cell--) near(cell, cell % WIDE, -1);
  }

  /** What she can do here, or null where the land is not known. */
  water(x: number, z: number): Water | null {
    return this.waterIn(this.cell(x, z));
  }
  /** The same by column and row from the north-west corner, for whoever draws the chart. */
  waterIn(cell: number): Water | null {
    this.draw();
    const depth = this.depths[cell];
    if (depth === undefined || Number.isNaN(depth)) return null;
    if ((this.floating[cell] ?? 0) < HALF) return 'shut';
    return (this.diving[cell] ?? 0) < HALF ? 'shoal' : 'deep';
  }
  /** Metres of water here, 0 on land, or null where nobody has looked. */
  depth(x: number, z: number): number | null {
    const depth = this.depths[this.cell(x, z)];
    return depth === undefined || Number.isNaN(depth) ? null : depth;
  }
  /** Metres from here to the nearest shoal, rock or end of the chart. */
  room(x: number, z: number): number {
    this.draw();
    return this.floating[this.cell(x, z)] ?? 0;
  }
  /** Whether she could sail from one of these places to the other. */
  joined([x, , z]: Vec3, [tx, , tz]: Vec3): boolean {
    this.draw();
    const water = this.waters[this.cell(x, z)] ?? 0;
    return water !== 0 && water === this.waters[this.cell(tx, tz)];
  }

  /** Whether she floats clear with her middle here and her bow this way. */
  fits(x: number, z: number, heading: number): boolean {
    const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
    for (let along = -LONG; along <= LONG; along += LONG / 9)
      for (const side of [-HALF, -HALF / 2, 0, HALF / 2, HALF]) {
        // Her ends are narrower than her middle.
        const out = Math.abs(along) > LONG * 0.8 ? side * 0.6 : side;
        const height = this.heightAt(x - sin * along + cos * out, z - cos * along - sin * out);
        if (height === null || height > -FLOATS) return false;
      }
    return true;
  }

  /**
   * The best place to lie near a point: in the open sea's own water, shallow enough to anchor in,
   * with room to swing where there is any. Null when there is none within `reach` metres.
   */
  nearest(x: number, z: number, reach = 260): Mooring | null {
    this.draw();
    const [i0, j0] = [(x - WEST - OFF) / STEP, (z - NORTH - OFF) / STEP];
    const far = reach / STEP;
    // The first one that she fits in, beginning with the best.
    for (let passed = -1; ;) {
      let best = reach;
      let place = -1;
      for (let j = Math.max(0, Math.ceil(j0 - far)); j <= Math.min(HIGH - 1, j0 + far); j++)
        for (let i = Math.max(0, Math.ceil(i0 - far)); i <= Math.min(WIDE - 1, i0 + far); i++) {
          const cell = j * WIDE + i;
          const depth = this.depths[cell] ?? 0;
          if (this.waters[cell] !== this.widest || depth > HOLDS) continue;
          const room = this.floating[cell] ?? 0;
          if (room < LONG) continue;
          const cost = Math.hypot(i - i0, j - j0) * STEP + Math.max(0, ROOMY - room) * 2;
          if (cost >= best || cost <= passed) continue;
          best = cost;
          place = cell;
        }
      if (place < 0) return null;
      const [ax, az] = [
        WEST + OFF + STEP * (place % WIDE),
        NORTH + OFF + STEP * Math.floor(place / WIDE),
      ];
      // Bow to the open water, and her stern to where she was asked for.
      const heading = this.lying(ax, az, Math.atan2(x - ax, z - az));
      if (heading !== null) return { at: [ax, 0, az], heading };
      passed = best;
    }
  }
  /** The heading nearest to this one on which she lies clear, with a bed for the anchor at her bow. */
  private lying(x: number, z: number, heading: number): number | null {
    for (let i = 0; i <= 12; i++)
      for (const side of i % 12 ? [1, -1] : [1]) {
        const turned = heading + (side * i * Math.PI) / 12;
        const [sin, cos] = [Math.sin(turned), Math.cos(turned)];
        const bed = this.heightAt(x + HAWSE[2] * sin, z + HAWSE[2] * cos);
        if (bed !== null && bed > -HOLDS && this.fits(x, z, turned)) return Math.atan2(sin, cos);
      }
    return null;
  }
}
