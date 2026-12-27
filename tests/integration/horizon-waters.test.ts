import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { beforeAll, describe, expect, it } from 'vitest';
import { regionDefinitionSchema, type PhysicsService, type Vec3 } from '../../src/contracts';
import { Anchorages, CHARTED } from '../../src/expedition/anchorages';
import { Horizon, type Helm, type Sea, type VoyageTraits } from '../../src/expedition/horizon';
import { sections } from '../../src/expedition/horizon-plan';
import { away } from '../../src/expedition/strider';
import { createRapierPhysics } from '../../src/physics';
import { CHUNK_SIZE } from '../../src/world/chunk-grid';
import { readTile } from '../../src/world/terrain/decode';
import { Ground } from '../../src/world/terrain/ground';
import { regionOf } from '../../src/world/patches';
import { survey } from '../../tools/terrain/reach';

/** Where she is found, in the bay below the landing. */
const BAY: Vec3 = [-30, 0, -60];
const BEAM = 2 * Math.max(...sections.map(({ half }) => half));

const { west: WEST, north: NORTH, wide: WIDE, deep: DEEP } = CHARTED;
const traits: VoyageTraits = { depth: 340, speed: 9, drain: 0.5, noise: 1 };
const on = { drive: true, pumps: true, sound: true, aboard: true };
const helm = (forward: number, right = 0, rise = 0): Helm => ({
  ...{ forward, right, rise, fast: false, quiet: false },
});
const clamp = (x: number) => Math.max(-1, Math.min(1, x));

/** Shores that she can lie off, and how far from dry land she then is, in metres. */
const shores = [
  { name: 'the beach below the landing', region: 'arrival_basin', near: [-45, 30], off: 30 },
  { name: 'the west beach', region: 'arrival_basin', near: [-90, -10], off: 30 },
  { name: 'the west wall of the city', region: 'silent_city', near: [172, 30], off: 30 },
  { name: 'the mouth of the channel', region: 'silent_city', near: [170, 120], off: 35 },
  { name: 'the east side of the city', region: 'silent_city', near: [390, 60], off: 30 },
  { name: 'the south point of the city', region: 'silent_city', near: [260, 235], off: 30 },
  { name: 'the ring of rock', region: 'submerged_ruins', near: [-250, -195], off: 30 },
  { name: 'the bank of sand', region: 'submerged_ruins', near: [100, -180], off: 45 },
  { name: 'the smaller island', region: 'drowned_expanse', near: [86, -286], off: 55 },
  { name: 'the southern sound', region: 'the_fracture', near: [186, 482], off: 55 },
  { name: 'the end of the wall in the south', region: 'the_fracture', near: [-250, 552], off: 60 },
] as const;
/** It has a sea of its own, and there is no way into that for anything of her size. */
const INSIDE = 'the_hollow';
/** All of this one lies under the floor of another, so there is nowhere in it for a ship to be. */
const UNDER = 'the_sounding';

/**
 * Places that somebody can swim or walk into and she cannot. The neck is a point on the only way in,
 * and it is measured from wall to wall.
 */
const narrow: readonly {
  readonly name: string;
  readonly region: string;
  readonly neck: Vec3;
  readonly at: Vec3;
}[] = [
  {
    name: 'the hidden cove under the west cliffs',
    region: 'arrival_basin',
    neck: [-300, -3, -48],
    at: [-300, -1.6, -30],
  },
  {
    name: 'the pool in the ring of rock',
    region: 'submerged_ruins',
    neck: [-247.7, -4.8, -176],
    at: [-250, -4.9, -190],
  },
  {
    name: 'the cave through the smaller island',
    region: 'drowned_expanse',
    neck: [-52, -4.5, -258],
    at: [-50, -5, -258.5],
  },
  {
    name: 'the sea cave under the courts',
    region: 'silent_city',
    neck: [176, -2.9, 21.5],
    at: [194, 0.4, 31],
  },
  {
    name: 'the west end of the cleft',
    region: 'the_fracture',
    neck: [-438, -16.7, 460],
    at: [-434, -16, 460],
  },
  {
    name: 'the drowned way in from the west',
    region: INSIDE,
    neck: [-404, -259, 58],
    at: [-150, -238, 160],
  },
];

