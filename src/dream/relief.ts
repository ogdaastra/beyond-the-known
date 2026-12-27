import { GLIMPSE_NEAR, GLIMPSE_SPAN, type Glimpse } from '../contracts';

const { abs, log, max, min, round } = Math;

/** How far off something is, from 0 to 1 as it is kept, and in metres. */
export const farOf = (metres: number): number =>
  max(0, min(1, log(metres / GLIMPSE_NEAR) / log(GLIMPSE_SPAN)));
export const metresOf = (far: number): number => GLIMPSE_NEAR * GLIMPSE_SPAN ** far;

/** Is it worth keeping? Nobody dreams of the dark, or of a wall right before their nose. */
export function telling({ pixels }: Pick<Glimpse, 'pixels'>): boolean {
  let [light, dark, wall, all] = [0, 0, 0, 0];
  for (let i = 0; i < pixels.length; i += 4 * 23) {
    const most = max(pixels[i] ?? 0, pixels[i + 1] ?? 0, pixels[i + 2] ?? 0);
    light += most;
    if (most < 14) dark++;
    if (metresOf((pixels[i + 3] ?? 0) / 255) < 1.1) wall++;
    all++;
  }
  return light / all > 15 && dark / all < 0.6 && wall / all < 0.45;
}

/** Four bytes a pixel for a picture with its top first, of the colours or of the distances. */
export function plate(
  { width, height, pixels }: Glimpse,
  what: 'look' | 'far',
): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const from = 4 * ((height - 1 - y) * width + x);
      const to = 4 * (y * width + x);
      for (let i = 0; i < 3; i++) out[to + i] = pixels[from + (what === 'look' ? i : 3)] ?? 0;
      out[to + 3] = 255;
    }
  return out;
}

const add = (sums: Uint32Array | Float32Array, at: number, much: number): void => {
  sums[at] = (sums[at] ?? 0) + much;
};

/** A picture taken apart so that somebody can move about in it. */
export interface Relief {
  readonly width: number;
  readonly height: number;
  /** Two bytes for each point: how far off it is, and how surely it belongs to what is round it. */
  readonly shape: Uint8Array<ArrayBuffer>;
  /** What goes on behind everything near: its blurred colours and how far off, `BACK[0]` by `BACK[1]`. */
  readonly behind: Uint8Array<ArrayBuffer>;
  /** Metres to what is near, to the middle of it, and to what is far. */
  readonly near: number;
  readonly middle: number;
  readonly far: number;
}
export const BACK = [64, 36] as const;

/** Every point of a small picture with each of the eight next to it. */
const each = (w: number, h: number, use: (to: number, from: number) => void) => {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      for (let i = 0; i < 9; i++) {
        if (i === 4) continue;
        const px = max(0, min(w - 1, x + (i % 3) - 1));
        const py = max(0, min(h - 1, y + ((i / 3) | 0) - 1));
        use(y * w + x, py * w + px);
      }
};

/** Edges further apart than this, on the scale that distances are kept in, are not one surface. */
const TORN = 0.035;

/**
 * `look` and `far` are pictures of the same size with their top first, four bytes a pixel. A picture has
 * nothing behind what is near, so that is made up from the blur of what is far.
 */
export function relief(
  width: number,
  height: number,
  look: ArrayLike<number>,
  far: ArrayLike<number>,
): Relief {
  const size = width * height;
  const count = new Uint32Array(256);
  for (let i = 0; i < size; i++) add(count, far[i * 4] ?? 0, 1);
  const share = (part: number) => {
    let sum = 0;
    for (let i = 0; i < 256; i++) if ((sum += count[i] ?? 0) >= part * size) return i;
    return 255;
  };
  const middle = share(0.5);

  // Where the distance jumps there is no surface, only the edge of one.
  const shape = new Uint8Array(size * 2);
  const torn = TORN * 255;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const here = far[i * 4] ?? 0;
      let jump = 0;
      for (const [dx, dy] of around) {
        const px = max(0, min(width - 1, x + dx));
        const py = max(0, min(height - 1, y + dy));
        jump = max(jump, abs((far[(py * width + px) * 4] ?? 0) - here));
      }
      shape[i * 2] = here;
      shape[i * 2 + 1] = 255 * (1 - max(0, min(1, (jump - torn) / torn)));
    }

  const [w, h] = BACK;
  const cell = (i: number) =>
    (((((i / width) | 0) * h) / height) | 0) * w + ((((i % width) * w) / width) | 0);
  // The furthest thing that shows itself anywhere round here is what goes on behind the rest.
  let last = new Uint8Array(w * h);
  for (let i = 0; i < size; i++) last[cell(i)] = max(last[cell(i)] ?? 0, far[i * 4] ?? 0);
  for (let pass = 0; pass < 2; pass++) {
    const next = last.slice();
    each(w, h, (to, from) => {
      next[to] = max(next[to] ?? 0, last[from] ?? 0);
    });
    last = next;
  }
  let back = new Float32Array(w * h * 5);
  for (let i = 0; i < size; i++) {
    const d = far[i * 4] ?? 0;
    const at = cell(i);
    // Nothing near may shine through from behind itself.
    const trust = max(0.0004, 1 - ((last[at] ?? 0) - d) / 26) ** 2;
    for (let c = 0; c < 3; c++) add(back, at * 5 + c, trust * (look[i * 4 + c] ?? 0));
    add(back, at * 5 + 3, trust * d);
    add(back, at * 5 + 4, trust);
  }
  // Let what is known run into the gaps.
  for (let pass = 0; pass < 12; pass++) {
    const next = back.map((n) => n * 0.44);
    each(w, h, (to, from) => {
      for (let c = 0; c < 5; c++) add(next, to * 5 + c, 0.07 * (back[from * 5 + c] ?? 0));
    });
    back = next;
  }
  const behind = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++)
    for (let c = 0; c < 4; c++)
      behind[i * 4 + c] = round((back[i * 5 + c] ?? 0) / (back[i * 5 + 4] || 1));
  return {
    width,
    height,
    shape,
    behind,
    near: metresOf(share(0.08) / 255),
    middle: metresOf(middle / 255),
    far: metresOf(share(0.92) / 255),
  };
}
const around = [
  [-2, 0],
  [2, 0],
  [0, -2],
  [0, 2],
  [-1, -1],
  [1, 1],
  [-1, 1],
  [1, -1],
] as const;
