import type { Vec3 } from '../contracts';
import { Search, type Gaps, type Place } from './gaps';

const { acos, cos, hypot, max, min, PI, sin } = Math;

type Point = [x: number, y: number, z: number];

/** Metres from one point to the first thing in the way to another, or Infinity with nothing there. */
export type Sight = (from: Vec3, to: Vec3) => number;

interface Corner {
  at: Vec3;
  /** Metres that it is moved by to find a shorter way. */
  stride: number;
}

/** How a sound gets to the ear. */
export interface Way {
  readonly source: Point;
  /** Metres round the source that belong to it, so that its own body is not in its way. */
  readonly girth: number;
  /** Its place was made up, to have a direction. In the open such a sound is simply there. */
  readonly loose: boolean;
  /** Metres from which it is too faint to be worth a search through the land. */
  readonly reach: number;
  /** `shut` is for a source with rock all round it, and until a way has been found. */
  state: 'clear' | 'round' | 'shut';
  /** From the ear on. */
  corners: Corner[];
  /** Where the corners lead. It is the source, or, if that is shut, the nearest place to it. */
  end: Vec3;
  /** Where the ear was when it last had the next corner in sight. */
  last: Vec3 | null;
  /** Places tried round what is in the way, one after the other. */
  tried: number;
  turn: number;
  /** Times that it was held. */
  held: number;
  /** Tries in a row that found nothing shorter, and where the ear was for the first of them. */
  still: number;
  readonly rest: Point;
  search: Search | null;
  /** What turned out not to be open after all. */
  readonly walls: Set<number>;
  /** Where the ear was when the land was last searched to the end, and how often it has been. */
  asked: Vec3 | null;
  searches: number;
}

/** What the ear makes of a way. */
export interface Heard {
  /** Which way the sound comes from, as a unit vector. */
  readonly from: Vec3;
  /** Metres it has come, round all the corners. */
  readonly far: number;
  /** Radians it was turned by, all together. */
  readonly bend: number;
  /** Metres of rock it had to go through. */
  readonly rock: number;
}

/** Metres by which two rays may miss each other and still have met the same face. */
const TOUCH = 0.3;
/** Something is only half buried when it is no further in than this. */
const HALF = 3;
/** Beside something that was built: metres off the straight line, and which way, with up first. */
const RINGS = [1.3, 2.6, 5, 10] as const;
const SPOKES = [90, 0, 180, 45, 135, 270, 315, 225].map((turn) => (turn * PI) / 180);
/** The sound is heard from where its way goes in the first few metres. */
const AIM = 2.5;
/** Closer to a corner than this, it is already half round it. */
const EDGE = 1.5;
const FINEST = 0.1;
/** Tries that come to nothing before the thread is as tight as it gets. */
const STILL = 20;
/** A way is short enough when it is no more than this many times as long as the straight line. */
const ENOUGH = 1.12;
/** Metres to go before it is worth looking for a better one. */
const ANEW = 3;
/** The most steps in one search. A way that is so much longer than the straight line is of no use. */
const PATIENCE = 1000;
const ROUND = 2.5;
const LONGER = 40;
/** Times that something may turn out to stand in the way that was found. */
const AGAIN = 3;

const apart = (a: Vec3, b: Vec3): number => hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const along = (a: Vec3, b: Vec3, share: number): Point => [
  a[0] + (b[0] - a[0]) * share,
  a[1] + (b[1] - a[1]) * share,
  a[2] + (b[2] - a[2]) * share,
];

/**
 * Finds the way that a sound takes round whatever is between it and the ear. It is a thread, pulled
 * tight: from the ear to the edge of an opening, from there to the next, and so to the source. As the
 * ear moves, the thread is let out and pulled in again, so it is seldom looked for more than once.
 */
export class Ways {
  private left = 0;
  private ear: Vec3 = [0, 0, 0];
  private doors: (() => readonly Vec3[]) | null = null;

  constructor(
    private readonly sight: Sight,
    private readonly gaps: Gaps,
    private readonly random: () => number = Math.random,
  ) {}

  private gap(from: Vec3, to: Vec3): number {
    this.left--;
    return this.sight(from, to);
  }

  private sees(from: Vec3, to: Vec3): boolean {
    return this.gap(from, to) === Infinity;
  }

