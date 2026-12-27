import { MathUtils } from 'three';
import type { Photograph, Vec3 } from '../contracts';

/** Where a beat came from, seen by the camera: +X to the right, +Y up, and what it looks at is -Z. */
export interface Rings {
  readonly from: Vec3;
  /** Half of what the picture shows from its foot to its top, as a slope. */
  readonly tall: number;
  /** Seconds since the beat. The rings go out with it. */
  readonly since: number;
}

/** How much lighter and darker a ring is than what lies behind it. Few people will ever see them. */
const FAINT = 0.055;
/** How far one ring is from the next, in heights of the picture. */
const APART = 0.115;

/**
 * The middle of the rings, from the middle of the picture, in heights of it. What comes from behind
 * them comes in from far outside of the frame, on the side that it is on.
 */
export function ringsAt({ from: [x, y, z], tall }: Rings): readonly [x: number, y: number] {
  const ahead = Math.max(-z, 0.2 * Math.hypot(x, y), 1e-3);
  const [across, up] = [x / ahead / (2 * tall), y / ahead / (2 * tall)];
  const far = Math.hypot(across, up);
  const least = z > 0 ? 3 : 0;
  const scale = far < 1e-6 ? 0 : MathUtils.clamp(far, least, 6) / far;
  return [across * scale, up * scale];
}

/** Turn it the right way up, and leave the mark of the beat in it if there was one. */
export function expose(
  { width, height, pixels }: Photograph,
  rings: Rings | null,
  out: Uint8ClampedArray,
): void {
  const [cx, cy] = rings ? ringsAt(rings) : [0, 0];
  const gone = rings ? rings.since * 0.5 : 0;
  for (let y = 0; y < height; y++) {
    let from = (height - 1 - y) * width * 4;
    let to = y * width * 4;
    const up = 0.5 - (y + 0.5) / height - cy;
    for (let x = 0; x < width; x++, from += 4, to += 4) {
      let light = 1;
      if (rings) {
        const r = Math.hypot((x + 0.5 - width / 2) / height - cx, up);
        // Thin crests with wide calm between them, as on a pool.
        const wave = 0.5 + 0.5 * Math.cos(((r - gone) / APART) * 2 * Math.PI);
        light += FAINT * (wave ** 4 - 0.27);
      }
      for (let i = 0; i < 3; i++) out[to + i] = (pixels[from + i] ?? 0) * light;
      out[to + 3] = 255;
    }
  }
}

/** The bars of a digit that are lit: top, upper right, lower right, foot, lower left, upper left, middle. */
const bars = [0x3f, 0x06, 0x5b, 0x4f, 0x66, 0x6d, 0x7d, 0x07, 0x7f, 0x6f] as const;

/** What the back of the camera writes into a corner. Drawn, as its small tubes would, without a font. */
export function stamp(pen: CanvasRenderingContext2D, text: string, right: number, foot: number) {
  const [wide, high, gap] = [8, 15, 4.6];
  pen.save();
  pen.lineCap = 'round';
  // The light runs into the film a little.
  for (const [ink, line] of [
    ['rgb(255 84 20 / 0.28)', 5.4],
    ['rgb(255 150 62 / 0.95)', 1.9],
  ] as const) {
    let x = right;
    pen.strokeStyle = pen.fillStyle = ink;
    pen.lineWidth = line;
    for (const sign of Array.from(text).reverse()) {
      if (sign === ' ') {
        x -= 9;
        continue;
      }
      if (sign === ':') {
        x -= 3;
        for (const y of [0.3, 0.7]) {
          pen.beginPath();
          pen.arc(x, foot - high * y, line * 0.62, 0, 7);
          pen.fill();
        }
        x -= gap;
        continue;
      }
      x -= wide;
      const lit = sign === '-' ? 0x40 : (bars[Number(sign)] ?? 0);
      const [l, r, t, m, b] = [x, x + wide, foot - high, foot - high / 2, foot];
      const lines = [
        [l, t, r, t],
        [r, t, r, m],
        [r, m, r, b],
        [l, b, r, b],
        [l, m, l, b],
        [l, t, l, m],
        [l, m, r, m],
      ] as const;
      pen.beginPath();
      for (const [i, [x1, y1, x2, y2]] of lines.entries()) {
        if (!(lit & (1 << i))) continue;
        const [dx, dy] = [Math.sign(x2 - x1) * 1.3, Math.sign(y2 - y1) * 1.3];
        // Their digits lean, like those of a clock radio.
        const lean = (y: number) => (foot - y) * 0.12;
        pen.moveTo(x1 + dx + lean(y1 + dy), y1 + dy);
        pen.lineTo(x2 - dx + lean(y2 - dy), y2 - dy);
      }
      pen.stroke();
      x -= gap;
    }
  }
  pen.restore();
}

const asBlob = (canvas: HTMLCanvasElement, type: string) =>
  new Promise<Blob | null>((done) => {
    canvas.toBlob(done, type, 0.86);
  });

/** The picture as it is kept. Null where a browser cannot make one. */
export async function develop(
  photo: Photograph,
  rings: Rings | null,
  date: string,
): Promise<Blob | null> {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [photo.width, photo.height];
  const pen = canvas.getContext('2d');
  if (!pen) return null;
  const image = pen.createImageData(photo.width, photo.height);
  expose(photo, rings, image.data);
  pen.putImageData(image, 0, 0);
  stamp(pen, date, photo.width - 20, photo.height - 18);
  const small = await asBlob(canvas, 'image/webp');
  // A browser that cannot write this kind gives a far larger one in its place.
  return small?.type === 'image/webp' ? small : asBlob(canvas, 'image/jpeg');
}
