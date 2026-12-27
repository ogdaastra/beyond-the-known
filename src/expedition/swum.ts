import { z } from 'zod';
import type { SaveSectionProvider, Vec3 } from '../contracts';

/** Metres between two points that are kept of a way, at first and at most. */
const [STEP, WIDEST] = [3, 6];
/** Points of it that are kept. A longer way keeps fewer of them for each metre, and then only its end. */
const MOST = 900;
/** Metres from one moment to the next that nobody swims. They were put there. */
const JUMP = 12;
/** Seconds out of the water after which it was a dive, and the metres that make it one. */
const [ASHORE, SHORTEST] = [20, 60];
/** Seconds after which what feeds on it begins to gather along the way, and has gathered. */
const GATHERS = [60, 300] as const;
/** Metres between two points of the way as it is drawn. */
const FINE = 1;
/** Seconds for each metre of somebody who makes way, and of somebody who stays about. */
const [GOES, STAYS] = [0.7, 5];

/** Small enough for a byte: a tenth of a metre, and half a second. */
const [TENTH, HALF] = [0.1, 0.5];
const EACH = 4;

const saveSchema = z.object({
  /** Seconds of sky at the end of the last dive. */
  ended: z.number().min(0).default(0),
  last: z.array(z.object({ at: z.tuple([z.number(), z.number(), z.number()]), way: z.string() })),
  now: z.array(z.object({ at: z.tuple([z.number(), z.number(), z.number()]), way: z.string() })),
});
export type SwumSave = z.infer<typeof saveSchema>;

/** One way without a gap: x, y, z and the seconds of the dive, one point after the other. */
export type Strand = number[];

