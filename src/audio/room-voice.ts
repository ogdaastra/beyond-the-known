/**
 * What a powered room sounds like from inside: a low mains hum with a slow beat in it, and air
 * moving through the vents. It is the sound of being safe, so it stays quiet and never changes
 * suddenly. A room without power has no voice at all.
 */
export class RoomVoice {
  private nodes: {
    readonly sources: readonly AudioScheduledSourceNode[];
    readonly out: GainNode;
  } | null = null;
  private rest = 0;

  constructor(
    private readonly context: AudioContext,
    private readonly output: AudioNode,
  ) {}

  private start() {
    const { context: ctx } = this;
    const out = ctx.createGain();
    out.gain.value = 0;
    out.connect(this.output);
    const sources: AudioScheduledSourceNode[] = [];
    // The second pair is a hair off, so the hum leans in and out about every eight seconds.
    for (const [frequency, level] of [
      [55, 0.5],
      [55.12, 0.36],
      [110, 0.2],
      [164.8, 0.05],
    ] as const) {
      const tone = ctx.createOscillator();
      tone.frequency.value = frequency;
      const gain = ctx.createGain();
      gain.gain.value = level;
      tone.connect(gain).connect(out);
      sources.push(tone);
    }
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const samples = buffer.getChannelData(0);
    let seed = 19;
    for (let i = 0; i < samples.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
      samples[i] = seed / 2147483648;
    }
    const air = ctx.createBufferSource();
    air.buffer = buffer;
    air.loop = true;
    const vent = ctx.createBiquadFilter();
    vent.type = 'bandpass';
    vent.frequency.value = 340;
    vent.Q.value = 0.6;
    const flow = ctx.createGain();
    flow.gain.value = 0.3;
    const breath = ctx.createOscillator();
    breath.frequency.value = 0.11;
    const depth = ctx.createGain();
    depth.gain.value = 0.09;
    breath.connect(depth).connect(flow.gain);
    air.connect(vent).connect(flow).connect(out);
    sources.push(air, breath);
    for (const source of sources) source.start();
    return { sources, out };
  }

  set(on: boolean): void {
    if (!this.nodes && !on) return;
    window.clearTimeout(this.rest);
    this.nodes ??= this.start();
    const { gain } = this.nodes.out;
    gain.setTargetAtTime(on ? 0.06 : 0, this.context.currentTime, on ? 0.7 : 0.3);
    if (!on)
      this.rest = window.setTimeout(() => {
        this.stop();
      }, 2400);
  }

  stop(): void {
    window.clearTimeout(this.rest);
    if (!this.nodes) return;
    const { sources, out } = this.nodes;
    this.nodes = null;
    for (const source of sources) source.stop();
    out.disconnect();
  }
}
