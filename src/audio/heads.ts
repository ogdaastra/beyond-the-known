import type { Ears } from '../contracts';
import { GRID, Tones, windowFor, type Heard } from './ear-bench';

/** Every pair of ears that the game comes with, by name. `tools/sound/heads.ts` makes them. */
const files: ReadonlyMap<string, string> = new Map(
  Object.entries(
    import.meta.glob<string>('../../assets/ears/*.bin', {
      eager: true,
      import: 'default',
      query: '?url&no-inline',
    }),
  ).map(([path, url]) => [path.replace(/^.*\/|\.bin$/g, ''), url]),
);

/** Tones that an ear is known for, from the lowest to the highest, as evenly as ears hear them. */
export const BANDS = 72;
const [BOTTOM, TOP] = [200, 20000];
const bark = (hertz: number) => 21.4 * Math.log10(1 + 0.00437 * hertz);
/** Which band a tone is in. It may be between two. */
export const bandOf = (hertz: number): number =>
  Math.max(
    0,
    Math.min(BANDS - 1, ((BANDS - 1) * (bark(hertz) - bark(BOTTOM))) / (bark(TOP) - bark(BOTTOM))),
  );
/** Quarters of a decibel, and the one that is none. Eight millionths of a second. */
export const [STEPS, LEVEL] = [4, 160];
export const MOMENT = 8e-6;
/** The longest that one ear waits for the other, in seconds. */
export const LONGEST = 0.00085;
/** Bytes of one pair of ears: a level for each direction, ear and tone, and then how late the right one is. */
export const BYTES = GRID * (2 * BANDS + 1);
/** The browser's own ears are quieter by this much, all round. The mix was made for them. */
const QUIETER = 10 ** (-2.7 / 20);
/** Directions that are worked out before a frame may come in between. */
const AT_ONCE = 36;

/**
 * Makes ears out of how loud each tone is in them. The tones all begin as early as they can, which
 * nobody can tell from how they really began, and which lets one direction slide into the next.
 */
export async function open(
  bytes: Uint8Array,
  rate: number,
  rest: () => Promise<void> = () => Promise.resolve(),
): Promise<Heard> {
  if (bytes.length !== BYTES) throw new Error('These are not ears');
  const size = windowFor(rate);
  const bins = size / 2 + 1;
  const wide = 2 * size;
  const [short, long] = [new Tones(size), new Tones(wide)];
  const heard: Heard = {
    tones: new Float32Array(GRID * 4 * bins),
    apart: new Float32Array(GRID),
  };
  // What is left of the window once the later ear has waited.
  const taps = size - 127 - Math.ceil(LONGEST * rate);
  const fades = Math.round(taps / 4);
  const at = Array.from({ length: size + 1 }, (_, k) => bandOf((k * rate) / wide));
  const [re, im] = [new Float32Array(wide), new Float32Array(wide)];
  const [a, b] = [new Float32Array(size), new Float32Array(size)];
  const log = (direction: number, ear: number, k: number) => {
    const band = at[k] ?? 0;
    const low = Math.min(BANDS - 2, Math.floor(band));
    const cell = (direction * 2 + ear) * BANDS + low;
    const [from = LEVEL, to = LEVEL] = [bytes[cell], bytes[cell + 1]];
    return (((from + (to - from) * (band - low) - LEVEL) / STEPS) * Math.LN10) / 20;
  };
  for (let direction = 0; direction < GRID; direction++) {
    // Both ears at once: one is the real part, and the other the imaginary one.
    for (let k = 0; k <= size; k++) {
      re[k] = log(direction, 0, k);
      im[k] = log(direction, 1, k);
      if (k === 0 || k === size) continue;
      re[wide - k] = re[k] ?? 0;
      im[wide - k] = im[k] ?? 0;
    }
    long.run(re, im);
    for (let k = 0; k < wide; k++) {
      const share = (k === 0 || k === size ? 1 : k < size ? 2 : 0) / wide;
      re[k] = (re[k] ?? 0) * share;
      im[k] = (im[k] ?? 0) * share;
    }
    long.run(re, im);
    const ears = [0, 1].map((ear) => {
      const [x, y] = [new Float32Array(wide), new Float32Array(wide)];
      for (let k = 0; k <= size; k++) {
        const m = (wide - k) % wide;
        const [p, q, r, s] = [re[k] ?? 0, im[k] ?? 0, re[m] ?? 0, im[m] ?? 0];
        const [loud, turn] = ear ? [(q + s) / 2, (r - p) / 2] : [(p + r) / 2, (q - s) / 2];
        const level = Math.exp(loud);
        // The other way round, for the way back to samples.
        x[k] = level * Math.sin(turn);
        y[k] = level * Math.cos(turn);
        if (m === k) continue;
        x[m] = -(x[k] ?? 0);
        y[m] = y[k] ?? 0;
      }
      long.run(x, y);
      return y;
    });
    a.fill(0);
    b.fill(0);
    for (let i = 0; i < taps; i++) {
      const left = taps - i;
      const share =
        (left < fades ? 0.5 - 0.5 * Math.cos((Math.PI * left) / fades) : 1) * (QUIETER / wide);
      a[i] = (ears[0]?.[i] ?? 0) * share;
      b[i] = (ears[1]?.[i] ?? 0) * share;
    }
    short.run(a, b);
    const into = direction * 4 * bins;
    for (let k = 0; k < bins; k++) {
      const m = (size - k) % size;
      const [p, q, r, s] = [a[k] ?? 0, b[k] ?? 0, a[m] ?? 0, b[m] ?? 0];
      heard.tones[into + k] = (p + r) / 2;
      heard.tones[into + bins + k] = (q - s) / 2;
      heard.tones[into + 2 * bins + k] = (q + s) / 2;
      heard.tones[into + 3 * bins + k] = (r - p) / 2;
    }
    const later = ((bytes[GRID * 2 * BANDS + direction] ?? 0) << 24) >> 24;
    heard.apart[direction] = later * MOMENT * rate;
    if (direction % AT_ONCE === AT_ONCE - 1) await rest();
  }
  return heard;
}

const fetched = new Map<string, Promise<Uint8Array>>();
/** Downloads them once. */
export function fetchEars(ears: Ears): Promise<Uint8Array> {
  const known = fetched.get(ears);
  if (known) return known;
  const url = files.get(ears);
  const coming = (async () => {
    if (!url) throw new Error(`No ears are called ${ears}`);
    const answer = await fetch(url);
    if (!answer.ok) throw new Error(`Ears: ${String(answer.status)}`);
    return new Uint8Array(await answer.arrayBuffer());
  })();
  fetched.set(ears, coming);
  coming.catch(() => fetched.delete(ears));
  return coming;
}
