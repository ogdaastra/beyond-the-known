import { BufferGeometry, Color, Float32BufferAttribute } from 'three';
import { expect, it } from 'vitest';
import { outerWear, trailWear } from './walk';

it('keeps the shoulder darker than the tread and avoids steep faces and shallows', () => {
  function sample(x: number, y: number, z: number, up = 1) {
    const tint = new Color(0xbfa987);
    outerWear(x, y, z, up, tint);
    return tint.getHex();
  }
  for (const x of [-20, 0, 48]) {
    expect(sample(x, 8, 80)).toBeGreaterThan(sample(x, 8, 82));
    expect(sample(x, 8, 86)).toBe(0xbfa987);
    expect(sample(x, 0.1, 80)).toBe(0xbfa987);
    expect(sample(x, 8, 80, 0.62)).toBe(0xbfa987);
  }
  expect(sample(60, 9, -56)).not.toBe(0xbfa987);
  expect(sample(-58, 2, 70)).not.toBe(0xbfa987);
});

it('preserves the ribbon silhouette, with a full projection through the bend', () => {
  const g = new BufferGeometry();
  const p = new Float32BufferAttribute([14, 8, 74, 14.5, 8, 74, 14, 8, 73.5], 3);
  const rgb = new Float32BufferAttribute([1, 0.9, 0.8, 0, 1, 0.9, 0.8, 0.6, 1, 0.9, 0.8, 0.25], 4);
  g.setAttribute('position', p);
  g.setAttribute('color', rgb);
  trailWear(g);
  expect(g.getAttribute('position')).toBe(p);
  expect(rgb.getW(0)).toBe(0);
  expect(rgb.getW(1)).toBeGreaterThan(0.6);
  const uv = g.getAttribute('uv');
  const area =
    (uv.getX(1) - uv.getX(0)) * (uv.getY(2) - uv.getY(0)) -
    (uv.getX(2) - uv.getX(0)) * (uv.getY(1) - uv.getY(0));
  expect(Math.abs(area)).toBeGreaterThan(0.03);
  g.dispose();
});
