import { noise } from './field-sounds';
import { hush } from './layer';
import type { Note, Piece } from './music-moods';

/** As fine as what it is played on. With fewer samples the browser adds a grit of its own. */
export const RATE = 48000;
/** The rate that the noise in the air and the hall was tuned at. */
const TUNED = 32000;
/** The hall goes on for this long after the last note. */
export const TAIL = 3.2;

/** A tall, soft hall. Stone a long way off, rather than a concert stage. */
export function hall(context: BaseAudioContext): AudioBuffer {
  const length = Math.floor(context.sampleRate * TAIL);
  const buffer = context.createBuffer(2, length, context.sampleRate);
  for (const side of [0, 1]) {
    const random = noise(1409 + side * 11);
    const samples = buffer.getChannelData(side);
    let last = 0;
    for (let i = 0; i < length; i++) {
      const t = i / context.sampleRate;
      const soft = 0.55 + 0.38 * Math.min(1, t / 1.8);
      const keep = soft ** (TUNED / context.sampleRate);
      last = last * keep + random() * (1 - keep);
      samples[i] =
        last * Math.exp(-2.1 * t) * Math.min(1, t / 0.03) * Math.min(1, (TAIL - t) / 0.4);
    }
  }
  return buffer;
}

/** Even noise, as strong in each part of it as at the rate that it was tuned at. */
export function breath(context: BaseAudioContext, seed: number, seconds?: number): AudioBuffer {
  const buffer = hush(context, seed, seconds);
  const samples = buffer.getChannelData(0);
  const level = Math.sqrt(context.sampleRate / TUNED);
  for (let i = 0; i < samples.length; i++) samples[i] = (samples[i] ?? 0) * level;
  return buffer;
}

/** Up, along and down again, all scheduled at once. */
function shape(gain: AudioParam, at: number, seconds: number, attack: number, release: number) {
  const rise = Math.min(attack, seconds * 0.45);
  const fall = Math.min(release, seconds * 0.5);
  gain.setValueAtTime(0, at);
  gain.linearRampToValueAtTime(1, at + rise);
  gain.setValueAtTime(1, at + seconds - fall);
  gain.linearRampToValueAtTime(0, at + seconds);
}

type Play = (context: OfflineAudioContext, note: Note, out: GainNode, air: AudioBuffer) => void;

const tone = (
  ctx: OfflineAudioContext,
  { at, seconds }: Note,
  hertz: number,
  type: OscillatorType,
  to: AudioNode,
  level: number,
): OscillatorNode => {
  const oscillator = ctx.createOscillator();
  oscillator.type = type;
  oscillator.frequency.value = hertz;
  const gain = ctx.createGain();
  gain.gain.value = level;
  oscillator.connect(gain).connect(to);
  oscillator.start(at);
  oscillator.stop(at + seconds + 0.05);
  return oscillator;
};

