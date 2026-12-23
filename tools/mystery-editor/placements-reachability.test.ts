import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { discoveryId, insightId, puzzleId, type ContentBundle } from '../../src/contracts';
import {
  SimulationClock,
  TypedEventBus,
  createContentService,
  parseContent,
  type ContentFile,
} from '../../src/core';
import { DiscoveryEngine } from '../../src/discovery';
import { basinMarkers, basinStones } from '../../src/world/basin-sites';
import { basinPassage } from '../../src/world/entrance';
import { shelfPassages } from '../../src/world/shelf-passages';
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

/** Ways of living that need air. */
const onLand: ReadonlySet<string> = new Set([
  'burrows',
  'wades',
  'comes_with_rain',
  'soars',
  'swarms',
  'drifts',
  'stands_ground',
]);

/** They live on and between the stones of the city, which are not part of the survey. */
const onStone: ReadonlySet<string> = new Set([
  'crosses_courts',
  'climbs_stone',
  'grazes_in_line',
  'rides_warm_air',
]);

/** Finds made by scanning an animal that moves. Their place is wherever its species lives. */
const wandering = (bundle: ContentBundle) =>
  new Set(bundle.creatures.flatMap(({ habit, scanDiscovery }) => (habit ? [scanDiscovery] : [])));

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
      if (nx < -128 || nx > 382 || nz < -256 || nz > 254) continue;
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

