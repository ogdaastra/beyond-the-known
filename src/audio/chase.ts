import { hall, RATE, TAIL } from './music-render';
import { nearest, sound, stroke, type Orchestra, type Part, type Stand } from './orchestra';

const { floor, max } = Math;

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

/** How loud the bows are beside the drums. */
const RUN = 0.7;

interface Written {
  /** Drums, a running figure and a drone. */
  readonly low: AudioBuffer;
  /** Strings that crowd each other. For when it has stopped being a warning. */
  readonly high: AudioBuffer;
  /** Great horns, once, under the roar. */
  readonly horns: AudioBuffer;
}

type Write = (ctx: OfflineAudioContext, out: AudioNode) => void;

/** A bow that bounces: how far over the root, and how loud. */
const runners = [
  ['bassbow', 1, 1],
  ['cellobow', 2, 0.6],
] as const satisfies readonly (readonly [Part, number, number])[];
/** Strings that shake, all of them too close to each other. */
const crowd = [0, 1, 6, 7, 13] as const;
/** Great horns, from the floor up. */
const brass = [
  ['tubas', 1, 1, 0],
  ['tubas', 1.009, 0.8, -0.3],
  ['trombones', 2, 0.7, 0.3],
  ['trombones', 2 * semi(1), 0.35, -0.5],
  ['trombones', semi(18), 0.45, 0.5],
  ['horns', 4.02, 0.3, 0],
] as const satisfies readonly (readonly [Part, number, number, number])[];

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

/** One stroke of the large drums, with a bass drum under the hard ones. */
function drum(ctx: OfflineAudioContext, out: AudioNode, stand: Stand, at: number, hard: number) {
  for (const [part, how, level] of [
    hard < 0.4 ? (['palms', 1, 1.5] as const) : (['sticks', hard < 0.7 ? 1 : 2, 1] as const),
    ...(hard > 0.75 ? [['drum', 1, 0.8] as const] : []),
  ]) {
    const tone = stand.beat(part, how);
    if (!tone) continue;
    const gain = ctx.createGain();
    gain.gain.value = level * hard;
    sound(ctx, tone, at).connect(gain).connect(out);
  }
}

const stepAt = (i: number) => (figure[floor(i / 8) % 2]?.[i % 8] ?? 0) + floor(i / 32);

const lowStem =
  (root: number, stand: Stand): Write =>
  (ctx, out) => {
    for (let bar = 0; bar < BARS; bar++) {
      const from = bar * 4 * BEAT;
      for (const [beat, hard] of strokes) drum(ctx, out, stand, from + beat * BEAT, hard);
      // Into the next four bars, faster and faster.
      if (bar % 4 === 3)
        for (let i = 0; i < 6; i++)
          drum(ctx, out, stand, from + (2.5 + i * 0.25) * BEAT, 0.35 + 0.1 * i);
    }
    for (let i = 0; i < BARS * 8; i++) {
      const at = i * BEAT * 0.5;
      const hard = i % 8 === 0 ? 1 : i % 3 === 0 ? 0.8 : 0.55;
      for (const [part, ratio, level] of runners) {
        const tone = stand.note(part, root * ratio * semi(stepAt(i)), i);
        if (!tone) continue;
        const string = ctx.createGain();
        string.gain.setValueAtTime(RUN * level * hard, at);
        // The bow comes down again for the next one.
        string.gain.setTargetAtTime(0, at + BEAT * 0.4, 0.03);
        sound(ctx, tone, at, at + BEAT * 0.9)
          .connect(string)
          .connect(out);
      }
    }
  };

