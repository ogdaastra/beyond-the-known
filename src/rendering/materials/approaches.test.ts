import { landmarkGeometry } from './landmarks';
import { expect, it } from 'vitest';
import { Color } from 'three';
import { seatOverlook, weatherAprons } from './approaches';
it('grades the contact and approach without painting water, cliffs or the start pad', () => {
  const paint = weatherAprons([
    { id: 'basin_site_01', position: [0, 6, 0], yawDegrees: 90 },
    { id: 'basin_pad', position: [30, 6, 0], yawDegrees: 0 },
  ]);
  const base = new Color(0xaf9277);
  function sample(x: number, y = 6, up = 1) {
    const c = base.clone();
    paint(x, y, 0, up, c);
    return c;
  }
  expect(sample(0).r).toBeLessThan(base.r * 0.6);
  expect(sample(4).g).toBeGreaterThan(base.g);
  expect(sample(-6)).toEqual(base);
  expect(sample(0, -1)).toEqual(base);
  expect(sample(0, 6, 0.1)).toEqual(base);
  expect(sample(30)).toEqual(base);
});

it('keeps the leased mesh and visible tops intact when seating the uphill turn', () => {
  for (const level of [0, 1] as const) {
    const source = landmarkGeometry('overlook', level);
    const base = seatOverlook(source);
    source.computeBoundingBox();
    expect(source.boundingBox?.min.y).toBe(0);
    expect(base.boundingBox?.min.y).toBe(-2.25);
    expect(base.boundingBox?.max.y).toBe(source.boundingBox?.max.y);
    expect(base.getAttribute('position').count).toBe(source.getAttribute('position').count);
    source.dispose();
    base.dispose();
  }
});
