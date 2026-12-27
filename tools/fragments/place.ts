/**
 * Lays every broken piece of `sites.ts` on the ground.
 *
 *   npx tsx tools/fragments/place.ts            writes content/fragments (then run prettier)
 *   npx tsx tools/fragments/place.ts --look     only says it
 *
 * Run it again when the land changes. Each site goes to the best spot near where it was asked for:
 * level enough to lie on, in the lee of something if there is anything, and clear of all that is
 * already there. Every piece leans with the ground under it and is a little way into it.
 */
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Quaternion, Vector3 } from 'three';
import { chimneys } from '../../src/world/sounding/plan';
import { footprints } from '../../src/world/wrecks/plan';
import type { Ground } from '../../src/world/terrain/ground';
import { readLand, roll, spotAt } from '../terrain/scatter/survey';
import { cornersOf, unpack } from './glb';
import { carriedBack, inPylon } from './open-water';
import { sites, type Layout, type Site } from './sites';

type Vec3 = [x: number, y: number, z: number];
type Place = readonly [x: number, y: number, z: number, clear: number];

const root = join(import.meta.dirname, '../..');
const content = join(root, 'content');
const read = (path: string): unknown => JSON.parse(readFileSync(join(content, path), 'utf8'));
const list = (folder: string) =>
  readdirSync(join(content, folder)).filter((file) => file.endsWith('.json'));

/** Across the slope, down it, and a turn. Whatever a site holds takes the seats in order. */
type Seat = readonly [across: number, down: number, turn?: number];
interface Plan {
  readonly props: readonly (readonly [shape: string, ...seat: Seat])[];
  readonly seats: readonly Seat[];
  /** Metres from the middle to the last of it. */
  readonly reach: number;
}
const layouts: Record<Layout, readonly Plan[]> = {
  // It came down hard, burst, and what was in it slid down the slope.
  crate: [
    {
      props: [
        ['crate', 0, -0.6, 0.3],
        ['crate_side', 1.9, 0.1, 1.1],
        ['straps', -1.7, 0.4],
      ],
      seats: [
        [0.5, 1.3, 0.4],
        [-0.9, 2.6, 2.2],
        [1.8, 3.2, 4.1],
      ],
      reach: 4,
    },
    {
      props: [
        ['crate', 0.4, -1, 1.5],
        ['crate_side', -1.4, 0.2, 0.5],
        ['panel', 2.3, 0.9, 2.6],
      ],
      seats: [
        [-0.2, 1.4, 5.2],
        [1.5, 2.5, 1.2],
        [-1.7, 3.3, 3.3],
      ],
      reach: 4,
    },
  ],
  // It was dragged along the bed and came apart on the way.
  trail: [
    {
      props: [
        ['panel', -0.4, -3.4, 0.8],
        ['straps', 0.9, -1.2],
        ['crate_side', -1.5, 1.6, 2.4],
      ],
      seats: [
        [0.4, 0.5, 2.9],
        [-0.3, -1.9, 0.7],
        [0.7, 3, 4.6],
      ],
      reach: 4,
    },
    {
      props: [
        ['crate_side', 0.8, -3, 0.2],
        ['panel', -1.3, 0.8, 1.9],
      ],
      seats: [
        [0.2, -0.9, 1.6],
        [0.9, 1.4, 3.7],
        [-0.4, 3.3, 5.8],
      ],
      reach: 4,
    },
  ],
  // Something empty was sent down on a weight to see what the water would do to it.
  rig: [
    {
      props: [
        ['rig', 0, -0.4, 0.4],
        ['sinker', 2.6, 0.8, 0.9],
      ],
      seats: [
        [-0.1, -0.3, 2.4],
        [-1.6, 1.9, 0.9],
        [1.3, 2.5, 4.4],
      ],
      reach: 3.8,
    },
    {
      props: [
        ['rig', 0.3, -0.8, 1.3],
        ['sinker', -2.5, 0.4, 2.2],
        ['straps', 1.9, 1.9],
      ],
      seats: [
        [0.3, -0.7, 5.1],
        [-0.5, 1.9, 3.5],
        [2.5, 0.9, 1],
      ],
      reach: 3.8,
    },
  ],
  // The heavy part stopped where it hit, and the rest lies along the way that it came.
  crash: [
    {
      props: [
        ['panel', -1.8, -3.4, 0.6],
        ['panel', 2.1, -0.6, 3],
      ],
      seats: [
        [0, 2.4, 0.3],
        [-3.1, -0.4, 1.9],
        [1.4, -3.9, 4],
      ],
      reach: 5.6,
    },
    {
      props: [
        ['panel', 2.6, 1.2, 1.7],
        ['crate_side', -1.7, -3.2, 0.2],
      ],
      seats: [
        [0.3, 1.8, 5.7],
        [-2.9, 0.6, 3.4],
        [1.1, -3.4, 2.1],
      ],
      reach: 5.6,
    },
  ],
  hulk: [
    {
      props: [
        ['panel', -5.6, 2.8, 0.7],
        ['panel', 4.8, -5.2, 2.2],
        ['straps', -1.2, -0.4],
      ],
      seats: [
        [-1, -5.6, 0.2],
        [1.4, 5.4, 1.4],
      ],
      reach: 10,
    },
  ],
};

