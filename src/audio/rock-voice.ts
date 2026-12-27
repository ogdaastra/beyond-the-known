import type { Field } from './field';
import type { SoundLayer } from './layer';
import type { Library } from './library';
import type { Point } from './point';

interface Spot {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** Rock beside a hull. */
export interface Close {
  readonly at: Spot;
  /** Metres of water between the two. */
  readonly clear: number;
  /** Metres a second that it comes nearer by. */
  readonly closing: number;
}
export type Four<T> = readonly [right: T, left: T, above: T, below: T];

/** Broad rushing water, with nothing in it that would be known again. */
const TAKE = 'world/stream-fall-1';
/** The rush at its loudest, and the motors that come back, beside how loud they are in the cabin. */
const [RUSH, BACK] = [1.3, 2.8];
/** What softer sounds leave of a rush. */
const GENTLE = 0.45;
/** Metres a second at which it rushes by in full. */
const FULL = 13;
/** Metres in which a rush, and what comes back, lose half. */
const [THIN, WIDE] = [2.4, 6];
/** The sea bed is nearly always there, and is no news. */
const BELOW = 0.6;
/** Seconds to get used to a wall that stays beside them, and what is left of it then. */
const [USED, STAYS] = [1.5, 0.35];
/** Seconds to follow. A pillar is gone in half of one. */
const QUICK = 0.045;
/** Metres a second. Under water it is really faster, and then nobody could tell where a wall is. */
const SPEED = 620;
/** Metres. Rock that is suddenly this much nearer or further is another rock. */
const OTHER = 3;
/** Seconds for the answer of one rock to take over from that of another. */
const TAKES_OVER = 0.07;
/** Seconds without any rock after which nothing runs. */
const REST = 3;

const clamp = (n: number) => Math.max(0, Math.min(1, n));

/** How loud water rushes through so narrow a gap at such a speed, from 0 to 1. */
export const rush = (clear: number, speed: number): number =>
  clamp(speed / FULL) ** 1.5 / (1 + clear / THIN) ** 2;
/** How much of the motors rock at this distance gives back, from 0 to 1. */
export const back = (clear: number): number => 1 / (1 + clear / WIDE) ** 2;

interface Tap {
  readonly delay: DelayNode;
  readonly gain: GainNode;
}

interface Side {
  readonly point: Point;
  readonly source: AudioBufferSourceNode;
  readonly murk: BiquadFilterNode;
  readonly rush: GainNode;
  /** What comes back from the rock that is there now, and from the one before it. */
  readonly taps: readonly [Tap, Tap];
  readonly dull: BiquadFilterNode;
  live: 0 | 1;
  far: number;
  busyUntil: number;
  used: number;
}

/**
 * Rock that goes by. Its side of the hull gives back the motors, later and duller the further off it is,
 * and the water between the two rushes. A pillar is one short rush from front to back, a tunnel is on
 * every side at once, and open water gives back nothing at all.
 */
export class RockVoice implements SoundLayer {
  readonly bus = 'answer';
  private context: AudioContext | null = null;
  private field: Field | null = null;
  private library: Library | null = null;
  private caption: ((text: string) => void) | null = null;
  /** All that the motors send out into the water. */
  private motors: BiquadFilterNode | null = null;
  private sides: readonly Side[] | null = null;
  private quiet = 0;
  private told = false;

  connect(
    context: AudioContext,
    _output: AudioNode,
    signal: AbortSignal,
    caption: (text: string) => void,
    library: Library,
    field: Field,
  ): void {
    Object.assign(this, { context, field, library, caption });
    // The hum under it comes from everywhere, and would only make the cabin louder.
    this.motors = context.createBiquadFilter();
    this.motors.type = 'highpass';
    this.motors.frequency.value = 170;
    this.motors.channelCount = 1;
    this.motors.channelCountMode = 'explicit';
    signal.addEventListener(
      'abort',
      () => {
        this.stop();
        this.context = this.field = this.library = this.caption = this.motors = null;
      },
      { once: true },
    );
  }

  outside(engine: string): AudioNode | null {
    return engine === 'manta' ? this.motors : null;
  }