  /** A sound begins there. `tend` it at once, and it is known where it is heard from. */
  begin([x, y, z]: Vec3, girth: number, loose: boolean, reach = Infinity): Way {
    const source: Point = [x, y, z];
    return {
      ...{ source, girth, loose, reach, state: 'clear', corners: [], end: source, last: null },
      ...{ tried: 0, turn: 0, held: 0, still: 0, rest: [0, 0, 0] },
      ...{ search: null, walls: new Set(), asked: null, searches: 0 },
    };
  }

  /**
   * Keeps up with the ear, or goes on looking, with so many rays, and returns what is left of them.
   * `closed` is for under rock. Between rooms there is no way but through the `doors`.
   */
  tend(
    way: Way,
    ear: Vec3,
    rays: number,
    closed: boolean,
    doors: (() => readonly Vec3[]) | null = null,
  ): number {
    this.left = rays;
    this.ear = [...ear];
    this.doors = doors;
    if (this.straight(way, closed)) {
      this.drop(way);
      way.state = 'clear';
      way.last = this.ear;
      return this.left;
    }
    if (way.state === 'clear') this.lose(way);
    else if (way.corners.length) this.hold(way);
    if (way.state === 'round') this.better(way);
    else this.seek(way);
    this.pull(way);
    return this.left;
  }

  /** Nothing in between. The source may itself be in the ground, or in what it is a part of. */
  private straight(way: Way, closed: boolean): boolean {
    const { source, girth, loose, state } = way;
    if (loose && !closed) return true;
    const far = apart(this.ear, source);
    if (far <= girth) return true;
    const gap = this.gap(this.ear, source);
    if (gap >= far - girth) return true;
    if (state === 'round') return false;
    const back = this.gap(source, this.ear);
    return far - gap - back < TOUCH && (!closed || back < HALF);
  }

  /** It has just gone out of sight, and is heard past where the ear was a moment ago. */
  private lose(way: Way): void {
    const { last } = way;
    this.drop(way);
    if (!last || !this.sees(this.ear, last)) return;
    way.corners = [{ at: last, stride: 1 }];
    way.state = 'round';
  }

  /** Lets the thread out behind the ear. */
  private hold(way: Way): void {
    const { corners, last, end } = way;
    const [first] = corners;
    if (first && this.sees(this.ear, first.at)) way.last = this.ear;
    // If they have not moved, something else has: a door is shut.
    else if (last && apart(this.ear, last) > 0.02 && this.sees(this.ear, last))
      corners.unshift({ at: last, stride: 1 });
    else this.drop(way);
    if (corners.length > 12) this.drop(way);
    // That can be further along, too.
    if (way.held++ % 4 || !way.corners.length) return;
    const i = (way.held >> 2) % corners.length;
    const from = corners[i];
    if (from && !this.sees(from.at, corners[i + 1]?.at ?? end)) this.drop(way);
  }

  /** Forgets how it came. */
  drop(way: Way): void {
    way.state = 'shut';
    way.corners = [];
    way.end = way.source;
    way.last = way.search = way.asked = null;
    way.tried = way.still = way.searches = 0;
    way.walls.clear();
  }

  /** Pulls the thread tight. A corner is let go of, or moved to where the way is shorter. */
  private pull(way: Way): void {
    const { corners, end } = way;
    if (way.still > STILL) {
      if (apart(way.rest, this.ear) < 0.15) return;
      way.still = 0;
    }
    if (!way.still) for (const k of [0, 1, 2] as const) way.rest[k] = this.ear[k];
    while (this.left > 1 && corners.length) {
      const turn = way.turn++;
      const i = turn % corners.length;
      const corner = corners[i];
      if (!corner) return;
      const before = corners[i - 1]?.at ?? this.ear;
      const after = corners[i + 1]?.at ?? end;
      if (turn % 4 === 0 || apart(before, corner.at) < 0.2 || apart(corner.at, after) < 0.2) {
        if (this.sees(before, after)) {
          corners.splice(i, 1);
          way.still = 0;
          continue;
        }
      }
      const shorter = this.slide(corner, before, after) || this.nudge(corner, before, after);
      way.still = shorter ? 0 : way.still + 1;
    }
  }

  /** Along the thread itself nothing is in the way, so that takes a single ray. */
  private slide(corner: Corner, before: Vec3, after: Vec3): boolean {
    const { random } = this;
    const [to, other] = random() < 0.5 ? [before, after] : [after, before];
    const next = along(corner.at, to, 0.15 + 0.85 * random());
    const now = apart(to, corner.at) + apart(corner.at, other);
    if (apart(to, next) + apart(next, other) > now - 0.004 || !this.sees(other, next)) return false;
    corner.at = next;
    return true;
  }