const vehicles = new Set(['manta', 'strider', 'atlas', 'horizon']);
const bundleOf = (what: string) => {
  const [plan = '', shape = ''] = what.split(':');
  return {
    piece: `${plan}_${shape}`,
    model: `${plan}_${shape.replace(/_\d+$/, '')}`,
    blueprint: `${vehicles.has(plan) ? 'veh' : 'rcp'}_${plan}`,
  };
};

const shapes = new Map(
  (await unpack(readFileSync(join(root, 'assets/models/fragments.glb')))).map((shape) => [
    shape.name,
    cornersOf(shape),
  ]),
);
const land = await readLand();

function occupied(): Place[] {
  const out: Place[] = [[24, 84, 0, 14]].map(([x = 0, y = 0, z = 0, r = 0]) => [x, z, y, r]);
  for (const file of list('discoveries'))
    for (const { location } of read(`discoveries/${file}`) as { location?: { position: Vec3 } }[])
      if (location) out.push([...location.position, 5]);
  for (const file of list('structures'))
    for (const { position } of read(`structures/${file}`) as { position?: Vec3 }[])
      if (position) out.push([...position, 6]);
  for (const file of list('salvage'))
    for (const { at, below } of read(`salvage/${file}`) as {
      at: [number, number];
      below?: number;
    }[])
      out.push([at[0], land.heightAt(at[0], at[1], below) ?? 0, at[1], 5]);
  for (const { at, y, radius } of footprints) out.push([at[0], y, at[1], radius]);
  for (const [x, z, r] of chimneys) out.push([x, -650, z, r + 1]);
  return out;
}
/** What grows and lies about, which only has to stay out from under the pieces themselves. */
function gathered(): Place[] {
  const out: Place[] = [];
  for (const file of list('deposits'))
    for (const { sites: all } of read(`deposits/${file}`) as {
      sites: [number, number, number, number?][];
    }[])
      for (const [x, z, , below] of all) out.push([x, land.heightAt(x, z, below) ?? 0, z, 0.5]);
  return out;
}

interface Laid {
  readonly piece: string;
  readonly model: string;
  readonly blueprint?: string;
  readonly at: Vec3;
  readonly turn: [number, number, number, number];
}
const round = (value: number, by: number) => Math.round(value * by) / by;
const UP = new Vector3(0, 1, 0);