const clamp = (value: number, from: number, to: number) => Math.max(from, Math.min(to, value));
const ease = (value: number, from: number, to: number) => {
  const t = clamp((value - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
};

/**
 * The way that somebody swam on their last dive, and the one that they are swimming now. Whoever
 * passes stirs up the water and leaves a little of themselves in it, and small living things gather
 * there until the next night.
 */
export class Swum {
  last: readonly Strand[] = [];
  /** Counts up whenever the last way becomes another. */
  turn = 0;
  private now: Strand[] = [];
  private ended = 0;
  private seconds = 0;
  private dry = 0;
  private metres = 0;
  private step = STEP;

  /** Call every frame. `at` is null while they are not in the water themselves. */
  follow(dt: number, at: Vec3 | null, hour: number): void {
    if (!at) {
      this.dry += dt;
      if (this.now.length && this.dry > ASHORE) this.finish(hour);
      return;
    }
    this.dry = 0;
    this.seconds += dt;
    const strand = this.now.at(-1);
    const end = strand && strand.length - EACH;
    const far =
      strand && end !== undefined
        ? Math.hypot(
            at[0] - (strand[end] ?? 0),
            at[1] - (strand[end + 1] ?? 0),
            at[2] - (strand[end + 2] ?? 0),
          )
        : Infinity;
    if (strand && far < this.step) return;
    if (strand && far < JUMP) {
      strand.push(...at, this.seconds);
      this.metres += far;
      if (this.now.reduce((sum, { length }) => sum + length, 0) > MOST * EACH) this.thin();
    } else this.now.push([...at, this.seconds]);
  }

  /** How far it has gathered by now, from 0 to 1. */
  grown(hour: number): number {
    return this.last.length ? ease(hour - this.ended, ...GATHERS) : 0;
  }

  private finish(hour: number): void {
    // Out to the end of the ladder and back is no dive.
    if (this.metres >= SHORTEST) {
      this.last = this.now.filter(({ length }) => length > EACH);
      this.ended = hour;
      this.turn++;
    }
    this.begin();
  }
  private begin(): void {
    this.now = [];
    this.seconds = this.metres = 0;
    this.step = STEP;
  }

  private thin(): void {
    if (this.step >= WIDEST) {
      // As much as there is room for. What is the longest ago goes first.
      const first = this.now[0];
      first?.splice(0, EACH * 100);
      if (first && first.length <= EACH) this.now.shift();
      return;
    }
    this.step = WIDEST;
    this.now = this.now.map((strand) =>
      strand.filter((_, i) => {
        const n = Math.floor(i / EACH);
        return n % 2 === 0 || n === strand.length / EACH - 1;
      }),
    );
  }

  saveProvider(): SaveSectionProvider<SwumSave> {
    return {
      key: 'swum',
      version: 1,
      migrations: [],
      parse: (data) => saveSchema.parse(data),
      capture: () => ({
        ended: Math.round(this.ended),
        last: this.last.map(pack),
        now: this.now.map(pack),
      }),
      restore: ({ ended, last, now }) => {
        this.begin();
        this.dry = 0;
        this.last = last.map((strand) => unpack(strand)).filter(({ length }) => length > EACH);
        this.ended = ended;
        for (const packed of now) {
          const strand = unpack(packed, this.seconds);
          this.now.push(strand);
          this.seconds = strand.at(-1) ?? this.seconds;
          for (let i = EACH; i < strand.length; i += EACH)
            this.metres += Math.hypot(
              ...[0, 1, 2].map((axis) => (strand[i + axis] ?? 0) - (strand[i - EACH + axis] ?? 0)),
            );
        }
        if (this.now.reduce((sum, { length }) => sum + length, 0) > (MOST * EACH) / 2)
          this.step = WIDEST;
        this.turn++;
      },
      reset: () => {
        this.begin();
        this.last = [];
        this.ended = this.dry = 0;
        this.turn++;
      },
    };
  }
}

type Packed = SwumSave['last'][number];

/** Four bytes for each point: how far it is from the one before, and how long it took. */
function pack(strand: Strand): Packed {
  const tenths = (value = 0) => Math.round(value / TENTH);
  const before = [tenths(strand[0]), tenths(strand[1]), tenths(strand[2])];
  const at = before.map((value) => +(value * TENTH).toFixed(1)) as [number, number, number];
  let time = strand[3] ?? 0;
  let text = '';
  for (let i = EACH; i < strand.length; i += EACH) {
    for (const axis of [0, 1, 2]) {
      // From where the last one came to lie, so that nothing adds up.
      const next = clamp(tenths(strand[i + axis]) - (before[axis] ?? 0), -127, 127);
      before[axis] = (before[axis] ?? 0) + next;
      text += String.fromCharCode(next + 128);
    }
    const now = strand[i + 3] ?? time;
    text += String.fromCharCode(clamp(Math.round((now - time) / HALF), 0, 255));
    time = now;
  }
  return { at, way: btoa(text) };
}
function unpack({ at, way }: Packed, from = 0): Strand {
  const strand: Strand = [...at, from];
  let text = '';
  try {
    text = atob(way);
  } catch {
    // Written over by hand. Nobody will miss it.
  }
  for (let i = 0; i + EACH <= text.length; i += EACH) {
    const end = strand.length - EACH;
    for (const axis of [0, 1, 2])
      strand.push((strand[end + axis] ?? 0) + (text.charCodeAt(i + axis) - 128) * TENTH);
    strand.push((strand[end + 3] ?? 0) + text.charCodeAt(i + 3) * HALF);
  }
  return strand;
}

/** Numbers for each piece of a way: both of its ends with their seconds, and how long they stayed. */
export const PIECE = 9;

/** The way as it was swum, and not from corner to corner: a soft line in pieces of about a metre. */
export function laid(strands: readonly Strand[]): Float32Array {
  const pieces: number[] = [];
  for (const strand of strands) {
    const count = strand.length / EACH;
    const point = (n: number, axis: number) => strand[clamp(n, 0, count - 1) * EACH + axis] ?? 0;
    let before = strand.slice(0, EACH);
    for (let n = 0; n + 1 < count; n++) {
      const long = Math.hypot(...[0, 1, 2].map((axis) => point(n + 1, axis) - point(n, axis)));
      const took = point(n + 1, 3) - point(n, 3);
      const stayed = ease(took / Math.max(0.1, long), GOES, STAYS);
      const parts = Math.max(1, Math.round(long / FINE));
      for (let part = 1; part <= parts; part++) {
        const t = part / parts;
        const next = [0, 1, 2].map((axis) => {
          const [a, b, c, d] = [-1, 0, 1, 2].map((k) => point(n + k, axis));
          return curve(a ?? 0, b ?? 0, c ?? 0, d ?? 0, t);
        });
        next.push(point(n, 3) + took * t);
        pieces.push(...before, ...next, stayed);
        before = next;
      }
    }
  }
  return new Float32Array(pieces);
}
const curve = (a: number, b: number, c: number, d: number, t: number) =>
  b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