const highStem =
  (root: number, stand: Stand): Write =>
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
      crowd.forEach((step, n) => {
        const tone = stand.note('shaking', root * 8 * semi(step + half));
        if (!tone) return;
        const side = ctx.createStereoPanner();
        side.pan.value = (n - 2) * 0.35;
        const bow = ctx.createGain();
        bow.gain.setValueAtTime(0, from);
        bow.gain.linearRampToValueAtTime(0.2, from + (0.5 + n * 0.6) * BEAT * 2);
        bow.gain.linearRampToValueAtTime(0.42, to - 0.25);
        bow.gain.linearRampToValueAtTime(0, to);
        bow.connect(side).connect(edge);
        [-7, 5].forEach((wide, player) => {
          const string = sound(ctx, tone, from, to + 0.02, (n * 0.37 + player * 0.5) % 1);
          string.detune.value = wide;
          string.playbackRate.setValueAtTime(tone.rate, to - 4 * BEAT);
          string.playbackRate.linearRampToValueAtTime(tone.rate * semi(0.9), to);
          string.connect(bow);
        });
      });
    }
  };

const HORNS = 4.2;
const horns =
  (root: number, stand: Stand): Write =>
  (ctx, out) => {
    const edge = ctx.createBiquadFilter();
    edge.type = 'lowpass';
    edge.Q.value = 0.7;
    edge.frequency.setValueAtTime(900, 0);
    edge.frequency.exponentialRampToValueAtTime(6000, 0.2);
    edge.frequency.exponentialRampToValueAtTime(2400, 1.6);
    edge.frequency.exponentialRampToValueAtTime(300, HORNS);
    const breath = ctx.createGain();
    // All of their breath at once, and then only what it takes to hold it.
    breath.gain.setValueAtTime(1.8, 0);
    breath.gain.setValueAtTime(1.8, 0.2);
    breath.gain.linearRampToValueAtTime(1, 0.8);
    breath.gain.setValueAtTime(1, 1.4);
    breath.gain.exponentialRampToValueAtTime(0.001, HORNS - 0.05);
    breath.gain.linearRampToValueAtTime(0, HORNS);
    edge.connect(breath).connect(out);
    for (const [part, ratio, level, pan] of brass) {
      const tone = stand.note(part, root * ratio);
      if (!tone) continue;
      const horn = sound(ctx, tone, 0, HORNS);
      // They begin a little under the note, and at the end they let go of it.
      horn.playbackRate.setValueAtTime(tone.rate * semi(-1.2), 0);
      horn.playbackRate.exponentialRampToValueAtTime(tone.rate, 0.16);
      horn.playbackRate.setValueAtTime(tone.rate, 2);
      horn.playbackRate.exponentialRampToValueAtTime(tone.rate * semi(-2), HORNS);
      const share = ctx.createGain();
      share.gain.value = level;
      const chair = ctx.createStereoPanner();
      chair.pan.value = pan;
      horn.connect(share).connect(chair).connect(edge);
    }
  };

/** Every recording that it is played on. */
const needs = (root: number): Set<string> => {
  const files = new Set([
    ...[1, 2].flatMap((hard) => [stroke('sticks', hard).file, stroke('palms', 1).file]),
    stroke('drum', 1).file,
    ...brass.map(([part, ratio]) => nearest(part, root * ratio).file),
    ...crowd.flatMap((step) =>
      [0, 1].map((half) => nearest('shaking', root * 8 * semi(step + half)).file),
    ),
  ]);
  for (let i = 0; i < BARS * 8; i++)
    for (const [part, ratio] of runners)
      files.add(nearest(part, root * ratio * semi(stepAt(i)), i).file);
  return files;
};

/** All of it for one root, in hertz. It takes a second or two, away from the frame. */
export async function writeChase(root: number, orchestra: Orchestra): Promise<Written> {
  const loop = floor(LOOP * RATE);
  const stand = await orchestra.stand(needs(root)).ready();
  const played = [
    render(LOOP, 0.2, lowStem(root, stand)),
    render(LOOP, 0.5, highStem(root, stand)),
    render(HORNS, 0.45, horns(root, stand)),
  ] as const;
  stand.leave();
  const [low, high, once] = await Promise.all(played);
  return {
    low: finish(low, loop),
    high: finish(high, loop),
    horns: finish(once, floor((HORNS + TAIL) * RATE)),
  };
}

const LEVELS = { low: 0.73, high: 0.33, horns: 1.3 } as const;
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
  ready(root: number, orchestra: Orchestra): void {
    if (this.asked === root) return;
    this.asked = root;
    void writeChase(root, orchestra)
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
