import type { BufferGeometry } from 'three';
import { expect, it } from 'vitest';
import type { RecipeDefinition } from '../../contracts';
import { make, printed } from '.';

const files = import.meta.glob<RecipeDefinition[]>('../../../content/recipes/*.json', {
  eager: true,
  import: 'default',
});
const made = new Set(
  Object.values(files)
    .flat()
    .filter(({ deprecated }) => !deprecated)
    .map(({ result }) => result.item),
);
/** More than this would be felt when it is sent to the graphics card. */
const TRIANGLES = 90_000;
/** Metres that there are for it over the plate, before it is shown larger. */
const ROOM = 0.47;

const corners = (shape: BufferGeometry | null) => shape?.getAttribute('position').count ?? 0;
/** What it looks like, in few numbers: how tall, wide and deep, and how full at eight heights. */
function outline(item: string): number[] {
  const piece = make(item);
  if (!piece) throw new Error(`Nobody has drawn ${item}`);
  const { solid, clear, height, half } = piece;
  const place = solid.getAttribute('position');
  const tint = solid.getAttribute('color');
  const slices = Array.from({ length: 8 }, () => [0, 0, 0, 0]);
  for (let i = 0; i < place.count; i++) {
    const at = Math.min(7, Math.max(0, Math.floor((place.getY(i) / height) * 8)));
    const slice = slices[at] ?? [];
    slice[0] = Math.max(slice[0] ?? 0, Math.hypot(place.getX(i), place.getZ(i)));
    for (const [k, c] of [tint.getX(i), tint.getY(i), tint.getZ(i)].entries())
      slice[k + 1] = (slice[k + 1] ?? 0) + c / place.count;
  }
  const count = ((solid.index?.count ?? 0) + (clear?.index?.count ?? 0)) / 3;
  expect(count, item).toBeGreaterThan(200);
  expect(count, item).toBeLessThan(TRIANGLES);
  expect(corners(solid), item).toBeGreaterThan(0);
  for (const size of [height, half[0] * 2, half[1] * 2]) {
    expect(size, item).toBeGreaterThan(0.01);
    expect(size, item).toBeLessThan(ROOM);
  }
  solid.computeBoundingBox();
  expect(solid.boundingBox?.min.y, item).toBeGreaterThan(-0.001);
  return [height, ...half, ...slices.map(([wide = 0]) => wide)];
}

it('has a model for everything that can be made, and for nothing else', () => {
  expect(Object.keys(printed).sort()).toEqual([...made].sort());
});

it('gives each of them a shape of its own', { timeout: 60_000 }, () => {
  const seen = new Map<string, number[]>();
  for (const item of made) {
    const now = outline(item);
    for (const [other, then] of seen) {
      const off = Math.max(...now.map((value, i) => Math.abs(value - (then[i] ?? 0))));
      // A millimetre: the same thing painted over would be nothing at all.
      expect(off, `${item} is ${other} again`).toBeGreaterThan(0.001);
    }
    seen.set(item, now);
  }
});
