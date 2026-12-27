import { PerspectiveCamera } from 'three';
import { expect, it } from 'vitest';
import type { GameServices, Vec3 } from '../../src/contracts';
import { framed, PHOTO } from '../../src/rendering/shutter';
import { expose, ringsAt } from '../../src/expedition/develop';
import { dateOf, finder, subjectOf } from '../../src/expedition/snapper';

it('has the same in the picture as in the wire, in windows of every shape', () => {
  for (const aspect of [21 / 9, 16 / 9, 4 / 3, 1, 9 / 16]) {
    const { far, share } = finder(aspect);
    expect(far).toBeGreaterThan(0.1);
    const [wide, high] = framed(share, aspect);
    expect(wide).toBeLessThanOrEqual(1);
    // The part of the window has the shape of the picture.
    expect((wide * aspect) / high).toBeCloseTo(PHOTO[0] / PHOTO[1]);
    if (aspect >= 1) expect(high).toBeCloseTo(share);
  }
});

it('turns the picture the right way up and leaves its colours alone', () => {
  // Two points wide and two high, from the foot up as a graphics card has them.
  const pixels = new Uint8Array([1, 2, 3, 9, 4, 5, 6, 9, 7, 8, 9, 9, 10, 11, 12, 9]);
  const out = new Uint8ClampedArray(16);
  expose({ width: 2, height: 2, pixels }, null, out);
  expect([...out]).toEqual([7, 8, 9, 255, 10, 11, 12, 255, 1, 2, 3, 255, 4, 5, 6, 255]);
});

it('marks a picture only faintly, round the place that it comes from', () => {
  const [width, height] = [96, 72];
  const pixels = new Uint8Array(width * height * 4).fill(120);
  const out = new Uint8ClampedArray(pixels.length);
  expose({ width, height, pixels }, { from: [0, 0, -5], tall: 0.5, since: 0.2 }, out);
  const at = (x: number, y: number) => out[(y * width + x) * 4] ?? 0;
  const light = [...Array(width * height).keys()].map((i) => out[i * 4] ?? 0);
  expect(Math.max(...light)).toBeGreaterThan(122);
  expect(Math.max(...light) - Math.min(...light)).toBeLessThan(9);
  // The same on both sides of the middle.
  for (const x of [5, 20, 40]) expect(at(x, 36)).toBe(at(width - 1 - x, 36));

  expect(ringsAt({ from: [1, 0, -2], tall: 0.5, since: 0 })[0]).toBeCloseTo(0.5);
  // From behind it comes in from beyond the edge, and from the side that it is on.
  expect(ringsAt({ from: [-1, 0, 4], tall: 0.5, since: 0 })[0]).toBeLessThanOrEqual(-3);
});

it('names a picture after what takes up most of it, the middle before the edges', () => {
  const camera = new PerspectiveCamera(70, 16 / 9);
  camera.updateMatrixWorld();
  const looking = (body: (way: Vec3) => string | null) => {
    const raycast = (_: Vec3, way: Vec3) => {
      const userData = body(way);
      return userData && { userData };
    };
    const physics = { raycast } as unknown as GameServices['physics'];
    return subjectOf(camera, physics, 0.5, (name) => (name === 'rock' ? null : name));
  };
  expect(looking(() => 'rock')).toBeNull();
  expect(looking(([x]) => (Math.abs(x) < 0.12 ? 'fish' : 'rock'))).toBe('fish');
  expect(looking(([x]) => (x > 0.38 ? 'weed' : Math.abs(x) < 0.12 ? 'fish' : null))).toBe('fish');
});

it('writes the day, the time and the depth into the corner', () => {
  expect(dateOf({ day: 3, hour: 7.1, depth: 21.6 })).toBe('3  07:06  -22');
  expect(dateOf({ day: 3, hour: 7.1, depth: 0.2 })).toBe('3  07:06');
});
