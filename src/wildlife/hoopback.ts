import type { Vec3 } from '../contracts';
import type { Room } from '../core/walls';
import type { Ball } from './bulk';
import { HIP, LEGS, SPLAY, TALL } from './giant-bodies';
import { settle, veer } from './land';
import type { Foot } from './stilt';
import { walks, type Point, type Round } from './round';
import { apart, type Sea } from './sea';

const { atan2, cos, hypot, max, min, PI, sin } = Math;
/** Metres a second, over a whole beat. */
export const PACE = 1.2;
/** Further off than this it is only somewhere on its way. */
const FAR = 150;
/** Half of the time that it stands still on every beat, in seconds. */
const HUSH = 1.3;

/** How far it is ahead of an even walk, so that it stands while the beat goes by. */
export function pause(at: number, beat: number): number {
  const since = at > beat / 2 ? at - beat : at;
  if (Math.abs(since) <= HUSH) return -since;
  const rest = beat / 2 - HUSH;
  return since > 0 ? -HUSH + (HUSH * (since - HUSH)) / rest : HUSH + (HUSH * (since + HUSH)) / rest;
}

/**
 * The animal that left the case behind. It walks a round over two regions, all day and all night, and
 * where it is depends only on the hour. Its feet stay where they are put. On every beat it stands still,
 * with all six of them down.
 */
export class Hoopback {
  readonly position: Point = [0, 0, 0];
  readonly nose: Point = [0, 0, 1];
  /** Where its voice comes out. */
  readonly mouth: Point = [0, 0, 0];
  readonly feet: readonly Foot[] = Array.from({ length: LEGS }, () => ({
    at: [0, 0, 0],
    from: [0, 0, 0],
    to: [0, 0, 0],
    step: 1,
    lift: 0,
  }));
  /** Feet that came down this frame. */
  readonly treads: Vec3[] = [];
  /** Metres to the nearest part of it. */
  far = Infinity;
  beat = 0;
  /** 1 while it combs the bed. */
  sweep = 0;
  /** How plainly the light in its seam shows. */
  seam = 0.2;
  speed = 0;
  readonly balls: readonly Ball[] = [4.2, 1.6, -1, -3.4].map((_, i) => ({
    at: [0, 0, 0] as Point,
    girth: [1.9, 2.4, 2.1, 1.3][i] ?? 2,
  }));
  flare = 0;
  /** It has its part in something, and no other call to make. */
  sings = false;
  /** Where it is, however far off. */
  readonly whereabouts: Point = [Infinity, 0, 0];
  private room: Room | null = null;
  private heading = 0;
  private placed = false;
  private readonly ahead: Point = [0, 0, 0];
  private readonly behind: Point = [0, 0, 0];

  constructor(
    readonly round: Round,
    /** Metres along it at which this one began. */
    readonly start: number,
  ) {}

  /** Forget where its feet were. */
  reset(): void {
    this.placed = false;
    this.far = Infinity;
  }

