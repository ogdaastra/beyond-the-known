import type { Vec3 } from '../contracts';
import { LAMP } from './deep-bodies';
import { settle, type Ground } from './land';
import type { Point } from './round';
import { apart, clamp, type Sea } from './sea';
import { Temper } from './temper';

const { exp, max, min, PI } = Math;
/** Seconds between two swells of its lamp. Everything else down here keeps twelve. */
export const LATE = 8.5;
/** How far from its own place it can throw itself. */
const LUNGE = 4.2;

/**
 * Buried, with a lamp held up over it that looks like all the others in the forest, but swells out of
 * time with them. If somebody comes in under the lamp it goes red, rattles, and puts up its fingers all
 * round. If they stay, it shuts on them once, lets go, and lies in the dark for most of a minute.
 */
export class Latelight {
  readonly position: Point = [0, 0, 0];
  readonly nose: Point = [0, 0, 1];
  readonly roll = 0;
  beat: number;
  readonly temper = new Temper({
    ...{ notices: 11, ground: 6.2, warns: 5, signs: [1.3, 2.4, 3.3, 4, 4.5] },
    ...{ tries: 1.1, reach: 2.5, rests: 45 },
  });
  /** 0 is flat on the bed, 1 is up all round, and 2 is shut. */
  fingers = 0;
  light = 0;
  /** The middle of its lamp. */
  readonly lamp: Point = [0, 0, 0];
  seated = false;
  private readonly post: Point;
  private readonly turn: number;

  constructor(
    ground: Ground,
    readonly index: number,
  ) {
    this.post = [...ground.at];
    this.beat = index * 2.3;
    this.turn = index * 2.1;
    this.nose[0] = Math.sin(this.turn);
    this.nose[2] = Math.cos(this.turn);
  }

  /** The middle of its ground. */
  get home(): Vec3 {
    return this.post;
  }

  reset(): void {
    this.temper.reset();
    this.fingers = 0;
    if (this.seated) for (const k of [0, 1, 2] as const) this.position[k] = this.post[k];
  }

  update(sea: Sea, dt: number, seconds: number): void {
    const { post, position: p, temper, lamp } = this;
    const { visitor } = sea;
    if (!this.seated) {
      const bed = sea.floor(post[0], post[2], post[1] + 2);
      if (bed === null) return;
      post[1] = bed - 0.05;
      for (const k of [0, 1, 2] as const) p[k] = post[k];
      this.seated = true;
    }
    // It minds whoever is near its middle, and that is over the bed.
    lamp[0] = p[0];
    lamp[1] = p[1] + 1.2;
    lamp[2] = p[2];
    temper.update(sea, dt, lamp, lamp);
    const { mood, rise } = temper;
    if (mood === 'striking') {
      const far = max(0.01, apart(lamp, visitor.position));
      const gone = apart(p, post);
      if (gone < LUNGE)
        for (const k of [0, 1, 2] as const)
          p[k] += ((visitor.position[k] - lamp[k]) / far) * min(far, 7.5 * dt);
      const bed = sea.floor(p[0], p[2], p[1] + 2);
      if (bed !== null) p[1] = max(p[1], bed);
    } else for (const k of [0, 1, 2] as const) p[k] = settle(p[k], post[k], 0.6, dt);

    const shut = mood === 'striking' || (mood === 'spent' && temper.clock < 0.45);
    const up = mood === 'warning' ? (temper.eased ? 0.55 : 0.5 + 0.5 * rise) : 0;
    this.fingers = settle(
      this.fingers,
      shut ? 2 : up,
      shut ? 13 : mood === 'spent' ? 1.1 : up > this.fingers ? 3.4 : 1.4,
      dt,
    );
    const t = (seconds + this.index * 3.1) % LATE;
    const swell = 0.34 + 1.1 * exp(-(((t < LATE / 2 ? t : t - LATE) / 0.85) ** 2));
    // It holds its light still, once it has noticed somebody.
    const calm = mood === 'wary' ? 0.75 : swell;
    const stutter = 0.35 + 1.3 * max(0, Math.sin(temper.clock * (9 + 16 * rise)));
    const light = mood === 'spent' ? 0 : mood === 'warning' || shut ? stutter : calm;
    this.light = settle(this.light, light, mood === 'spent' ? 6 : mood === 'warning' ? 30 : 2, dt);
    this.beat = (this.beat + dt * 0.6) % (PI * 200);
    lamp[1] = p[1] + LAMP * (1 - 0.62 * clamp(this.fingers - 1));
  }
}
