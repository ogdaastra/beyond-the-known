import type { Vec3 } from '../contracts';
import type { Room } from '../core/walls';
import { settle } from './land';
import { lift, swims, type Point, type Round } from './round';
import { apart, ease, type Sea } from './sea';
import { Temper, type Nature } from './temper';

const { abs, exp, max, sin } = Math;
/** How many small ones there are in one of them, and metres from one to the next. */
export const LINKS = 40;
export const LINK = 0.82;
/** Metres a second. It goes where the water goes. */
export const PACE = 0.32;
const nature: Nature = {
  notices: 9,
  ground: 6,
  warns: 4.4,
  signs: [1.5, 2.9],
  tries: 1.5,
  reach: 2.4,
  rests: 24,
};
const FAR = 120;

/**
 * Thirty metres of small bells on one string, each with a light and a few long threads. Whoever comes
 * close sees all of the light run together to the place beside them. Somebody who stays is stung, once,
 * and then it draws itself in, goes out, and drifts on.
 */
export class Lampline {
  readonly temper = new Temper(nature);
  /** Where each of them hangs. */
  readonly links: readonly Point[] = Array.from({ length: LINKS }, (): Point => [0, 0, 0]);
  readonly lights = new Float32Array(LINKS);
  /** How far the threads are let down. 1 is as usual. */
  threads = 1;
  /** The one that is nearest to whoever is there. */
  nearest = LINKS >> 1;
  far = Infinity;
  private room: Room | null = null;
  private drawn = 0;
  private readonly spot: Point = [0, 0, 0];

  constructor(
    private readonly round: Round,
    private readonly start: number,
  ) {}

  update(sea: Sea, dt: number, hour: number, eye: Vec3): void {
    const { round, links, lights, temper, spot } = this;
    const s = this.start + hour * PACE;
    round.heed(sea.walls, (this.room ??= swims(sea, 1.6, -3, 1)), dt);
    round.sample(s, spot);
    if (apart(spot, eye) > FAR + (LINKS * LINK) / 2) {
      this.far = Infinity;
      temper.reset();
      this.drawn = 0;
      return;
    }
    const spent = temper.mood === 'spent';
    this.drawn = settle(this.drawn, spent && temper.clock < 14 ? 1 : 0, spent ? 3 : 0.35, dt);
    const gap = LINK * (1 - 0.42 * this.drawn);
    const anchor = this.nearest;
    this.far = Infinity;
    let [least, near] = [Infinity, anchor];
    links.forEach((link, i) => {
      // It draws in towards the place that was touched.
      const along = s + (LINKS / 2 - anchor) * LINK + (anchor - i) * gap;
      round.sample(along, link);
      lift(sea, round, along, link, 2.6);
      const sway = 1 - 0.7 * this.drawn;
      link[0] += 0.5 * sway * sin(i * 0.31 - sea.time * 0.42);
      link[1] += 0.75 * sway * sin(i * 0.23 - sea.time * 0.33 + 1.1);
      link[2] += 0.5 * sway * sin(i * 0.27 - sea.time * 0.37 + 2.3);
      const off = apart(link, sea.visitor.near ? sea.visitor.position : eye);
      if (off < least) [least, near] = [off, i];
    });
    this.far = least;
    // Nobody can be nearest for one frame only, or the string would jump.
    if (this.drawn < 0.02 && temper.mood !== 'warning') this.nearest = near;
    const at = links[near] ?? spot;
    temper.update(sea, dt, at, at);
    const { mood, rise } = temper;
    const lash = mood === 'striking' ? 1.7 : mood === 'warning' ? 1 + 0.35 * rise : 1;
    this.threads = settle(this.threads, spent ? 0.3 : lash, mood === 'striking' ? 9 : 1.6, dt);
    const race = mood === 'warning' || mood === 'striking';
    // Bands of light run in from both ends, faster and faster.
    const run = temper.clock * (0.8 + 0.5 * temper.clock);
    for (let i = 0; i < LINKS; i++) {
      const off = abs(i - near);
      const rest = 0.62 + 0.24 * sin(i * 0.5 - sea.time * 0.8);
      let want = rest * (1 - 0.92 * this.drawn);
      if (race) {
        const band = (((off / 9 + run) % 1) + 1) % 1;
        want = 0.12 + 2.1 * ease(band, 0.55, 0.98) + 1.6 * rise * exp(-((off / 3) ** 2));
      }
      const now = lights[i] ?? 0;
      lights[i] = settle(now, max(0.03, want), race ? 16 : 2.4, dt);
    }
  }

  reset(): void {
    this.temper.reset();
    this.drawn = 0;
  }
}
