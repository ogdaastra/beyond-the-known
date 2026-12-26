import { CURL, nudge, roll, SPREAD, THUMB, type Curl, type Pose } from './pose';
import { drift, mix, smooth, Spring } from './springs';

/** One moment of a movement. */
interface Moment {
  /** Seconds from its start. */
  readonly at: number;
  /** How much the hand does this, and not what it did before. It begins and ends at 0. */
  readonly share: number;
  readonly curl: Curl;
  readonly thumb: number;
  readonly spread?: number;
  /** How far the wrist is turned about the fingers, and how far it is bent back. */
  readonly turn?: number;
  readonly back?: number;
}

interface Movement {
  readonly moments: readonly Moment[];
  /** Seconds that each finger is behind the one next to it. */
  readonly late?: number;
  /** Only for a hand that holds nothing up. */
  readonly loose?: boolean;
}

const long: Curl = [-0.07, -0.05, -0.04, -0.03];
const easy: Curl = [0.26, 0.33, 0.38, 0.44];
const half: Curl = [0.6, 0.66, 0.7, 0.76];
const shut: Curl = [0.93, 0.97, 1, 1];

const start = (curl: Curl, thumb = 0.2): Moment => ({ at: 0, share: 0, curl, thumb });
const end = (at: number, curl: Curl = easy, thumb = 0.2): Moment => ({ at, share: 0, curl, thumb });

/**
 * Seconds until a hand is stretched for the first time, and then from one of these to the next.
 * Somebody who reads does this once in a long while, and whoever sees it twice in a row sees a
 * machine.
 */
const FIRST = [10, 24] as const;
const RARELY = [28, 65] as const;
/** Seconds from one time that a finger is laid a little differently to the next, and how far. */
const SHIFTS = [2.2, 7.5] as const;
const LITTLE = 0.085;

/** What somebody's fingers do while their eyes are on something else. */
const movements: readonly Movement[] = [
  // Stretched as far as they go, and let go again.
  {
    moments: [
      start(long, 0),
      { at: 0.55, share: 1, curl: long, thumb: -0.12, spread: 0.17, back: 0.24 },
      { at: 1.25, share: 1, curl: long, thumb: -0.16, spread: 0.2, back: 0.3 },
      { at: 1.8, share: 0.8, curl: half, thumb: 0.35 },
      end(2.5),
    ],
  },
  // Closed one finger after the other, squeezed, and opened again.
  {
    late: 0.07,
    moments: [
      start(shut, 0.7),
      { at: 0.6, share: 1, curl: shut, thumb: 0.95, turn: 0.12 },
      { at: 1.05, share: 1, curl: shut, thumb: 1, turn: 0.16, back: 0.1 },
      { at: 1.6, share: 1, curl: long, thumb: -0.05, spread: 0.12, back: 0.12 },
      end(2.3),
    ],
  },
  // A wave that runs through them, from the little finger.
  {
    late: -0.13,
    moments: [
      start(half),
      { at: 0.4, share: 1, curl: half, thumb: 0.3 },
      { at: 0.85, share: 1, curl: [0.02, 0.04, 0.06, 0.1], thumb: 0.05, spread: 0.06 },
      { at: 1.25, share: 0.8, curl: [0.5, 0.55, 0.6, 0.66], thumb: 0.3 },
      end(1.8),
    ],
  },
  // The thumb goes along the fingertips.
  {
    moments: [
      start([0.55, 0.52, 0.52, 0.55], 0.5),
      { at: 0.45, share: 1, curl: [0.62, 0.5, 0.5, 0.54], thumb: 0.72 },
      { at: 0.75, share: 1, curl: [0.5, 0.62, 0.54, 0.55], thumb: 0.86 },
      { at: 1.05, share: 1, curl: [0.5, 0.52, 0.66, 0.6], thumb: 1 },
      { at: 1.4, share: 1, curl: [0.62, 0.5, 0.52, 0.55], thumb: 0.7 },
      end(2, easy, 0.3),
    ],
  },
  // Two taps on nothing.
  {
    late: 0.075,
    moments: [
      start(easy),
      { at: 0.22, share: 1, curl: [0.44, 0.5, 0.54, 0.58], thumb: 0.25 },
      { at: 0.4, share: 1, curl: [0.1, 0.14, 0.18, 0.22], thumb: 0.2 },
      { at: 0.62, share: 1, curl: [0.44, 0.5, 0.54, 0.58], thumb: 0.25 },
      end(1),
    ],
  },
  // Palm up for a look at the glove, and the fingers closed over it and opened.
  {
    loose: true,
    late: 0.04,
    moments: [
      start(easy),
      { at: 0.8, share: 1, curl: [0.2, 0.24, 0.3, 0.36], thumb: 0.1, turn: 0.95, back: -0.1 },
      { at: 1.5, share: 1, curl: half, thumb: 0.5, turn: 1.05, back: -0.22 },
      { at: 2.2, share: 1, curl: long, thumb: -0.08, spread: 0.14, turn: 0.95, back: 0.12 },
      { at: 2.9, share: 0.7, curl: easy, thumb: 0.2, turn: 0.3 },
      end(3.7),
    ],
  },
  // The wrist goes round once, loosely shut.
  {
    loose: true,
    moments: [
      start(half, 0.4),
      { at: 0.5, share: 1, curl: half, thumb: 0.5, turn: 0.35, back: 0.25 },
      { at: 0.95, share: 1, curl: half, thumb: 0.5, turn: -0.3, back: 0.3 },
      { at: 1.4, share: 1, curl: half, thumb: 0.5, turn: -0.25, back: -0.25 },
      { at: 1.85, share: 1, curl: half, thumb: 0.45, turn: 0.2, back: -0.2 },
      end(2.6),
    ],
  },
];

