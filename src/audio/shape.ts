import type { Vec3 } from '../contracts';
import { FEELS, freePath } from './answers';
import { gives, REACH, ways } from './walls';

const { abs, hypot, log, max, min, sqrt } = Math;

export interface Hit {
  readonly distance: number;
  readonly point: Vec3;
  readonly normal: Vec3;
}
/** The rock in one direction from somewhere, or null when there is none within so many metres. */
export type Feel = (from: Vec3, way: Vec3, most: number) => Hit | null;

/** One wall that faces the ear, and so sends a sound straight back to it. */
export interface Side {
  way: Vec3;
  far: number;
  /** Goes up by one whenever it is another wall. */
  turn: number;
}

/** Where a side tunnel, or the next hall, opens out of the place that the ear is in. */
export interface Mouth {
  way: Vec3;
  /** Metres to the end of what can be seen of it. */
  far: number;
  /** How much of what this place answers comes out of it, from 0 to 1. */
  share: number;
  /** How large it is in there: 0 for a crawl, 1 for a hall. */
  large: number;
  turn: number;
}

/** Directions that are remembered, and how many are felt in a second. */
const KEPT = 64;
const EVERY = 120;
/** Seconds between two looks at a wall or a mouth, one at a time. */
const LOOK = 0.07;
const CHECK = 0.25;
/** Cosines of the angles that walls keep from each other, and mouths. */
const APART = 0.7;
const OTHER = 0.77;
const TWO = 0.4;
/** A wall that is suddenly this much nearer or further is another wall. */
const STEP = 3;
/** Under this there is only the floor, and what is right under a head seems to be behind it. */
const FLOOR = -0.5;
/** How much further than the walls it has to go somewhere, times and metres, and for how much less it stays. */
const [DEEPER, FURTHER, STAYS] = [1.7, 4, 0.85];
/** Rings round a direction, in radians, by which a mouth is measured, and rays in each. */
const RINGS = [0.14, 0.36] as const;
const ROUND = 6;
/** How much further it goes than right beside it. The corner of a room does not, and is no way out. */
const STANDS_OUT = 1.6;
/** A new one this much deeper takes the place of one that is there. */
const INSTEAD = 1.5;
/** The most that one mouth gives of the whole answer, and that all of them do. */
const MOST = 0.62;
const ALL = 0.75;
/** Metres between walls in a crawl, and in a hall. */
const [CRAWL, HALL] = [2.5, 14];
const ROOF = 15;

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = ([x, y, z]: Vec3): Vec3 => {
  const long = hypot(x, y, z) || 1;
  return [x / long, y / long, z / long];
};
const along = (from: Vec3, way: Vec3, far: number): Vec3 => [
  from[0] + way[0] * far,
  from[1] + way[1] * far,
  from[2] + way[2] * far,
];

/** Directions that never fall into a pattern, and are evenly spread however many there have been. */
function direction(n: number): Vec3 {
  const y = 1 - 2 * ((0.5 + n * 0.7548776662466927) % 1);
  const turn = 2 * Math.PI * ((n * 0.5698402909980532) % 1);
  const flat = sqrt(1 - y * y);
  return [flat * Math.cos(turn), y, flat * Math.sin(turn)];
}

/** Two directions across another one. */
function across([x, y, z]: Vec3): readonly [Vec3, Vec3] {
  const side = abs(y) < 0.9 ? unit([z, 0, -x]) : unit([0, -z, y]);
  return [side, [y * side[2] - z * side[1], z * side[0] - x * side[2], x * side[1] - y * side[0]]];
}

interface Felt {
  readonly way: Vec3;
  readonly hit: Hit | null;
}

/**
 * What a closed place looks like to the ear: the walls that face it, and the ways out of it. It is felt
 * a few directions at a time, and what was felt stays where it is in the world while the ear moves on.
 */
export class Shape {
  readonly sides: readonly Side[] = ways.map((way) => ({ way, far: Infinity, turn: 0 }));
  readonly mouths: readonly Mouth[] = [0, 1].map(() => ({
    way: [0, 0, -1] as Vec3,
    far: 0,
    share: 0,
    large: 0,
    turn: 0,
  }));
  /** Metres to the rock, one direction with another. */
  typical = 0;
  /** How much louder or softer the walls have to be to be as loud as six fixed ones. */
  even = 1;
  private felt: Felt[] = [];
  private count = 0;
  private owed = 0;
  private lookIn = 0;
  private checkIn = 0;
  private next = 0;
  /** The end of what is seen of each mouth, in the world. */
  private readonly deep: [Vec3 | null, Vec3 | null] = [null, null];
  /** Metres to the rock in the fixed directions. */
  private readonly fixed: number[] = ways.map(() => Infinity);

