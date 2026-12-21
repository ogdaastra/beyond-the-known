import { expect, it } from 'vitest';
import { basinMarkers, basinPatches, basinStones } from '../../../src/world/basin-sites';
import { exportPlacements, type Marker } from '../placements';
import { groundHeight, meshTerrain } from '../../../src/world/terrain/mesh';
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

it('grounds four plant batches along the approach, shore and both dive shelves', () => {
  const upland = meshTerrain(new Float32Array(bake(0, 0).buffer), 'full');
  const used = new Set<string>();
  expect(basinPatches).toHaveLength(4);
  for (const [index, patch] of basinPatches.entries()) {
    expect(new Set(patch.map((site) => site.form)).size).toBe(1);
    const [cx, , cz] = patch[0].foot;
    for (const {
      foot: [x, y, z],
      height,
      yaw,
    } of patch) {
      // The survey snaps to two-metre vertices. Between those vertices
      // the new upland banks must match the exact baked ground triangle.
      if (index === 0 && (x % 2 || z % 2)) {
        expect([cx, cz].map((v) => Math.floor(v / 128))).toEqual([0, 0]);
        expect(groundHeight(upland, x, z)).toBe(y);
      } else expect(sample(x, z)).toBe(y);
      expect(Math.floor(x / 128)).toBe(Math.floor(cx / 128));
      expect(Math.floor(z / 128)).toBe(Math.floor(cz / 128));
      if (index < 2) expect(y).toBeGreaterThan(0);
      else expect(y + height).toBeLessThan(-2);
      expect(height).toBeGreaterThanOrEqual(0.15);
      expect(height).toBeLessThanOrEqual(3);
      expect(yaw).toBeGreaterThanOrEqual(0);
      expect(yaw).toBeLessThan(Math.PI * 2);
      for (const {
        position: [u, , v],
      } of basinMarkers.placements)
        expect(Math.hypot(x - u, z - v)).toBeGreaterThanOrEqual(2);
      for (const [[u, , v], [w, , d], angle] of basinStones) {
        const dx = (x - u) * Math.cos(angle) - (z - v) * Math.sin(angle);
        const dz = (x - u) * Math.sin(angle) + (z - v) * Math.cos(angle);
        if (Math.abs(dx) < w / 2 && Math.abs(dz) < d / 2)
          throw new Error('Plant inside stone at ' + [x, z].join(','));
      }
      const key = [x, z].join(',');
      expect(used.has(key)).toBe(false);
      used.add(key);
    }
  }
});

it('steps from one planted lip to the next with the trench still open between them', () => {
  const lips = [
    [-58, -24, -12],
    [-56, -34, -14],
    [-68, -34, -17],
  ] as const;
  for (const [x, z, depth] of lips) {
    const nearby = (a: number, b: number) => Math.hypot(x - a, z - b) <= 3;
    expect(sample(x, z)).toBeCloseTo(depth, 0);
    const plants = basinPatches.flat().filter(({ foot: [u, , v] }) => nearby(u, v));
    expect(plants.length).toBeGreaterThanOrEqual(3);
    expect(basinStones.some(([[u, , v]]) => nearby(u, v))).toBe(true);
  }
  expect(sample(-62, -32)).toBeLessThan(-29);
});
