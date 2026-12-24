/** Pitches in hertz, resting and flat out, and how much of the sound is water. */
interface Voice {
  readonly pitch: readonly [number, number];
  readonly body: readonly [number, number];
  readonly wash: readonly [number, number];
  readonly gain: readonly [number, number];
  /** One thin note of its own: how many times the rotor's pitch, and how loud. */
  readonly whine?: readonly [ratio: number, level: number];
  /** The whole sound leaning in and out, in hertz, and how far it leans. */
  readonly beat?: readonly [slow: number, more: number, depth: number];
  /** How loud and how bright it is goes by how far it carries, and only its pitch by the load. */
  readonly hushed?: boolean;
}
export const voices = {
  /** Held at arm's length: thin and close. */
  skimmer: {
    pitch: [58, 88],
    body: [260, 620],
    wash: [320, 900],
    gain: [0.035, 0.075],
    whine: [9.04, 0.045],
  },
  /** Two big fans behind a sealed cabin: more felt than heard, with the water outside it. */
  manta: {
    pitch: [33, 42],
    body: [120, 260],
    wash: [170, 420],
    gain: [0.05, 0.1],
    beat: [0.7, 1.5, 0.3],
  },
  /** Six small motors in the hubs, and the hiss of mesh over the ground. */
  strider: {
    pitch: [47, 71],
    body: [170, 420],
    wash: [380, 980],
    gain: [0.028, 0.062],
    whine: [6.02, 0.035],
    beat: [1.6, 4.2, 0.16],
  },
  /** Oil under pressure behind thick plate, and pumps that lean in when the legs ask for more. */
  atlas: {
    pitch: [39, 23],
    body: [125, 330],
    wash: [210, 520],
    gain: [0.034, 0.075],
    whine: [7.03, 0.03],
    beat: [1.1, 3.4, 0.2],
  },
  /**
   * Two slow engines a long way down, never quite together, with a current humming over them.
   * Going quietly takes the edge off both.
   */
  horizon: {
    pitch: [27, 13],
    body: [85, 230],
    wash: [110, 290],
    gain: [0.045, 0.095],
    whine: [8.03, 0.03],
    beat: [1.3, 1.5, 0.3],
    hushed: true,
  },
} as const satisfies Record<string, Voice>;

/**
 * A motor that follows its load: a rotor tone with two harmonics, a slightly detuned partner for
 * the second duct, and the rush of water through both. Each vehicle adds something of its own. Silent and stopped when
 * nothing runs.
 */
export class EngineVoice {
  private nodes: {
    readonly rotor: readonly OscillatorNode[];
    readonly rush: AudioBufferSourceNode;
    readonly body: BiquadFilterNode;
    readonly wash: BiquadFilterNode;
    readonly out: GainNode;
    readonly whine: OscillatorNode | null;
    readonly beat: OscillatorNode | null;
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
    const { whine: thin, beat: lean } = this.voice;
    let whine: OscillatorNode | null = null;
    if (thin) {
      whine = ctx.createOscillator();
      whine.type = 'triangle';
      whine.frequency.value = 60 * thin[0];
      const level = ctx.createGain();
      level.gain.value = thin[1];
      whine.connect(level).connect(out);
      whine.start();
    }
    let beat: OscillatorNode | null = null;
    if (lean) {
      beat = ctx.createOscillator();
      beat.frequency.value = lean[0];
      for (const { gain } of [tone, flow]) {
        const depth = ctx.createGain();
        depth.gain.value = gain.value * lean[2];
        beat.connect(depth).connect(gain);
      }
      beat.start();
    }
    return { rotor, rush, body, wash, out, whine, beat };
  }

  set(load: number, noise = load): void {
    const { context: ctx } = this;
    if (!this.nodes && load <= 0) return;
    window.clearTimeout(this.rest);
    this.nodes ??= this.start();
    const { rotor, body, wash, out, whine, beat } = this.nodes;
    const now = ctx.currentTime;
    // Motors spin up faster than water lets them run down.
    const slew = load > 0 ? 0.09 : 0.22;
    const { voice } = this;
    const loud = voice.hushed ? Math.min(1, noise) : load;
    const at = ([rest, span]: readonly [number, number]) => rest + span * loud;
    const pitch = voice.pitch[0] + voice.pitch[1] * load;
    for (const [i, { frequency }] of rotor.entries())
      frequency.setTargetAtTime(pitch * (i ? 1.013 : 1), now, slew);
    if (whine && voice.whine)
      whine.frequency.setTargetAtTime(pitch * voice.whine[0], now, slew * 1.6);
    if (beat && voice.beat)
      beat.frequency.setTargetAtTime(voice.beat[0] + voice.beat[1] * load, now, slew * 3);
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
    const { rotor, rush, out, whine, beat } = this.nodes;
    this.nodes = null;
    for (const source of [...rotor, rush, whine, beat]) source?.stop();
    out.disconnect();
  }
}
