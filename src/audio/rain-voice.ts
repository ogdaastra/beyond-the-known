import { noise } from './field-sounds';

/**
 * Rain as two things at once: a broad wash with no edges, and separate drops landing close by.
 * It plays on the ambience bus, so walls and water dull it like everything else outside.
 */
export class RainVoice {
  private nodes: {
    readonly sources: readonly AudioBufferSourceNode[];
    readonly wash: GainNode;
    readonly drops: GainNode;
    readonly tone: BiquadFilterNode;
    readonly out: GainNode;
  } | null = null;
  private last = -1;
  private roofed = false;

  constructor(
    private readonly context: AudioContext,
    private readonly output: AudioNode,
  ) {}

  private loop(seconds: number, fill: (samples: Float32Array, rate: number) => void) {
    const { context: ctx } = this;
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
    fill(buffer.getChannelData(0), ctx.sampleRate);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    return source;
  }

  private start() {
    const { context: ctx } = this;
    const out = ctx.createGain();
    out.connect(this.output);
    const hiss = this.loop(3.7, (samples) => {
      const random = noise(701);
      for (let i = 0; i < samples.length; i++) samples[i] = random();
    });
    const tone = ctx.createBiquadFilter();
    tone.type = 'bandpass';
    tone.frequency.value = 1500;
    tone.Q.value = 0.35;
    const wash = ctx.createGain();
    wash.gain.value = 0;
    hiss.connect(tone).connect(wash).connect(out);
    // Each drop is a few milliseconds of falling pitch. The loop is a prime length from the wash.
    const patter = this.loop(5.3, (samples, rate) => {
      const random = noise(709);
      for (let n = 0; n < 420; n++) {
        const at = Math.floor(Math.abs(random()) * samples.length);
        const pitch = 1100 + 2300 * Math.abs(random());
        const level = 0.12 + 0.88 * Math.abs(random()) ** 3;
        const length = Math.floor(rate * 0.016);
        for (let i = 0; i < length; i++) {
          const t = i / rate;
          const place = (at + i) % samples.length;
          samples[place] =
            (samples[place] ?? 0) +
            level * Math.sin(2 * Math.PI * pitch * t * (1 - 9 * t)) * Math.exp(-t / 0.0032);
        }
      }
    });
    const drops = ctx.createGain();
    drops.gain.value = 0;
    patter.connect(drops).connect(out);
    const sources = [hiss, patter];
    for (const source of sources) source.start();
    return { sources, wash, drops, tone, out };
  }

  /** `amount` from 0 to 1. A roof turns the hiss into drumming. */
  set(amount: number, roofed: boolean): void {
    if (Math.abs(amount - this.last) < 0.005 && roofed === this.roofed) return;
    if (amount <= 0 && !this.nodes) return;
    this.last = amount;
    this.roofed = roofed;
    this.nodes ??= this.start();
    const { wash, drops, tone } = this.nodes;
    const now = this.context.currentTime;
    wash.gain.setTargetAtTime((roofed ? 0.3 : 0.15) * amount, now, 0.4);
    drops.gain.setTargetAtTime((roofed ? 0.16 : 0.11) * Math.sqrt(amount), now, 0.4);
    tone.frequency.setTargetAtTime(roofed ? 420 : 1100 + 900 * amount, now, 0.4);
    if (amount <= 0.001) this.stop(1.5);
  }

  stop(after = 0): void {
    if (!this.nodes) return;
    const { sources, out } = this.nodes;
    this.nodes = null;
    this.last = -1;
    const at = this.context.currentTime + after;
    for (const source of sources) source.stop(at);
    const [first] = sources;
    if (first)
      first.onended = () => {
        out.disconnect();
      };
  }
}
