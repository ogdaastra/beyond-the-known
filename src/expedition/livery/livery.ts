import { z } from 'zod';
import type { Vec3 } from '../../contracts';

/** Letters that there is room for on the side of the hull. */
export const TITLE = 16;
/** Seconds of the game that a coat takes to dry. */
export const DRIES = 240;
/** Hands that can be seen in the paint at once. */
export const PRINTS = 3;

/** The tins in the hold. The first two are what the hull came in. */
export const paints = [
  { key: 'magnolia', name: 'Magnolia', tint: 0xe7dec3 },
  { key: 'hi_vis', name: 'Hi-vis', tint: 0xf47736 },
  { key: 'whitewash', name: 'Whitewash', tint: 0xf1f1ea },
  { key: 'plaster', name: 'Plaster', tint: 0xdd9f8d },
  { key: 'digger', name: 'Digger', tint: 0xe6ae3c },
  { key: 'red_lead', name: 'Red lead', tint: 0xa4443a },
  { key: 'shed', name: 'Shed', tint: 0x5c7a4a },
  { key: 'portaloo', name: 'Portaloo', tint: 0x3c8f90 },
  { key: 'boiler_suit', name: 'Boiler suit', tint: 0x34587c },
  { key: 'tarmac', name: 'Tarmac', tint: 0x30363b },
] as const;
export type Paint = (typeof paints)[number]['key'];

/** What can be painted on the wings. The shader draws each by its place in this list. */
export const patterns = [
  { key: 'plain', name: 'Plain' },
  { key: 'band', name: 'Band' },
  { key: 'stripes', name: 'Stripes' },
  { key: 'chevrons', name: 'Chevrons' },
  { key: 'tips', name: 'Tips' },
  { key: 'shoulders', name: 'Shoulders' },
  { key: 'eyes', name: 'Eyes' },
  { key: 'swell', name: 'Swell' },
] as const;
export type Pattern = (typeof patterns)[number]['key'];

const keys = <T extends string>(list: readonly { readonly key: T }[]) =>
  list.map(({ key }) => key) as [T, ...T[]];
const triple = z.tuple([z.number(), z.number(), z.number()]);
const printSchema = z.object({
  /** The middle of the palm, and which way the fingers and the thumb lie, in the hull's own frame. */
  at: triple,
  along: triple,
  across: triple,
  /** How deep it went in, from 0 to 1. */
  deep: z.number().min(0).max(1),
});
export type Print = z.infer<typeof printSchema>;

/** A colour or a pattern that a later version no longer has is as it came. */
const coat = {
  skin: z.enum(keys(paints)).catch('magnolia'),
  trim: z.enum(keys(paints)).catch('hi_vis'),
  pattern: z.enum(keys(patterns)).catch('plain'),
  ink: z.enum(keys(paints)).catch('hi_vis'),
};
export const liverySchema = z.object({
  ...coat,
  title: z.string().max(TITLE).default(''),
  wet: z.number().min(0).max(DRIES).default(0),
  prints: z.array(printSchema).max(PRINTS).default([]),
});
export type LiverySave = z.infer<typeof liverySchema>;
export type Coat = Pick<LiverySave, 'skin' | 'trim' | 'pattern' | 'ink'>;

const bare: Coat = { skin: 'magnolia', trim: 'hi_vis', pattern: 'plain', ink: 'hi_vis' };

/** What somebody has made of a hull: its paint, what is on its wings, and what it is called. */
export class Livery {
  private coat: Coat = bare;
  /** As it is written on the hull, or nothing. */
  title = '';
  /** Seconds until the last coat is dry. */
  wet = 0;
  prints: readonly Print[] = [];

  get worn(): Coat {
    return this.coat;
  }
  /** It is just as it was built, and there is nothing to save. */
  get plain(): boolean {
    const { coat: now, title, wet, prints } = this;
    const same = (Object.keys(bare) as (keyof Coat)[]).every((key) => now[key] === bare[key]);
    return same && !title && !wet && !prints.length;
  }

  /** What was on it before is painted over, and so are the hands in that. */
  paint(change: Partial<Coat>): boolean {
    const next = { ...this.coat, ...change };
    const same = (Object.keys(next) as (keyof Coat)[]).every((key) => next[key] === this.coat[key]);
    if (same) return false;
    // A colour for a pattern that nobody has chosen yet stays in its tin.
    const shows = !!change.skin || !!change.trim || next.pattern !== 'plain' || !!change.pattern;
    this.coat = next;
    if (shows) {
      this.wet = DRIES;
      this.prints = [];
    }
    return true;
  }
  /** Back to what the yard put on it. */
  strip(): void {
    this.coat = bare;
    this.wet = 0;
    this.prints = [];
  }
  call(title: string): void {
    this.title = tidy(title);
  }
  /** True in the moment that it is dry. */
  dry(dt: number): boolean {
    if (!this.wet) return false;
    this.wet = Math.max(0, this.wet - dt);
    return !this.wet;
  }
  /** Somebody has put a hand on it. Paint that is still wet keeps the shape of that for good. */
  press(print: Omit<Print, 'deep'>): boolean {
    if (this.wet <= 0) return false;
    const deep = 0.45 + 0.55 * Math.sqrt(this.wet / DRIES);
    this.prints = [...this.prints, { ...print, deep }].slice(-PRINTS);
    return true;
  }

  capture(): LiverySave {
    const { coat: now, title, wet, prints } = this;
    return { ...now, title, wet, prints: [...prints] };
  }
  restore({ title, wet, prints, ...now }: LiverySave): void {
    this.coat = now;
    Object.assign(this, { title: tidy(title), wet, prints });
  }
}

export const tidy = (title: string): string =>
  title.replace(/\s+/g, ' ').trim().slice(0, TITLE).trim();

/** Which way the hand lay that somebody at `who` has put on a hull at `at`. */
export function handAt(at: Vec3, normal: Vec3, who: Vec3): Omit<Print, 'deep'> {
  const [nx, ny, nz] = normal;
  // The fingers point away from them, along the skin.
  let along: Vec3 = [at[0] - who[0], at[1] - who[1], at[2] - who[2]];
  const up = along[0] * nx + along[1] * ny + along[2] * nz;
  along = [along[0] - nx * up, along[1] - ny * up, along[2] - nz * up];
  const long = Math.hypot(...along);
  along = long > 1e-3 ? [along[0] / long, along[1] / long, along[2] / long] : [0, nz, -ny];
  // It is a right hand, palm down, so its thumb is on the left.
  const [ax, ay, az] = along;
  const across: Vec3 = [ny * az - nz * ay, nz * ax - nx * az, nx * ay - ny * ax];
  return { at: [...at], along: [...along], across: [...across] };
}
