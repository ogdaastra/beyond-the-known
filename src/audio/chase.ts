import { hush } from './layer';
import { hall, RATE, TAIL } from './music-render';

const { floor, max, tanh } = Math;

/** Quick enough to swim to. */
const BEAT = 60 / 138;
const BARS = 8;
/** Seconds until all of it comes round again. */
export const LOOP = BARS * 4 * BEAT;
const semi = (n: number) => 2 ** (n / 12);

/** What it plays, in semitones over the root. The second and the sixth are what make it sour. */
const figure = [
  [0, 0, 1, 0, 0, 6, 1, 0],
  [0, 0, 1, 0, 3, 1, 0, -2],
] as const;
/** When the drums are struck in a bar, in beats, and how hard. Threes against the four. */
const strokes: readonly (readonly [beat: number, hard: number])[] = [
  [0, 1],
  [0.75, 0.32],
  [1.5, 0.8],
  [2.25, 0.3],
  [2.5, 0.42],
  [3, 0.9],
  [3.5, 0.38],
];

interface Written {
  /** Drums, a running figure and a drone. */
  readonly low: AudioBuffer;
  /** Strings that crowd each other. For when it has stopped being a warning. */
  readonly high: AudioBuffer;
  /** Great horns, once, under the roar. */
  readonly horns: AudioBuffer;
}

type Write = (ctx: OfflineAudioContext, out: AudioNode) => void;

async function render(seconds: number, wet: number, write: Write): Promise<AudioBuffer> {
  const ctx = new OfflineAudioContext(2, floor((seconds + TAIL) * RATE), RATE);
  const out = ctx.createGain();
  out.connect(ctx.destination);
  const room = ctx.createConvolver();
  room.buffer = hall(ctx);
  const share = ctx.createGain();
  share.gain.value = wet;
  out.connect(room).connect(share).connect(ctx.destination);
  write(ctx, out);
  return ctx.startRendering();
}

/** What rings on after the end belongs over the beginning, so that nobody can hear where that is. */
export function joined(samples: Float32Array, length: number): Float32Array<ArrayBuffer> {
  const loop = new Float32Array(length);
  for (let i = 0; i < samples.length; i++)
    loop[i % length] = (loop[i % length] ?? 0) + (samples[i] ?? 0);
  return loop;
}

function finish(rendered: AudioBuffer, length: number): AudioBuffer {
  const sides = [0, 1].map((side) => joined(rendered.getChannelData(side), length));
  let peak = 1e-6;
  for (const side of sides) for (const value of side) peak = max(peak, Math.abs(value));
  const buffer = new AudioBuffer({ numberOfChannels: 2, length, sampleRate: RATE });
  sides.forEach((side, i) => {
    for (let k = 0; k < side.length; k++) side[k] = ((side[k] ?? 0) * 0.9) / peak;
    buffer.copyToChannel(side, i);
  });
  return buffer;
}

function drum(
  ctx: OfflineAudioContext,
  out: AudioNode,
  air: AudioBuffer,
  at: number,
  hard: number,
) {
  const skin = ctx.createOscillator();
  const body = ctx.createGain();
  skin.frequency.setValueAtTime(190, at);
  skin.frequency.exponentialRampToValueAtTime(52, at + 0.09);
  body.gain.setValueAtTime(0, at);
  body.gain.linearRampToValueAtTime(1.1 * hard, at + 0.003);
  body.gain.exponentialRampToValueAtTime(0.001, at + 0.42);
  skin.connect(body).connect(out);
  skin.start(at);
  skin.stop(at + 0.45);
  // The slap, which is all of it that a small speaker can play.
  const slap = ctx.createBufferSource();
  slap.buffer = air;
  const tone = ctx.createBiquadFilter();
  tone.type = 'bandpass';
  tone.frequency.value = 420 + 260 * hard;
  tone.Q.value = 0.9;
  const snap = ctx.createGain();
  snap.gain.setValueAtTime(0, at);
  snap.gain.linearRampToValueAtTime(5 * hard, at + 0.002);
  snap.gain.exponentialRampToValueAtTime(0.002, at + 0.16);
  slap.connect(tone).connect(snap).connect(out);
  slap.start(at, (at * 0.37) % 3);
  slap.stop(at + 0.2);
}