  private nudge(corner: Corner, before: Vec3, after: Vec3): boolean {
    const { at, stride } = corner;
    const line = apart(before, after);
    const now = apart(before, at) + apart(at, after);
    if (now - line < 0.004) return false;
    // The nearest place on the straight line, which is where it would be with nothing in the way.
    const [lx, ly, lz] = [after[0] - before[0], after[1] - before[1], after[2] - before[2]];
    const on =
      line > 0
        ? ((at[0] - before[0]) * lx + (at[1] - before[1]) * ly + (at[2] - before[2]) * lz) /
          (line * line)
        : 0;
    const goal = along(before, after, max(0, min(1, on)));
    const off = apart(at, goal) || 1;
    const { random } = this;
    for (let i = 0; i < 4; i++) {
      const pull = min(1, stride / off) * (0.4 + 0.6 * random());
      const side = 1.4 * stride * (i ? 1 : 0);
      const next: Point = along(at, goal, pull);
      for (const k of [0, 1, 2] as const) next[k] += (random() - 0.5) * side;
      if (apart(before, next) + apart(next, after) > now - 0.002) continue;
      if (this.sees(before, next) && this.sees(next, after)) {
        corner.at = next;
        corner.stride = min(8, stride * 1.6);
        return true;
      }
      break;
    }
    // From small steps back to large ones, for where an edge can only be passed in one go.
    corner.stride = stride > FINEST ? max(FINEST, stride * 0.6) : 2;
    return false;
  }

  /** Metres from the ear to the end, by way of these. */
  private long(corners: readonly Corner[], end: Vec3): number {
    let [far, from]: [number, Vec3] = [0, this.ear];
    for (const { at } of corners) {
      far += apart(from, at);
      from = at;
    }
    return far + apart(from, end);
  }

  /** Another opening may be nearer by now than the one that they came in by. */
  private better(way: Way): void {
    if (this.doors) return;
    if (!way.search) {
      if (way.asked && apart(way.asked, this.ear) < ANEW) return;
      const long = this.long(way.corners, way.source);
      if (long < ENOUGH * apart(this.ear, way.source)) return;
      way.search = new Search(this.gaps, this.ear, way.source, long, PATIENCE, way.walls);
    }
    const found = this.look(way);
    if (!found || this.long(found, way.source) > 0.97 * this.long(way.corners, way.source)) return;
    way.corners = found;
    way.last = this.ear;
    way.still = 0;
  }

  /** Nobody knows yet how it gets here, or it can't. */
  private seek(way: Way): void {
    const found = this.doors
      ? this.through(this.doors(), way.source)
      : (this.beside(way) ?? this.look(way));
    if (!found) return;
    way.state = 'round';
    way.corners = found;
    way.end = way.source;
    way.last = this.ear;
    way.still = way.tried = 0;
  }

  /** From door to door, as long as every one of them stands open. */
  private through(doors: readonly Vec3[], source: Vec3): Corner[] | null {
    let from = this.ear;
    for (const at of [...doors, source]) {
      if (!this.sees(from, at)) return null;
      from = at;
    }
    return doors.map((at) => ({ at, stride: 0.5 }));
  }

  /** Round something that was built, or a stone. Such things are gone round just once. */
  private beside(way: Way): Corner[] | null {
    const { ear } = this;
    const { source } = way;
    const total = RINGS.length * SPOKES.length;
    const far = apart(ear, source);
    if (way.tried >= total || this.left < 5) return null;
    const [gap, back] = [this.gap(ear, source), this.gap(source, ear)];
    const middle = min(1, max(0, (min(gap, far) + far - min(back, far)) / 2 / far));
    const [dx, dy, dz] = [
      (source[0] - ear[0]) / far,
      (source[1] - ear[1]) / far,
      (source[2] - ear[2]) / far,
    ];
    // Level, across the line. Straight up or down, any side is as good as another.
    const flat = hypot(dx, dz);
    const [sx, sz] = flat > 1e-3 ? [-dz / flat, dx / flat] : [1, 0];
    const up: Vec3 = [-sz * dy, sz * dx - sx * dz, sx * dy];
    // Up is the way over it.
    const over = up[1] < 0 ? -1 : 1;
    while (this.left > 1 && way.tried < total) {
      const n = way.tried++;
      const ring = RINGS[Math.floor(n / SPOKES.length)] ?? 0;
      const spoke = SPOKES[n % SPOKES.length] ?? 0;
      const [a, b] = [ring * cos(spoke), ring * sin(spoke) * over];
      const at = along(ear, source, middle);
      at[0] += sx * a + up[0] * b;
      at[1] += up[1] * b;
      at[2] += sz * a + up[2] * b;
      if (this.sees(ear, at) && this.sees(at, source)) return [{ at, stride: ring / 2 }];
    }
    return null;
  }