/** One piece on the ground at this point: as the ground leans, and as deep in it as `sunk` of it. */
function settle(
  ground: Ground,
  model: string,
  [x, z]: readonly [number, number],
  yaw: number,
  below: number | undefined,
  sunk: number,
): Pick<Laid, 'at' | 'turn'> {
  const corners = shapes.get(model);
  if (!corners) throw new Error(`There is no shape called ${model}`);
  let wide = 0;
  for (let i = 0; i < corners.length; i += 3)
    wide = Math.max(wide, Math.hypot(corners[i] ?? 0, corners[i + 2] ?? 0));
  const middle = ground.heightAt(x, z, below) ?? 0;
  // The plane that lies best on the ground under it.
  const r = wide * 0.62;
  let [east, south] = [0, 0];
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    const y = (ground.heightAt(x + r * Math.cos(a), z + r * Math.sin(a), below) ?? middle) - middle;
    east += (y * Math.cos(a)) / (6 * r);
    south += (y * Math.sin(a)) / (6 * r);
  }
  const turn = new Quaternion()
    .setFromUnitVectors(UP, new Vector3(-east, 1, -south).normalize())
    .multiply(new Quaternion().setFromAxisAngle(UP, yaw));
  const quantised = turn.toArray().map((value) => round(value, 1e4)) as Laid['turn'];
  turn.fromArray(quantised).normalize();
  const over: number[] = [];
  const point = new Vector3();
  const every = 3 * Math.max(1, Math.floor(corners.length / 3 / 900));
  for (let i = 0; i < corners.length; i += every) {
    point.fromArray(corners, i).applyQuaternion(turn);
    const y = ground.heightAt(x + point.x, z + point.z, below) ?? middle;
    over.push(middle + point.y - y);
  }
  over.sort((a, b) => a - b);
  const y = middle - (over[Math.floor(over.length * sunk)] ?? 0);
  return { at: [round(x, 100), round(y, 100), round(z, 100)], turn: quantised };
}

const things = occupied();
const small = gathered();
const settled: Place[] = [];

/** How good a spot is for a site, or nothing if it will not do. */
function worth(site: Site, plan: Plan, x: number, z: number, heading: number): number | null {
  const spot = spotAt(land, x, z, site.below);
  if (!spot || (spot.roofed && site.below === undefined)) return null;
  const { y } = spot;
  if (-y < site.depth[0] || -y > site.depth[1] || spot.up < 0.86) return null;
  if (carriedBack(x, z) || inPylon(x, y, z, plan.reach + 1)) return null;
  const clash = ([px, py, pz, clear]: Place, far: number) =>
    Math.hypot(px - x, pz - z) < clear + far && Math.abs(py - y) < 9;
  if (things.some((place) => clash(place, plan.reach)) || settled.some((p) => clash(p, 9)))
    return null;
  // How far it is from lying on one plane, and whether every piece has something to lie on.
  let rough = 0;
  for (const seat of [...plan.seats.slice(0, site.holds.length), ...plan.props.map(rest)]) {
    const [px, pz] = seatAt(x, z, heading, seat);
    const under = spotAt(land, px, pz, site.below);
    if (!under || under.up < 0.8 || Math.abs(under.y - y) > 2.6) return null;
    if (-under.y < site.depth[0] - 1.5 || -under.y > site.depth[1] + 1.5) return null;
    if (small.some(([sx, sy, sz]) => Math.hypot(sx - px, sz - pz) < 1.5 && Math.abs(sy - y) < 5))
      return null;
    rough += (under.wall + under.drop) * 0.5 + (1 - under.up) * 4;
  }
  rough /= site.holds.length + plan.props.length;
  // Things come to rest against something: rock that stands up a few metres away.
  let lee = 0;
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const far = plan.reach + 3;
    const high = (land.heightAt(x + far * Math.cos(a), z + far * Math.sin(a), site.below) ?? y) - y;
    if (high > 1.4) lee += 0.35;
  }
  const away = Math.hypot(x - site.near[0], z - site.near[1]) / site.near[2];
  return 2 - rough + Math.min(1, lee) - 0.5 * away;
}
const rest = ([, ...seat]: readonly [string, ...Seat]): Seat => seat;
/** Seats are across the slope and down it, and `heading` is the way down. */
function seatAt(x: number, z: number, heading: number, [across, down]: Seat): [number, number] {
  const [c, s] = [Math.cos(heading), Math.sin(heading)];
  return [x + down * c - across * s, z + down * s + across * c];
}
/** The way down, or any way that is always the same one where the ground is level. */
function downhill(x: number, z: number, below: number | undefined, seed: number): number {
  const at = (dx: number, dz: number) => land.heightAt(x + dx, z + dz, below) ?? 0;
  const [east, south] = [at(4, 0) - at(-4, 0), at(0, 4) - at(0, -4)];
  return Math.hypot(east, south) > 0.35 ? Math.atan2(-south, -east) : seed * 2 * Math.PI;
}