describe('focus-area placements and reachability', () => {
  it('passes schema and strict mystery-graph validation with zero errors or warnings', () => {
    const { bundle, issues } = loadMainBundle();
    expect(issues).toEqual([]);
    const report = validateContentGraph(bundle);
    expect(report.errors).toEqual([]);
    expect(report.warnings).toEqual([]);
  });

  it('grounds every Arrival Basin discovery on the final terrain, clear of outcrops and reachable from spawn', () => {
    const { bundle } = loadMainBundle();
    const { sample } = loadSurvey();
    const region = bundle.regions.find((r) => r.id === 'arrival_basin');
    expect(region?.spawn).toBeDefined();
    if (!region?.spawn) return;

    const visited = reachableCellsFromSpawn(sample, region.spawn);
    const basinDiscoveries = bundle.discoveries.filter(
      (d) => d.region === 'arrival_basin' && !d.deprecated && !wandering(bundle).has(d.id),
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

      // If anchored on a basinMarkers placement, exact X/Y/Z agreement.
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

  it('gives every animal of the land and the air a place that suits it, within reach', () => {
    const { bundle } = loadMainBundle();
    const { sample } = loadSurvey();
    const spawn = bundle.regions.find((r) => r.id === 'arrival_basin')?.spawn;
    if (!spawn) throw new Error('No spawn');
    const visited = reachableCellsFromSpawn(sample, spawn);
    const alive = bundle.creatures.filter(
      ({ habit, deprecated }) => habit && !deprecated && onLand.has(habit),
    );
    expect(alive).toHaveLength(onLand.size);
    const ground = (x: number, z: number) => {
      const y = sample(Math.round(x / 2) * 2, Math.round(z / 2) * 2);
      if (y === null) throw new Error(`No ground at ${String(x)}, ${String(z)}`);
      return y;
    };

    for (const { id, habit, grounds = [], round = [], roosts = [], regions } of alive) {
      expect(grounds.length, `${id} lives somewhere`).toBeGreaterThan(0);
      for (const { at, radius } of grounds) {
        const [x, y, z] = at;
        const name = `${id} at ${String(x)}, ${String(z)}`;
        const home = bundle.regions.find(
          ({ bounds: { min, max } }) => x >= min[0] && x < max[0] && z >= min[2] && z < max[2],
        );
        expect(regions, name).toContain(home?.id);
        const here = ground(x, z);
        if (habit === 'soars') {
          expect(y - Math.max(0, here), `${name} is high up`).toBeGreaterThan(12);
          continue;
        }
        if (habit === 'wades') {
          expect(here, `${name} sleeps out of its depth`).toBeLessThan(-3);
          continue;
        }
        expect(Math.abs(y - here), `${name} is on the ground`).toBeLessThan(0.7);
        const key = `${String(Math.round(x / 2) * 2)},${String(Math.round(z / 2) * 2)}`;
        expect(visited.has(key), `${name} can be reached`).toBe(true);
        for (let i = 0; i < 8; i++) {
          const edge = ground(x + Math.sin(i * 0.785) * radius, z + Math.cos(i * 0.785) * radius);
          expect(edge, `${name} stays dry`).toBeGreaterThan(-0.1);
          expect(Math.abs(edge - here) / radius, `${name} is not a cliff`).toBeLessThan(0.45);
        }
      }
      if (habit === 'wades') {
        const beds = round.map(([x, , z]) => ground(x, z));
        expect(beds[0], `${id} starts out in the sea`).toBeLessThan(-3);
        expect(beds.filter((y) => y > 0.2).length, `${id} walks a beach`).toBeGreaterThan(6);
        expect(Math.max(...beds), `${id} keeps to the shore`).toBeLessThan(1.2);
      }
      for (const [x, y, z] of roosts) {
        expect(Math.abs(y - ground(x, z)), `${id} roosts on rock`).toBeLessThan(3);
        expect(y, `${id} roosts high`).toBeGreaterThan(8);
      }
    }
  });

  it('gives every animal that moves real water to live in, within reach', () => {
    const { bundle } = loadMainBundle();
    const { sample } = loadSurvey();
    const spawn = bundle.regions.find((r) => r.id === 'arrival_basin')?.spawn;
    if (!spawn) throw new Error('No spawn');
    const visited = reachableCellsFromSpawn(sample, spawn);
    const alive = bundle.creatures.filter(
      ({ habit, deprecated }) =>
        habit && !deprecated && !onLand.has(habit) && !onStone.has(habit) && habit !== 'veils',
    );
    expect(alive).toHaveLength(9);

    for (const { id, habit, grounds = [], round = [], regions } of alive) {
      const rooted = ['furls', 'keeps_ground', 'gnaws_hulls', 'circles_at_night'].includes(
        habit ?? '',
      );
      const places = [...grounds.map(({ at }) => at), ...round];
      expect(places.length, `${id} lives somewhere`).toBeGreaterThan(0);
      for (const [x, y, z] of places) {
        const name = `${id} at ${String(x)}, ${String(z)}`;
        const home = bundle.regions.find(
          ({ bounds: { min, max } }) => x >= min[0] && x < max[0] && z >= min[2] && z < max[2],
        );
        expect(regions, name).toContain(home?.id);
        expect(y, `${name} is in the sea`).toBeLessThan(-1);
        const [gx, gz] = [Math.round(x / 2) * 2, Math.round(z / 2) * 2];
        const bed = sample(gx, gz);
        if (bed === null) throw new Error(`${name} has no sea bed`);
        // Some are set down on the bed, or keep off it by themselves. The rest need open water.
        expect(bed, `${name} is above the bed`).toBeLessThan(rooted ? -4 : y - 2);
        expect(visited.has(`${String(gx)},${String(gz)}`), `${name} can be reached`).toBe(true);
      }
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
    expect(basinStructures.length).toBeGreaterThanOrEqual(9);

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

  it('maintains symmetric relatedDiscoveries links across the main content bundle', () => {
    const { bundle } = loadMainBundle();
    const byId = new Map(bundle.discoveries.map((d) => [d.id, d]));
    for (const d of bundle.discoveries) {
      for (const related of d.relatedDiscoveries) {
        const peer = byId.get(related);
        expect(peer, `${d.id} related discovery ${related} exists`).toBeDefined();
        expect(
          peer?.relatedDiscoveries.includes(d.id),
          `${related} should reciprocally reference ${d.id}`,
        ).toBe(true);
      }
    }
  });

  it('allows earning every insight via each authored connection and solution route', () => {
    const { bundle } = loadMainBundle();
    const content = createContentService(bundle);
    const discById = new Map(bundle.discoveries.map((d) => [d.id, d]));

    const recordWithPrereqs = (engine: DiscoveryEngine, id: string): void => {
      if (engine.isRecorded(discoveryId(id))) return;
      const def = discById.get(id);
      expect(def, `discovery ${id} exists`).toBeDefined();
      for (const pre of def?.prerequisites ?? []) recordWithPrereqs(engine, pre);
      expect(engine.record(discoveryId(id)), `record ${id}`).toBe(true);
    };

    expect(bundle.discoveries.length).toBeGreaterThanOrEqual(29);
    expect(bundle.puzzles.length).toBeGreaterThanOrEqual(2);
    expect(bundle.insights.length).toBeGreaterThanOrEqual(5);

    const rev1 = bundle.insights.find((i) => i.id === 'ins_rev1_downward_instrument');
    expect(rev1, 'First Revelation exists').toBeDefined();
    expect(rev1?.recontextualizes).toHaveLength(5);
    for (const recon of rev1?.recontextualizes ?? []) {
      expect(discById.get(recon.discovery)?.region).toBe('arrival_basin');
    }

    for (const def of bundle.insights) {
      if (def.deprecated) continue;
      for (const trigger of def.earnedBy) {
        const engine = new DiscoveryEngine({
          content,
          bus: new TypedEventBus(),
          clock: new SimulationClock(),
        });
        if (trigger.kind === 'connection') {
          for (const d of trigger.discoveries) recordWithPrereqs(engine, d);
          expect(engine.proposeConnection(trigger.discoveries.map((d) => discoveryId(d)))).toBe(
            insightId(def.id),
          );
        } else if (trigger.kind === 'solution') {
          // Knowledge-free: the puzzle solution works with zero prior discoveries/insights.
          expect(engine.notifyPuzzleSolved(puzzleId(trigger.puzzle))).toContain(insightId(def.id));
        }
        expect(engine.hasInsight(insightId(def.id))).toBe(true);
      }
    }
  });

  it('grounds Submerged Ruins discoveries and structures on #174 shelf terrain reachable by swimming from spawn', () => {
    const { bundle } = loadMainBundle();
    const { sample } = loadSurvey();
    const basin = bundle.regions.find((r) => r.id === 'arrival_basin');
    const ruins = bundle.regions.find((r) => r.id === 'submerged_ruins');
    expect(basin?.spawn).toBeDefined();
    expect(ruins).toBeDefined();
    if (!basin?.spawn || !ruins) return;

    const visited = reachableCellsFromSpawn(sample, basin.spawn);
    const ruinsDiscoveries = bundle.discoveries.filter(
      (d) => d.region === 'submerged_ruins' && !d.deprecated,
    );
    expect(ruinsDiscoveries.length).toBeGreaterThanOrEqual(10);

    for (const d of ruinsDiscoveries) {
      expect(d.location, `${d.id} must define a location`).toBeDefined();
      if (!d.location) continue;
      const [x, y, z] = d.location.position;

      expect(x, `${d.id} X in bounds`).toBeGreaterThanOrEqual(ruins.bounds.min[0]);
      expect(x, `${d.id} X in bounds`).toBeLessThanOrEqual(ruins.bounds.max[0]);
      expect(y, `${d.id} underwater`).toBeLessThan(0);
      expect(y, `${d.id} Y in bounds`).toBeGreaterThanOrEqual(ruins.bounds.min[1]);
      expect(z, `${d.id} Z in bounds`).toBeGreaterThanOrEqual(ruins.bounds.min[2]);
      expect(z, `${d.id} Z in bounds`).toBeLessThanOrEqual(ruins.bounds.max[2]);
      expect(d.location.radius, `${d.id} interaction radius`).toBeGreaterThanOrEqual(4);

      const ground = sample(x, z);
      expect(ground, `${d.id} lies on streamed shelf terrain`).not.toBeNull();
      if (ground !== null) {
        if (d.type === 'organism') {
          // Pelagic swimmers hover slightly above the lower shelf floor.
          expect(y - ground, `${d.id} hovers cleanly above floor`).toBeGreaterThanOrEqual(0);
          expect(y - ground, `${d.id} stays close to shelf floor`).toBeLessThanOrEqual(2);
        } else {
          expect(Math.abs(y - ground), `${d.id} Y drift against shelf terrain`).toBeLessThan(0.001);
        }
      }

      const gx = Math.round(x / 2) * 2;
      const gz = Math.round(z / 2) * 2;
      expect(visited.has(`${String(gx)},${String(gz)}`), `${d.id} reachable from basin spawn`).toBe(
        true,
      );
    }

    const ruinsStructures = bundle.structures.filter(
      (s) => s.region === 'submerged_ruins' && !s.deprecated,
    );
    expect(ruinsStructures).toHaveLength(4);
    for (const s of ruinsStructures) {
      expect(s.position).toBeDefined();
      if (!s.position) continue;
      const [x, y, z] = s.position;
      const ground = sample(x, z);
      expect(ground).not.toBeNull();
      if (ground !== null) {
        expect(Math.abs(y - ground), `${s.id} grounded on shelf`).toBeLessThan(0.001);
      }
    }

    const drifter = bundle.creatures.find((c) => c.id === 'ruins_phase_drifter');
    expect(drifter?.regions).toContain('submerged_ruins');
    expect(drifter?.scanDiscovery).toBe('ruins_phase_drifters');

    // Every creature entry links to a live discovery inside one of its declared regions.
    const discById = new Map(bundle.discoveries.map((d) => [d.id, d]));
    for (const creature of bundle.creatures) {
      if (creature.deprecated) continue;
      // A species with a habit has a body built in code, in src/wildlife/bodies.ts.
      if (!creature.habit)
        expect(creature.model, `${creature.id} model path`).toMatch(/^models\/creatures\/.+\.glb$/);
      expect(creature.scanDiscovery, `${creature.id} scanDiscovery`).toBeDefined();
      if (creature.scanDiscovery) {
        const linked = discById.get(creature.scanDiscovery);
        expect(linked && !linked.deprecated, `${creature.id} linked discovery is live`).toBe(true);
        expect(
          creature.regions.includes(linked?.region ?? ''),
          `${creature.id} region matches scanDiscovery region`,
        ).toBe(true);
      }
    }

    // Verify depth-1 prerequisite on ruins_deep_signal_clarity.
    const content = createContentService(bundle);
    const engine = new DiscoveryEngine({
      content,
      bus: new TypedEventBus(),
      clock: new SimulationClock(),
    });
    expect(engine.record(discoveryId('ruins_deep_signal_clarity'))).toBe(false);
    expect(engine.record(discoveryId('basin_subterranean_hum'))).toBe(true);
    expect(engine.record(discoveryId('ruins_deep_signal_clarity'))).toBe(true);
  });

  it('keeps Chain 1 reachable across passages, approach points and insight connections', () => {
    const { bundle } = loadMainBundle();
    const { sample } = loadSurvey();
    const basin = bundle.regions.find((r) => r.id === 'arrival_basin');
    expect(basin?.spawn).toBeDefined();
    if (!basin?.spawn) return;

    const visited = reachableCellsFromSpawn(sample, basin.spawn);

    // Every submerged passage entry and open-water exit is reachable by swimming from spawn.
    const passages = [
      { name: 'basin-east', position: basinPassage },
      ...shelfPassages.map((p) => ({ name: p.name, position: p.position })),
    ];
    for (const passage of shelfPassages) {
      const [px, , pz] = passage.position;
      expect(
        visited.has(`${String(Math.round(px / 2) * 2)},${String(Math.round(pz / 2) * 2)}`),
        `${passage.name} south mouth reachable`,
      ).toBe(true);
      expect(
        visited.has(`${String(Math.round(px / 2) * 2)},${String(Math.round((pz - 10) / 2) * 2)}`),
        `${passage.name} north exit reachable`,
      ).toBe(true);
    }

    // No discovery or structure sits inside a passage wall footprint, and every live approach point is clear.
    for (const d of bundle.discoveries) {
      if (d.deprecated || !d.location) continue;
      const [x, , z] = d.location.position;
      for (const passage of passages) {
        const [px, , pz] = passage.position;
        const inShellZ = z <= pz + 0.5 && z >= pz - 10.5;
        const inWallX = Math.abs(x - px) >= 1.8 && Math.abs(x - px) <= 5.0;
        expect(inShellZ && inWallX, `${d.id} must not overlap ${passage.name} passage wall`).toBe(
          false,
        );
      }

      if (d.trigger !== 'proximity') {
        const approachX = d.trigger === 'interact' && d.region === 'submerged_ruins' ? x + 2.1 : x;
        const approachZ = d.trigger === 'interact' && d.region === 'submerged_ruins' ? z : z + 2.25;
        expect(
          sample(Math.round(approachX / 2) * 2, Math.round(approachZ / 2) * 2),
          `${d.id} approach point sits on streamed terrain`,
        ).not.toBeNull();
        expect(
          isBlockedByBasinStone(approachX, approachZ),
          `${d.id} approach point must not sit inside a stone outcrop`,
        ).toBe(false);
      }
    }

    // Connection sets are globally unique across all insights and backed by supportedBy.
    const seenConnections = new Map<string, string>();
    for (const insight of bundle.insights) {
      if (insight.deprecated) continue;
      const supported = new Set(insight.supportedBy);
      for (const trigger of insight.earnedBy) {
        if (trigger.kind !== 'connection') continue;
        for (const id of trigger.discoveries) {
          expect(
            supported.has(id),
            `${insight.id} connection member ${id} should appear in supportedBy`,
          ).toBe(true);
        }
        const key = [...trigger.discoveries].sort().join('+');
        expect(
          seenConnections.has(key),
          `duplicate connection set "${key}" between ${seenConnections.get(key) ?? ''} and ${insight.id}`,
        ).toBe(false);
        seenConnections.set(key, insight.id);
      }
    }
  });

  it('verifies the revelation overlook drop, valve bench and central look-back sightline', () => {
    const { bundle } = loadMainBundle();
    const { sample } = loadSurvey();

    const sluice = bundle.discoveries.find((d) => d.id === 'ruins_flooded_sluice_gate');
    expect(sluice?.location?.position).toEqual([-18, -26, -224]);

    // Flat 4 m bench at -26 m for ShelfControl and valve approach from the east.
    for (const x of [-16, -18, -20]) {
      expect(sample(x, -224), `sluice bench at X=${String(x)}`).toBeCloseTo(-26, 3);
    }

    // Sheer unobstructed due-west drop from the shelf lip (X=-20, 2 m past the retracted shutter) into the -52.7 m abyssal cut.
    expect(sample(-24, -224) ?? 0).toBeLessThan(-40);
    expect(sample(-30, -224) ?? 0).toBeLessThan(-52);
    for (let x = -20; x >= -30; x -= 2) {
      const t = (-20 - x) / 10;
      const rayY = -24.4 + (-50 - -24.4) * t;
      const ground = sample(x, -224);
      expect(ground).not.toBeNull();
      if (ground !== null) {
        expect(rayY - ground, `overlook ray clearance at X=${String(x)}`).toBeGreaterThan(1.0);
      }
    }

    // Central Bench 2 -> Bench 1 upward look-back sightline stays unobstructed between the buttresses.
    for (let z = -224; z <= -176; z += 2) {
      const t = (z - -224) / 48;
      const rayY = -24.4 + (-10.5 - -24.4) * t;
      const ground = sample(0, z);
      expect(ground).not.toBeNull();
      if (ground !== null) {
        expect(rayY - ground, `central look-back clearance at Z=${String(z)}`).toBeGreaterThan(0.5);
      }
    }
  });
});
