import type { RegionDefinition } from '../../src/contracts';

const axes = [0, 1, 2] as const;

/** Offline checks for the half-open volumes used by WorldService.regionAt. */
export function validateRegions(definitions: readonly RegionDefinition[]) {
  const active = definitions.filter((r) => !r.deprecated);
  const ids = new Map(active.map((r) => [r.id, r]));
  if (ids.size !== active.length) throw new Error('Duplicate region');
  for (const {
    id,
    bounds: { min, max },
    spawn,
    adjacent,
  } of active) {
    for (const k of axes) {
      const limit = k === 1 ? 512 : 768;
      if (min[k] >= max[k] || min[k] < -limit || max[k] > limit)
        throw new Error('Invalid grid bounds: ' + id);
      if (spawn && (spawn[k] < min[k] || spawn[k] >= max[k]))
        throw new Error('Spawn outside bounds: ' + id);
    }
    if (new Set(adjacent).size !== adjacent.length) throw new Error('Repeated neighbour: ' + id);
    for (const other of adjacent) {
      const target = ids.get(other);
      if (!target || other === id || !target.adjacent.includes(id))
        throw new Error('Invalid reciprocal link: ' + id);
      const overlap = axes.map(
        (k) => Math.min(max[k], target.bounds.max[k]) - Math.max(min[k], target.bounds.min[k]),
      );
      if (overlap.some((n) => n < 0) || overlap.filter((n) => n === 0).length !== 1)
        throw new Error('Expected a shared face: ' + id);
    }
    for (const other of active) {
      if (
        other.id > id &&
        axes.every((k) => min[k] < other.bounds.max[k] && max[k] > other.bounds.min[k])
      )
        throw new Error('Overlapping regions: ' + id + ' and ' + other.id);
    }
  }
}