  /** `hour` is the planet's own count of seconds, and `at` how much of the beat is over. */
  update(sea: Sea, dt: number, hour: number, at: number, beat: number, eye: Vec3): void {
    const { position: p, round, ahead, behind, nose } = this;
    this.treads.length = 0;
    const s = this.start + (hour + pause(at, beat)) * PACE;
    round.heed(sea.walls, (this.room ??= walks(sea, 6, 7)), dt);
    round.sample(s, ahead);
    for (const k of [0, 1, 2] as const) this.whereabouts[k] = ahead[k];
    const still = Math.min(at, beat - at) < HUSH;
    this.speed = still ? 0 : (PACE * beat) / (beat - 2 * HUSH);
    if (hypot(ahead[0] - eye[0], ahead[2] - eye[2]) > FAR) {
      this.reset();
      return;
    }
    const [x, z] = [ahead[0], ahead[2]];
    round.sample(s + 4, ahead);
    round.sample(s - 4, behind);
    const want = atan2(ahead[0] - behind[0], ahead[2] - behind[2]);
    if (!this.placed) {
      this.heading = want;
      p[0] = x;
      p[2] = z;
      p[1] = (sea.floor(x, z) ?? round.sample(s, ahead)[1]) + TALL;
      this.feet.forEach((foot, i) => {
        this.stand(sea, i, 0, foot.at);
        foot.step = 1;
        foot.lift = 0;
      });
      this.placed = true;
    }
    this.heading += veer(this.heading, want) * (1 - Math.exp(-0.6 * dt));
    p[0] = settle(p[0], x, 3, dt);
    p[2] = settle(p[2], z, 3, dt);
    this.beat = (this.beat + dt * (still ? 0.25 : 1.3)) % (PI * 2000);
    this.sweep = settle(this.sweep, still ? 0 : 1, 1.6, dt);
    this.seam = settle(this.seam, still ? 1 : 0.16 + 0.3 * sea.dark, still ? 2.5 : 0.7, dt);
    this.tread(sea, dt, still);

    // It lies between its front feet and its hind ones.
    const row = (n: number) => ((this.feet[n]?.at[1] ?? 0) + (this.feet[n + 1]?.at[1] ?? 0)) / 2;
    const ground = (row(0) + row(2) + row(4)) / 3;
    const sway = sea.still ? 0 : 0.12 * sin(this.beat * 1.1);
    p[1] = settle(p[1], ground + TALL + sway, 1.6, dt);
    const lean = min(0.4, max(-0.4, (row(0) - row(4)) / (HIP.along[0] - HIP.along[2])));
    const up = settle(nose[1], lean / hypot(1, lean), 1.4, dt);
    const level = Math.sqrt(1 - up * up);
    nose[0] = sin(this.heading) * level;
    nose[1] = up;
    nose[2] = cos(this.heading) * level;

    for (const k of [0, 1, 2] as const) this.mouth[k] = p[k] + nose[k] * 6;
    let least = Infinity;
    this.balls.forEach(({ at: spot }, i) => {
      const along = [4.2, 1.6, -1, -3.4][i] ?? 0;
      const point = spot as Point;
      for (const k of [0, 1, 2] as const) point[k] = p[k] + nose[k] * along;
      point[1] += 0.2;
      least = min(least, apart(spot, eye));
    });
    this.far = least;
  }

  /** Where foot `i` would stand, `lead` metres ahead of where it belongs. */
  private stand(sea: Sea, i: number, lead: number, out: Point): Point {
    const { heading, position: p } = this;
    const side = i % 2 ? -1 : 1;
    const along = (HIP.along[Math.floor(i / 2)] ?? 0) * 1.25 + lead;
    const [s, c] = [sin(heading), cos(heading)];
    out[0] = p[0] + s * along + c * side * SPLAY;
    out[2] = p[2] + c * along - s * side * SPLAY;
    out[1] = sea.floor(out[0], out[2], p[1] + 4) ?? out[1];
    return out;
  }

  /** Never a foot while the one beside it, in front of it or behind it is still up. */
  private tread(sea: Sea, dt: number, still: boolean): void {
    const { feet, ahead } = this;
    let worst = -1;
    let most = still ? 1.9 : 1.05;
    feet.forEach((foot, i) => {
      if (foot.step < 1) {
        foot.step = min(1, foot.step + dt / 1.25);
        const t = foot.step * foot.step * (3 - 2 * foot.step);
        for (const k of [0, 1, 2] as const)
          foot.at[k] = foot.from[k] + (foot.to[k] - foot.from[k]) * t;
        foot.lift = sin(PI * foot.step) * 1.05;
        if (foot.step === 1) {
          foot.lift = 0;
          this.treads.push([...foot.at]);
        }
        return;
      }
      const up = (n: number) => (feet[n]?.step ?? 1) < 1;
      if (up(i ^ 1) || up(i - 2) || up(i + 2)) return;
      this.stand(sea, i, 0, ahead);
      const lag = hypot(foot.at[0] - ahead[0], foot.at[2] - ahead[2]);
      if (lag > most) [most, worst] = [lag, i];
    });
    const foot = feet[worst];
    if (!foot) return;
    foot.step = 0;
    for (const k of [0, 1, 2] as const) foot.from[k] = foot.at[k];
    this.stand(sea, worst, still ? 0 : 1.75, foot.to);
  }
}
