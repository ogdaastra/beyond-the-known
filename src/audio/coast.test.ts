import { expect, it } from 'vitest';
import type { WorldService } from '../contracts';
import { shoreLevel, layerVolume, windExposure } from './coast';

it('follows a wet bank, not dry terrain within a footprint', () => {
  const probe: [number, number, number] = [0, 0, 0];
  const bank: Pick<WorldService, 'sampleWater'> = {
    sampleWater: ([x]) => ({
      submerged: false,
      depth: 0,
      current: null,
      surfaceY: x < 0 ? 0 : null,
    }),
  };
  const at = (x: number, y = 1) => shoreLevel(bank, [x, y, 0], probe);
  expect(at(30)).toBe(0);
  expect(at(18)).toBeGreaterThan(0);
  expect(at(2)).toBeGreaterThan(at(18));
  expect(at(-1)).toBeGreaterThan(at(2));
  expect(at(-1, 25)).toBe(0);
  expect(at(-1, 0)).toBe(1);
});

it('keeps wind above water and trades breaking waves for low water as depth increases', () => {
  expect(layerVolume('air', 0, 0)).toBeGreaterThan(layerVolume('air', 1, 0));
  expect(layerVolume('air', 1, 1)).toBe(0);
  expect(layerVolume('surf', 0, 0)).toBe(0);
  expect(layerVolume('surf', 1, 1)).toBeGreaterThan(layerVolume('surf', 1, 12));
  expect(layerVolume('deep', 1, 0)).toBe(0);
  expect(layerVolume('deep', 1, 1)).toBeLessThan(layerVolume('deep', 1, 12));
  expect(layerVolume('deep', 1, 50)).toBe(layerVolume('deep', 1, 12));
});

it('puts the wind on high open ground and keeps it out of hollows, caves and the sea', () => {
  expect(windExposure([16, 9.62, 80], 0, 1)).toBeLessThan(0.1);
  expect(windExposure([30, 51, 340], 0, 1)).toBe(1);
  expect(windExposure([-160, 13, -40], 0, 0.4)).toBe(0);
  expect(windExposure([18, 42, 325], 0, 0.1)).toBe(0);
  expect(windExposure([30, 51, 340], 1, 1)).toBe(0);
});
