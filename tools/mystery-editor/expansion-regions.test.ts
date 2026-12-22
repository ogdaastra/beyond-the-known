import { describe, expect, it } from 'vitest';
import { regionDefinitionSchema, type RegionDefinition } from '../../src/contracts';
import arrivalBasin from '../../content/regions/arrival_basin.json';
import submergedRuins from '../../content/regions/submerged_ruins.json';
import { validateRegions } from '../world-editor/regions';

/**
 * Verifies that the six-region grid bounds in docs/lore/EXPANSION_REGIONS.md
 * satisfy the world editor's validateRegions() rules (non-overlapping volumes, valid grid
 * envelopes, and exact shared 2D faces for every reciprocal adjacency link).
 */
export const PROPOSED_REGIONS: readonly RegionDefinition[] = [
  regionDefinitionSchema.parse({
    ...arrivalBasin,
    adjacent: ['submerged_ruins', 'silent_city', 'the_fracture'],
  }),
  regionDefinitionSchema.parse({
    ...submergedRuins,
    adjacent: ['arrival_basin', 'silent_city', 'drowned_expanse'],
  }),
  regionDefinitionSchema.parse({
    schemaVersion: 1,
    id: 'silent_city',
    name: 'Silent City',
    biome: 'silent_city',
    bounds: { min: [-384, -64, -256], max: [-128, 160, 0] },
    adjacent: ['arrival_basin', 'submerged_ruins', 'drowned_expanse'],
  }),
  regionDefinitionSchema.parse({
    schemaVersion: 1,
    id: 'drowned_expanse',
    name: 'Drowned Expanse',
    biome: 'drowned_expanse',
    bounds: { min: [-384, -320, -512], max: [128, 48, -256] },
    adjacent: ['submerged_ruins', 'silent_city', 'the_hollow'],
  }),
  regionDefinitionSchema.parse({
    schemaVersion: 1,
    id: 'the_fracture',
    name: 'The Fracture',
    biome: 'the_fracture',
    bounds: { min: [128, -320, -256], max: [384, 160, 0] },
    adjacent: ['arrival_basin', 'the_hollow'],
  }),
  regionDefinitionSchema.parse({
    schemaVersion: 1,
    id: 'the_hollow',
    name: 'The Hollow',
    biome: 'the_hollow',
    bounds: { min: [-384, -512, -512], max: [384, -320, 0] },
    adjacent: ['drowned_expanse', 'the_fracture'],
  }),
];

describe('proposed six-region grid layout', () => {
  it('passes validateRegions with zero overlaps and exact shared faces', () => {
    expect(() => {
      validateRegions(PROPOSED_REGIONS);
    }).not.toThrow();
    expect(PROPOSED_REGIONS).toHaveLength(6);
  });

  it('keeps live Arrival Basin and Submerged Ruins bounds untouched', () => {
    const basin = PROPOSED_REGIONS.find((r) => r.id === 'arrival_basin');
    const ruins = PROPOSED_REGIONS.find((r) => r.id === 'submerged_ruins');
    expect(basin?.bounds).toEqual(arrivalBasin.bounds);
    expect(ruins?.bounds).toEqual(submergedRuins.bounds);
  });
});
