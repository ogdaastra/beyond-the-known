import { readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { regionDefinitionSchema, type RegionDefinition } from '../../src/contracts';
import { validateRegions } from './regions';

const root = new URL('../../content/regions/', import.meta.url);
const regions = readdirSync(root)
  .filter((f) => f.endsWith('.json'))
  .map((f) => regionDefinitionSchema.parse(JSON.parse(readFileSync(new URL(f, root), 'utf8'))));

it('checks every live region and rejects ambiguous or unreachable neighbours', () => {
  validateRegions(regions);
  const a: RegionDefinition = {
    schemaVersion: 1,
    id: 'a',
    name: 'A',
    biome: 'rock',
    bounds: { min: [-4, 0, 0], max: [0, 8, 4] },
    adjacent: ['b'],
  };
  const b: RegionDefinition = {
    ...a,
    id: 'b',
    bounds: { min: [0, 0, 0], max: [4, 8, 4] },
    adjacent: ['a'],
  };
  validateRegions([a, b]);
  for (const invalid of [
    { deprecated: true },
    { adjacent: [] },
    { adjacent: ['a', 'a'] },
    { spawn: [4, 1, 1] },
    { adjacent: ['b'] },
    { adjacent: ['missing'] },
  ]) {
    expect(() => {
      validateRegions([a, regionDefinitionSchema.parse({ ...b, ...invalid })]);
    }).toThrow();
  }
  for (const min of [
    [1, 0, 0],
    [0, 0, 4],
    [4, 0, 0],
    [-1, 0, 0],
  ] as const)
    expect(() => {
      validateRegions([a, { ...b, bounds: { min: [...min], max: [4, 8, 8] } }]);
    }).toThrow();
  expect(() => {
    validateRegions([
      { ...a, adjacent: [] },
      { ...b, adjacent: [], bounds: a.bounds },
    ]);
  }).toThrow(/Overlapping/);
});