const content = join(import.meta.dirname, '../../content/regions');
const regions = readdirSync(content)
  .filter((file) => file.endsWith('.json'))
  .map((file) =>
    regionDefinitionSchema.parse(JSON.parse(readFileSync(join(content, file), 'utf8'))),
  );
const regionAt = ([x, y, z]: Vec3) => regionOf(regions, x, y, z)?.id;

let physics: PhysicsService;
let ground: Ground;
let chart: Anchorages;
let sea: Sea;
// All of the land that the game streams is laid down once, for every test here.
beforeAll(async () => {
  [physics, ground] = [await createRapierPhysics(), new Ground()];
  const tiles = join(import.meta.dirname, '../../public/streamed');
  for (const file of readdirSync(tiles)) {
    const name = /^(?:land|under)_([ew])(\d+)_([ns])(\d+)\.bin$/.exec(file);
    if (!name) continue;
    const x = Number(name[2]) * (name[1] === 'w' ? -1 : 1);
    const z = Number(name[4]) * (name[3] === 'n' ? -1 : 1);
    const tile = await readTile(gunzipSync(readFileSync(join(tiles, file))), false);
    ground.add(x, z, tile);
    if (!tile.solid) continue;
    physics.addCollider({
      group: 'terrain',
      position: [x * CHUNK_SIZE, 0, z * CHUNK_SIZE],
      shape: { kind: 'trimesh', vertices: tile.positions, indices: tile.solid },
    });
  }
  sea = {
    ray: (from, way, metres) => physics.raycast(from, way, metres, ['terrain']),
    charted: (x, z) => ground.heightAt(x, z) !== null,
  };
  chart = new Anchorages((x, z) => ground.heightAt(x, z));
  while (!chart.survey());
}, 60_000);

function mooring([x, z]: readonly [number, number]) {
  const place = chart.nearest(x, z);
  if (!place) throw new Error(`Nowhere to lie near ${String(x)}, ${String(z)}`);
  return place;
}
function put(at: Vec3, heading: number): Horizon {
  const ship = new Horizon(sea);
  ship.place({ position: at, turn: [0, Math.sin(heading / 2), 0, Math.cos(heading / 2)] });
  return ship;
}

/** The way from one place to another by water, as a pilot draws it: short, but well off the rocks. */
function passage(from: Vec3, to: Vec3): readonly (readonly [x: number, z: number])[] {
  const STEP = 8;
  const [wide, high] = [WIDE / STEP, DEEP / STEP];
  const cell = ([x, , z]: Vec3) =>
    Math.floor((z - NORTH) / STEP) * wide + Math.floor((x - WEST) / STEP);
  const middle = (i: number): [number, number] => [
    ((i % wide) + 0.5) * STEP + WEST,
    (Math.floor(i / wide) + 0.5) * STEP + NORTH,
  ];
  // Every metre costs more where there is less room.
  const cost = Array.from({ length: wide * high }, (_, i) => {
    const shut = (chart.water(...middle(i)) ?? 'shut') === 'shut';
    // The sea carries her back where the chart ends, so that is no place to steer for either.
    const [x, z] = middle(i);
    const brink = Math.min(x - WEST, WEST + WIDE - x, z - NORTH, NORTH + DEEP - z) - 60;
    if (shut || brink <= 0) return Infinity;
    return STEP * (1 + (28 / Math.min(chart.room(x, z), brink)) ** 4);
  });
  const around = function* (i: number) {
    for (const row of [-1, 0, 1])
      for (const column of [-1, 0, 1]) {
        const x = (i % wide) + column;
        const next = i + row * wide + column;
        if (next === i || x < 0 || x >= wide || next < 0 || next >= cost.length) continue;
        yield [next, Math.hypot(row, column)] as const;
      }
  };
  const [first, last] = [cell(from), cell(to)];
  const left = new Float64Array(cost.length).fill(Infinity);
  left[last] = 0;
  for (let queue = new Set([last]); queue.size;) {
    const more = new Set<number>();
    for (const i of queue)
      for (const [next, far] of around(i)) {
        const sum = (left[i] ?? 0) + far * (cost[next] ?? Infinity);
        if (sum >= (left[next] ?? 0)) continue;
        left[next] = sum;
        more.add(next);
      }
    queue = more;
  }
  if (left[first] === Infinity) throw new Error('There is no way by water');
  const way = [middle(first)];
  for (let i = first; i !== last;) {
    for (const [next] of [...around(i)]) if ((left[next] ?? 0) < (left[i] ?? 0)) i = next;
    way.push(middle(i));
  }
  way.push([to[0], to[2]]);
  return way;
}