let missing = 0;
/** With names, only those sites are laid out, and the rest stay where the files have them. */
const only = new Set(process.argv.slice(2).filter((word) => !word.startsWith('-')));
const kept = new Map<string, { id: string; pieces: Laid[] }>();
if (only.size)
  for (const file of list('fragments'))
    for (const site of read(`fragments/${file}`) as { id: string; pieces: Laid[] }[])
      if (!only.has(site.id)) kept.set(site.id, site);
for (const { pieces } of kept.values()) for (const { at } of pieces) settled.push([...at, 0]);
const written: Record<string, object[]> = {};
for (const [group, all] of Object.entries(sites)) {
  written[group] = all.map((site) => {
    const { id, layout, near, below, holds } = site;
    const same = kept.get(id);
    if (same) return same;
    const seed = Array.from(id).reduce((sum, letter) => sum * 31 + letter.charCodeAt(0), 7) % 9973;
    const plans = layouts[layout];
    const plan = plans[Math.floor(roll(seed) * plans.length)] ?? plans[0];
    if (!plan) throw new Error(`Nothing is known about ${layout}`);
    let best: { x: number; z: number; heading: number; worth: number } | null = null;
    for (let z = near[1] - near[2]; z <= near[1] + near[2]; z += 2)
      for (let x = near[0] - near[2]; x <= near[0] + near[2]; x += 2) {
        if (Math.hypot(x - near[0], z - near[1]) > near[2]) continue;
        const heading = downhill(x, z, below, roll(seed, 2));
        const value = worth(site, plan, x, z, heading);
        if (value !== null && value > (best?.worth ?? -Infinity))
          best = { x, z, heading, worth: value };
      }
    if (!best) {
      console.log(`${id} has nowhere to lie near ${near[0]}, ${near[1]}`);
      missing++;
      return {};
    }
    const { x, z, heading } = best;
    const y = land.heightAt(x, z, below) ?? 0;
    settled.push([x, y, z, plan.reach]);
    console.log(`${id}: ${x}, ${y.toFixed(1)}, ${z} (${best.worth.toFixed(2)})`);
    const pieces: Laid[] = [];
    const lay = (what: Omit<Laid, 'at' | 'turn'>, seat: Seat, sunk: number) => {
      const n = pieces.length;
      const nudge = (k: number) => 0.5 * (roll(seed, n, k) - 0.5);
      const at = seatAt(x, z, heading, [seat[0] + nudge(1), seat[1] + nudge(2)]);
      const yaw = (seat[2] ?? 0) - heading + 2 * nudge(3);
      pieces.push({ ...what, ...settle(land, what.model, at, yaw, below, sunk) });
    };
    for (const [i, what] of holds.entries())
      lay(bundleOf(what), plan.seats[i] ?? [0, 0], 0.1 + 0.08 * roll(seed, i));
    const count = new Map<string, number>();
    for (const [shape, ...seat] of plan.props) {
      const n = (count.get(shape) ?? 0) + 1;
      count.set(shape, n);
      lay(
        { piece: n > 1 ? `${shape}_${String(n)}` : shape, model: `prop_${shape}` },
        seat,
        shape === 'straps' ? 0.25 : shape === 'rig' ? 0.04 : 0.14,
      );
    }
    return { schemaVersion: 1, id, pieces };
  });
}
if (missing) process.exitCode = 1;
else if (!process.argv.includes('--look')) {
  mkdirSync(join(content, 'fragments'), { recursive: true });
  for (const [group, all] of Object.entries(written))
    writeFileSync(join(content, 'fragments', `${group}.json`), `${JSON.stringify(all, null, 2)}\n`);
}