/**
 * A hand that has nothing to do while they read. It lies still, and only shifts a finger or the
 * thumb now and then. Once in a long while it stretches or closes, in no order and at no fixed
 * time.
 */
export class Limber {
  private movement: Movement | null = null;
  private last = -1;
  private time = 0;
  private wait = 0;
  private count = 0;
  private pace = 1;
  private much = 1;
  private awake = false;
  /** How each finger and the thumb lie by now, more or less bent than before, and until when. */
  private readonly lies = Array.from({ length: 5 }, () => new Spring());
  private readonly goes = [0, 0, 0, 0, 0];
  private shifts = 0;

  /** A hand that carries something moves only its fingers, and a loose one its wrist as well. */
  constructor(
    private readonly seed: number,
    private readonly loose: boolean,
  ) {}

  /** The next of a row of numbers from 0 to 1 that looks like chance. */
  private chance(): number {
    const n = Math.sin(++this.count * 12.9898 + this.seed * 78.233) * 43758.5453;
    return n - Math.floor(n);
  }

  private between([low, high]: readonly [number, number]): number {
    return mix(low, high, this.chance());
  }

  /** Lay one finger a little differently, and the one beside it goes along. */
  private shift(): void {
    const { goes } = this;
    const f = Math.floor(this.chance() * 5);
    const to = LITTLE * (this.chance() < 0.5 ? -1 : 1) * (0.4 + 0.6 * this.chance());
    goes[f] = to;
    if (f < 4) goes[f === 3 ? 2 : f + 1] = 0.55 * to;
    this.shifts = this.between(SHIFTS);
  }

  private begin(): void {
    const found = movements.flatMap((one, i) =>
      i !== this.last && (this.loose || !one.loose) ? [i] : [],
    );
    this.last = found[Math.floor(this.chance() * found.length)] ?? 0;
    this.movement = movements[this.last] ?? null;
    this.time = 0;
    this.pace = 0.8 + 0.4 * this.chance();
    this.much = 0.7 + 0.3 * this.chance();
  }

  /** `amount` is how much the hand is left to itself, from 0 to 1. */
  step(dt: number, now: number, amount: number, out: Pose): void {
    if (amount < 0.02) {
      this.awake = false;
      this.movement = null;
      return;
    }
    if (!this.awake) {
      this.awake = true;
      this.wait = this.between(FIRST);
      this.shifts = 0.5 + 1.5 * this.chance();
    }
    this.shifts -= dt;
    if (this.shifts < 0) this.shift();
    for (const [f, lies] of this.lies.entries()) {
      const at = f < 4 ? CURL + f : THUMB;
      const breath = 0.028 * drift(now * 0.6, this.seed + f * 3);
      out[at] = (out[at] ?? 0) + amount * (lies.step(dt, this.goes[f] ?? 0, 5) + breath);
    }

    if (!this.movement) {
      this.wait -= dt;
      if (this.wait > 0) return;
      this.begin();
    }
    const { movement } = this;
    if (!movement) return;
    this.time += dt * this.pace;
    const { moments, late = 0 } = movement;
    // The last finger of a slow row still has to finish.
    if (this.time >= (moments.at(-1)?.at ?? 0) + 3 * Math.abs(late)) {
      this.movement = null;
      this.wait = this.between(RARELY);
      return;
    }
    const much = amount * this.much;
    for (let f = 0; f < 4; f++) {
      const { from, to, t } = this.moment(
        moments,
        this.time - Math.abs(late) * (late < 0 ? 3 - f : f),
      );
      const share = much * mix(from.share, to.share, t);
      out[CURL + f] = mix(out[CURL + f] ?? 0, mix(from.curl[f] ?? 0, to.curl[f] ?? 0, t), share);
    }
    const { from, to, t } = this.moment(moments, this.time);
    const share = much * mix(from.share, to.share, t);
    out[THUMB] = mix(out[THUMB] ?? 0, mix(from.thumb, to.thumb, t), share);
    out[SPREAD] = mix(out[SPREAD] ?? 0, mix(from.spread ?? 0, to.spread ?? 0, t), share);
    if (!this.loose) return;
    const turn = much * mix(from.turn ?? 0, to.turn ?? 0, t);
    const back = much * mix(from.back ?? 0, to.back ?? 0, t);
    nudge(out, -0.012 * turn, 0.018 * turn + 0.01 * back, 0);
    roll(out, 0, back, turn);
  }

  /** Between which two moments that time is, and how far. */
  private readonly part = { from: start(easy), to: start(easy), t: 0 };
  private moment(moments: readonly Moment[], time: number): typeof this.part {
    const { part } = this;
    const next = moments.findIndex(({ at }) => at > time);
    const i = next < 0 ? moments.length - 1 : Math.max(1, next);
    part.from = moments[i - 1] ?? part.from;
    part.to = moments[i] ?? part.to;
    part.t = smooth((time - part.from.at) / (part.to.at - part.from.at));
    return part;
  }
}
