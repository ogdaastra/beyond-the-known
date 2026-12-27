import { Vector3 } from 'three';
import type { Vec3 } from '../../contracts';
import { dice } from '../carve';
import { spin } from '../habitat-shapes';
import type { Home, Pose } from '../habitats';
import type { Skin } from './seats';
import { open, type Zones } from './zones';

/** What something that walks asks of whatever is under it. */
interface Footing {
  floor(x: number, z: number, below?: number): number | null;
  clear(x: number, z: number, below?: number): boolean;
}
/** Where animals could live on a home. The same as `Lodging` in the wildlife. */
export interface Quarters {
  readonly swim: Vec3 | null;
  readonly walks: readonly {
    readonly at: Vec3;
    readonly radius: number;
    readonly land?: Footing;
  }[];
  share: number;
}

/** Metres from a window at which a school turns, and the open water that it needs all round. */
const [OFF, ROOM] = [3.1, 1.9];
/** Metres across one patch of roof that is known to be flat or not. */
const CELL = 0.2;
/** Metres round such a patch in which the roof has to go on. */
const WIDE = 0.55;
/** Square metres of flat roof that are worth living on. */
const PATCH = 5;
/** How many can live on the roofs of one home, and at its feet. */
const [ROOFS, FEET] = [3, 4];

/** In an order that is by chance, and that stays the same when there are more of them later. */
function drawn<T>(all: readonly T[], seed: number, at: (one: T) => Vec3): T[] {
  return all
    .map((one) => {
      const [x, y, z] = at(one);
      return { one, lot: dice(seed + Math.round(x * 13) * 7 + Math.round(y * 5 + z * 17))() };
    })
    .sort((a, b) => a.lot - b.lot)
    .map(({ one }) => one);
}

/** Beside a window, where there is one with open water in front of it, and else beside a wall. */
export function swimOf(
  zones: Zones,
  seed: number,
  within: (at: Vector3) => boolean,
): Vector3 | null {
  const beside = zones.panes
    .filter(({ out }) => Math.abs(out.y) < 0.45)
    .map(({ at, out }) => {
      const flat = Math.hypot(out.x, out.z);
      return new Vector3(at.x + (OFF * out.x) / flat, at.y, at.z + (OFF * out.z) / flat);
    });
  const round = [...zones.hulls.values()].flatMap(({ pose: { x, y, z } }) =>
    [...Array(8).keys()].map((i) => {
      const a = (i * Math.PI) / 4 + 0.4;
      return new Vector3(x + 5.2 * Math.cos(a), y + 1.8, z + 5.2 * Math.sin(a));
    }),
  );
  for (const places of [beside, round]) {
    const [one] = drawn(
      places.filter((at) => open(zones, at, ROOM) && within(at)),
      seed,
      ({ x, y, z }) => [x, y, z],
    );
    if (one) return one;
  }
  return null;
}

/** The flat part of a roof, less whatever stands on that. Null if there is hardly any. */
export function roofOf(home: Home, { x, y, z, angle }: Pose, { seats, each }: Skin) {
  const tops = seats.filter(({ out }) => out.y > 0.97).sort((a, b) => a.at.y - b.at.y);
  const level = tops[Math.floor(tops.length / 2)]?.at.y;
  if (level === undefined || level < 2) return null;
  const flat = seats.filter(({ at }) => Math.abs(at.y - level) < 0.04);
  if (flat.length * each < PATCH) return null;
  const high = seats.filter(({ at }) => at.y > level + 0.04);
  const near = (at: Vector3, px: number, pz: number, reach: number) =>
    Math.hypot(at.x - px, at.z - pz) < reach;
  /** What is known so far, by patches of the roof. */
  const known = new Map<number, boolean>();
  const isFlat = (px: number, pz: number): boolean => {
    if (high.some(({ at }) => near(at, px, pz, 0.35))) return false;
    // With roof on every side of it, and not at the edge.
    const under = flat.filter(({ at }) => near(at, px, pz, WIDE));
    const [dx, dz] = [
      under.reduce((sum, { at }) => sum + at.x - px, 0),
      under.reduce((sum, { at }) => sum + at.z - pz, 0),
    ];
    return under.length > 3 && Math.hypot(dx, dz) / under.length < 0.4 * WIDE;
  };
  const top = home.origin[1] + y + level;
  const land: Footing = {
    floor: () => top,
    clear: (wx, wz) => {
      const [hx, , hz] = home.toLocal([wx, 0, wz]);
      const [px, pz] = spin(hx - x, hz - z, -angle).map((at) => Math.round(at / CELL));
      if (px === undefined || pz === undefined) return false;
      const cell = px * 1000 + pz;
      let free = known.get(cell);
      if (free === undefined) known.set(cell, (free = isFlat(px * CELL, pz * CELL)));
      return free;
    },
  };
  return { at: home.toWorld(x, y + level, z), radius: 2.1, land };
}

/** Picks out who gets a place, on the roofs and at the feet in turn. */
export function walksOf(
  roofs: Quarters['walks'],
  feet: Quarters['walks'],
  seed: number,
): Quarters['walks'] {
  const some = (from: Quarters['walks'], most: number) =>
    drawn(from, seed, ({ at }) => at).slice(0, most);
  const [up, down] = [some(roofs, ROOFS), some(feet, FEET)];
  return [0, 1, 2, 3].flatMap((i) => [down[i], up[i]].filter((one) => one !== undefined));
}
