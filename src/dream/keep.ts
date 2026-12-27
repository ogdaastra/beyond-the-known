import type { Glimpse } from '../contracts';
import type { Memory } from './plan';
import { plate, relief } from './relief';
import type { Scenery } from './vision';

/** Points that a distance is kept for, across. The net of a dream has no more. */
const FAR_WIDE = 320;

function canvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const sheet = document.createElement('canvas');
  sheet.width = width;
  sheet.height = height;
  const pen = sheet.getContext('2d', { willReadFrequently: true });
  if (!pen) throw new Error('No picture can be drawn here');
  return [sheet, pen];
}

const address = (sheet: HTMLCanvasElement, type: string, quality?: number): Promise<string> =>
  new Promise((done, fail) => {
    sheet.toBlob(
      (blob) => {
        if (!blob) {
          fail(new Error('No picture came out'));
          return;
        }
        const reader = new FileReader();
        reader.onload = () => {
          done(reader.result as string);
        };
        reader.onerror = () => {
          fail(new Error('A picture could not be read'));
        };
        reader.readAsDataURL(blob);
      },
      type,
      quality,
    );
  });

/** Lets the game draw a frame before there is more to do. */
const breath = () =>
  new Promise<void>((done) => {
    window.setTimeout(done, 24);
  });

/** Something that was seen, as two small pictures that fit into a save, made a little at a time. */
export async function pack(sight: Glimpse): Promise<Pick<Memory, 'look' | 'far' | 'fov' | 'wide'>> {
  const { width, height, fov } = sight;
  await breath();
  const [sheet, pen] = canvas(width, height);
  pen.putImageData(new ImageData(plate(sight, 'look'), width, height), 0, 0);
  const look = await address(sheet, 'image/jpeg', 0.74);
  await breath();
  pen.putImageData(new ImageData(plate(sight, 'far'), width, height), 0, 0);
  const [small, brush] = canvas(FAR_WIDE, Math.round((FAR_WIDE * height) / width));
  // Halfway between near and far there is nothing, so no two distances may run into each other.
  brush.imageSmoothingEnabled = false;
  brush.drawImage(sheet, 0, 0, small.width, small.height);
  return { look, far: await address(small, 'image/png'), fov, wide: width / height };
}

/** Back out of the save, ready to be gone into. */
export async function unpack({ look, far, fov, wide }: Memory): Promise<Scenery> {
  const [colours, distances] = await Promise.all([look, far].map(load));
  if (!colours || !distances) throw new Error('A memory is incomplete');
  const { naturalWidth: width, naturalHeight: height } = colours;
  const [sheet, pen] = canvas(width, height);
  pen.drawImage(colours, 0, 0);
  const [other, brush] = canvas(width, height);
  brush.imageSmoothingEnabled = false;
  brush.drawImage(distances, 0, 0, other.width, other.height);
  const all = [0, 0, width, height] as const;
  const shape = relief(
    width,
    height,
    pen.getImageData(...all).data,
    brush.getImageData(...all).data,
  );
  return { look: sheet, relief: shape, fov, wide };
}

async function load(address: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = address;
  await image.decode();
  return image;
}