const lowStem =
  (root: number): Write =>
  (ctx, out) => {
    const air = hush(ctx, 811, 4.1);
    for (let bar = 0; bar < BARS; bar++) {
      const from = bar * 4 * BEAT;
      for (const [beat, hard] of strokes) drum(ctx, out, air, from + beat * BEAT, hard);
      // Into the next four bars, faster and faster.
      if (bar % 4 === 3)
        for (let i = 0; i < 6; i++)
          drum(ctx, out, air, from + (2.5 + i * 0.25) * BEAT, 0.35 + 0.1 * i);
    }
    const edge = ctx.createBiquadFilter();
    edge.type = 'lowpass';
    edge.Q.value = 3.5;
    edge.connect(out);
    const string = ctx.createGain();
    string.gain.value = 0;
    string.connect(edge);
    const voices = [1, 1.006, 2.003].map((ratio) => {
      const voice = ctx.createOscillator();
      voice.type = 'sawtooth';
      voice.connect(string);
      voice.start(0);
      voice.stop(LOOP);
      return { voice, ratio };
    });
    for (let i = 0; i < BARS * 8; i++) {
      const at = i * BEAT * 0.5;
      const step = figure[floor(i / 8) % 2]?.[i % 8] ?? 0;
      const lift = floor(i / 32) * 1;
      for (const { voice, ratio } of voices)
        voice.frequency.setValueAtTime(root * ratio * semi(step + lift), at);
      const hard = i % 8 === 0 ? 1 : i % 3 === 0 ? 0.8 : 0.55;
      string.gain.setValueAtTime(0.0001, at);
      string.gain.exponentialRampToValueAtTime(0.4 * hard, at + 0.012);
      string.gain.exponentialRampToValueAtTime(0.05, at + BEAT * 0.4);
      string.gain.linearRampToValueAtTime(0.0001, at + BEAT * 0.49);
      edge.frequency.setValueAtTime(500 + 1500 * hard, at);
      edge.frequency.exponentialRampToValueAtTime(260, at + BEAT * 0.42);
    }
  };

const highStem =
  (root: number): Write =>
  (ctx, out) => {
    const edge = ctx.createBiquadFilter();
    edge.type = 'bandpass';
    edge.frequency.setValueAtTime(900, 0);
    edge.Q.value = 0.5;
    edge.connect(out);
    for (let half = 0; half < 2; half++) {
      const from = (half * LOOP) / 2;
      const to = from + LOOP / 2;
      edge.frequency.setValueAtTime(800, from);
      edge.frequency.exponentialRampToValueAtTime(2600, to - 0.1);
      [0, 1, 6, 7, 13].forEach((step, n) => {
        const side = ctx.createStereoPanner();
        side.pan.value = (n - 2) * 0.35;
        const bow = ctx.createGain();
        bow.gain.setValueAtTime(0, from);
        bow.gain.linearRampToValueAtTime(0.2, from + (0.5 + n * 0.6) * BEAT * 2);
        bow.gain.linearRampToValueAtTime(0.42, to - 0.25);
        bow.gain.linearRampToValueAtTime(0, to);
        // Each of them shakes in its own time.
        const shake = ctx.createGain();
        shake.gain.value = 0.55;
        const hand = ctx.createOscillator();
        hand.frequency.value = 2 / BEAT + n * 0.37;
        const reach = ctx.createGain();
        reach.gain.value = 0.45;
        hand.connect(reach).connect(shake.gain);
        bow.connect(shake).connect(side).connect(edge);
        for (const wide of [-7, 5]) {
          const string = ctx.createOscillator();
          string.type = 'sawtooth';
          string.detune.value = wide;
          const hertz = root * 8 * semi(step + half);
          string.frequency.setValueAtTime(hertz, from);
          string.frequency.setValueAtTime(hertz, to - 4 * BEAT);
          string.frequency.linearRampToValueAtTime(hertz * semi(0.9), to);
          string.connect(bow);
          string.start(from);
          string.stop(to + 0.02);
        }
        hand.start(from);
        hand.stop(to + 0.02);
      });
    }
  };

