import { noise } from './field-sounds';

/** Reasons for music. Anything that is not one of these is left to the wind and the water. */
export type Mood =
  'discovery' | 'insight' | 'wonder' | 'isolation' | 'relief' | 'major' | 'majesty' | 'rest';

/** What a great moment is about: a way opening, something that floats, or somewhere to live. */
export type Theme = 'way' | 'vessel' | 'hearth';

export type Instrument = 'glass' | 'strings' | 'fiddle' | 'flute' | 'low' | 'drum' | 'organ';

export interface Note {
  readonly voice: Instrument;
  /** Seconds from the start of the piece. */
  readonly at: number;
  readonly seconds: number;
  readonly hertz: number;
  /** 0 to 1. */
  readonly level: number;
  /** -1 is left. */
  readonly pan: number;
}

export interface Piece {
  readonly seconds: number;
  readonly notes: readonly Note[];
  /** Set by measuring, so that small moments stay small: rest, for one, comes out 1 dB below relief. */
  readonly level: number;
  readonly caption: string;
  /** Which of the phrases it is made of, for somebody who may hum it afterwards. */
  readonly tune?: number;
}

/** G A B D E, the five notes that the recorded piano uses. Any of them can be heard together. */
const steps = [0, 2, 4, 7, 9] as const;
const G2 = 98;

/** A note of the scale. Degrees run on past the octave in either direction. */
export function pitch(degree: number, octave = 0): number {
  const wrapped = ((degree % 5) + 5) % 5;
  const semitones = (steps[wrapped] ?? 0) + 12 * (Math.floor(degree / 5) + octave);
  return G2 * 2 ** (semitones / 12);
}

/** Each region leans on a different one of the five, which is enough to tell them apart. */
const roots: Readonly<Record<string, number>> = {
  arrival_basin: 0,
  submerged_ruins: 4,
  silent_city: 3,
  drowned_expanse: 1,
  the_fracture: 2,
  the_hollow: 0,
  // The low note that is called there.
  the_sounding: 4,
};
export function rootOf(region: string | null): number {
  if (!region) return 0;
  const known = roots[region];
  if (known !== undefined) return known;
  let sum = 0;
  for (const letter of region) sum = (sum * 31 + letter.charCodeAt(0)) % 9973;
  return sum % 5;
}

/** Shapes a melody can take, in degrees above the root. One of them is the game's own. */
const phrases: readonly (readonly number[])[] = [
  [0, 3, 2, 5, 4],
  [0, 2, 3, 5, 7],
  [2, 3, 0, 4, 5],
  [3, 2, 5, 4, 7],
];
const calls: readonly (readonly [number, number, number])[] = [
  [0, 2, 5],
  [2, 3, 7],
  [0, 3, 5],
  [3, 4, 7],
];

/** Hands out notes. Keeps the pieces below readable as music rather than as objects. */
class Page {
  readonly notes: Note[] = [];
  private readonly random: () => number;

  constructor(
    seed: number,
    private readonly root: number,
  ) {
    this.random = noise(seed * 7919 + 17);
    // The first few numbers of a small seed are much alike.
    for (let i = 0; i < 5; i++) this.random();
  }

  /** 0 to 1. */
  chance(): number {
    return Math.abs(this.random());
  }
  pick<T>(list: readonly T[], fallback: T): T {
    return list[Math.floor(this.chance() * list.length)] ?? fallback;
  }
  /** A little off the beat, as a hand would be. */
  add(
    voice: Instrument,
    at: number,
    degree: number,
    octave: number,
    seconds: number,
    level: number,
    pan = 0.6 * this.random(),
  ): void {
    this.notes.push({
      voice,
      at: Math.max(0, at + 0.03 * this.random()),
      seconds,
      hertz: pitch(this.root + degree, octave),
      level: level * (0.9 + 0.1 * this.random()),
      pan: Math.max(-1, Math.min(1, pan)),
    });
  }
  chord(at: number, degrees: readonly number[], octave: number, seconds: number, level: number) {
    for (const [i, degree] of degrees.entries())
      this.add(
        'strings',
        at + i * 0.12,
        degree,
        octave,
        seconds,
        level / Math.sqrt(degrees.length),
        degrees.length > 1 ? -0.7 + (1.4 * i) / (degrees.length - 1) : 0,
      );
  }
}

const home: readonly number[] = phrases[0] ?? [0];

function discovery(page: Page): Omit<Piece, 'notes'> {
  const call = page.pick(calls, [0, 2, 5]);
  page.chord(0, [0, 3], 0, 6.5, 0.4);
  for (const [i, degree] of call.entries())
    page.add('glass', 0.2 + i * 0.46, degree, 2, 3.4, 0.62 - i * 0.05);
  // The same three, a long way off.
  for (const [i, degree] of call.entries())
    page.add('glass', 2.6 + i * 0.5, degree, 3, 2.6, 0.17 - i * 0.03);
  return { seconds: 8, level: 0.25, caption: 'Music · three glass notes.' };
}