/** Metres a second over what her fenders take in a touch that nobody would call a knock. */
const blow = (ship: Horizon) => Math.max(0, ship.knock - 2.2);

/**
 * Somebody at the wheel who looks a length ahead, slows down for a bend and turns on the spot for a
 * sharp one. Between rocks she goes at half speed while she is up in the waves. Where there is no room
 * to turn she is taken out stern first. Returns how hard she struck.
 */
function sail(ship: Horizon, way: readonly (readonly [number, number])[], depth = 0): number {
  let [harm, next, backing] = [0, 0, false];
  const off = (i: number) => {
    const [x, z] = way[i] ?? [0, 0];
    return Math.hypot(x - ship.position.x, z - ship.position.z);
  };
  const last = way.length - 1;
  for (let i = 0; i < 900 * 60; i++) {
    while (next < last && off(next) < 34) next++;
    if (off(last) < 12) return harm;
    const { x, z } = ship.position;
    const [tx, tz] = way[next] ?? [0, 0];
    const bearing = Math.atan2(x - tx, z - tz);
    const behind = Math.abs(away(ship.heading, bearing));
    backing = behind > (backing ? 1.2 : 1.8) && chart.room(x, z) < 24;
    const error = away(ship.heading, backing ? bearing + Math.PI : bearing);
    const bend = Math.min(1, Math.abs(error));
    const most = depth === 0 && chart.room(x, z) < 24 ? 0.5 : 1;
    let forward = Math.min(1 - 0.65 * bend, off(last) / 80 + 0.12, most);
    if (backing) forward *= -0.6;
    else if (bend === 1) forward = clamp(-ship.pace / 2);
    const deeper = depth - ship.depth;
    let rise = Number(ship.depth > 0);
    if (depth > 0) rise = Math.abs(deeper) > 1 ? clamp(-deeper / 8) : 0;
    const how = helm(forward, clamp(6 * ship.spin.y - 2.2 * error), rise);
    ship.step(1 / 60, how, traits, on);
    harm += blow(ship);
  }
  const at = ship.position.toArray().map(Math.round).join(', ');
  throw new Error(`She lies at ${at}, ${off(last).toFixed(0)} m from where she was going`);
}
/** Nobody at the wheel for a while: she comes to a stand, or lies to her anchor. Returns how hard she struck. */
function wait(ship: Horizon, seconds: number): number {
  let harm = 0;
  for (let i = 0; i < seconds * 60; i++) {
    ship.step(1 / 60, null, traits, on);
    harm += blow(ship);
  }
  return harm;
}
/** Metres to the nearest dry land. */
function offshore([x, , z]: Vec3): number {
  let near = Infinity;
  for (let i = -80; i <= 80; i += 2)
    for (let j = -80; j <= 80; j += 2)
      if ((ground.heightAt(x + i, z + j) ?? -1) > 0) near = Math.min(near, Math.hypot(i, j));
  return near;
}