const instruments: Record<Note['voice'], Play> = {
  /** A struck bowl. Its upper parts are not in tune with it, and are gone first. */
  glass: (ctx, note, out) => {
    const { at, seconds, hertz } = note;
    out.gain.value = 1;
    for (const [ratio, level, life] of [
      [1, 0.8, 1],
      [1.002, 0.35, 0.9],
      [2.756, 0.2, 0.34],
      [5.404, 0.07, 0.14],
    ] as const) {
      if (hertz * ratio > RATE * 0.45) continue;
      const body = ctx.createGain();
      body.gain.setValueAtTime(0, at);
      body.gain.linearRampToValueAtTime(1, at + 0.006);
      body.gain.exponentialRampToValueAtTime(0.0004, at + seconds * life);
      body.gain.linearRampToValueAtTime(0, at + seconds * life + 0.03);
      body.connect(out);
      tone(ctx, note, hertz * ratio, 'sine', body, level);
    }
  },
  /** Many quiet strings at once, opening as they swell. */
  pad: (ctx, note, out) => {
    const { at, seconds, hertz } = note;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 0.4;
    filter.frequency.setValueAtTime(hertz * 1.6, at);
    filter.frequency.linearRampToValueAtTime(Math.min(3200, hertz * 5), at + seconds * 0.45);
    filter.frequency.linearRampToValueAtTime(hertz * 1.8, at + seconds);
    filter.connect(out);
    shape(out.gain, at, seconds, 2.6, 3.6);
    for (const cents of [-6, 5]) {
      const string = tone(ctx, note, hertz, 'sawtooth', filter, 0.24);
      string.detune.value = cents;
    }
    tone(ctx, note, hertz, 'triangle', filter, 0.4);
  },
  /** One player, alone. The vibrato only comes once the note has settled. */
  bow: (ctx, note, out) => {
    const { at, seconds, hertz } = note;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 0.9;
    filter.frequency.setValueAtTime(hertz * 1.8, at);
    filter.frequency.linearRampToValueAtTime(Math.min(3600, hertz * 4.2), at + seconds * 0.4);
    filter.frequency.linearRampToValueAtTime(hertz * 1.7, at + seconds);
    filter.connect(out);
    shape(out.gain, at, seconds, 0.8, 1.6);
    const string = tone(ctx, note, hertz, 'sawtooth', filter, 0.42);
    const sway = ctx.createOscillator();
    sway.frequency.value = 4.7;
    const depth = ctx.createGain();
    depth.gain.setValueAtTime(0, at);
    depth.gain.linearRampToValueAtTime(9, at + Math.min(2.4, seconds * 0.7));
    sway.connect(depth).connect(string.detune);
    sway.start(at);
    sway.stop(at + seconds + 0.05);
    tone(ctx, note, hertz, 'sine', out, 0.3);
  },
  /** Breath across the mouth of something hollow. */
  air: (ctx, { at, seconds, hertz }, out, air) => {
    shape(out.gain, at, seconds, 3, 3.4);
    const source = ctx.createBufferSource();
    source.buffer = air;
    source.loop = true;
    for (const [ratio, level] of [
      [1, 9],
      [2, 3.4],
    ] as const) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = hertz * ratio;
      filter.Q.value = 46;
      const gain = ctx.createGain();
      gain.gain.value = level;
      source.connect(filter).connect(gain).connect(out);
    }
    source.start(at, (hertz * 0.013) % 3);
    source.stop(at + seconds + 0.05);
  },
  /** Many low voices with their mouths almost closed, which open as they swell. */
  choir: (ctx, note, out) => {
    const { at, seconds, hertz } = note;
    shape(out.gain, at, seconds, 2.8, 3.8);
    const throat = ctx.createGain();
    throat.gain.value = 1;
    for (const [shut, open, level, narrow] of [
      [330, 560, 1, 3.5],
      [780, 980, 0.42, 6],
      [2350, 2450, 0.05, 9],
    ] as const) {
      const mouth = ctx.createBiquadFilter();
      mouth.type = 'bandpass';
      mouth.Q.value = narrow;
      mouth.frequency.setValueAtTime(shut, at);
      mouth.frequency.linearRampToValueAtTime(open, at + seconds * 0.55);
      mouth.frequency.linearRampToValueAtTime(shut, at + seconds);
      const gain = ctx.createGain();
      gain.gain.value = level;
      throat.connect(mouth).connect(gain).connect(out);
    }
    for (const [i, cents] of [-10, 1, 9].entries()) {
      const singer = tone(ctx, note, hertz, 'sawtooth', throat, 0.6);
      singer.detune.value = cents;
      // No two of them hold a note equally still.
      const sway = ctx.createOscillator();
      sway.frequency.value = 4.3 + 0.37 * i;
      const depth = ctx.createGain();
      depth.gain.value = 7 + 1.5 * i;
      sway.connect(depth).connect(singer.detune);
      sway.start(at);
      sway.stop(at + seconds + 0.05);
    }
  },
  /** The floor of the piece. Small speakers only get the octave above it. */
  low: (ctx, note, out) => {
    shape(out.gain, note.at, note.seconds, 1.6, 3);
    tone(ctx, note, note.hertz, 'sine', out, 0.75);
    tone(ctx, note, note.hertz * 2, 'triangle', out, 0.16);
  },
  /** A large soft drum with nobody near it. */
  drum: (ctx, note, out, air) => {
    const { at, seconds } = note;
    out.gain.setValueAtTime(0, at);
    out.gain.linearRampToValueAtTime(1, at + 0.008);
    out.gain.exponentialRampToValueAtTime(0.0005, at + seconds);
    const skin = tone(ctx, note, 78, 'sine', out, 1);
    skin.frequency.setValueAtTime(82, at);
    skin.frequency.exponentialRampToValueAtTime(43, at + 0.22);
    const source = ctx.createBufferSource();
    source.buffer = air;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 240;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.5, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + 0.12);
    source.connect(filter).connect(gain).connect(out);
    source.start(at, 1);
    source.stop(at + 0.2);
  },
};

/** How much of each instrument goes to the hall. */
const wet: Record<Note['voice'], number> = {
  glass: 0.5,
  pad: 0.4,
  bow: 0.55,
  air: 0.6,
  low: 0.12,
  choir: 0.8,
  drum: 0.35,
};

/**
 * Play a whole piece into memory, on the browser's own audio thread. The game never waits for a
 * note, and a quiet moment can still have a full hall round it.
 */
export async function renderPiece({ seconds, notes, peak }: Piece): Promise<AudioBuffer> {
  const ctx = new OfflineAudioContext(2, Math.ceil((seconds + TAIL) * RATE), RATE);
  const room = ctx.createConvolver();
  room.buffer = hall(ctx);
  const back = ctx.createGain();
  back.gain.value = 0.9;
  room.connect(back).connect(ctx.destination);
  const air = breath(ctx, 1427);
  for (const note of notes) {
    const out = ctx.createGain();
    out.gain.value = 0;
    const level = ctx.createGain();
    level.gain.value = note.level;
    const place = ctx.createStereoPanner();
    place.pan.value = note.pan * 0.7;
    const send = ctx.createGain();
    send.gain.value = wet[note.voice];
    out.connect(level).connect(place);
    place.connect(ctx.destination);
    place.connect(send).connect(room);
    instruments[note.voice](ctx, note, out, air);
  }
  const buffer = await ctx.startRendering();
  let most = 0;
  for (const side of [0, 1])
    for (const value of buffer.getChannelData(side)) most = Math.max(most, Math.abs(value));
  if (most > 0)
    for (const side of [0, 1]) {
      const samples = buffer.getChannelData(side);
      for (let i = 0; i < samples.length; i++) samples[i] = ((samples[i] ?? 0) / most) * peak;
    }
  return buffer;
}
