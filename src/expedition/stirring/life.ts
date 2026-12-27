import { z } from 'zod';

const { abs, max, min } = Math;
const clamp = (n: number) => max(0, min(1, n));

/** Seconds of company until there is no telling any more where the machine ends. Seven hours. */
export const WHOLE = 7 * 3600;
/** How much a second counts: at its controls, in the water beside it, and once it is used to being left. */
const [FLOWN, BESIDE, ALONE] = [1, 0.4, 0.05];
/** Seconds that these are worth: a swell that they rode, a hand on it, a metre deeper than ever. */
const [RIDE, HAND, METRE] = [10, 45, 8];
/** A hand counts again after so many seconds. */
const AGAIN = 240;
/** Of what it had become, what comes through a wreck. */
const LEFT = 0.5;
/** Scrapes that a hull shows at once. */
export const SCRAPES = 6;
/** Seconds that a new scrape takes to close by itself on one that is all alive. */
const CLOSES = 900;
/** Hull that such a one gets back each second. A whole one in under an hour. */
const KNITS = 1 / 2700;

const share = z.number().min(0).max(1);
export const lifeSchema = z.object({
  company: z.number().min(0),
  /** Metres that they mostly were at together, and the deepest that it has ever been. */
  deep: z.number().min(0),
  deepest: z.number().min(0),
  /** What makes it unlike any other. */
  own: share,
  scrapes: z
    .array(
      z.object({
        x: z.number(),
        z: z.number(),
        turn: z.number(),
        long: z.number().min(0),
        raw: share,
        scar: share,
      }),
    )
    .max(SCRAPES)
    .default([]),
});
export type LifeSave = z.infer<typeof lifeSchema>;
export type Scrape = LifeSave['scrapes'][number];

/** What is left of one when its hull is gone, and holds on to whoever flew it. */
export const remnantSchema = lifeSchema.omit({ scrapes: true });
export type Remnant = z.infer<typeof remnantSchema>;

/**
 * Between these shares of the whole way, each thing about it comes in. The first ones are so faint
 * that nobody can be sure of them.
 */
const signs = {
  freckles: [0.02, 0.8],
  breathes: [0.05, 0.35],
  feels: [0.08, 0.4],
  wary: [0.12, 0.5],
  turns: [0.17, 0.45],
  heals: [0.15, 0.8],
  droops: [0.15, 0.4],
  basks: [0.22, 0.5],
  veins: [0.2, 0.95],
  shakes: [0.3, 0.5],
  sleeps: [0.3, 0.5],
  voice: [0.3, 0.6],
  comes: [0.35, 0.36],
  answers: [0.42, 0.55],
  calls: [0.48, 0.65],
  dreams: [0.5, 0.7],
  joins: [0.55, 0.85],
} as const satisfies Record<string, readonly [from: number, to: number]>;
export type Sign = keyof typeof signs;

/** What a hull has become by now, and what it has been through. */
export class Life {
  company = 0;
  deep = 0;
  deepest = 0;
  scrapes: Scrape[] = [];
  private held = -Infinity;
  /** The hull that it had, and seconds that somebody is still at work on what they mended. */
  private had = 1;
  private sanded = 0;

  constructor(public own: number) {}

  /** From 0, a machine and nothing else, to 1. */
  get grown(): number {
    return min(1, this.company / WHOLE);
  }
  /** How far one thing about it has come, from 0 to 1. */
  sign(name: Sign): number {
    const [from, to] = signs[name];
    const t = clamp((this.grown - from) / (to - from));
    return t * t * (3 - 2 * t);
  }

  /** Time goes by for it. `depth` is that of its middle, and null for one that hangs in a dock. */
  pass(dt: number, flown: boolean, beside: boolean, depth: number | null): void {
    const wet = depth !== null && depth > 0;
    // It comes out of the sea, so nothing at all begins anywhere else.
    if (!this.company && !(flown && wet)) return;
    this.company += dt * (flown && wet ? FLOWN : beside && wet ? BESIDE : ALONE);
    if (!flown || !wet) return;
    this.deep += (depth - this.deep) * min(1, dt / min(9000, 300 + this.company));
    // The first metres are nothing new to anybody.
    if (depth > this.deepest) {
      this.company += METRE * max(0, depth - max(5, this.deepest));
      this.deepest = depth;
    }
  }
  rode(): void {
    if (this.company) this.company += RIDE;
  }
  /** A hand was laid on it. */
  touched(now: number): void {
    if (!this.company || (now >= this.held && now - this.held < AGAIN)) return;
    this.held = now;
    this.company += HAND;
  }

