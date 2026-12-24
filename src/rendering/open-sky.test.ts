import { expect, it } from 'vitest';
import { createOpenSky } from './open-sky';
import { RealmLight } from './realm';

it('is lit by the sun until somebody goes where another light hangs, and again after that', () => {
  const { keyFrom } = createOpenSky().uniforms;
  // Anything above zero would put out the sun over all of the land.
  expect(keyFrom.value.w).toBe(0);
  const realm = new RealmLight();
  realm.hang(keyFrom.value, {
    surfaces: [],
    light: { at: [1, 2, 3], beat: 1, swing: 0, power: 1 },
  });
  expect(keyFrom.value.toArray().slice(0, 3)).toEqual([1, 2, 3]);
  expect(keyFrom.value.w).toBeGreaterThan(0);
  realm.hang(keyFrom.value, null);
  expect(keyFrom.value.w).toBe(0);
});
