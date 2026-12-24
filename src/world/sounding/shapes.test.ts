import { MeshBasicMaterial } from 'three';
import { expect, it } from 'vitest';
import { rolls, Sheets, swarm } from './shapes';

const material = new MeshBasicMaterial();

it('lays a sheet on the ground once that is there, and leaves out what has none', () => {
  let known = false;
  const sheets = new Sheets().ringed(
    [10, 10],
    [
      [2, 1],
      [6, 1],
      [9, 0],
    ],
    0,
    { level: (x) => (!known || x < 5 ? null : x < 8 ? -90 : -20), least: -30, over: 0.5 },
  );
  const { geometry } = sheets.mesh('test', material);
  const [at, run] = [geometry.getAttribute('position'), geometry.getAttribute('run')];
  for (let i = 0; i < 5; i++) expect(sheets.lay()).toBe(false);
  known = true;
  let done = false;
  for (let i = 0; i < 200 && !done; i++) done = sheets.lay();
  expect(done).toBe(true);
  for (let i = 0; i < at.count; i++) {
    // Nothing hangs down to where there is no ground, so no corner draws a long streak.
    expect(at.getY(i)).toBe(-19.5);
    if (at.getX(i) < 8) expect(run.getZ(i)).toBe(0);
  }
  expect(Array.from({ length: at.count }, (_, i) => run.getZ(i))).toContain(1);
});

it('turns, pipes and bands without a hole or a corner that is not a number', () => {
  const { geometry } = new Sheets()
    .turned(
      [0, 0],
      [
        [0, 4, 1],
        [-10, 3, 1],
      ],
      0,
    )
    .piped(
      [
        [[0, 0, 0], 2, 0],
        [[4, 10, 0], 3, 1],
        [[4, 20, 6], 2, 0],
      ],
      1,
    )
    .banded(
      [
        [0, 0],
        [10, 0],
        [14, 8],
      ],
      2,
      2,
    )
    .mesh('test', material);
  const corners = geometry.getAttribute('position').count;
  for (const name of ['position', 'normal', 'run'])
    expect([...geometry.getAttribute(name).array].every(Number.isFinite)).toBe(true);
  const index = [...(geometry.getIndex()?.array ?? [])];
  expect(Math.max(...index)).toBeLessThan(corners);
  expect(new Set(index).size).toBe(corners);
});

it('draws a swarm in one go, the same every time', () => {
  const [a, b] = [rolls(7), rolls(7)];
  const first = Array.from({ length: 50 }, a);
  expect(first).toEqual(Array.from({ length: 50 }, b));
  expect(first.every((n) => n >= 0 && n < 1)).toBe(true);
  const mesh = swarm(
    'test',
    material,
    first.map((n) => ({ home: [n, 0, 0], own: [n, 1, 0, 0] })),
  );
  expect(mesh.geometry.instanceCount).toBe(50);
});
