import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { discoveryId, insightId, puzzleId } from '../../src/contracts';
import {
  SimulationClock,
  TypedEventBus,
  createContentService,
  parseContent,
  type ContentFile,
} from '../../src/core';
import { DiscoveryEngine } from '../../src/discovery';
import { basinMarkers, basinStones } from '../../src/world/basin-sites';
import layout from '../../public/streamed/world.json';
import { validateContentGraph } from '../validators/content-graph';
import { listFiles, repoRoot } from '../validators/fs-utils';
import { survey } from '../world-editor/survey';

function loadMainBundle() {
  const files: ContentFile[] = listFiles('content', (p) => p.endsWith('.json')).map((path) => ({
    path,
    data: JSON.parse(readFileSync(join(repoRoot, path), 'utf8')) as unknown,
  }));
  return parseContent(files, 'main');
}

function loadSurvey() {
  const tiles = layout.tiles.map((t) => {
    const buf = readFileSync(join(repoRoot, 'public/streamed', t.file));
    return {
      ...t,
      heights: new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4),
    };
  });
  return survey(tiles);
}

function isBlockedByBasinStone(x: number, z: number): boolean {
  return basinStones.some(([[u, sy, v], [w, sh, d], yaw]) => {
    // Deep submerged stones can be swum over freely.
    if (sy + 0.8 * sh < -1.5) return false;
    const dx = (x - u) * Math.cos(yaw) - (z - v) * Math.sin(yaw);
    const dz = (x - u) * Math.sin(yaw) + (z - v) * Math.cos(yaw);
    return Math.abs(dx) < w / 2 + 0.3 && Math.abs(dz) < d / 2 + 0.3;
  });
}

function reachableCellsFromSpawn(
  sample: (x: number, z: number) => number | null,
  spawn: readonly [number, number, number],
): Set<string> {
  const startX = Math.round(spawn[0] / 2) * 2;
  const startZ = Math.round(spawn[2] / 2) * 2;
  const key = (x: number, z: number) => `${String(x)},${String(z)}`;
  const visited = new Set<string>([key(startX, startZ)]);
  const queue: [number, number][] = [[startX, startZ]];
  const dirs: readonly [number, number][] = [
    [2, 0],
    [-2, 0],
    [0, 2],
    [0, -2],
  ];

  while (queue.length > 0) {
    const current = queue.shift();
    if (!current) break;
    const [cx, cz] = current;
    const cy = sample(cx, cz);
    if (cy === null) continue;
    for (const [dx, dz] of dirs) {
      const nx = cx + dx;
      const nz = cz + dz;
      if (nx < -128 || nx > 126 || nz < -256 || nz > 126) continue;
      const nextKey = key(nx, nz);
      if (visited.has(nextKey)) continue;
      const ny = sample(nx, nz);
      if (ny === null || isBlockedByBasinStone(nx, nz)) continue;
      // 45° walkable limit (2 m height change over 2 m grid pitch) or swimmable water column.
      const swimmable = cy < -0.85 && ny < -0.85;
      const walkable = Math.abs(ny - cy) <= 2.0;
      if (swimmable || walkable) {
        visited.add(nextKey);
        queue.push([nx, nz]);
      }
    }
  }
  return visited;
}

