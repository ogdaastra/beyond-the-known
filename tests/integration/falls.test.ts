import { readFileSync } from 'node:fs';
import type { Mesh } from 'three';
import { expect, it, vi } from 'vitest';
import { brooks } from '../../src/world/basin/brooks';

it('draws every fall from the edge that its water comes to', async () => {
  vi.stubGlobal('fetch', () =>
    Promise.resolve(new Response(readFileSync('public/streamed/brooks.json', 'utf8'))),
  );
  const shown: Mesh[] = [];
  const water = brooks({
    render: { add: (mesh: Mesh) => shown.push(mesh), remove: () => undefined },
  });
  await water.ready;
  vi.unstubAllGlobals();
  const names = shown.map((mesh) => mesh.name);
  for (const name of ['river', 'fall', 'drain'])
    expect(names).toEqual(expect.arrayContaining([`brook-${name}`, `brook-${name}-falls`]));
  for (const { geometry } of shown)
    for (const { array } of Object.values(geometry.attributes))
      expect(Array.from(array).every(Number.isFinite)).toBe(true);

  // A low one splashes, and only the high one roars.
  const low = water.heard([5.6, 17, 250]);
  const high = water.heard([-157, 20, 356]);
  expect(low.level).toBeGreaterThan(0.16);
  expect(low.rush).toBeLessThan(0.6);
  expect(high.rush).toBeGreaterThan(0.6);
  expect(high.level).toBeGreaterThan(low.level);
  water.dispose();
});