  /** They are somewhere else, or out in the open. */
  clear(): void {
    this.felt = [];
    this.owed = this.lookIn = this.checkIn = 0;
    for (const i of this.sides.keys()) this.lose(i);
    for (const i of [0, 1] as const) this.close(i);
  }

  update(dt: number, ear: Vec3, feel: Feel): void {
    const fresh = !this.felt.length;
    this.owed = fresh ? KEPT : min(6, this.owed + EVERY * dt);
    for (; this.owed >= 1; this.owed--) {
      const way = direction(this.count++);
      this.felt[this.count % KEPT] = { way, hit: feel(ear, way, FEELS) };
    }
    this.lookIn -= dt;
    this.checkIn -= dt;
    if (fresh) {
      for (const [i, way] of ways.entries())
        this.fixed[i] = feel(ear, way, REACH)?.distance ?? Infinity;
      this.measure(ear);
      for (const i of this.sides.keys()) this.face(i, ear, feel);
      this.level();
    } else if (this.lookIn <= 0) {
      this.lookIn = LOOK;
      this.measure(ear);
      const i = (this.next = (this.next + 1) % this.sides.length);
      this.fixed[i] = feel(ear, ways[i] ?? [1, 0, 0], REACH)?.distance ?? Infinity;
      this.face(i, ear, feel);
      this.level();
    }
    if (this.checkIn > 0) return;
    this.checkIn = CHECK;
    this.check(ear, feel);
  }

  private measure(ear: Vec3): void {
    const far = this.felt.map(({ hit }) => (hit ? this.reach(ear, hit) : FEELS));
    far.sort((a, b) => a - b);
    this.typical = far[far.length >> 1] ?? FEELS;
  }

  private reach(ear: Vec3, { point }: Hit): number {
    return hypot(point[0] - ear[0], point[1] - ear[1], point[2] - ear[2]);
  }

  private level(): void {
    const power = (far: readonly number[]) => far.reduce((sum, one) => sum + gives(one) ** 2, 0);
    const now = power(this.sides.map(({ far }) => far));
    this.even = now ? max(0.4, min(1.6, sqrt(power(this.fixed) / now))) : 1;
  }

  private lose(i: number): void {
    const side = this.sides[i];
    if (side) side.far = Infinity;
  }

  /** Follows one wall, and takes a better one if this is the worst. */
  private face(i: number, ear: Vec3, feel: Feel): void {
    const { sides } = this;
    const side = sides[i];
    if (!side) return;
    const near = (way: Vec3, than: number) =>
      sides.some((one) => one !== side && one.far < Infinity && dot(one.way, way) > than);
    if (side.far < Infinity) {
      const hit = feel(ear, side.way, REACH);
      const facing = hit ? -dot(hit.normal, side.way) : 0;
      if (!hit || facing < 0.4) side.far = Infinity;
      else {
        if (abs(hit.distance - side.far) > STEP) side.turn++;
        side.far = hit.distance;
        // To where the wall is nearest, a part of the way at a time.
        const [x, y, z] = side.way;
        const [nx, ny, nz] = hit.normal;
        const way = unit([x - 0.4 * (x + nx), y - 0.4 * (y + ny), z - 0.4 * (z + nz)]);
        if (way[1] > FLOOR && !near(way, OTHER)) side.way = way;
        if (near(side.way, OTHER + 0.1)) side.far = Infinity;
      }
    }
    const worth = gives(side.far);
    if (sides.some((one) => gives(one.far) < worth)) return;
    let best: Side | null = null;
    let most = max(1e-3, 1.4 * worth);
    for (const { hit } of this.felt) {
      if (!hit) continue;
      const far = this.reach(ear, hit);
      const { point: p, normal } = hit;
      const way = unit([p[0] - ear[0], p[1] - ear[1], p[2] - ear[2]]);
      const facing = -dot(way, normal);
      if (facing < 0.6 || way[1] < FLOOR) continue;
      const score = gives(far) * facing * facing;
      if (score <= most || near(way, APART)) continue;
      most = score;
      best = { way, far, turn: 0 };
    }
    // It was seen from somewhere else, so look again from here.
    const now = best && feel(ear, best.way, REACH);
    if (!best || !now || abs(now.distance - best.far) > STEP) return;
    Object.assign(side, { way: best.way, far: now.distance, turn: side.turn + 1 });
  }

