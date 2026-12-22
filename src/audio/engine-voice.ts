/** Pitches in hertz, resting and flat out, and how much of the sound is water. */
interface Voice {
  readonly pitch: readonly [number, number];
  readonly body: readonly [number, number];
  readonly wash: readonly [number, number];
  readonly gain: readonly [number, number];
}
export const voices = {
  /** Held at arm's length: thin and close. */
  skimmer: { pitch: [58, 88], body: [260, 620], wash: [320, 900], gain: [0.035, 0.075] },
  /** Two big fans behind a sealed cabin: more felt than heard, with the water outside it. */
  manta: { pitch: [33, 42], body: [120, 260], wash: [170, 420], gain: [0.05, 0.1] },
} as const satisfies Record<string, Voice>;

/**
 * A motor that follows its load: a rotor tone with two harmonics, a slightly detuned partner for
 * the second duct, and the rush of water through both. Silent and stopped when nothing runs.
 */
export class EngineVoice {
  private nodes: {
    readonly rotor: readonly OscillatorNode[];
    readonly rush: AudioBufferSourceNode;
    readonly body: BiquadFilterNode;
    readonly wash: BiquadFilterNode;
    readonly out: GainNode;
  } | null = null;
  private rest = 0;

  constructor(
    private readonly context: AudioContext,
    private readonly output: AudioNode,
    private readonly voice: Voice = voices.skimmer,
  ) {}

  private start() {
    const { context: ctx } = this;
    const out = ctx.createGain();
    out.gain.value = 0;
    out.connect(this.output);
    const body = ctx.createBiquadFilter();
    body.type = 'lowpass';
    body.frequency.value = 420;
    body.Q.value = 1.4;
    const tone = ctx.createGain();
    tone.gain.value = 0.32;
    body.connect(tone).connect(out);
    const rotor = [1, 1.013].map((detune) => {
      const oscillator = ctx.createOscillator();
      oscillator.type = 'sawtooth';
      oscillator.frequency.value = 60 * detune;
      oscillator.connect(body);
      oscillator.start();
      return oscillator;
    });
    // Two seconds of noise is long enough that the loop is never heard as one.
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const samples = buffer.getChannelData(0);
    let seed = 7;
    for (let i = 0; i < samples.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
      samples[i] = seed / 2147483648;
    }
    const rush = ctx.createBufferSource();
    rush.buffer = buffer;
    rush.loop = true;
    const wash = ctx.createBiquadFilter();
    wash.type = 'bandpass';
    wash.frequency.value = 500;
    wash.Q.value = 0.7;
    const flow = ctx.createGain();
    flow.gain.value = 0.5;
    rush.connect(wash).connect(flow).connect(out);
    rush.start();
    return { rotor, rush, body, wash, out };
  }

  set(load: number): void {
    const { context: ctx } = this;
    if (!this.nodes && load <= 0) return;
    window.clearTimeout(this.rest);
    this.nodes ??= this.start();
    const { rotor, body, wash, out } = this.nodes;
    const now = ctx.currentTime;
    // Motors spin up faster than water lets them run down.
    const slew = load > 0 ? 0.09 : 0.22;
    const { voice } = this;
    const at = ([rest, span]: readonly [number, number]) => rest + span * load;
    const pitch = at(voice.pitch);
    for (const [i, { frequency }] of rotor.entries())
      frequency.setTargetAtTime(pitch * (i ? 1.013 : 1), now, slew);
    body.frequency.setTargetAtTime(at(voice.body), now, slew);
    wash.frequency.setTargetAtTime(at(voice.wash), now, slew);
    out.gain.setTargetAtTime(load > 0 ? at(voice.gain) : 0, now, slew);
    if (load <= 0)
      this.rest = window.setTimeout(() => {
        this.stop();
      }, 1600);
  }

  stop(): void {
    window.clearTimeout(this.rest);
    if (!this.nodes) return;
    const { rotor, rush, out } = this.nodes;
    this.nodes = null;
    for (const source of [...rotor, rush]) source.stop();
    out.disconnect();
  }
}