function insight(page: Page): Omit<Piece, 'notes'> {
  const line = page.pick(phrases, home);
  page.add('low', 0, 0, -1, 13, 0.5, 0);
  page.chord(0, [0, 2, 3], 0, 7.5, 0.5);
  page.chord(6, [0, 3, 5], 0, 8, 0.55);
  for (const [i, degree] of line.entries())
    page.add('glass', 0.8 + i * 0.95, degree, 2, 4, 0.5 + 0.05 * i);
  page.add('fiddle', 6.2, line[4] ?? 5, 1, 7, 0.34, 0.2);
  return { seconds: 14.5, level: 0.26, caption: 'Music · glass notes settle into a chord.' };
}

function wonder(page: Page): Omit<Piece, 'notes'> {
  const line = page.pick(phrases, home);
  const walk = page.pick(
    [
      [0, -2, 1, 0],
      [0, 1, -1, 0],
      [0, -1, -2, 0],
    ],
    [0, -2, 1, 0],
  );
  const span = 8.6;
  for (const [i, move] of walk.entries()) {
    const at = i * span;
    // Each chord stands a little wider than the last.
    page.add('low', at, move, -1, span + 2.5, 0.4 + 0.05 * i, 0);
    page.chord(at, [move, move + 2, move + 3, move + 5 + i], 0, span + 3.5, 0.4 + 0.09 * i);
    if (i) page.add('flute', at + 1.5, move + 3, 2, span, 0.2 + 0.06 * i);
  }
  for (let at = 5; at < 4 * span - 3; at += 1.7 + 2.6 * page.chance())
    page.add('glass', at, page.pick([0, 2, 3, 5, 7], 0), 2, 4.5, 0.18 + 0.16 * page.chance());
  for (const [i, degree] of line.entries())
    page.add('fiddle', 2 * span + i * 2.4, degree, 1, i === line.length - 1 ? 6 : 3.1, 0.4, -0.15);
  return { seconds: 4 * span + 4, level: 0.35, caption: 'Music · slow chords open out.' };
}

function isolation(page: Page): Omit<Piece, 'notes'> {
  const line = page.pick(phrases, home);
  page.add('low', 0, 0, -1, 21, 0.34, 0);
  page.add('low', 19, -1, -1, 22, 0.3, 0);
  let at = 3;
  for (const [i, degree] of line.entries()) {
    // Nothing answers it.
    const seconds = 4.2 + 2.2 * page.chance();
    page.add('fiddle', at, degree, 1, seconds, 0.42 - 0.03 * i, 0.35 - 0.16 * i);
    at += seconds + (i % 2 ? 3.4 : 0.9);
  }
  page.add('flute', 11, 3, 2, 9, 0.2, -0.6);
  page.add('flute', 26, 2, 2, 10, 0.17, 0.6);
  page.add('glass', 35, 0, 3, 5, 0.16, -0.4);
  return { seconds: 41, level: 0.45, caption: 'Music · one thin line, far away.' };
}

function relief(page: Page): Omit<Piece, 'notes'> {
  // It hangs for a breath before it comes down.
  page.chord(0, [0, 3, 4], 0, 6, 0.5);
  page.add('low', 4.4, 0, -1, 10, 0.5, 0);
  page.chord(4.4, [0, 2, 3, 5], 0, 10, 0.62);
  page.add('flute', 5, 2, 2, 8, 0.2);
  for (const [i, degree] of [7, 5, 3, 2, 0].entries())
    page.add('glass', 4.7 + i * 0.72, degree, 2, 3.8, 0.42 - 0.045 * i);
  return { seconds: 15, level: 0.34, caption: 'Music · the strain lets go.' };
}

function major(page: Page, theme: Theme): Omit<Piece, 'notes'> {
  const line = theme === 'way' ? home : (phrases[theme === 'vessel' ? 1 : 2] ?? home);
  const walk = theme === 'hearth' ? [0, 2, -1, 0] : [0, 1, -2, 0];
  const span = theme === 'hearth' ? 7.4 : 6.8;
  for (const [i, move] of walk.entries()) {
    const at = i * span;
    const swell = 0.42 + 0.17 * i;
    page.add('low', at, move, -1, span + 2, swell, 0);
    page.chord(at, [move, move + 2, move + 3, move + 5, move + 7], 0, span + 3, swell * 1.15);
    if (i > 1) page.add('flute', at, move + 5, 2, span + 1, 0.3);
  }
  // A home is not something to march towards.
  if (theme !== 'hearth')
    for (let at = span * 0.5; at < 3 * span; at += span / 4)
      page.add('drum', at, 0, -1, 1.2, 0.24 + (0.5 * at) / (3 * span), 0);
  const beat = theme === 'hearth' ? 1.5 : 1.3;
  for (const [turn, start] of [span, 2 * span].entries())
    for (const [i, degree] of line.entries()) {
      const at = start + i * beat;
      page.add('fiddle', at, degree, turn ? 2 : 1, beat * 1.5, 0.36 + 0.1 * turn, -0.2);
      page.add('glass', at, degree, turn ? 3 : 2, 3.6, 0.3 + 0.08 * turn, 0.3);
    }
  page.add('drum', 3 * span, 0, -1, 2.2, theme === 'hearth' ? 0.34 : 0.85, 0);
  page.add('fiddle', 3 * span, 5, 1, 7, 0.45, 0);
  for (const [i, degree] of [0, 3, 5, 7, 10].entries())
    page.add('glass', 3 * span + 0.2 + i * 0.3, degree, 2, 5, 0.34);
  return {
    seconds: 4 * span + 4.5,
    level: 0.31,
    caption:
      theme === 'hearth'
        ? 'Music · warm chords gather.'
        : 'Music · a full swell climbs and breaks.',
  };
}

