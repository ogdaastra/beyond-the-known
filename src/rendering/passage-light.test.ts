import { expect, it } from 'vitest';
import { createPassageLight } from './passage-light';

it('uses the supplied mouths and roof lifts and drops stale volumes on replacement', () => {
  const light = createPassageLight();
  const a = { position: [0, -8, 2], lift: 3 } as const;
  const b = { position: [60, -12, 6], lift: 4 } as const;
  const { passageStrength, passageBounds } = light.uniforms;
  expect(passageStrength.value).toBe(0);
  light.replace([a, b]);
  light.focus(0, -3);
  expect(passageBounds.value.toArray()).toEqual([0, -8, 2, 3]);
  expect(passageStrength.value).toBe(1);
  light.focus(24, -3);
  expect(passageStrength.value).toBeGreaterThan(0);
  expect(passageStrength.value).toBeLessThan(1);
  light.focus(30, 0);
  expect(passageStrength.value).toBe(0);
  light.focus(60, 1);
  expect(passageBounds.value.toArray()).toEqual([60, -12, 6, 4]);
  expect(passageStrength.value).toBe(1);
  light.replace([]);
  light.focus(60, 1);
  expect(passageStrength.value).toBe(0);
});