describe('focus-area placements and reachability (T-M2-A3-30)', () => {
  it('passes schema and strict mystery-graph validation with zero errors or warnings', () => {
    const { bundle, issues } = loadMainBundle();
    expect(issues).toEqual([]);
    const report = validateContentGraph(bundle);
    expect(report.errors).toEqual([]);
    expect(report.warnings).toEqual([]);
  });

  it('grounds every Arrival Basin discovery on A2 final terrain, clear of outcrops and reachable from spawn', () => {
    const { bundle } = loadMainBundle();
    const { sample } = loadSurvey();
    const region = bundle.regions.find((r) => r.id === 'arrival_basin');
    expect(region?.spawn).toBeDefined();
    if (!region?.spawn) return;

    const visited = reachableCellsFromSpawn(sample, region.spawn);
    const basinDiscoveries = bundle.discoveries.filter(
      (d) => d.region === 'arrival_basin' && !d.deprecated,
    );
    expect(basinDiscoveries.length).toBeGreaterThanOrEqual(16);

    for (const d of basinDiscoveries) {
      expect(d.location, `${d.id} must define a location`).toBeDefined();
      if (!d.location) continue;
      const [x, y, z] = d.location.position;

      // Inside authored region bounds.
      expect(x, `${d.id} X in bounds`).toBeGreaterThanOrEqual(region.bounds.min[0]);
      expect(x, `${d.id} X in bounds`).toBeLessThanOrEqual(region.bounds.max[0]);
      expect(y, `${d.id} Y in bounds`).toBeGreaterThanOrEqual(region.bounds.min[1]);
      expect(y, `${d.id} Y in bounds`).toBeLessThanOrEqual(region.bounds.max[1]);
      expect(z, `${d.id} Z in bounds`).toBeGreaterThanOrEqual(region.bounds.min[2]);
      expect(z, `${d.id} Z in bounds`).toBeLessThanOrEqual(region.bounds.max[2]);

      // Grounded on the baked terrain surface within sub-millimetre tolerance.
      const ground = sample(x, z);
      expect(ground, `${d.id} must lie on streamed terrain`).not.toBeNull();
      if (ground !== null) {
        expect(Math.abs(y - ground), `${d.id} Y drift against baked terrain`).toBeLessThan(0.001);
      }

      // If anchored on an A2 basinMarkers placement, exact X/Y/Z agreement.
      const marker = basinMarkers.placements.find(
        (p) => p.position[0] === x && p.position[2] === z,
      );
      if (marker) {
        expect(Math.abs(y - marker.position[1]), `${d.id} matches ${marker.id}`).toBeLessThan(
          0.001,
        );
      }

      // No stone outcrop overlaps the discovery pivot.
      for (const [[u, , v], [w, , depth], yaw] of basinStones) {
        const dx = (x - u) * Math.cos(yaw) - (z - v) * Math.sin(yaw);
        const dz = (x - u) * Math.sin(yaw) + (z - v) * Math.cos(yaw);
        const insideStone = Math.abs(dx) < w / 2 + 0.25 && Math.abs(dz) < depth / 2 + 0.25;
        expect(insideStone, `${d.id} must not sit inside outcrop at [${u}, ${v}]`).toBe(false);
      }

      // Comfortable interaction radius for InteractionSystem aiming and proximity checks.
      expect(d.location.radius, `${d.id} interaction radius`).toBeGreaterThanOrEqual(4);

      // Reachable by continuous walk/swim traversal from spawn.
      const gx = Math.round(x / 2) * 2;
      const gz = Math.round(z / 2) * 2;
      expect(visited.has(`${String(gx)},${String(gz)}`), `${d.id} reachable from spawn`).toBe(true);
    }
  });

  it('grounds every Arrival Basin structure on baked terrain inside region bounds', () => {
    const { bundle } = loadMainBundle();
    const { sample } = loadSurvey();
    const region = bundle.regions.find((r) => r.id === 'arrival_basin');
    expect(region).toBeDefined();
    if (!region) return;

    const basinStructures = bundle.structures.filter(
      (s) => s.region === 'arrival_basin' && !s.deprecated,
    );
    expect(basinStructures.length).toBeGreaterThanOrEqual(5);

    for (const s of basinStructures) {
      expect(s.position, `${s.id} must define a position`).toBeDefined();
      if (!s.position) continue;
      const [x, y, z] = s.position;
      const ground = sample(x, z);
      expect(ground, `${s.id} must lie on streamed terrain`).not.toBeNull();
      if (ground !== null) {
        expect(Math.abs(y - ground), `${s.id} Y drift against baked terrain`).toBeLessThan(0.001);
      }
      expect(x).toBeGreaterThanOrEqual(region.bounds.min[0]);
      expect(x).toBeLessThanOrEqual(region.bounds.max[0]);
      expect(z).toBeGreaterThanOrEqual(region.bounds.min[2]);
      expect(z).toBeLessThanOrEqual(region.bounds.max[2]);
    }
  });

  it('allows earning both Arrival Basin Layer A insights through real discovery connections and puzzle solution', () => {
    const { bundle } = loadMainBundle();
    const content = createContentService(bundle);

    // Path 1: earn both insights purely via journal connections.
    const engineA = new DiscoveryEngine({
      content,
      bus: new TypedEventBus(),
      clock: new SimulationClock(),
    });
    expect(engineA.record(discoveryId('basin_hollow_sounding'))).toBe(true);
    expect(engineA.record(discoveryId('basin_gravity_reading'))).toBe(true);
    expect(
      engineA.proposeConnection([
        discoveryId('basin_hollow_sounding'),
        discoveryId('basin_gravity_reading'),
      ]),
    ).toBe(insightId('ins_hollow_world'));

    expect(engineA.record(discoveryId('basin_split_blade_arches'))).toBe(true);
    expect(engineA.record(discoveryId('basin_coastal_glyphs'))).toBe(true);
    expect(
      engineA.proposeConnection([
        discoveryId('basin_split_blade_arches'),
        discoveryId('basin_coastal_glyphs'),
      ]),
    ).toBe(insightId('ins_harmonic_grammar'));

    // Path 2: puzzle solution earns ins_harmonic_grammar without requiring prior insights (D-006).
    const engineB = new DiscoveryEngine({
      content,
      bus: new TypedEventBus(),
      clock: new SimulationClock(),
    });
    expect(engineB.notifyPuzzleSolved(puzzleId('puz_basin_upper_conduit'))).toEqual([
      insightId('ins_harmonic_grammar'),
    ]);
    expect(engineB.hasInsight(insightId('ins_harmonic_grammar'))).toBe(true);
  });
});
