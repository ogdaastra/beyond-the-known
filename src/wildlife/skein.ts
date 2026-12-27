import type { Vec3 } from '../contracts';
import type { Deep } from './deep';
import { Familiar } from './familiar';
import { settle, type Ground } from './land';
import type { Point } from './round';
import type { Sea } from './sea';
import type { Fright } from './shoal';

const { cos, exp, hypot, max, min, PI, sin } = Math;
const TURN = PI * 2;
/** Metres a second, along the string. */
const PACE = 1.5;
/** Seconds before the water pulls at which they begin to tie. */
const AHEAD = 1.3;

/**
 * Swims nose to tail in one long string that never stops writhing. Shortly before the water is drawn
 * away it ties itself into a knot, holds on to itself, and comes loose again when that is over. So
 * whoever watches it knows when the water will pull.
 */
export class Skein {
  /** x, y, z, then the way it faces, for each of them. */
  readonly body: Float32Array;
  /** How each has been pushed off its place, and how fast that is going. */
  private readonly off: Float32Array;
  /** 0 is a long loose loop, and 1 is a knot. */
  tie = 0;
  /** How much of it is afraid, from 0 to 1. */
  fear = 0;
  /** The stroke of the one in front. Every other follows the one before it. */
  beat = 0;
  /** What they make of the explorer. Whoever looks after them may know better. */
  familiar = new Familiar();
  /** The middle of it, which moves over for a home that was built there. */
  private readonly middle: Point;
  private berth: Vec3;
  private told = 0;
  private along: number;
  private drift: number;
  private readonly next: Point = [0, 0, 0];
  private readonly seat: Point = [0, 0, 0];

  constructor(
    readonly ground: Ground,
    seed: number,
  ) {
    this.body = new Float32Array(ground.count * 6);
    this.off = new Float32Array(ground.count * 6);
    this.middle = [...ground.at];
    this.berth = ground.at;
    this.along = seed * 0.37;
    this.drift = seed * 2.1;
  }

  /** The string at `t`, from 0 to 1 once round. */
  private course(t: number, out: Point): Point {
    const { radius } = this.ground;
    const { tie, drift, middle } = this;
    const a = t * TURN;
    const long = radius * (1 + 0.2 * this.fear);
    const small = radius * 0.16;
    // Loose, it is a ring with a slack second turn in it that travels about.
    const loose: Vec3 = [
      long * (0.66 * cos(a) + 0.3 * cos(2 * a + drift)),
      long * (0.26 * sin(2 * a + drift * 1.3) + 0.16 * cos(3 * a - drift)),
      long * (0.66 * sin(a) - 0.3 * sin(2 * a + drift * 0.7)),
    ];
    const knot: Vec3 = [
      small * (sin(a) + 2 * sin(2 * a)),
      small * -1.5 * sin(3 * a),
      small * (cos(a) - 2 * cos(2 * a)),
    ];
    for (const k of [0, 1, 2] as const) out[k] = middle[k] + loose[k] + (knot[k] - loose[k]) * tie;
    return out;
  }

  /** Find it room among whatever has been built round here. */
  private move({ walls, floor }: Pick<Sea, 'walls' | 'floor'>, dt: number): void {
    const { ground, middle } = this;
    if (this.told !== walls.version) {
      this.told = walls.version;
      this.berth = walls.berth(ground.at, ground.radius * 1.05, ([x, y, z]) => {
        const bed = floor(x, z, y + 4);
        return bed === null || bed < y - ground.radius * 0.4;
      });
      if (walls.unseen === walls.version)
        for (const k of [0, 1, 2] as const) middle[k] = this.berth[k];
    }
    for (const k of [0, 1, 2] as const) middle[k] = settle(middle[k], this.berth[k], 0.3, dt);
  }

  update(
    deep: Pick<Deep, 'draught'>,
    dt: number,
    seconds: number,
    frights: readonly Fright[],
    sea?: Pick<Sea, 'walls' | 'floor'>,
  ): void {
    if (sea) this.move(sea, dt);
    const { body, off, seat, next, ground } = this;
    const { count, radius } = ground;
    const pull = max(deep.draught(seconds), deep.draught(seconds + AHEAD));
    this.tie = settle(this.tie, pull > 0.05 ? 1 : 0, pull > 0.05 ? 2.2 : 0.9, dt);
    this.drift = (this.drift + dt * 0.11) % (TURN * 100);
    this.beat = (this.beat + dt * (5.5 + 5 * this.fear)) % (TURN * 100);
    const round = TURN * radius * (1.05 - 0.45 * this.tie);
    this.along = (this.along + (dt * PACE * (1 + 1.6 * this.fear)) / round) % 1;
    const slow = exp(-2.4 * dt);
    let scared = 0;
    const { known } = this.familiar;
    for (let i = 0; i < count; i++) {
      const o = i * 6;
      const t = this.along - i / count;
      this.course(t, seat);
      this.course(t + 0.012, next);
      let push = 0;
      for (const { position: f, reach: from, person } of frights) {
        const reach = person ? from * (1 - 0.6 * known) : from;
        const [dx, dy, dz] = [0, 1, 2].map((k) => (body[o + k] ?? 0) - (f[k] ?? 0)) as Point;
        const far = max(0.15, hypot(dx, dy, dz));
        if (far >= reach) continue;
        push = 1 - far / reach;
        const kick = (38 * push * dt) / far;
        off[o + 3] = (off[o + 3] ?? 0) + dx * kick;
        off[o + 4] = (off[o + 4] ?? 0) + dy * kick;
        off[o + 5] = (off[o + 5] ?? 0) + dz * kick;
      }
      if (push > 0.1) scared++;
      const ahead = hypot(next[0] - seat[0], next[1] - seat[1], next[2] - seat[2]) || 1;
      for (const k of [0, 1, 2] as const) {
        const away = off[o + k] ?? 0;
        // A spring brings it back into the string, once nothing keeps it out.
        const speed = ((off[o + 3 + k] ?? 0) - away * 3.2 * dt) * slow;
        off[o + 3 + k] = speed;
        off[o + k] = away + speed * dt;
        body[o + 3 + k] = (next[k] - seat[k]) / ahead + speed * 0.3;
        seat[k] += off[o + k] ?? 0;
      }
      sea?.walls.keep(seat, null, 0.5, dt);
      body.set(seat, o);
      const long = hypot(body[o + 3] ?? 0, body[o + 4] ?? 0, body[o + 5] ?? 1) || 1;
      for (const k of [3, 4, 5]) body[o + k] = (body[o + k] ?? 0) / long;
    }
    const alarm = min(1, (4 * scared) / count);
    this.fear = settle(this.fear, alarm, alarm > this.fear ? 5 : 0.5, dt);
  }
}
