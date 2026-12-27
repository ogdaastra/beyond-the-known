import { Chase } from './chase';
import type { SoundLayer } from './layer';
import { renderPiece } from './music-render';
import { tuning } from './place-music';
import { compose, pitch, rootOf, type Mood, type Theme } from './music-moods';

interface Playing {
  readonly mood: Mood;
  readonly source: AudioBufferSourceNode;
  readonly gain: GainNode;
  readonly until: number;
}

/** How far the recorded score pushes everything else down while it plays. */
const DUCKED = 0.3;

/**
 * Music that is written on the spot, a piece at a time, for moments the recorded score does not
 * cover. It never loops and never plays under itself. What decides when is the director.
 */
export class Music implements SoundLayer {
  readonly bus = 'music';
  /** Told for how long, and how far, any music of the place should step back. */
  makeRoom: (seconds: number, to: number) => void = () => undefined;
  private roomUntil = 0;
  private context: AudioContext | null = null;
  private mix: GainNode | null = null;
  private level = 0.65;
  private caption: (text: string) => void = () => undefined;
  private piece: Playing | null = null;
  /** Counts requests, so that a piece asked for and then overtaken is never heard. */
  private asked = 0;
  private waiting: Mood | null = null;
  private strain: Strain | null = null;
  private strained = 0;
  private readonly chase = new Chase();
  /** It was not written in time. Horns that come after the roar are worse than none. */
  private missed = false;

  connect(
    context: AudioContext,
    output: AudioNode,
    signal: AbortSignal,
    caption: (text: string) => void,
  ): void {
    this.context = context;
    this.caption = caption;
    const mix = context.createGain();
    mix.gain.value = this.level;
    mix.connect(output);
    this.mix = mix;
    signal.addEventListener(
      'abort',
      () => {
        this.stop(0);
        this.strain?.stop(0);
        this.strain = null;
        this.chase.stop(context, 0);
        mix.disconnect();
        this.context = this.mix = null;
      },
      { once: true },
    );
  }

  setVolume(value: number): void {
    this.level = Math.max(0, Math.min(1, value));
    if (this.mix && this.context)
      this.mix.gain.setTargetAtTime(this.level, this.context.currentTime, 0.025);
    if (!this.level) this.stop(0.1);
  }

  /** The phrase that was played to them last at home, or null. */
  tune: number | null = null;

  /** What is being played, or is about to be. */
  get playing(): Mood | null {
    if (this.waiting) return this.waiting;
    const { piece, context } = this;
    return piece && context && context.currentTime < piece.until ? piece.mood : null;
  }

  /** Write a piece and play it. False when nobody could hear it. */
  play(mood: Mood, seed: number, region: string | null, theme: Theme = 'way'): boolean {
    const { context: ctx } = this;
    if (!ctx || ctx.state !== 'running' || !this.mix || !this.level) return false;
    const turn = ++this.asked;
    this.waiting = mood;
    const piece = compose(mood, seed, region, theme);
    void renderPiece(piece)
      .then((buffer) => {
        if (turn !== this.asked) return;
        this.waiting = null;
        const { mix } = this;
        if (!mix || !this.context) return;
        this.fade(1.2);
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        // In the key of the place, so that nothing of its own music rubs against it.
        const rate = tuning(region);
        source.playbackRate.value = rate;
        const seconds = piece.seconds / rate;
        const gain = ctx.createGain();
        source.connect(gain).connect(mix);
        const playing = { mood, source, gain, until: ctx.currentTime + seconds };
        source.onended = () => {
          gain.disconnect();
          if (this.piece === playing) this.piece = null;
        };
        source.start();
        this.piece = playing;
        this.tune = piece.tune ?? this.tune;
        this.roomUntil = playing.until;
        this.makeRoom(seconds, 0.12);
        this.caption(piece.caption);
      })
      .catch(() => {
        // Without an offline renderer there is simply no music. Nothing else depends on it.
        if (turn === this.asked) this.waiting = null;
      });
    return true;
  }

  private fade(seconds: number): void {
    const { piece, context: ctx } = this;
    this.piece = null;
    if (!piece || !ctx) return;
    this.roomUntil = 0;
    this.makeRoom(seconds, 0.12);
    piece.gain.gain.setTargetAtTime(0, ctx.currentTime, seconds / 4);
    piece.source.stop(ctx.currentTime + seconds);
  }

  stop(seconds = 1.5): void {
    this.asked++;
    this.waiting = null;
    this.fade(seconds);
  }

  /** Something has seen them. Whatever comes of it, the music for it is written by then. */
  brace(region: string | null): void {
    if (this.context && this.level) this.chase.ready(pitch(rootOf(region), -1) * tuning(region));
  }

