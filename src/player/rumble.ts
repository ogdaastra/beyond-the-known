import { clamp } from './springs';

/** What the two motors of a controller do: the heavy one in the left grip, the light one in the right. */
interface Pulse {
  readonly low: number;
  readonly high: number;
  /** The motor in the right trigger, where there is one. */
  readonly pull: number;
  readonly long: number;
  /** Comes up and goes down again, and does not start at its hardest. */
  readonly swells: boolean;
  time: number;
}

export interface Tap {
  readonly low?: number;
  readonly high?: number;
  readonly pull?: number;
  /** Seconds that it takes. */
  readonly long: number;
  /** Seconds until it begins. */
  readonly wait?: number;
  readonly swells?: boolean;
}

/** Where the motors are told what to do. It lasts for a moment, so it has to be said again. */
export type Motors = (low: number, high: number, pull: number) => void;

/** Seconds between two words to the motors, at the least, and before the last one runs out. */
const APART = 0.032;
const AGAIN = 0.075;
/** Less than this doesn't turn a motor at all. */
const STIRS = 0.012;

/**
 * Everything that can be felt at once, added up for the motors of a controller. A tap is over by itself,
 * and a hum lasts for as long as somebody goes on with it.
 */
export class Rumble {
  private readonly pulses: Pulse[] = [];
  private readonly hums: [number, number, number] = [0, 0, 0];
  /** The hardest since the motors last heard anything, so that no short tap is lost between two. */
  private readonly most: [number, number, number] = [0, 0, 0];
  private readonly said: [number, number, number] = [0, 0, 0];
  private since = 0;

  constructor(private readonly motors: Motors) {}

  tap({ low = 0, high = 0, pull = 0, long, wait = 0, swells = false }: Tap): void {
    // Whatever is behind would not be felt under so much.
    if (this.pulses.length < 24) this.pulses.push({ low, high, pull, long, swells, time: -wait });
  }

  /** For this frame. */
  hum(low: number, high = 0, pull = 0): void {
    this.hums[0] += low;
    this.hums[1] += high;
    this.hums[2] += pull;
  }

  /** Nothing is felt any more, and nothing is on its way. */
  quiet(): void {
    this.pulses.length = 0;
    this.hums.fill(0);
    this.most.fill(0);
    if (this.said.some((level) => level > 0)) this.motors(0, 0, 0);
    this.said.fill(0);
  }

  update(dt: number): void {
    const { hums, most, said, pulses } = this;
    const now = [...hums] as [number, number, number];
    hums.fill(0);
    for (let i = pulses.length - 1; i >= 0; i--) {
      const pulse = pulses[i];
      if (!pulse) continue;
      const { long, time, swells, low, high, pull } = pulse;
      if (time >= long) {
        pulses.splice(i, 1);
        continue;
      }
      pulse.time += dt;
      if (time < 0 && pulse.time < 0) continue;
      const t = clamp(Math.max(0, time) / long, 0, 1);
      const share = swells ? Math.sin(Math.PI * clamp(pulse.time / long, 0, 1)) : (1 - t) ** 1.4;
      now[0] += low * share;
      now[1] += high * share;
      now[2] += pull * share;
    }
    for (const i of [0, 1, 2] as const) most[i] = Math.max(most[i], clamp(now[i], 0, 1));
    this.since += dt;
    if (this.since < APART) return;
    const any = most.some((level) => level > STIRS);
    const had = said.some((level) => level > 0);
    const other = most.some((level, i) => Math.abs(level - (said[i] ?? 0)) > 0.02);
    if (any ? other || this.since > AGAIN : had) {
      const [low, high, pull] = any ? most : ([0, 0, 0] as const);
      this.motors(low, high, pull);
      said[0] = low;
      said[1] = high;
      said[2] = pull;
      this.since = 0;
    }
    most.fill(0);
  }
}
