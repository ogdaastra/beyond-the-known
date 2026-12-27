import { noise } from './field-sounds';
import type { Note, Piece } from './music-moods';
import { nearest, sound, stroke, type Orchestra, type Part, type Tone } from './orchestra';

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

/** Up, along and down again, all scheduled at once. */
function shape(gain: AudioParam, at: number, seconds: number, attack: number, release: number) {
  const rise = Math.min(attack, seconds * 0.45);
  const fall = Math.min(release, seconds * 0.5);
  gain.setValueAtTime(0, at);
  gain.linearRampToValueAtTime(1, at + rise);
  gain.setValueAtTime(1, at + seconds - fall);
  gain.linearRampToValueAtTime(0, at + seconds);
}

type Voice = Note['voice'];

/** How a part comes in and goes out, how much of it goes to the hall, and how loud it is beside the others. */
interface Seat {
  readonly part: Part;
  readonly rise: number;
  readonly fall: number;
  readonly wet: number;
  readonly level: number;
}
const seats: Readonly<Record<Exclude<Voice, 'glass' | 'drum'>, Seat>> = {
  /** Many quiet strings at once, opening as they swell. */
  strings: { part: 'strings', rise: 2.6, fall: 3.6, wet: 0.4, level: 1.25 },
  /** One player, alone. */
  fiddle: { part: 'fiddle', rise: 0.16, fall: 0.9, wet: 0.55, level: 1.6 },
  /** Breath across the mouth of something hollow. */
  flute: { part: 'flute', rise: 2, fall: 3, wet: 0.6, level: 0.56 },
  /** Soft pipes, with the doors of their box opening and closing in front of them. */
  organ: { part: 'organ', rise: 2.8, fall: 3.8, wet: 0.8, level: 0.95 },
  /** The floor of the piece. */
  low: { part: 'basses', rise: 1.6, fall: 3, wet: 0.12, level: 1.6 },
};
const GLASS = { wet: 0.5, level: 1.7 } as const;
const DRUM = { wet: 0.35, level: 1.9 } as const;

/** Two players of the same note are never quite together, nor on quite the same note. */
const desk = [
  [-0.32, -4, 0],
  [0.32, 4, 1],
] as const;

const { min } = Math;
/** The lowest note of a fiddle. A tune that goes lower is taken over by the cellos. */
const OPEN_G = 185;
const partOf = ({ voice, hertz }: Note): Part =>
  voice === 'glass' || voice === 'drum'
    ? voice
    : voice === 'fiddle' && hertz < OPEN_G
      ? 'cellos'
      : seats[voice].part;
const hardness = (level: number) => (level < 0.35 ? 0 : level < 0.7 ? 1 : 2);

/** Every recording that a piece is played on. */
export const needs = ({ notes }: Pick<Piece, 'notes'>): string[] => [
  ...new Set(
    notes.map((note) =>
      note.voice === 'drum'
        ? stroke('drum', hardness(note.level)).file
        : nearest(partOf(note), note.hertz).file,
    ),
  ),
];

function strike(ctx: BaseAudioContext, note: Note, tone: Tone, out: GainNode): void {
  const { at, seconds, voice } = note;
  out.gain.value = 1;
  if (voice === 'glass') {
    // Somebody lays a finger on it, long after it was struck.
    out.gain.setValueAtTime(1, at + seconds * 0.6);
    out.gain.linearRampToValueAtTime(0, at + seconds);
  }
  sound(ctx, tone, at, at + (voice === 'glass' ? seconds : 4)).connect(out);
}

function hold(ctx: BaseAudioContext, note: Note, tone: Tone, out: GainNode, seat: Seat): void {
  const { at, seconds, hertz } = note;
  const end = at + seconds + 0.05;
  shape(out.gain, at, seconds, seat.rise, seat.fall);
  let to: AudioNode = out;
  if (note.voice === 'strings' || note.voice === 'fiddle') {
    // Close to the string they play softly and dark, and brighter as they lean into it.
    const lean = ctx.createBiquadFilter();
    lean.type = 'lowpass';
    lean.Q.value = 0.4;
    lean.frequency.setValueAtTime(min(2400, 300 + hertz * 1.8), at);
    lean.frequency.linearRampToValueAtTime(min(5000, 900 + hertz * 4), at + seconds * 0.45);
    lean.frequency.linearRampToValueAtTime(min(2800, 300 + hertz * 2.2), at + seconds);
    lean.connect(out);
    to = lean;
  }
  if (note.voice !== 'strings' && note.voice !== 'low') {
    // Every note of a tune is a stroke of the bow of its own.
    sound(ctx, tone, at, end).connect(to);
    return;
  }
  for (const [side, cents, inside] of desk) {
    const player = sound(ctx, tone, at, end, inside);
    player.detune.value = note.voice === 'low' ? cents / 2 : cents;
    const chair = ctx.createStereoPanner();
    chair.pan.value = note.voice === 'low' ? 0 : side;
    const share = ctx.createGain();
    share.gain.value = 0.7;
    player.connect(share).connect(chair).connect(to);
  }
}

/**
 * Have a whole piece played into memory, on the browser's own audio thread. The game never waits for a
 * note, and a quiet moment can still have a full hall round it.
 */
export async function renderPiece(piece: Piece, orchestra: Orchestra): Promise<AudioBuffer> {
  const { seconds, notes, level: loud } = piece;
  const stand = await orchestra.stand(needs(piece)).ready();
  const ctx = new OfflineAudioContext(2, Math.ceil((seconds + TAIL) * RATE), RATE);
  const all = ctx.createGain();
  all.gain.value = loud;
  all.connect(ctx.destination);
  const room = ctx.createConvolver();
  room.buffer = hall(ctx);
  const back = ctx.createGain();
  back.gain.value = 0.9;
  room.connect(back).connect(all);
  for (const note of notes) {
    const tone =
      note.voice === 'drum'
        ? stand.beat('drum', hardness(note.level))
        : stand.note(partOf(note), note.hertz);
    if (!tone) continue;
    const seat = note.voice === 'glass' ? GLASS : note.voice === 'drum' ? DRUM : seats[note.voice];
    const out = ctx.createGain();
    out.gain.value = 0;
    const level = ctx.createGain();
    level.gain.value = note.level * seat.level;
    const place = ctx.createStereoPanner();
    place.pan.value = note.pan * 0.7;
    const send = ctx.createGain();
    send.gain.value = seat.wet;
    out.connect(level).connect(place);
    place.connect(all);
    place.connect(send).connect(room);
    if ('part' in seat) hold(ctx, note, tone, out, seat);
    else strike(ctx, note, tone, out);
  }
  stand.leave();
  return ctx.startRendering();
}
