import { MeshLambertMaterial } from 'three';
import { expect, it } from 'vitest';
import { bayLight, inlay } from './bay-light';

it('makes one quiet transition, snaps on restore and honours reduced motion', () => {
  const wall = new MeshLambertMaterial();
  const light = bayLight(wall);
  const low = light.line.color.clone();
  light.set(true, false);
  light.update(1.25, false);
  const mid = wall.emissive.g;
  expect(light.line.color.r).toBeGreaterThan(low.r);
  light.update(1.25, false);
  const high = light.line.color.clone();
  expect(wall.emissive.g).toBeGreaterThan(mid);
  light.update(4, false);
  expect(light.line.color).toEqual(high);
  light.set(false, true);
  expect(light.line.color).toEqual(low);
  light.set(true, false);
  light.update(0, true);
  expect(light.line.color).toEqual(high);
  const seam = inlay();
  seam.computeBoundingBox();
  expect(seam.boundingBox?.min.y).toBeGreaterThan(5);
  seam.dispose();
  wall.dispose();
  light.line.dispose();
});
