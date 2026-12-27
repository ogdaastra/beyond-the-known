import { Chase } from './chase';
import { lasting } from './fine';
import type { SoundLayer } from './layer';
import type { Library } from './library';
import { renderPiece } from './music-render';
import { tuning } from './place-music';
import {
  nearest,
  orchestraOf,
  sound,
  stroke,
  type Orchestra,
  type Part,
  type Stand,
} from './orchestra';
import { compose, pitch, rootOf, type Mood, type Theme } from './music-moods';

interface Playing {
  readonly mood: Mood;
  readonly source: AudioBufferSourceNode;
  readonly gain: GainNode;
  readonly until: number;
}

/** How loud each part of the strain is: the floor, the wrong note, the thin top and the pulse. */
const DRONE = 0.46;
const SOUR = 0.7;
const THIN = 0.06;
const PULSE = 1.25;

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
  private orchestra: Orchestra | null = null;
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
    library: Library,
  ): void {
    this.context = context;
    this.orchestra = orchestraOf(library);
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
        this.context = this.mix = this.orchestra = null;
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
    const { context: ctx, orchestra } = this;
    if (!ctx || ctx.state !== 'running' || !orchestra || !this.level) return false;
    const turn = ++this.asked;
    this.waiting = mood;
    const piece = compose(mood, seed, region, theme);
    void renderPiece(piece, orchestra)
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
        source.start(0, 0, lasting(buffer.duration, rate));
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
    if (this.orchestra && this.level)
      this.chase.ready(pitch(rootOf(region), -1) * tuning(region), this.orchestra);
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
    const { context: ctx, mix, orchestra } = this;
    if (!ctx || !mix || !orchestra) return;
    const wanted = this.level ? level : 0;
    // It gathers slowly and lets go more slowly still.
    this.strained += (wanted - this.strained) * (1 - Math.exp(-dt / (wanted ? 1.4 : 2.2)));
    if (!this.strain) {
      if (wanted < 0.05) return;
      this.strain = new Strain(ctx, mix, orchestra, pitch(rootOf(region), -1) * tuning(region));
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

const semitone = 2 ** (1 / 12);
/** Who holds the strain, how far over its root, and where in their note they join. */
const drones: readonly (readonly [
  part: Part,
  ratio: number,
  to: 'drone' | 'sour' | 'thin',
  inside: number,
])[] = [
  ['basses', 1, 'drone', 0],
  ['basses', 1.008, 'drone', 1],
  ['cellos', 2 * semitone, 'sour', 0.4],
  ['shaking', 16, 'thin', 0],
  ['shaking', 16 * semitone, 'thin', 1],
];

/** A drone with a sour note in it, and a pulse that comes closer together as things get worse. */
class Strain {
  private readonly sources: AudioBufferSourceNode[] = [];
  private readonly out: GainNode;
  private readonly body: BiquadFilterNode;
  private readonly sour: GainNode;
  private readonly thin: GainNode;
  private readonly stand: Stand;
  private stopped = false;
  private next: number;

  constructor(
    private readonly context: AudioContext,
    output: AudioNode,
    orchestra: Orchestra,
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
    const to = { drone: branch(DRONE, body), sour: branch(0, body), thin: branch(0, out) };
    this.sour = to.sour;
    this.thin = to.thin;
    this.next = context.currentTime + 0.6;
    this.stand = orchestra.stand([
      stroke('drum', 0).file,
      ...drones.map(([part, ratio]) => nearest(part, root * ratio).file),
    ]);
    void this.stand.ready().then((stand) => {
      if (this.stopped) return;
      for (const [part, ratio, where, inside] of drones) {
        const tone = stand.note(part, root * ratio);
        if (!tone) continue;
        // Each bow finds the string by itself.
        const way = context.createGain();
        way.gain.setValueAtTime(0, context.currentTime);
        way.gain.linearRampToValueAtTime(1, context.currentTime + 0.8);
        const source = sound(context, tone, context.currentTime, undefined, inside);
        source.connect(way).connect(to[where]);
        this.sources.push(source);
      }
    });
  }

  set(level: number, share: number): void {
    const { context: ctx, out, body, sour, thin } = this;
    const now = ctx.currentTime;
    out.gain.setTargetAtTime(0.2 * Math.min(1, level * 1.2) * share, now, 0.3);
    body.frequency.setTargetAtTime(110 + 330 * level * level, now, 0.6);
    sour.gain.setTargetAtTime(SOUR * Math.max(0, level - 0.35), now, 0.8);
    thin.gain.setTargetAtTime(THIN * Math.max(0, level - 0.62), now, 1.2);
    // After a stall, carry on from here instead of catching up all at once.
    if (this.next < now) this.next = now + 0.05;
    while (this.next < now + 0.25) {
      this.beat(this.next, level);
      this.next += 1.32 - 0.66 * Math.min(1, level);
    }
  }

  private beat(at: number, level: number): void {
    const tone = this.stand.beat('drum', 0);
    if (!tone) return;
    for (const [late, weight] of [
      [0, 1],
      [0.19, 0.5],
    ] as const) {
      const start = at + late;
      const gain = this.context.createGain();
      gain.gain.setValueAtTime(PULSE * weight * (0.5 + 0.9 * level), start);
      // A hand is laid on the skin, so that the next one is heard.
      gain.gain.setTargetAtTime(0, start + 0.24, 0.05);
      gain.connect(this.out);
      const skin = sound(this.context, tone, start, start + 0.6);
      skin.connect(gain);
      skin.onended = () => {
        gain.disconnect();
      };
    }
  }

  stop(seconds: number): void {
    const { context: ctx, out, stand, sources } = this;
    this.stopped = true;
    out.gain.setTargetAtTime(0, ctx.currentTime, seconds / 4);
    stand.leave();
    for (const source of sources) source.stop(ctx.currentTime + seconds);
    const [first] = sources;
    if (first)
      first.onended = () => {
        out.disconnect();
      };
    else out.disconnect();
  }
}
