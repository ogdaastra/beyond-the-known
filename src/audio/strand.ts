import type { Library } from './library';

/** Seconds of quiet after which a recording is put away. It takes some megabytes while it is kept. */
const KEPT = 60;
/** What nobody can hear any more. */
const NOTHING = 0.0004;
/** The two halves drift apart by a few seconds in every minute. */
const SPREAD = [1.03, 0.96] as const;

export interface Lie {
  /** How far apart its two halves lie, from 0 to 1. */
  readonly wide?: number;
  /** How fast it goes by, where 1 is as it was recorded. */
  readonly pace?: number;
}

/** How many strands have need of each recording, so that none puts away what another plays. */
const wanted = new WeakMap<Library, Map<string, number>>();

/**
 * A long recording that goes on for as long as somebody can hear it. It plays twice over, one half
 * of it to the left and the other to the right, out of step and not quite equally fast. So one
 * microphone fills the whole round, and nobody hears it begin again.
 */
export class Strand {
  private playing: {
    readonly sources: readonly AudioBufferSourceNode[];
    readonly gain: GainNode;
  } | null = null;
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
      playbackRate.setTargetAtTime(pace * SPREAD[i as 0 | 1], now, seconds);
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
    const wide = lie.wide ?? 0.7;
    const sources = SPREAD.map((off, i) => {
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.playbackRate.value = this.pace * off;
      const side = ctx.createStereoPanner();
      side.pan.value = i ? wide : -wide;
      source.connect(side).connect(gain);
      // Somebody who comes back does not hear the same moment again.
      source.start(0, (ctx.currentTime * 0.37 + i * 0.47 * buffer.duration) % buffer.duration);
      return source;
    });
    return { sources, gain };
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