const HORNS = 4.2;
const horns =
  (root: number): Write =>
  (ctx, out) => {
    const bend = ctx.createWaveShaper();
    const curve = new Float32Array(513);
    for (let i = 0; i < curve.length; i++) curve[i] = tanh((i / 256 - 1) * 2.6);
    bend.curve = curve;
    const edge = ctx.createBiquadFilter();
    edge.type = 'lowpass';
    edge.Q.value = 1.4;
    edge.frequency.setValueAtTime(160, 0);
    edge.frequency.exponentialRampToValueAtTime(2400, 0.34);
    edge.frequency.exponentialRampToValueAtTime(700, 1.6);
    edge.frequency.exponentialRampToValueAtTime(180, HORNS);
    const breath = ctx.createGain();
    breath.gain.setValueAtTime(0, 0);
    breath.gain.linearRampToValueAtTime(0.75, 0.11);
    breath.gain.linearRampToValueAtTime(0.6, 1.4);
    breath.gain.exponentialRampToValueAtTime(0.001, HORNS - 0.05);
    breath.gain.linearRampToValueAtTime(0, HORNS);
    bend.connect(edge).connect(breath).connect(out);
    for (const [ratio, level] of [
      [1, 0.3],
      [1.009, 0.26],
      [2, 0.2],
      [2 * semi(1), 0.09],
      [semi(18), 0.12],
      [4.02, 0.06],
    ] as const) {
      const horn = ctx.createOscillator();
      horn.type = 'sawtooth';
      // They begin a little under the note, and at the end they let go of it.
      horn.frequency.setValueAtTime(root * ratio * semi(-1.2), 0);
      horn.frequency.exponentialRampToValueAtTime(root * ratio, 0.16);
      horn.frequency.setValueAtTime(root * ratio, 2);
      horn.frequency.exponentialRampToValueAtTime(root * ratio * semi(-2), HORNS);
      const share = ctx.createGain();
      share.gain.value = level;
      horn.connect(share).connect(bend);
      horn.start(0);
      horn.stop(HORNS);
    }
  };

/** All of it for one root, in hertz. It takes a second or two, away from the frame. */
export async function writeChase(root: number): Promise<Written> {
  const loop = floor(LOOP * RATE);
  const [low, high, once] = await Promise.all([
    render(LOOP, 0.2, lowStem(root)),
    render(LOOP, 0.5, highStem(root)),
    render(HORNS, 0.45, horns(root)),
  ]);
  return {
    low: finish(low, loop),
    high: finish(high, loop),
    horns: finish(once, floor((HORNS + TAIL) * RATE)),
  };
}

const LEVELS = { low: 0.4, high: 0.22, horns: 0.42 } as const;
/** The horns are heard out before anything starts to run. */
const HELD = 1.5;

/** Music for being hunted. It starts all at once, and lets go when they are let go. */
export class Chase {
  private written: Written | null = null;
  private asked = 0;
  private going: {
    readonly out: GainNode;
    readonly high: GainNode;
    readonly sources: readonly AudioBufferSourceNode[];
  } | null = null;

  get running(): boolean {
    return this.going !== null;
  }

  /** Have it ready. It is wanted in the moment that it is wanted. */
  ready(root: number): void {
    if (this.asked === root) return;
    this.asked = root;
    void writeChase(root)
      .then((written) => {
        if (this.asked !== root) return;
        this.written = written;
      })
      .catch(() => {
        // Without an offline renderer the drone does this work alone.
      });
  }

  /** False when it is not written yet. */
  start(ctx: BaseAudioContext, output: AudioNode): boolean {
    const { written } = this;
    if (this.going) return true;
    if (!written) return false;
    const now = ctx.currentTime + 0.02;
    const out = ctx.createGain();
    out.connect(output);
    const high = ctx.createGain();
    high.gain.value = 0;
    high.connect(out);
    const low = ctx.createGain();
    low.gain.setValueAtTime(0, now);
    low.gain.setValueAtTime(0, now + HELD);
    low.gain.linearRampToValueAtTime(LEVELS.low, now + HELD + 0.03);
    low.connect(out);
    const once = ctx.createGain();
    once.gain.value = LEVELS.horns;
    once.connect(out);
    const play = (buffer: AudioBuffer, to: AudioNode, at: number, loop: boolean) => {
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = loop;
      source.connect(to);
      source.start(at);
      return source;
    };
    this.going = {
      ...{ out, high },
      sources: [
        play(written.low, low, now + HELD, true),
        play(written.high, high, now + HELD, true),
        play(written.horns, once, now, false),
      ],
    };
    return true;
  }

  /** 0 is only the run of it, and 1 is all of it. */
  set(ctx: BaseAudioContext, level: number, share: number): void {
    if (!this.going) return;
    const { out, high } = this.going;
    high.gain.setTargetAtTime(LEVELS.high * level, ctx.currentTime, 0.5);
    out.gain.setTargetAtTime(share, ctx.currentTime, 0.4);
  }

  stop(ctx: BaseAudioContext, seconds: number): void {
    const { going } = this;
    this.going = null;
    if (!going) return;
    const now = ctx.currentTime;
    going.out.gain.cancelScheduledValues(now);
    going.out.gain.setTargetAtTime(0, now, seconds / 4 + 0.005);
    for (const source of going.sources) source.stop(now + seconds);
    const [first] = going.sources;
    if (first)
      first.onended = () => {
        going.out.disconnect();
      };
  }
}