describe('where the Horizon can go', { timeout: 60_000 }, () => {
  it('comes from the bay to a shore of every region, and lies there at anchor', () => {
    expect(new Set(shores.map(({ region }) => region))).toEqual(
      new Set(regions.map(({ id }) => id).filter((id) => id !== INSIDE && id !== UNDER)),
    );
    for (const { name, region, near, off } of shores) {
      const { at, heading } = mooring(near);
      expect(regionAt(at), name).toBe(region);
      expect(offshore(at), name).toBeLessThan(off);
      expect(chart.joined(BAY, at), name).toBe(true);
      expect(chart.fits(at[0], at[2], heading), name).toBe(true);
      const ship = put(at, heading);
      expect(ship.drop(), name).toBe(true);
      expect(wait(ship, 40), name).toBe(0);
      expect(ship.anchor?.set, name).toBe(true);
      expect(Math.hypot(ship.position.x - at[0], ship.position.z - at[2]), name).toBeLessThan(12);
    }
  });

  it('sails there with somebody at the wheel, and comes to no harm', () => {
    // One long voyage round the whole land, from each of these shores to the next and home again.
    const ship = put(BAY, 0);
    for (const { name, near } of [...shores.slice(1), shores[0]]) {
      const { at } = mooring(near);
      expect(sail(ship, passage(ship.capture().position, at)), name).toBe(0);
      // She carries her way for a long time, and the waves lift her as well.
      expect(wait(ship, 50), name).toBe(0);
      expect(ship.speed, name).toBeLessThan(0.5);
    }
  }, 120_000);

  it('goes out over the shelf, down the slope and to the floor of the rift in the north', () => {
    const ship = put(BAY, 0);
    const [shelf, gate, terrace, deep]: Vec3[] = [
      [-32, 0, -200],
      [-32, 0, -256],
      [-40, 0, -340],
      [24, 0, -396],
    ];
    if (!shelf || !gate || !terrace || !deep) throw new Error('No way down');
    expect(sail(ship, passage(BAY, shelf))).toBe(0);
    expect(sail(ship, passage(shelf, gate), 12)).toBe(0);
    expect(ship.depth).toBeGreaterThan(5);
    expect(sail(ship, passage(gate, terrace), 60)).toBe(0);
    expect(sail(ship, passage(terrace, deep), 120)).toBe(0);
    expect(ship.depth).toBeGreaterThan(60);
    // Then she comes to a stand and goes straight down, until the bed takes her.
    let harm = wait(ship, 50);
    for (let i = 0; i < 300 * 60 && ship.clearance > 0.6; i++) {
      ship.step(1 / 60, helm(0, 0, -1), traits, on);
      harm += blow(ship);
    }
    expect(harm).toBe(0);
    // A bump in the bed can hold up one end of her.
    expect(ship.clearance).toBeLessThan(2);
    expect(ship.depth).toBeGreaterThan(290);
    // And back to the air.
    for (let i = 0; i < 240 * 60 && ship.depth > 0; i++)
      ship.step(1 / 60, helm(0, 0, 1), traits, on);
    expect(ship.depth).toBe(0);
  }, 60_000);

  it('works herself free when she was put down with her stern in the rock', () => {
    // Turned a little to port in the bay, and she no longer fits.
    expect(chart.fits(BAY[0], BAY[2], 0.5)).toBe(false);
    const ship = put(BAY, 0.5);
    let harm = 0;
    for (let i = 0; i < 60 * 60; i++) {
      ship.step(1 / 60, helm(1), traits, on);
      harm += blow(ship);
    }
    // She begins metres deep in it. A scratch on the way out is none of the pilot's doing.
    expect(harm).toBeLessThan(0.01);
    expect(Math.hypot(ship.position.x - BAY[0], ship.position.z - BAY[2])).toBeGreaterThan(50);
  });

  it('has to leave the small places to smaller craft, and to people', async () => {
    const land = await survey([16, 8, 80]);
    expect(new Set([...narrow.map(({ region }) => region), UNDER])).toEqual(
      new Set(regions.map(({ id }) => id)),
    );
    const reach = (from: Vec3, way: Vec3) => sea.ray(from, way, 60)?.distance ?? 60;
    for (const { name, region, neck, at } of narrow) {
      expect(regionAt(at), name).toBe(region);
      // Somebody can swim in through the neck and on to the end.
      expect(land.reaches(...neck), name).toBe(true);
      expect(land.reaches(...at), name).toBe(true);
      const across = Array.from({ length: 12 }, (_, i) => {
        const [x, z] = [Math.sin((i * Math.PI) / 12), Math.cos((i * Math.PI) / 12)];
        return reach(neck, [x, 0, z]) + reach(neck, [-x, 0, -z]);
      });
      expect(Math.min(...across), name).toBeLessThan(BEAM);
      for (let i = 0; i < 24; i++)
        expect(chart.fits(at[0], at[2], (i * Math.PI) / 24), name).toBe(false);
      expect(chart.joined(BAY, at), name).toBe(false);
    }
  }, 60_000);
});