  /** Through the land, for as long as there is something to spend on it. */
  private look(way: Way): Corner[] | null {
    if (!way.search) {
      if (way.asked && apart(way.asked, this.ear) < ANEW) return null;
      const far = apart(this.ear, way.source);
      if (far > way.reach) return null;
      const most = ROUND * far + LONGER;
      way.search = new Search(this.gaps, this.ear, way.source, most, PATIENCE, way.walls);
    }
    const { search } = way;
    if (this.left > 0) this.left = search.go(this.left);
    if (search.state === 'going') return null;
    way.search = null;
    way.asked = this.ear;
    const path = search.path();
    const corners = this.thin(path, way.source, way.walls);
    if (corners && search.state === 'there') {
      way.searches = 0;
      return corners;
    }
    // Something else stood in it, so the next search goes round that.
    if (!corners && way.searches++ < AGAIN) way.asked = null;
    // With no way in, it is heard from wherever leads nearest to it.
    else if (way.state === 'shut' && corners?.length) {
      const last = corners.pop();
      if (last && apart(last.at, way.source) < 0.85 * apart(this.ear, way.source)) {
        way.end = last.at;
        way.corners = corners;
        way.last = this.ear;
        way.still = 0;
      }
    }
    return null;
  }

  /** Only the corners of a way that was found step by step. Null if something is in it. */
  private thin(path: readonly Place[], end: Vec3, walls: Set<number>): Corner[] | null {
    const corners: Corner[] = [];
    let from = this.ear;
    let next = 0;
    while (!this.sees(from, end) && next < path.length) {
      let [best, over] = [next - 1, path.length];
      for (let step = 1, n = next; n < path.length; n = min(n + step, path.length)) {
        const place = path[n];
        if (!place || !this.sees(from, place.at)) {
          over = n;
          break;
        }
        best = n;
        step *= 2;
      }
      while (over - best > 1 && best >= next) {
        const half = (best + over) >> 1;
        const place = path[half];
        if (place && this.sees(from, place.at)) best = half;
        else over = half;
      }
      const place = path[best];
      if (best < next || !place) {
        const wall = path[next];
        if (wall) walls.add(wall.key);
        return null;
      }
      corners.push({ at: place.at, stride: 1 });
      from = place.at;
      next = best + 1;
    }
    return corners;
  }

  /** What there is to hear of it from here. */
  hear({ source, corners, end, state }: Way, ear: Vec3): Heard {
    const points = [ear, ...corners.map(({ at }) => at), end];
    if (state !== 'clear' && end !== source) points.push(source);
    let [far, bend] = [0, 0];
    let aim: Vec3 | null = null;
    for (let i = 1; i < points.length; i++) {
      const [a, b, c] = [points[i - 1], points[i], points[i + 1]];
      if (!a || !b) break;
      const leg = apart(a, b);
      if (!aim && far + leg > AIM) aim = along(a, b, (AIM - far) / leg);
      far += leg;
      const next = c ? apart(b, c) : 0;
      if (!c || !leg || !next) continue;
      let turn = 0;
      for (const k of [0, 1, 2] as const) turn += ((b[k] - a[k]) * (c[k] - b[k])) / (leg * next);
      const close = i === 1 ? min(1, leg / EDGE) : 1;
      bend += acos(max(-1, min(1, turn))) * close * close * (3 - 2 * close);
    }
    aim ??= points[points.length - 1] ?? source;
    const long = apart(ear, aim) || 1;
    return {
      from: [(aim[0] - ear[0]) / long, (aim[1] - ear[1]) / long, (aim[2] - ear[2]) / long],
      far,
      bend,
      rock: state === 'shut' ? apart(corners.length || end !== source ? end : ear, source) : 0,
    };
  }
}
