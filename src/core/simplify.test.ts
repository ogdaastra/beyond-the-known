import { BoxGeometry, BufferAttribute, SphereGeometry, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { canSimplify, simplerShapes, triangles } from './simplify';

it('gives ever simpler copies that stay as close to the shape as they say', () => {
  const ball = new SphereGeometry(2, 96, 64);
  const levels = simplerShapes(ball);
  expect(levels.length).toBeGreaterThan(1);
  let before = triangles(ball);
  let error = 0;
  const point = new Vector3();
  for (const level of levels) {
    const { geometry } = level;
    expect(triangles(geometry)).toBeLessThan(before * 0.61);
    expect(level.error).toBeGreaterThan(error);
    before = triangles(geometry);
    error = level.error;
    const position = geometry.getAttribute('position');
    const normal = geometry.getAttribute('normal');
    for (let i = 0; i < position.count; i++) {
      expect(Math.abs(point.fromBufferAttribute(position, i).length() - 2)).toBeLessThan(error);
      expect(point.fromBufferAttribute(normal, i).length()).toBeCloseTo(1);
    }
    expect(geometry.boundingSphere?.radius).toBe(ball.boundingSphere?.radius);
  }
});

it('keeps hard edges apart but in one place, and bytes as bytes', () => {
  const box = new BoxGeometry(2, 2, 2, 24, 24, 24);
  const paint = new Uint8Array(box.getAttribute('position').count * 3).fill(200);
  box.setAttribute('color', new BufferAttribute(paint, 3, true));
  const shape = simplerShapes(box).at(-1)?.geometry;
  if (!shape) throw new Error('Nothing simpler');
  const normal = shape.getAttribute('normal');
  let flat = 0;
  for (let i = 0; i < normal.count; i++)
    flat +=
      Math.max(...[normal.getX(i), normal.getY(i), normal.getZ(i)].map(Math.abs)) > 0.999 ? 1 : 0;
  expect(flat).toBe(normal.count);
  expect(shape.getAttribute('color').array).toBeInstanceOf(Uint8Array);
  expect(shape.getAttribute('color').array.every((value) => value === 200)).toBe(true);
});

it('leaves small shapes and shapes with parts of their own alone', () => {
  expect(simplerShapes(new BoxGeometry())).toEqual([]);
  const skin = new SphereGeometry(1, 40, 40);
  expect(canSimplify(skin)).toBe(true);
  skin.setAttribute(
    'limb',
    new BufferAttribute(new Float32Array(skin.getAttribute('position').count), 1),
  );
  expect(canSimplify(skin)).toBe(false);
});
