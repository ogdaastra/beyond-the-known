import { z } from 'zod';
import type { SaveSectionProvider } from '../contracts';
import { ease } from './sea';

/** Strokes after which one of them knows somebody again, and after which it knows them well. */
export const KNOWS = 3;
export const DEAR = 12;
/** Strokes of one meeting that it remembers. The rest is only nice. */
const A_MEETING = 3;
/** Strokes after which it may bring something. With `A_MEETING` that is never on the first day. */
const TRUSTS = 6;
/** Seconds of the planet between two presents, whoever they are from. A day and a half. */
const SELDOM = 2520;
/** How often it thinks of one then, each time that it has been stroked. */
const THINKS = 0.5;

const count = z.number().int().min(0);
const saveSchema = z.object({
  /** For each that has ever been stroked: how often, and how many presents were taken from it. */
  known: z.record(z.string(), z.object({ strokes: count, brought: count })).default({}),
  given: z.array(z.string()).default([]),
  last: z.number().nullable().default(null),
});
type BondSave = z.infer<typeof saveSchema>;

/** What one animal remembers of the explorer. */
export class Bond {
  strokes = 0;
  /** Presents that they took from it. */
  brought = 0;
  private meeting = 0;

  /** 0 is a stranger, and 1 is somebody to swim across a bay for. */
  get fond(): number {
    if (this.strokes < KNOWS) return 0;
    return 0.35 + 0.65 * ease(this.strokes, KNOWS - 1, DEAR);
  }

  meets(): void {
    this.meeting = 0;
  }

  stroked(): void {
    if (this.meeting++ < A_MEETING) this.strokes++;
  }

  forget(): void {
    this.strokes = this.brought = this.meeting = 0;
  }
}

/** Who remembers the explorer, and what they have been given. A save keeps it. */
export class Bonds {
  /** One for each animal, by the number of its home. */
  private readonly each = new Map<number, Bond>();
  readonly given: string[] = [];
  /** The planet's hour when the last present came. */
  last: number | null = null;

  of(index: number): Bond {
    let one = this.each.get(index);
    if (!one) this.each.set(index, (one = new Bond()));
    return one;
  }

  /** Whether this one would go and get something now. `luck` is from 0 to 1. */
  due({ strokes }: Bond, hour: number, luck: number): boolean {
    const long = this.last === null || hour < this.last || hour - this.last > SELDOM;
    return strokes >= TRUSTS && long && luck < THINKS;
  }

  /**
   * What it brings out of `all`, the last of which is its own and comes only from one that knows them
   * well. They get everything once before anything comes twice.
   */
  choose(all: readonly string[], index: number): string | null {
    const own = all.at(-1);
    const { strokes, brought } = this.of(index);
    const found = all.slice(0, -1);
    const fresh = (item: string) => !this.given.includes(item);
    if (own && fresh(own) && strokes >= DEAR && brought >= 1) return own;
    // No two of them begin with the same thing.
    const turned = found.map((_, i) => found[(i + index * 2) % found.length] ?? '');
    return turned.find(fresh) ?? turned[brought % turned.length] ?? null;
  }

  /** They took it. */
  took(item: string, index: number): void {
    this.of(index).brought++;
    if (!this.given.includes(item)) this.given.push(item);
  }

  saveProvider(): SaveSectionProvider<BondSave> {
    const clear = () => {
      for (const one of this.each.values()) one.forget();
      this.given.length = 0;
      this.last = null;
    };
    return {
      key: 'bonds',
      version: 1,
      migrations: [],
      parse: (data) => saveSchema.parse(data),
      capture: () => ({
        known: Object.fromEntries(
          [...this.each]
            .filter(([, { strokes }]) => strokes)
            .map(([i, { strokes, brought }]) => [String(i), { strokes, brought }]),
        ),
        given: [...this.given],
        last: this.last,
      }),
      restore: ({ known, given, last }) => {
        clear();
        for (const [i, { strokes, brought }] of Object.entries(known))
          Object.assign(this.of(Number(i)), { strokes, brought });
        this.given.push(...given);
        this.last = last;
      },
      reset: clear,
    };
  }
}
