import type { BufferGeometry } from 'three';
import { expect, it } from 'vitest';
import { depositModel, depositModelNames } from './deposit-models';
import { keepsake, keepsakeNames, onShow } from './keepsakes';
import { drawHeld, heldNames } from './printed/held';

/** What a hole or a black patch in the game comes from. */
function faults(shape: BufferGeometry): string[] {
  const { position, normal } = shape.attributes;
  if (!position || !normal) return ['it has no surface'];
  const found = new Set<string>();
  for (const value of position.array) if (!Number.isFinite(value)) found.add('a point is nowhere');
  for (let i = 0; i < normal.count; i++) {
    const long = Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i));
    if (!(Math.abs(long - 1) < 0.02)) found.add('a point faces nowhere');
  }
  if ((shape.index?.count ?? 0) / 3 > 36_000) found.add('it is far too fine');
  return [...found];
}

it.each(depositModelNames)('makes a whole surface for every look of %s', (name) => {
  const { geometry, looks } = depositModel(name);
  for (const make of looks ?? [geometry]) expect(faults(make())).toEqual([]);
});

it.each(keepsakeNames)('makes a whole %s, small enough for two flippers', (name) => {
  for (const shape of [keepsake(name), onShow(name)]) expect(faults(shape)).toEqual([]);
  expect(keepsake(name).boundingSphere?.radius).toBeLessThan(0.1);
});

it.each(heldNames)('makes a whole %s, with its grip in the fist', (name) => {
  const { solid } = drawHeld(name);
  expect(faults(solid)).toEqual([]);
  solid.computeBoundingBox();
  const { min, max } = solid.boundingBox ?? {};
  // The middle of the fist is near the origin, and all of them work away from whoever holds them.
  expect(min?.z).toBeLessThan(-0.2);
  expect(max?.z).toBeLessThan(0.14);
  expect(max?.y).toBeLessThan(0.28);
});
