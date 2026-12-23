import { expect, it } from 'vitest';
import { coverMap } from './cover';
import { kinds } from './kinds';
import { belongs, reaches, stillWater, type Area } from './places';

const triangles = (form: ReturnType<(typeof kinds)[number]['form']>) =>
  (form.getIndex()?.count ?? form.getAttribute('position').count) / 3;

it('draws every kind for less from far off', () => {
  for (const { name, form } of kinds) {
    const [full, plain] = [form(false), form(true)];
    expect(triangles(plain), name).toBeLessThan(triangles(full));
    for (const made of [full, plain]) {
      const points = made.getAttribute('position').array;
      expect(Array.from(points).every(Number.isFinite), name).toBe(true);
      made.dispose();
    }
  }
});

it('gives a folded shape to whatever folds, and only to that', () => {
  for (const { name, form, folds } of kinds)
    for (const far of [false, true]) {
      const made = form(far);
      expect(made.hasAttribute('shut'), name).toBe(!!folds);
      made.dispose();
    }
});

it('keeps each kind of growth to its own part of the land', () => {
  const homes: readonly (readonly [Area, number, number])[] = [
    ['landing', 16, 80],
    ['terrace', 40, 170],
    ['tarn', -150, 300],
    ['flats', -300, 285],
  ];
  for (const [area, x, z] of homes) {
    expect(belongs([area], x, z), area).toBeGreaterThan(0.5);
    expect(reaches([area], x, z, 0), area).toBe(true);
    for (const [other] of homes) if (other !== area) expect(belongs([other], x, z)).toBe(0);
  }
  expect(stillWater(-150, 292)).toBeGreaterThan(10);
  expect(stillWater(16, 80)).toBeNull();
});

it('paints the ground under a stand of grass, and leaves the sea bare', () => {
  const { texture, frame } = coverMap();
  const { data, width, height } = texture.image as {
    data: Uint8Array;
    width: number;
    height: number;
  };
  expect(data).toHaveLength(width * height * 4);
  expect(frame.every(Number.isFinite)).toBe(true);
  let green = 0;
  for (let i = 0; i < data.length; i += 4) if ((data[i] ?? 0) > 90) green++;
  expect(green / (width * height)).toBeGreaterThan(0.01);
  expect(green / (width * height)).toBeLessThan(0.5);
  texture.dispose();
});
