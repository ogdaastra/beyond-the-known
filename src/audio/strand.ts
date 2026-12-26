import type { Vec3 } from '../contracts';
import { pair, stands, type Lay } from './field';
import type { Library } from './library';

/** Seconds of quiet after which a recording is put away. It takes some megabytes while it is kept. */
const KEPT = 60;
/** What nobody can hear any more. */
const NOTHING = 0.0004;
/** No two copies go by equally fast, so they drift apart by some seconds in every minute. */
const SPREAD = [1.03, 0.96, 1.005, 0.98, 1.045, 0.945, 1.018, 0.97, 1.055, 0.99] as const;
const off = (i: number) => SPREAD[i % SPREAD.length] ?? 1;
/** Part of a recording between the beginnings of two copies. It never comes round to the same place. */
const STAGGER = 0.382;

export interface Lie {
  /** Where its copies go: all round, unless it is one thing with a place. */
  readonly lay?: Lay;
  /** How fast it goes by, where 1 is as it was recorded. */
  readonly pace?: number;
}

/** How many strands have need of each recording, so that none puts away what another plays. */
const wanted = new WeakMap<Library, Map<string, number>>();

/**
 * A long recording that goes on for as long as somebody can hear it. It plays several times over,
 * each copy from a direction of its own, out of step and not quite equally fast. So one microphone
 * fills the whole round, and nobody hears it begin again.
 */
export class Strand {
  private playing: {
    readonly sources: readonly AudioBufferSourceNode[];
    readonly shares: readonly GainNode[];
    readonly gain: GainNode;
  } | null = null;
  private from: Vec3 = [0, 0, 0];
  private pull = 0;
  private level = 0;
  private pace: number;
  private silentSince = 0;
  private held = false;

  constructor(
    private readonly context: BaseAudioContext,
    private readonly library: Library,
    private readonly name: string,
    private readonly output: AudioNode,
    private readonly lie: Lie = {},
  ) {
    this.pace = lie.pace ?? 1;
  }

  /** Call as often as it may change. It begins when its recording is here, and slides to its level. */
  set(level: number, seconds = 0.8, pace = this.lie.pace ?? 1): void {
    const { context: ctx } = this;
    const now = ctx.currentTime;
    if (level <= NOTHING) {
      if (this.playing && this.level > 0) {
        this.playing.gain.gain.setTargetAtTime(0, now, seconds);
        this.silentSince = now + 5 * seconds;
      }
      this.level = 0;
      if (this.playing && now > this.silentSince) this.end();
      if (this.held && now > this.silentSince + KEPT) this.letGo();
      return;
    }
    if (!this.playing) {
      const buffer = this.library.get(this.name);
      this.hold();
      if (!buffer) return;
      this.playing = this.begin(buffer);
      this.pace = pace;
    }
    const { gain, sources } = this.playing;
    if (Math.abs(level - this.level) > 0.002 * Math.max(level, this.level))
      gain.gain.setTargetAtTime(level, now, seconds);
    this.level = level;
    if (Math.abs(pace - this.pace) < 0.002) return;
    this.pace = pace;
    for (const [i, { playbackRate }] of sources.entries())
      playbackRate.setTargetAtTime(pace * off(i), now, seconds);
  }

  /** More of it from one side: 0 is the same all round, and 1 is nothing from the far side. */
  lean(from: Vec3, pull: number): void {
    if (this.pull < 0.01 && pull < 0.01) return;
    if (Math.abs(pull - this.pull) < 0.02 && from.every((v, i) => Math.abs(v - this.at(i)) < 0.03))
      return;
    this.from = from;
    this.pull = pull;
    if (!this.playing) return;
    const now = this.context.currentTime;
    const shares = this.shares();
    for (const [i, { gain }] of this.playing.shares.entries())
      gain.setTargetAtTime(shares[i] ?? 0, now, 0.4);
  }

  private at(i: number): number {
    return this.from[i as 0 | 1 | 2];
  }

  /** How loud each copy is. Together they are always as loud as two. */
  private shares(): number[] {
    const { channels, of } = this.lie.lay ?? pair;
    const raw = channels.map((channel) => {
      const way = of === stands.length ? stands[channel] : undefined;
      if (!way) return 1;
      const facing = way[0] * this.at(0) + way[1] * this.at(1) + way[2] * this.at(2);
      return 1 - this.pull + this.pull * (Math.max(0, 1 + facing) / 2) ** 2;
    });
    const all = Math.hypot(...raw) || 1;
    return raw.map((share) => (share * Math.SQRT2) / all);
  }

  /** For good, or until it is set again, when nobody will go on asking. */
  stop(): void {
    if (this.playing) {
      const { gain } = this.playing;
      const now = this.context.currentTime;
      gain.gain.setTargetAtTime(0, now, 0.05);
      this.end(now + 0.3);
    }
    this.level = 0;
    if (this.held) this.letGo();
  }

  private begin(buffer: AudioBuffer) {
    const { context: ctx, output, lie } = this;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.connect(output);
    const { channels, of } = lie.lay ?? pair;
    const all = ctx.createChannelMerger(of);
    all.connect(gain);
    const loud = this.shares();
    const shares: GainNode[] = [];
    const sources = channels.map((channel, i) => {
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.playbackRate.value = this.pace * off(i);
      const share = ctx.createGain();
      share.gain.value = loud[i] ?? 0;
      shares.push(share);
      source.connect(share);
      share.connect(all, 0, channel);
      // Somebody who comes back does not hear the same moment again.
      source.start(0, (ctx.currentTime * 0.37 + i * STAGGER * buffer.duration) % buffer.duration);
      return source;
    });
    return { sources, shares, gain };
  }

  private end(at = 0): void {
    if (!this.playing) return;
    const { sources, gain } = this.playing;
    this.playing = null;
    for (const source of sources) source.stop(at);
    const [first] = sources;
    if (first)
      first.onended = () => {
        gain.disconnect();
      };
  }

  private hold(): void {
    if (this.held) return;
    this.held = true;
    const all = wanted.get(this.library) ?? new Map<string, number>();
    wanted.set(this.library, all);
    all.set(this.name, (all.get(this.name) ?? 0) + 1);
  }

  private letGo(): void {
    this.held = false;
    const all = wanted.get(this.library);
    const left = (all?.get(this.name) ?? 1) - 1;
    all?.set(this.name, left);
    if (left <= 0) this.library.release(this.name);
  }
}
