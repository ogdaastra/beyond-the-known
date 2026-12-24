import type { Vec3 } from '../contracts';
import { clamp, ease, type Sea } from './sea';
import type { Point } from './round';

/** Something a shoal gets out of the way of. */
export interface Fright {
  readonly position: Vec3;
  /** Metres it is feared from. */
  readonly reach: number;
}

/**
 * Many small swimmers with one mind. Each keeps a place in a slow wheel that drifts round its home
 * ground, and drops it when something comes too close. The wheel closes again when it is gone.
 */
export class Shoal {
  /** x, y, z, then velocity, for each swimmer. */
  readonly body: Float32Array;
  readonly beat: Float32Array;
  readonly middle: Point;
  /** 0 settled, 1 scattered. */
  fear = 0;
  /** 1 while something drives them into a ball. It has to say so again in every frame. */
  driven = 0;
  private ball = 0;
  private readonly loose: number;
  private readonly top: number;
  private readonly seats: Float32Array;
  private readonly bed: Float32Array;
  private turn = 0;
  private wander: number;
  private round = 0;
  private settled = false;

  constructor(
    readonly home: Vec3,
    /** Metres that the wheel wanders from there. */
    public range: number,
    readonly count: number,
    private readonly seed: number,
    /** How much looser it swims than the smallest kind does, and how high its water stands. */
    { loose = 1, top = 0 } = {},
  ) {
    this.loose = loose;
    this.top = top;
    this.body = new Float32Array(count * 6);
    this.beat = new Float32Array(count);
    this.bed = new Float32Array(count).fill(-Infinity);
    this.seats = new Float32Array(count * 4);
    this.wander = seed * 2.1;
    this.middle = [...home];
    for (let i = 0; i < count; i++) {
      const a = (i * 2.39996 + seed) % 6.2832;
      const spread = Math.sqrt((i + 0.5) / count);
      const wild = Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453;
      const r = wild - Math.floor(wild);
      this.seats.set([a, 0.7 + 1.9 * spread, (r - 0.5) * 1.9, 0.8 + 0.4 * r], i * 4);
      this.beat[i] = r * 6.28;
    }
  }

  /** The bed under a swimmer. An arch overhead is not one, and the inside of a rock has none. */
  private under(sea: Sea, x: number, y: number, z: number): number | null {
    const highest = sea.floor(x, z, this.top || undefined);
    if (highest === null || highest <= y + 2) return highest;
    const below = sea.floor(x, z, y + 2);
    return below !== null && below > y - 60 ? below : highest;
  }

  private wheel(i: number, out: Point): Point {
    const { seats, middle, fear, turn, ball } = this;
    const loose = this.loose * (1 - 0.5 * ball);
    const [a = 0, r = 1, h = 0, pace = 1] = seats.subarray(i * 4, i * 4 + 4);
    const angle = a + (turn * pace) / Math.sqrt(r);
    const wide = r * loose * (1 + 1.5 * fear);
    // A slow roll keeps it from reading as a flat ring.
    const tilt = 0.3 * Math.sin(this.wander * 1.7);
    out[0] = middle[0] + Math.cos(angle) * wide;
    out[1] = middle[1] + h * loose * (1 + 0.7 * fear) + Math.sin(angle) * wide * tilt;
    out[2] = middle[2] + Math.sin(angle) * wide;
    return out;
  }

  private readonly seat: Point = [0, 0, 0];

