import type { RegionDefinition } from '../../src/contracts';
import { gapTo, regionOf } from '../../src/world/patches';

const axes = [0, 1, 2] as const;
/** Metres between the points at which borders are looked for. */
const PITCH = 8;

/** Offline checks for the shapes that WorldService.regionAt goes by. */
export function validateRegions(definitions: readonly RegionDefinition[]) {
  const active = definitions.filter((r) => !r.deprecated);
  const ids = new Map(active.map((r) => [r.id, r]));
  if (ids.size !== active.length) throw new Error('Duplicate region');
  for (const { id, bounds, patches, spawn, adjacent } of active) {
    const { min, max } = bounds;
    for (const k of axes) {
      // The rooms under the trench go down a long way. Nothing goes up as far.
      const [low, high] = k === 1 ? [-1024, 512] : [-768, 768];
      if (min[k] >= max[k] || min[k] < low || max[k] > high)
        throw new Error('Invalid grid bounds: ' + id);
      if (spawn && (spawn[k] < min[k] || spawn[k] >= max[k]))
        throw new Error('Spawn outside bounds: ' + id);
    }
    if (spawn && regionOf(active, ...spawn)?.id !== id)
      throw new Error('Spawn in another region: ' + id);
    for (const [x, z] of patches ?? [])
      if (x < min[0] || x > max[0] || z < min[2] || z > max[2])
        throw new Error('Patch outside bounds: ' + id);
    if (new Set(adjacent).size !== adjacent.length) throw new Error('Repeated neighbour: ' + id);
    for (const other of adjacent) {
      const target = ids.get(other);
      if (!target || other === id || !target.adjacent.includes(id))
        throw new Error('Invalid reciprocal link: ' + id);
    }
  }
  const touching = bordersOf(active);
  for (const a of active)
    for (const b of active) {
      if (b.id <= a.id) continue;
      if (a.adjacent.includes(b.id)) {
        if (!touching(a, b)) throw new Error(`Expected a shared border: ${a.id} and ${b.id}`);
      } else if (
        !a.patches &&
        !b.patches &&
        axes.every((k) => a.bounds.min[k] < b.bounds.max[k] && a.bounds.max[k] > b.bounds.min[k])
      )
        throw new Error('Overlapping regions: ' + a.id + ' and ' + b.id);
    }
}

function bordersOf(active: readonly RegionDefinition[]) {
  const met = new Set<string>();
  const above = active.filter((r) => r.patches && !r.under);
  const key = (a: string, b: string) => (a < b ? `${a} ${b}` : `${b} ${a}`);
  if (above.length)
    for (let x = -768; x < 768; x += PITCH) {
      let last = '';
      for (let z = -768; z < 768; z += PITCH) {
        const here = regionOf(above, x, 0, z)?.id ?? '';
        if (last && here && last !== here) met.add(key(last, here));
        last = here;
        for (const deep of active) {
          if (!deep.under) continue;
          // Some lie over it. Others meet it from the side, a long way down.
          const gap = gapTo(deep, x, z);
          const beside = regionOf(above, x, deep.bounds.min[1] + 20, z);
          if (gap < 0 && here) met.add(key(deep.id, here));
          else if (gap >= 0 && gap < 2 * PITCH && beside) met.add(key(deep.id, beside.id));
        }
      }
    }
  return (a: RegionDefinition, b: RegionDefinition): boolean => {
    if (a.patches && b.patches) return met.has(key(a.id, b.id));
    // Two boxes share one whole face, and nothing else.
    const overlap = axes.map(
      (k) =>
        Math.min(a.bounds.max[k], b.bounds.max[k]) - Math.max(a.bounds.min[k], b.bounds.min[k]),
    );
    return !overlap.some((n) => n < 0) && overlap.filter((n) => n === 0).length === 1;
  };
}