  private close(i: 0 | 1): void {
    this.deep[i] = null;
    const mouth = this.mouths[i];
    if (mouth) mouth.share = 0;
  }

  private get opens(): number {
    return max(DEEPER * this.typical, this.typical + FURTHER);
  }

  /** Looks whether both mouths are still there, and for new ones among what was felt. */
  private check(ear: Vec3, feel: Feel): void {
    const { mouths, deep } = this;
    for (const i of [0, 1] as const) {
      const end = deep[i];
      const mouth = mouths[i];
      if (!end || !mouth) continue;
      const way = unit([end[0] - ear[0], end[1] - ear[1], end[2] - ear[2]]);
      const twin = i === 1 && deep[0] && dot(way, mouths[0]?.way ?? way) > TWO;
      if (twin || !this.open(i, ear, way, feel, STAYS)) this.close(i);
    }
    const far = (i: 0 | 1) => (deep[i] ? (mouths[i]?.far ?? 0) : 0);
    const free = far(0) <= far(1) ? 0 : 1;
    const taken = (way: Vec3) =>
      mouths.some((one, i) => i !== free && deep[i] && dot(one.way, way) > TWO);
    let best: Vec3 | null = null;
    let most = max(this.opens, INSTEAD * far(free));
    for (const { way, hit } of this.felt) {
      if (abs(way[1]) > 0.85) continue;
      const away = hit ? this.reach(ear, hit) : FEELS;
      if (away <= most || taken(way)) continue;
      // From where it was felt, this is where it led. From here it may be behind a corner by now.
      const to = hit
        ? unit([hit.point[0] - ear[0], hit.point[1] - ear[1], hit.point[2] - ear[2]])
        : way;
      if ((feel(ear, to, FEELS)?.distance ?? FEELS) < most) continue;
      most = away;
      best = to;
    }
    if (best && this.open(free, ear, best, feel, 1)) {
      const mouth = mouths[free];
      if (mouth) mouth.turn++;
    }
  }

  /** Measures what is that way. False when it is no way out, or a way out into the open. */
  private open(i: 0 | 1, ear: Vec3, way: Vec3, feel: Feel, less: number): boolean {
    const mouth = this.mouths[i];
    const { typical } = this;
    const enough = this.opens * less;
    const far = feel(ear, way, FEELS)?.distance ?? FEELS;
    if (!mouth || far < enough) return false;
    const [right, up] = across(way);
    let middle: Vec3 = way;
    let wide = 0;
    const beside: number[] = [];
    for (const [n, ring] of RINGS.entries())
      for (let k = 0; k < ROUND; k++) {
        const turn = (2 * Math.PI * (k + n / 2)) / ROUND;
        const [a, b] = [ring * Math.cos(turn), ring * Math.sin(turn)];
        const to = unit([
          way[0] + a * right[0] + b * up[0],
          way[1] + a * right[1] + b * up[1],
          way[2] + a * right[2] + b * up[2],
        ]);
        const away = feel(ear, to, FEELS)?.distance ?? FEELS;
        if (n) beside.push(away);
        if (away < enough) continue;
        wide += 1 / (RINGS.length * ROUND);
        middle = [middle[0] + to[0], middle[1] + to[1], middle[2] + to[2]];
      }
    beside.sort((a, b) => a - b);
    if (far < (beside[ROUND >> 1] ?? 0) * (less < 1 ? 1.1 : STANDS_OUT)) return false;
    const inside = along(ear, way, far * 0.6);
    // The open sea and the sky give nothing back.
    if (!feel(inside, [0, 1, 0], ROOF)) return false;
    const free = freePath((to) => feel(inside, to, FEELS)?.distance ?? null);
    mouth.way = unit(middle);
    mouth.far = far;
    mouth.large = max(0, min(1, log(free / CRAWL) / log(HALL / CRAWL)));
    const share = MOST * max(0, 1 - typical / far) * (0.6 + 0.4 * wide);
    mouth.share = min(share, ALL - (this.mouths[1 - i]?.share ?? 0));
    // Next time it is looked for in its middle, if that leads anywhere.
    const straight = (feel(ear, mouth.way, FEELS)?.distance ?? FEELS) > enough;
    this.deep[i] = along(ear, straight ? mouth.way : way, far * 0.9);
    return true;
  }
}