  /** Call in every frame of a flight. `ear` is where they listen from. */
  hear(
    dt: number,
    near: Four<Close | null>,
    { x, y, z }: Spot,
    speed: number,
    gentle = false,
  ): void {
    const { context: ctx } = this;
    if (!ctx || ctx.state !== 'running') return;
    if (near.every((rock) => !rock)) {
      this.rest(dt);
      return;
    }
    this.quiet = 0;
    const sides = (this.sides ??= this.begin(ctx));
    if (!sides) return;
    const now = ctx.currentTime;
    const pace = clamp(speed / FULL);
    for (const [i, side] of sides.entries()) {
      const rock = near[i];
      if (!rock) {
        this.leave(side, dt, now);
        continue;
      }
      const { at, clear, closing } = rock;
      side.point.toward([at.x - x, at.y - y, at.z - z]);
      const loud = rush(clear, speed) * (i === 3 ? BELOW : 1) * (gentle ? GENTLE : 1);
      side.used += (loud - side.used) * (1 - Math.exp(-dt / USED));
      // They stop hearing what goes on and on, but each thing that goes by is new.
      const fresh = STAYS * loud + (1 - STAYS) * Math.max(0, loud - side.used);
      side.rush.gain.setTargetAtTime(RUSH * fresh, now, QUICK);
      side.murk.frequency.setTargetAtTime(260 + 1700 * pace * (1 / (1 + clear / THIN)), now, QUICK);
      side.source.playbackRate.setTargetAtTime(
        (0.72 + 0.25 * pace) * (1 + 0.09 * Math.max(-1, Math.min(1, closing / FULL))),
        now,
        QUICK,
      );
      this.answer(side, clear, now);
      if (fresh > 0.2 && !this.told) {
        this.told = true;
        this.caption?.('Rock rushes past the hull.');
      }
    }
  }

  /** Nothing is near, or nobody flies. Whatever still sounds dies away, and then nothing runs. */
  rest(dt: number): void {
    const { sides, context: ctx } = this;
    if (!sides || !ctx) return;
    this.quiet += dt;
    if (this.quiet > REST) {
      this.stop();
      return;
    }
    for (const side of sides) this.leave(side, dt, ctx.currentTime);
  }

  private leave(side: Side, dt: number, now: number): void {
    side.used *= Math.exp(-dt / USED);
    side.rush.gain.setTargetAtTime(0, now, 2 * QUICK);
    if (side.far === Infinity || now < side.busyUntil) return;
    side.far = Infinity;
    side.taps[side.live].gain.gain.setTargetAtTime(0, now, 2 * QUICK);
  }

  private answer(side: Side, clear: number, now: number): void {
    if (now < side.busyUntil) return;
    const seconds = Math.min(0.2, (2 * clear + 0.8) / SPEED);
    const level = BACK * back(clear);
    side.dull.frequency.setTargetAtTime(2600 / (1 + clear / 14), now, 0.1);
    if (Math.abs(clear - side.far) > OTHER) {
      // Sliding it this far would be heard as a change of pitch, so the silent one goes there.
      const old = side.taps[side.live];
      side.live = side.live ? 0 : 1;
      const next = side.taps[side.live];
      next.delay.delayTime.cancelScheduledValues(now);
      next.delay.delayTime.setValueAtTime(seconds, now);
      old.gain.gain.setTargetAtTime(0, now, TAKES_OVER / 3);
      next.gain.gain.setTargetAtTime(level, now, TAKES_OVER / 3);
      side.busyUntil = now + 2 * TAKES_OVER;
    } else {
      const { delay, gain } = side.taps[side.live];
      delay.delayTime.setTargetAtTime(seconds, now, 0.09);
      gain.gain.setTargetAtTime(level, now, QUICK);
    }
    side.far = clear;
  }

  private begin(ctx: AudioContext): readonly Side[] | null {
    const { field, motors } = this;
    const buffer = this.library?.get(TAKE);
    if (!field || !motors || !buffer) return null;
    const from = Math.random();
    const lowpass = () => {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.Q.value = 0.3;
      filter.frequency.value = 260;
      return filter;
    };
    const shut = () => {
      const gain = ctx.createGain();
      gain.gain.value = 0;
      return gain;
    };
    return Array.from({ length: 4 }, (_, i) => {
      const point = field.point();
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.playbackRate.value = 0.72;
      const [murk, dull, rushes] = [lowpass(), lowpass(), shut()];
      source.connect(murk).connect(rushes).connect(point.input);
      // Never the same moment of it on two sides.
      source.start(0, ((from + 0.27 * i) % 1) * buffer.duration);
      const tap = (): Tap => {
        const [delay, gain] = [ctx.createDelay(0.25), shut()];
        motors.connect(delay).connect(gain).connect(dull);
        return { delay, gain };
      };
      dull.connect(point.input);
      return {
        point,
        source,
        murk,
        rush: rushes,
        taps: [tap(), tap()] as const,
        dull,
        live: 0,
        far: Infinity,
        busyUntil: 0,
        used: 0,
      };
    });
  }

  private stop(): void {
    const { sides, motors } = this;
    this.sides = null;
    this.quiet = 0;
    if (!sides) return;
    motors?.disconnect();
    for (const { source, point } of sides) {
      source.stop();
      point.drop();
    }
  }
}