  /** It has hit something there, in its own frame, and slid along it that way. */
  scrape(x: number, z: number, turn: number, long: number): void {
    // Twice in the same place is one that is deeper.
    const same = this.scrapes.find((one) => abs(one.x - x) + abs(one.z - z) < 0.3);
    if (same) {
      same.raw = 1;
      same.long = min(0.7, max(same.long, long) + 0.06);
      return;
    }
    if (this.scrapes.length >= SCRAPES) {
      const oldest = this.scrapes.reduce((a, b) => (b.raw < a.raw ? b : a));
      this.scrapes.splice(this.scrapes.indexOf(oldest), 1);
    }
    this.scrapes.push({ x, z, turn, long, raw: 1, scar: 0 });
  }
  /**
   * Scrapes close. Somebody who mends the hull fills and sands them, and nothing is left to be seen.
   * What it closes by itself leaves a mark. Returns how much of the hull has come back.
   */
  heal(dt: number, hull: number, broken: boolean): number {
    const heals = broken ? 0 : this.sign('heals');
    if (hull - this.had > 0.01 && hull > 0.995) this.sanded = 4;
    this.had = hull;
    const mended = this.sanded > 0;
    this.sanded = max(0, this.sanded - dt);
    if (heals || mended)
      for (const one of this.scrapes) {
        if (one.raw <= 0) continue;
        const by = heals * (dt / CLOSES);
        one.scar = min(1, one.scar + min(one.raw, by));
        one.raw = max(0, one.raw - by - (mended ? dt / 4 : 0));
      }
    if (this.scrapes.some(({ raw, scar }) => raw <= 0 && scar < 0.05))
      this.scrapes = this.scrapes.filter(({ raw, scar }) => raw > 0 || scar >= 0.05);
    return hull < 1 ? min(1 - hull, heals * KNITS * dt) : 0;
  }

  /** Its hull is gone. Part of it gets away, and all that stays behind is a machine. */
  flee(): Remnant | null {
    const { company, deep, deepest, own } = this;
    this.company = this.deep = this.deepest = 0;
    this.scrapes = [];
    this.own = (own * 7.13 + 0.37) % 1;
    // What nobody could have seen yet is no loss to anybody.
    return company < 0.02 * WHOLE ? null : { company: company * LEFT, deep, deepest, own };
  }
  /** What got away from another one goes into this one, and it is the same one as before. */
  take({ company, deep, deepest, own }: Remnant): void {
    if (company >= this.company) Object.assign(this, { deep, own });
    this.company = max(company, this.company) + 0.25 * min(company, this.company);
    this.deepest = max(deepest, this.deepest);
  }

  capture(): LifeSave {
    const { company, deep, deepest, own, scrapes } = this;
    return { company, deep, deepest, own, scrapes: scrapes.map((one) => ({ ...one })) };
  }
  restore({ scrapes, ...rest }: LifeSave): void {
    Object.assign(this, rest);
    this.scrapes = scrapes.map((one) => ({ ...one }));
    this.held = -Infinity;
    this.had = 1;
    this.sanded = 0;
  }
}

/**
 * Its colour, which it has from the water that it was in the most: a green gold near the light, blue
 * further down, and violet where there is no light at all.
 */
const hues = [
  [0, 0.62, 0.86, 0.36],
  [14, 0.28, 0.88, 0.62],
  [34, 0.16, 0.7, 0.96],
  [75, 0.36, 0.44, 1],
  [170, 0.72, 0.34, 0.94],
] as const;
export function hueOf(deep: number): readonly [r: number, g: number, b: number] {
  const next = hues.findIndex(([at]) => at > deep);
  const to = hues[next < 0 ? hues.length - 1 : next] ?? hues[0];
  const from = hues[next < 0 ? hues.length - 1 : max(0, next - 1)] ?? hues[0];
  const t = to[0] > from[0] ? (deep - from[0]) / (to[0] - from[0]) : 0;
  const mix = (i: 1 | 2 | 3) => from[i] + (to[i] - from[i]) * t;
  return [mix(1), mix(2), mix(3)];
}
