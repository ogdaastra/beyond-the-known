import { expect, it } from 'vitest';
import { basinMarkers, basinPatches } from '../../../src/world/basin-sites';
import { exportPlacements, type Marker } from '../placements';
import { survey } from '../survey';
import layout from '../../../public/streamed/world.json';
import region from '../../../content/regions/arrival_basin.json';
import { bake } from './basin';

const { sample } = survey(
  layout.tiles.map((t) => ({ ...t, heights: new Float32Array(bake(t.x, t.z).buffer) })),
);

it('round trips the grounded marker set through the editor with the authored spawn', () => {
  const markers = basinMarkers.placements.map<Marker>(({ id, kind, position, yawDegrees }) => {
    const [x, y, z] = position;
    expect(sample(x, z)).toBe(y);
    return { id, kind, position: [x, y, z], yaw: String(yawDegrees) };
  });
  const start = markers.find((m) => m.id === basinMarkers.spawn);
  if (!start) throw new Error('Missing pad');
  expect(start.position).toEqual(region.spawn);
  expect(markers).toHaveLength(14);
  expect(exportPlacements(region.id, markers, start)).toEqual(basinMarkers);
});

it('keeps two compact dry patches clear of marker pivots and limits instanced draws', () => {
  const used = new Set<string>();
  for (const patch of basinPatches) {
    expect(new Set(patch.map((site) => site.form)).size).toBeLessThanOrEqual(2);
    const [cx, , cz] = patch[0].foot;
    for (const {
      foot: [x, y, z],
      height,
      yaw,
    } of patch) {
      expect(sample(x, z)).toBe(y);
      expect(y).toBeGreaterThan(0);
      expect(Math.hypot(x - cx, z - cz)).toBeLessThan(11);
      expect(height).toBeGreaterThanOrEqual(0.15);
      expect(height).toBeLessThanOrEqual(0.6);
      expect(yaw).toBeGreaterThanOrEqual(0);
      expect(yaw).toBeLessThan(Math.PI * 2);
      for (const {
        position: [u, , v],
      } of basinMarkers.placements)
        expect(Math.hypot(x - u, z - v)).toBeGreaterThanOrEqual(2);
      used.add([x, z].join(','));
    }
  }
  expect(used.size).toBe(16);
});
