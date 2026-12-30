import { BufferAttribute, PlaneGeometry, SphereGeometry, TorusGeometry, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { apart, drawn, drawnFrom, fewer } from './fewer';
import { simplestShapes } from './simplest';
import { triangles } from './simplify';

const known = (shape: Parameters<typeof drawn>[0]) => {
  const all = drawn(shape);
  if (!all) throw new Error('No list of triangles');
  return all;
};

it('draws a flat sheet from two triangles, out to its corners', () => {
  const sheet = new PlaneGeometry(2, 1, 12, 9);
  const [found] = fewer(known(sheet), [0.001]);
  const few = drawnFrom(sheet, found?.index ?? new Uint16Array());
  expect(triangles(few)).toBeLessThanOrEqual(4);
  const used = new Set(found?.index);
  const at = sheet.getAttribute('position');
  const wide = [...used].map((i) => Math.abs(at.getX(i)));
  expect(Math.max(...wide)).toBe(1);
});

it('keeps a round thing round to within what may be missed', () => {
  const ball = new SphereGeometry(1, 48, 32);
  let last = triangles(ball);
  for (const { index, error } of fewer(known(ball), [0.01, 0.04, 0.12])) {
    expect(index.length / 3).toBeLessThan(last);
    last = index.length / 3;
    const at = ball.getAttribute('position');
    const middle = new Vector3();
    for (let i = 0; i < index.length; i += 3) {
      middle.set(0, 0, 0);
      for (let k = 0; k < 3; k++)
        middle.add(new Vector3().fromBufferAttribute(at, index[i + k] ?? 0));
      // The strays are kept on average, and a single face may be off by a few times as much.
      expect(1 - middle.length() / 3).toBeLessThan(4 * error);
    }
  }
  expect(last).toBeLessThan(400);
});

it('leaves a thin leaf as wide as it is, however little of it may be missed', () => {
  const leaf = new PlaneGeometry(0.01, 1, 1, 24);
  const [found] = fewer(known(leaf), [0.05]);
  const at = leaf.getAttribute('position');
  const across = [...(found?.index ?? [])].map((i) => at.getX(i));
  expect(found?.index.length).toBe(6);
  expect(Math.max(...across) - Math.min(...across)).toBeCloseTo(0.01);
});

it('does not lose a stripe that is only painted on', () => {
  const sheet = new PlaneGeometry(1, 1, 20, 20);
  const at = sheet.getAttribute('position');
  const paint = new Float32Array(at.count * 3).fill(0.04);
  for (let i = 0; i < at.count; i++)
    if (Math.abs(at.getX(i)) < 0.01) paint.fill(1, 3 * i, 3 * i + 3);
  sheet.setAttribute('color', new BufferAttribute(paint, 3));
  const [found] = fewer(known(sheet), [0.02]);
  const bright = [...new Set(found?.index)].filter((i) => paint[3 * i] === 1);
  const heights = bright.map((i) => at.getY(i));
  expect(Math.min(...heights)).toBeCloseTo(-0.5);
  expect(Math.max(...heights)).toBeCloseTo(0.5);
});

it('can give a copy lists of its own, with nothing in them that it does not draw', () => {
  const ring = new TorusGeometry(1, 0.3, 24, 48);
  const [found] = fewer(known(ring), [0.05]);
  const own = apart(ring, found?.index ?? new Uint16Array());
  expect(own.getAttribute('position').count).toBe(new Set(found?.index).size);
  expect(triangles(own)).toBe((found?.index.length ?? 0) / 3);
  const [i, slot] = [found?.index[7] ?? 0, own.index?.getX(7) ?? 0];
  expect(own.getAttribute('normal').getY(slot)).toBe(ring.getAttribute('normal').getY(i));
});

it('takes the better of two ways to make something simpler, the finest first', () => {
  const ring = new TorusGeometry(1, 0.3, 24, 96);
  const copies = simplestShapes(ring);
  expect(copies.length).toBeGreaterThan(2);
  copies.slice(1).forEach(({ geometry, error }, i) => {
    expect(error).toBeGreaterThanOrEqual(copies[i]?.error ?? 0);
    expect(triangles(geometry)).toBeLessThan(triangles(copies[i]?.geometry ?? ring));
  });
});