  /**
   * They are being hunted, from 0 to 1. Call it every frame. False when it cannot be played, and the
   * strain has to do instead.
   */
  hunt(level: number, ducked: boolean): boolean {
    const { context: ctx, mix, chase } = this;
    if (!ctx || !mix) return false;
    if (!level || !this.level) {
      this.missed = false;
      if (chase.running) {
        chase.stop(ctx, 4);
        this.makeRoom(6, 0);
      }
      return false;
    }
    if (!chase.running) {
      if (this.missed || !chase.start(ctx, mix)) {
        this.missed = true;
        return false;
      }
      this.stop(0.4);
      this.caption('Music · horns, and drums that run.');
    }
    chase.set(ctx, level, ducked ? DUCKED : 1);
    if (ctx.currentTime > this.roomUntil) {
      this.roomUntil = ctx.currentTime + 2;
      this.makeRoom(3.5, 0);
    }
    return true;
  }

  /** The strain under a dangerous moment, from 0 to 1. Call every frame; it slides. */
  tension(level: number, dt: number, region: string | null, ducked: boolean): void {
    const { context: ctx, mix } = this;
    if (!ctx || !mix) return;
    const wanted = this.level ? level : 0;
    // It gathers slowly and lets go more slowly still.
    this.strained += (wanted - this.strained) * (1 - Math.exp(-dt / (wanted ? 1.4 : 2.2)));
    if (!this.strain) {
      if (wanted < 0.05) return;
      this.strain = new Strain(ctx, mix, pitch(rootOf(region), -1) * tuning(region));
      this.strained = 0;
      this.caption('Music · a low pulse tightens.');
    }
    this.strain.set(this.strained, ducked ? DUCKED : 1);
    if (this.strained > 0.25 && !ducked && ctx.currentTime > this.roomUntil) {
      this.roomUntil = ctx.currentTime + 2;
      this.makeRoom(3.5, 0.3);
    }
    if (!wanted && this.strained < 0.02) {
      this.strain.stop(0.8);
      this.strain = null;
    }
  }
}

/** A drone with a sour note in it, and a pulse that comes closer together as things get worse. */
class Strain {
  private readonly sources: OscillatorNode[] = [];
  private readonly out: GainNode;
  private readonly body: BiquadFilterNode;
  private readonly sour: GainNode;
  private readonly thin: GainNode;
  private next: number;

  constructor(
    private readonly context: AudioContext,
    output: AudioNode,
    root: number,
  ) {
    const out = context.createGain();
    out.gain.value = 0;
    out.connect(output);
    this.out = out;
    const body = context.createBiquadFilter();
    body.type = 'lowpass';
    body.frequency.value = 120;
    body.Q.value = 2.2;
    body.connect(out);
    this.body = body;
    const branch = (level: number, to: AudioNode) => {
      const gain = context.createGain();
      gain.gain.value = level;
      gain.connect(to);
      return gain;
    };
    const drone = branch(0.34, body);
    this.sour = branch(0, body);
    this.thin = branch(0, out);
    const semitone = 2 ** (1 / 12);
    for (const [hertz, type, to] of [
      [root, 'sawtooth', drone],
      [root * 1.008, 'sawtooth', drone],
      [root * 2 * semitone, 'triangle', this.sour],
      [root * 16, 'sine', this.thin],
      [root * 16 * semitone, 'sine', this.thin],
    ] as const) {
      const oscillator = context.createOscillator();
      oscillator.type = type;
      oscillator.frequency.value = hertz;
      oscillator.connect(to);
      oscillator.start();
      this.sources.push(oscillator);
    }
    this.next = context.currentTime + 0.6;
  }

  set(level: number, share: number): void {
    const { context: ctx, out, body, sour, thin } = this;
    const now = ctx.currentTime;
    out.gain.setTargetAtTime(0.2 * Math.min(1, level * 1.2) * share, now, 0.3);
    body.frequency.setTargetAtTime(110 + 330 * level * level, now, 0.6);
    sour.gain.setTargetAtTime(0.55 * Math.max(0, level - 0.35), now, 0.8);
    thin.gain.setTargetAtTime(0.05 * Math.max(0, level - 0.62), now, 1.2);
    // After a stall, carry on from here instead of catching up all at once.
    if (this.next < now) this.next = now + 0.05;
    while (this.next < now + 0.25) {
      this.beat(this.next, level);
      this.next += 1.32 - 0.66 * Math.min(1, level);
    }
  }

  private beat(at: number, level: number): void {
    const { context: ctx, out } = this;
    for (const [late, weight] of [
      [0, 1],
      [0.19, 0.5],
    ] as const) {
      const skin = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = at + late;
      skin.frequency.setValueAtTime(74, start);
      skin.frequency.exponentialRampToValueAtTime(41, start + 0.14);
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(weight * (0.5 + 0.9 * level), start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.34);
      skin.connect(gain).connect(out);
      skin.onended = () => {
        gain.disconnect();
      };
      skin.start(start);
      skin.stop(start + 0.36);
    }
  }

  stop(seconds: number): void {
    const at = this.context.currentTime + seconds;
    this.out.gain.setTargetAtTime(0, this.context.currentTime, seconds / 4);
    for (const source of this.sources) source.stop(at);
    const [first] = this.sources;
    if (first)
      first.onended = () => {
        this.out.disconnect();
      };
  }
}
