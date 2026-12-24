import { expect, it } from 'vitest';
import { Anchorages } from './anchorages';
import { CHART } from './horizon-view';
import { SeaRelief } from './sea-relief';

/** A round island in the middle of a sea that gets deeper towards the north. */
const land = (x: number, z: number) => {
  const shore = 20 - Math.hypot(x, z) / 6;
  return Math.max(shore, -4 - Math.max(0, 200 - z) / 4);
};
function laid(heightAt: (x: number, z: number) => number | null = land) {
  const water = new Anchorages(heightAt);
  while (!water.survey());
  const relief = new SeaRelief(heightAt, water);
  let slices = 1;
  while (!relief.advance()) slices++;
  const { geometry } = relief;
  if (!geometry) throw new Error('Nothing was made');
  return { relief, water, geometry, slices };
}
const heightOver = (geometry: ReturnType<typeof laid>['geometry'], x: number, z: number) => {
  const { array } = geometry.getAttribute('position');
  let high = 0;
  for (let i = 0; i < array.length; i += 3)
    if (Math.hypot((array[i] ?? 0) - x, (array[i + 2] ?? 0) - z) < 0.03)
      high = Math.max(high, array[i + 1] ?? 0);
  return high;
};

it('fits the tray, stands highest on the land and is deepest where the sea is', () => {
  const { relief, geometry, slices } = laid();
  expect(slices).toBeGreaterThan(10);
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox ?? {};
  if (!min || !max) throw new Error('Empty');
  expect(max.x - min.x).toBeLessThanOrEqual(CHART[1] + 1e-6);
  expect(max.z - min.z).toBeLessThanOrEqual(CHART[0] + 1e-6);
  expect(min.y).toBeGreaterThan(0);
  expect(max.y).toBeLessThan(0.08);
  // The ship is put aside, so that it is not taken for an island. The bow of the table is north.
  relief.place(400, 300, 0);
  const [island, north, south] = [
    heightOver(geometry, 0, -0.04),
    heightOver(geometry, 0.3, -0.35),
    heightOver(geometry, 0.3, 0.25),
  ];
  expect(island).toBeGreaterThan(0.036);
  expect(north).toBeLessThan(south);
  for (const name of ['position', 'color'])
    for (const value of geometry.getAttribute(name).array)
      if (!Number.isFinite(value)) throw new Error(`A hole in ${name}`);
  relief.dispose();
});

it('moves the brass ship and nothing else', () => {
  const { relief, geometry } = laid();
  relief.place(0, 0, 0);
  const position = geometry.getAttribute('position');
  const before = position.array.slice();
  const { version } = position as unknown as { version: number };
  // Less than anybody could see.
  relief.place(0.1, 0, 0.001);
  expect((position as unknown as { version: number }).version).toBe(version);
  relief.place(-256, 128, Math.PI / 2);
  const changed = [...position.array].flatMap((value, i) => (value === before[i] ? [] : [i]));
  expect(changed.length).toBeGreaterThan(300);
  expect(Math.max(...changed)).toBeLessThan(position.array.length / 10);
  const [x, y, z] = relief.root.position.toArray();
  relief.place(0, 0, 0);
  // West of where it was and south of it, which is to port and aft on the table.
  expect(x - relief.root.position.x).toBeCloseTo((-256 * 0.945) / 1536);
  expect(z - relief.root.position.z).toBeCloseTo((128 * 0.945) / 1536);
  expect(y).toBeCloseTo(relief.root.position.y);
  relief.dispose();
});

it('leaves blank what nobody has seen, and fills it in later on the same sheet', () => {
  let known = false;
  const { relief, water, geometry } = laid((x, z) => (x > 100 && !known ? null : land(x, z)));
  expect(heightOver(geometry, 0.3, 0.2)).toBeLessThan(0.004);
  const before = geometry.getAttribute('position').count;
  known = true;
  while (!water.survey());
  for (let i = 0; i < 200; i++) expect(relief.advance()).toBe(true);
  expect(relief.geometry).toBe(geometry);
  expect(geometry.getAttribute('position').count).not.toBe(before);
  expect(heightOver(geometry, 0.3, 0.2)).toBeGreaterThan(0.01);
  relief.dispose();
  expect(relief.geometry).toBeNull();
});
