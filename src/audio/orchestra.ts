import type { Library } from './library';
import { hertzOf, LEAD, players, SPARE, type Player } from './recorded/music';

/** Who plays. The strings are a whole section, and each note is taken by whoever has it in reach. */
export type Part = keyof typeof players | 'strings';

/** Who plays a part, where it is more than one. */
const sections: Partial<Readonly<Record<Part, readonly (keyof typeof players)[]>>> = {
  strings: ['cellos', 'violas', 'violins'],
};

interface Recording {
  readonly file: string;
  /** As it was recorded, in hertz. For a drum there is none, and it is how hard it is struck. */
  readonly note: number;
  readonly holds: boolean;
}

const parts = new Map<Part, readonly Recording[]>();
function recordings(part: Part): readonly Recording[] {
  let known = parts.get(part);
  if (!known) {
    known = (sections[part] ?? [part as keyof typeof players]).flatMap((name) => {
      const { notes, takes = 1, holds }: Player = players[name];
      return notes.flatMap((note, i) =>
        Array.from({ length: takes }, (_, take) => ({
          file: `music/${name}-${String(i * takes + take + 1)}`,
          note,
          holds: holds === true,
        })),
      );
    });
    parts.set(part, known);
  }
  return known;
}

/** Every file that the music is played on. */
export const everyNote = (): string[] =>
  (Object.keys(players) as Part[]).flatMap((part) => recordings(part).map(({ file }) => file));

/** The recording that has to be changed the least to be this note, and `take` which of its takes. */
export function nearest(part: Part, hertz: number, take = 0): Recording {
  const note = 69 + 12 * Math.log2(hertz / 440);
  const all = recordings(part);
  const off = (one: Recording) => Math.abs(one.note - note);
  const least = Math.min(...all.map(off));
  const takes = all.filter((one) => off(one) === least);
  const found = takes[take % takes.length];
  if (!found) throw new Error(`Nobody plays ${part}`);
  return found;
}

/** One stroke of a drum: 0 is the softest that there is. */
export function stroke(part: 'drum' | 'sticks' | 'palms', hard: number): Recording {
  const all = recordings(part);
  const found = all[Math.min(all.length - 1, Math.max(0, hard))];
  if (!found) throw new Error(`Nobody plays ${part}`);
  return found;
}

/** A recording that is here, and how fast it has to be played. */
export interface Tone {
  readonly buffer: AudioBuffer;
  readonly rate: number;
  readonly holds: boolean;
}

/** The recordings that one piece of music needs, for as long as it needs them. */
export class Stand {
  private readonly held = new Map<string, AudioBuffer | null>();
  private readonly coming: Promise<unknown>[] = [];
  private left = false;

  constructor(private readonly orchestra: Orchestra) {}

  /** Send for some more of them. */
  want(files: Iterable<string>): void {
    for (const file of files) {
      if (this.left || this.held.has(file)) continue;
      this.held.set(file, null);
      this.coming.push(
        this.orchestra.lend(file).then((buffer) => {
          if (!this.left) this.held.set(file, buffer);
        }),
      );
    }
  }

  /** Once all that was sent for is here, or can't be had. */
  async ready(): Promise<this> {
    await Promise.all(this.coming);
    return this;
  }

  private tone({ file, holds }: Recording, rate: number): Tone | null {
    const buffer = this.held.get(file);
    return buffer ? { buffer, rate, holds } : null;
  }

  /** Null until it is here, and for good if it can't be had. */
  note(part: Part, hertz: number, take = 0): Tone | null {
    const recording = nearest(part, hertz, take);
    return this.tone(recording, hertz / hertzOf(recording.note));
  }

  beat(part: 'drum' | 'sticks' | 'palms', hard: number): Tone | null {
    return this.tone(stroke(part, hard), 1);
  }

  /** Give them back. Whatever plays them already plays on. */
  leave(): void {
    if (this.left) return;
    this.left = true;
    for (const file of this.held.keys()) this.orchestra.giveBack(file);
    this.held.clear();
  }
}

/**
 * Lends out the recordings of real instruments. They take much room once they are unpacked, so each is
 * there only for as long as somebody plays from it.
 */
export class Orchestra {
  private readonly lent = new Map<string, number>();

  constructor(private readonly library: Pick<Library, 'load' | 'release'>) {}

  stand(files: Iterable<string> = []): Stand {
    const stand = new Stand(this);
    stand.want(files);
    return stand;
  }

  lend(file: string): Promise<AudioBuffer | null> {
    this.lent.set(file, (this.lent.get(file) ?? 0) + 1);
    return this.library.load(file).then((buffer) => {
      // Everybody who wanted it has gone home in the meantime.
      if (!this.lent.has(file)) this.library.release(file);
      return buffer;
    });
  }

  giveBack(file: string): void {
    const left = (this.lent.get(file) ?? 0) - 1;
    if (left > 0) this.lent.set(file, left);
    else {
      this.lent.delete(file);
      this.library.release(file);
    }
  }
}

const orchestras = new WeakMap<Library, Orchestra>();
/** The one that plays from this library, whoever asks. Two would put away each other's recordings. */
export function orchestraOf(library: Library): Orchestra {
  let orchestra = orchestras.get(library);
  if (!orchestra) orchestras.set(library, (orchestra = new Orchestra(library)));
  return orchestra;
}

/** Seconds of a held note that nobody hears twice at once, where two players begin apart. */
const APART = 2.3;

/**
 * Has a tone played from `at` to `until`. A note that is held goes round for as long as it takes. With
 * `inside`, from 0 to 1, it is joined in the middle, where there is no beginning to be heard.
 */
export function sound(
  ctx: BaseAudioContext,
  { buffer, rate, holds }: Tone,
  at: number,
  until?: number,
  inside?: number,
): AudioBufferSourceNode {
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.playbackRate.value = rate;
  if (holds) {
    source.loop = true;
    source.loopStart = LEAD;
    source.loopEnd = buffer.duration - SPARE;
  }
  if (holds) source.start(at, inside === undefined ? 0 : LEAD + inside * APART);
  // Chrome ends a fine recording that is slowed down after its own length, before it is over. It is
  // over when there is no more of it, however long it is asked for.
  else source.start(at, 0, (2 * buffer.duration) / rate);
  if (until !== undefined) source.stop(until);
  return source;
}