/** Somewhere, or something, far larger than they are. It takes its time and leaves nothing out. */
function majesty(page: Page): Omit<Piece, 'notes'> {
  const line = page.pick(phrases, home);
  const walk = page.pick(
    [
      [0, -2, 1, 3, 0],
      [0, 1, -1, 2, 0],
    ],
    [0, -2, 1, 3, 0],
  );
  const span = 9.6;
  for (const [i, move] of walk.entries()) {
    const at = i * span;
    const swell = 0.5 + 0.12 * i;
    page.add('low', at, move, -1, span + 3, 0.62 * swell, 0);
    // An open fifth to begin with. The rest of the chord arrives with the rest of the hall.
    page.chord(at, i ? [move, move + 3, move + 5, move + 7] : [move, move + 3], 0, span + 4, swell);
    if (i) page.chord(at + 0.4, [move + 3, move + 5, move + 7], 1, span + 3, 0.8 * swell);
    if (i) {
      page.add('organ', at + 0.6, move + 3, 1, span + 1.5, 0.6 * swell + 0.1, -0.45);
      page.add('organ', at + 0.6, move + 5, 1, span + 1.5, 0.6 * swell + 0.1, 0.45);
      page.add('drum', at, 0, -1, 3, 0.18 + 0.1 * i, 0);
    }
  }
  // Two strokes to lift the last chord off the ground.
  page.add('drum', 4 * span - 1.6, 0, -1, 1.4, 0.32, -0.2);
  page.add('drum', 4 * span - 0.8, 0, -1, 1.4, 0.44, 0.2);
  const beat = (2 * span) / (line.length + 1);
  for (const [turn, start] of [span, 3 * span].entries())
    for (const [i, degree] of line.entries()) {
      const at = start + i * beat;
      const long = i === line.length - 1 ? 2.2 * beat : 1.25 * beat;
      page.add('fiddle', at, degree, 1, long, 0.34 + 0.14 * turn, -0.25);
      if (turn) page.add('fiddle', at, degree, 0, long, 0.36, 0.25);
      if (turn) page.add('glass', at, degree, 2, 4.5, 0.2, 0.35);
    }
  return { seconds: 5 * span + 4.5, level: 0.23, caption: 'Music · wide chords rise over a drum.' };
}

/** At home with nothing to do. Hardly louder than the room. */
function rest(page: Page): Omit<Piece, 'notes'> {
  const line = page.pick(phrases, home);
  const span = 7.6;
  for (const [i, move] of [0, 2, -1, 0].entries()) {
    page.add('low', i * span, move, -1, span + 2, 0.36, 0);
    page.chord(i * span, [move, move + 2, move + 3], 0, span + 3.5, 0.5);
  }
  for (const [i, degree] of line.entries()) {
    page.add('glass', 2.2 + i * 2.5, degree, 1, 4.5, 0.42 - 0.03 * i, 0.25 - 0.1 * i);
    // Then once more, with more time between them.
    if (i !== 3)
      page.add('glass', 2.1 * span + i * 2.9, degree, 1, 4.8, 0.34 - 0.03 * i, 0.1 * i - 0.2);
  }
  return {
    ...{ seconds: 4 * span + 4, level: 0.37, caption: 'Music · a few warm notes.' },
    tune: phrases.indexOf(line),
  };
}

const pieces: Readonly<Record<Exclude<Mood, 'major'>, (page: Page) => Omit<Piece, 'notes'>>> = {
  ...{ discovery, insight, wonder, isolation, relief, majesty, rest },
};

/** Write one piece. The same seed always gives the same notes. */
export function compose(mood: Mood, seed: number, region: string | null, theme: Theme): Piece {
  const page = new Page(seed, rootOf(region));
  const shape = mood === 'major' ? major(page, theme) : pieces[mood](page);
  return { ...shape, notes: page.notes };
}
