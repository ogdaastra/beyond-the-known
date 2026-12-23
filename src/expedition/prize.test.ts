import { Triangle, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { depositModel } from './deposit-models';
import { blockOf, greatSeams } from './great-seams';
import { lookedAt } from './prize';

const eye = new Vector3(0, 3, 0);
const north = new Vector3(0, 0, -1);
const thing = (name: string, x: number, y: number, z: number, size = 0.3) => ({
  ...{ at: new Vector3(x, y, z), size, thing: name },
});

it('picks what is looked at, not what is near', () => {
  const things = [thing('beside', 1.5, 3, -2), thing('ahead', 0.1, 3, -5)];
  expect(lookedAt(eye, north, 6, things)?.thing).toBe('ahead');
  expect(lookedAt(eye, north, 6, [...things].reverse())?.thing).toBe('ahead');
  expect(lookedAt(eye, north, 4, things)).toBeNull();
  expect(lookedAt(eye, north, 6, [thing('behind', 0, 3, 2)])).toBeNull();
  expect(lookedAt(eye, north, 6, [])).toBeNull();
});

it('counts something big wherever the look goes through it, and of two the nearer', () => {
  const big = thing('big', 1, 3, -5, 1.2);
  const hidden = thing('hidden', 0, 3, -5.6);
  expect(lookedAt(eye, north, 6, [hidden, big])?.thing).toBe('big');
  expect(lookedAt(eye, north, 6, [hidden, big])?.off).toBe(0);
});

it('draws a great seam smaller with each block, down to a stump', () => {
  for (const [name, seam] of Object.entries(greatSeams)) {
    expect(depositModel(name)).toBe(seam);
    const looks = seam.looks ?? [];
    expect(looks, name).toHaveLength((seam.great?.length ?? 0) + 1);
    const areas = looks.map((look) => {
      const shape = look();
      const flat = shape.index ? shape.toNonIndexed() : shape;
      const { array } = flat.getAttribute('position');
      let area = 0;
      for (let i = 0; i < array.length; i += 9)
        area += new Triangle(
          new Vector3().fromArray(array, i),
          new Vector3().fromArray(array, i + 3),
          new Vector3().fromArray(array, i + 6),
        ).getArea();
      flat.dispose();
      shape.dispose();
      return area;
    });
    for (const [i, area] of areas.slice(1).entries())
      expect(area, name).toBeLessThan(areas[i] ?? 0);
    // Every cut is made in what can still be seen, and at a height the arm can get to.
    for (const [, y] of seam.great ?? []) {
      expect(y, name).toBeGreaterThan(0.2);
      expect(y, name).toBeLessThan(2.6);
    }
  }
});

it('has a block for the claw whatever it takes hold of', () => {
  for (const model of [...Object.keys(greatSeams), 'part', 'anything_else']) {
    const block = blockOf(model);
    block.computeBoundingSphere();
    expect(block.boundingSphere?.radius, model).toBeGreaterThan(0.15);
    expect(block.boundingSphere?.radius, model).toBeLessThan(0.8);
    block.dispose();
  }
});
