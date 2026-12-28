import type { Vec3 } from '../contracts';
import {
  chance,
  flat,
  OVERHEAD,
  settle,
  standable,
  veer,
  Walker,
  type Ground,
  type Land,
} from './land';
import { Manners } from './manners';
import { within } from './neighbours';
import { lit } from './sea';

const STEPS = 64;

/**
 * Shut under a flat shell in dry weather. In rain it puts out a soft body and follows a line that
 * it has followed in every rain before this one, and then shuts again wherever it has got to. Lamps
 * and heavy feet shut it early, whoever they belong to. After a storm it takes its time.
 */
export class Rainback {
  readonly walker = new Walker();
  /** 0 is shut, and 1 is right out. */
  out = 0;
  /** Set for one frame, when it opens or snaps shut. */
  cry: 'open' | 'shut' | null = null;
  readonly size: number;
  readonly manners = new Manners(0.5, 22);
  /** The line it wears into the rock: a closed curve, as points on the ground. */
  readonly line: readonly Vec3[];
  private along: number;
  private wait = 0;
  private open = false;

  constructor(
    private readonly at: Vec3,
    private readonly seed: number,
    land: Land,
  ) {
    this.size = 0.8 + 0.5 * chance(seed * 3.1);
    const line: Vec3[] = [];
    for (let i = 0; i < STEPS; i++) {
      const [x, z] = this.course(i / STEPS);
      line.push([x, land.floor(x, z, at[1] + OVERHEAD) ?? at[1], z]);
    }
    this.line = line;
    this.walker.position[1] = at[1];
    this.along = chance(seed);
    this.wait = 2 + 26 * chance(seed * 1.7);
    this.move(land, 0);
  }

  /** Shut, until the rain says otherwise. */
  reset(): void {
    this.open = false;
    this.out = 0;
    this.wait = 2 + 26 * chance(this.seed * 1.7);
  }

  /** Part of the way round, from 0 to 1. */
  private course(t: number): readonly [x: number, z: number] {
    const { seed } = this;
    const a = t * Math.PI * 2;
    const turn = seed * 2.4;
    const long = 1.1 + 0.9 * chance(seed * 5.3);
    const wide = 0.6 + 0.5 * chance(seed * 7.9);
    const u = Math.cos(a) * long + 0.16 * Math.sin(a * 3 + seed);
    const v = Math.sin(a) * wide + 0.2 * Math.sin(a * 2 + seed * 1.3);
    return [
      this.at[0] + u * Math.cos(turn) + v * Math.sin(turn),
      this.at[2] + v * Math.cos(turn) - u * Math.sin(turn),
    ];
  }

  private move(land: Land, by: number): void {
    const { walker } = this;
    this.along = (this.along + by) % 1;
    const [x, z] = this.course(this.along);
    const [ax, az] = this.course(this.along + 0.012);
    walker.position[0] = x;
    walker.position[2] = z;
    walker.heading = Math.atan2(ax - x, az - z);
    const [bx, bz] = this.course(this.along + 0.024);
    walker.bend = veer(walker.heading, Math.atan2(bx - ax, bz - az));
    walker.lie(land, 0.14);
  }

  update(land: Land, dt: number): void {
    const { visitor } = land;
    const { walker } = this;
    this.cry = null;
    // Everything is still soaked for a while after a storm.
    const rains = land.wet > 0.12 || land.around.stirred > 0.3;
    const far = visitor.near ? flat(visitor.position, walker.position) : Infinity;
    const { manners } = this;
    manners.meets(walker.position, visitor);
    const call = manners.hear(land.around.whistles, dt, walker.position);
    // Asked nicely, one that is about to come out does not think about it for so long.
    if (call === 'falling' || call === 'short-long') this.wait = Math.min(this.wait, 1.2);
    // A heavy tread close by is enough to shut it for a while.
    const trodden =
      (far < (0.7 + 0.45 * Math.min(4, visitor.speed)) * manners.berth && visitor.speed > 1.2) ||
      call === 'thrice' ||
      call === 'long-short' ||
      within(walker.position, land.around.giants, -1) !== null ||
      land.around.clap > 0.7 ||
      (land.dark > 0.3 && lit(land.lamps, walker.position) > 0.45 + 0.4 * manners.familiar.known);
    if (this.open && (trodden || !rains)) {
      if (trodden) this.cry = 'shut';
      this.open = false;
      this.wait = trodden ? 6 + 4 * chance(this.along * 91) : 0;
    } else if (!this.open && rains) {
      this.wait -= dt;
      if (this.wait <= 0 && !trodden) {
        this.open = true;
        this.cry = 'open';
      }
    } else if (!rains) this.wait = Math.max(this.wait, 2 + 26 * chance(this.seed * 1.7));
    this.out = settle(this.out, this.open ? 1 : 0, this.open ? 0.8 : trodden ? 9 : 1.4, dt);
    if (this.out > 0.6) {
      const pace = 0.035 * (0.75 + 0.25 * Math.sin(walker.beat));
      this.move(land, (pace * dt) / 8);
    }
    walker.beat += dt * 2.4 * this.out;
  }
}

/** A few of them on one patch of rock. None where the ground will not hold them. */
export function rainbacks({ at: [x, high, z], radius, count }: Ground, seed: number, land: Land) {
  const each: Rainback[] = [];
  for (let i = 0; i < count * 5 && each.length < count; i++) {
    const turn = i * 2.39996 + seed;
    const far = radius * Math.sqrt((i + 0.3) / (count * 1.7));
    const px = x + Math.sin(turn) * far;
    const pz = z + Math.cos(turn) * far;
    const y = land.floor(px, pz, high + OVERHEAD);
    if (y === null || !standable(land, px, pz, y, 0.1)) continue;
    const one = new Rainback([px, y, pz], i + seed * 13, land);
    // The whole of its line has to lie on open ground, and none of it on a cliff.
    const { line } = one;
    const holds = line.every((point, n) => {
      const last = line.at(n - 1) ?? point;
      return standable(land, point[0], point[2], last[1], flat(point, last));
    });
    if (holds) each.push(one);
  }
  return each;
}