  update(sea: Sea, dt: number, frights: readonly Fright[]): void {
    const { body, bed, beat, home, range, middle, seat, count, top } = this;
    this.ball += (this.driven - this.ball) * (1 - Math.exp(-0.9 * dt));
    this.driven = 0;
    // Driven, they go nowhere, and faster round.
    this.wander += (dt * 0.55 * (1 - 0.8 * this.ball)) / range;
    this.turn += dt * (0.62 + 1.1 * this.fear + 1.5 * this.ball);
    const w = this.wander;
    const gx = home[0] + range * Math.sin(w) * (0.75 + 0.25 * Math.cos(w * 0.7));
    const gz = home[2] + range * Math.cos(w * 1.27 + this.seed) * 0.8;
    const ground = this.under(sea, gx, middle[1], gz);
    // By night they hang lower and closer to the bed, and in a storm lower still.
    const { storm, clap } = sea.around;
    const drop = 1.2 * sea.dark + 2.4 * storm;
    const gy = clamp(home[1] - drop, (ground ?? -Infinity) + 2.1, top - 1.9);
    const drift = 1 - Math.exp(-0.5 * dt);
    middle[0] += (gx - middle[0]) * drift;
    middle[1] += (gy - middle[1]) * drift;
    middle[2] += (gz - middle[2]) * drift;

    let scared = 0;
    for (const { position: f, reach } of frights) {
      const dx = middle[0] - f[0];
      const dy = middle[1] - f[1];
      const dz = middle[2] - f[2];
      const far = Math.hypot(dx, dy, dz);
      if (far > reach + 3) continue;
      const push = (dt * 2.4 * (1 - far / (reach + 3))) / Math.max(0.2, far);
      middle[0] += dx * push;
      middle[2] += dz * push;
    }
    if (!this.settled) {
      for (let i = 0; i < count; i++) body.set(this.wheel(i, seat), i * 6);
      this.settled = true;
    }
    this.round = (this.round + 1) % 6;
    const drag = Math.exp(-1.7 * dt);
    for (let i = 0; i < count; i++) {
      const o = i * 6;
      let x = body[o] ?? 0;
      let y = body[o + 1] ?? 0;
      let z = body[o + 2] ?? 0;
      let vx = body[o + 3] ?? 0;
      let vy = body[o + 4] ?? 0;
      let vz = body[o + 5] ?? 0;
      this.wheel(i, seat);
      const ax = seat[0] - x;
      const ay = seat[1] - y;
      const az = seat[2] - z;
      const pull = 2.3 / Math.max(1, Math.hypot(ax, ay, az) / 1.6);
      vx += ax * pull * dt;
      vy += ay * pull * dt;
      vz += az * pull * dt;
      let bolt = 0;
      for (const { position: f, reach } of frights) {
        const dx = x - f[0];
        const dy = y - f[1];
        const dz = z - f[2];
        const far = dx * dx + dy * dy + dz * dz;
        if (far >= reach * reach) continue;
        const d = Math.max(0.15, Math.sqrt(far));
        const near = 1 - d / reach;
        const kick = (46 * near * dt) / d;
        vx += dx * kick;
        vy += dy * kick * 0.6;
        vz += dz * kick;
        bolt = Math.max(bolt, near);
      }
      if (bolt > 0.12) scared++;
      vx *= drag;
      vy *= drag;
      vz *= drag;
      const speed = Math.hypot(vx, vy, vz);
      const limit = bolt ? 6.5 : 2.6;
      if (speed > limit) {
        const k = limit / speed;
        vx *= k;
        vy *= k;
        vz *= k;
      }
      x += vx * dt;
      y += vy * dt;
      z += vz * dt;
      if (i % 6 === this.round) bed[i] = this.under(sea, x, y, z) ?? -Infinity;
      y = clamp(y, (bed[i] ?? -Infinity) + 0.35, top - 0.35);
      body[o] = x;
      body[o + 1] = y;
      body[o + 2] = z;
      body[o + 3] = vx;
      body[o + 4] = vy;
      body[o + 5] = vz;
      beat[i] = ((beat[i] ?? 0) + dt * (5 + 5.5 * Math.min(4, speed))) % 6283.2;
      if (bolt > 0.3 && sea.dark > 0.4 && (i + this.round) % 5 === 0)
        sea.stir('spark', [x, y, z], [vx * 0.1, 0, vz * 0.1], 0.035, 1.3);
    }
    // Thunder goes through all of them at once.
    const alarm = Math.max(ease(scared / count, 0.04, 0.3), clap > 0.5 ? clap : 0);
    this.fear += (alarm - this.fear) * (1 - Math.exp(-(alarm > this.fear ? 6 : 0.42) * dt));
  }
}
