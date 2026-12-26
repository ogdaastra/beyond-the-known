import type { SoundLayer } from './layer';
import type { Library } from './library';

const RING = 'body/ringing-1';
/** How loud it is at the most, for each ear. High notes seem louder than they are. */
const LOUD = 0.042;
/** How fast the bell goes round, which sets the note. No two ears ring alike. */
const EARS = [1.58, 1.594] as const;
/** Seconds that it takes to come, and to leave. */
const [COMES, GOES] = [0.6, 1.1];
/** Under this there is nothing to hear. */
const LEAST = 0.004;

/**
 * Ears that ring. It is the note of a glass bell, a little different on each side, and it is inside
 * their head, so water and walls do nothing to it.
 */
export class Ringing implements SoundLayer {
  readonly bus = 'near';
  private context: AudioContext | null = null;
  private output: AudioNode | null = null;
  private library: Library | null = null;
  private caption: (text: string) => void = () => undefined;
  private sound: { readonly gain: GainNode; readonly sources: AudioBufferSourceNode[] } | null =
    null;
  private still = 0;
  private told = false;

  connect(
    context: AudioContext,
    output: AudioNode,
    signal: AbortSignal,
    caption: (text: string) => void,
    library: Library,
  ): void {
    this.context = context;
    this.output = output;
    this.library = library;
    this.caption = caption;
    library.prepare([RING]);
    signal.addEventListener(
      'abort',
      () => {
        this.stop();
        this.context = this.output = this.library = null;
      },
      { once: true },
    );
  }

  private start() {
    const { context, output } = this;
    const buffer = this.library?.get(RING);
    if (!context || !output || !buffer) return null;
    const gain = context.createGain();
    gain.gain.value = 0;
    gain.connect(output);
    const sources = EARS.map((rate, i) => {
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.playbackRate.value = rate;
      const ear = context.createStereoPanner();
      ear.pan.value = i ? 0.9 : -0.9;
      source.connect(ear).connect(gain);
      source.start();
      return source;
    });
    return { gain, sources };
  }

  /** Call every frame. `level` is from 0 to 1. */
  set(level: number, dt: number): void {
    const { context } = this;
    if (!context) return;
    if (level < LEAST) {
      this.told = false;
      if (!this.sound) return;
      this.still += dt;
      if (this.still > 6) {
        this.stop();
        return;
      }
    } else {
      this.still = 0;
      this.sound ??= this.start();
      if (level > 0.15 && !this.told) {
        this.told = true;
        this.caption('Your ears ring.');
      }
    }
    const { gain } = this.sound?.gain ?? {};
    if (!gain) return;
    const goal = LOUD * level;
    gain.setTargetAtTime(goal, context.currentTime, goal > gain.value ? COMES : GOES);
  }

  stop(): void {
    const { sound } = this;
    this.sound = null;
    if (!sound) return;
    for (const source of sound.sources) source.stop();
    sound.gain.disconnect();
  }
}
