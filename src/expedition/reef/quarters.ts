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
const CELL = 0.3;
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
  const flat = seats.filter(({ out }) => out.y > 0.97).sort((a, b) => a.at.y - b.at.y);
  const level = flat[Math.floor(flat.length / 2)]?.at.y;
  if (level === undefined || level < 2) return null;
  const cells = new Map<string, boolean>();
  const mark = (px: number, pz: number, free: boolean) => {
    const key = `${String(Math.round(px / CELL))},${String(Math.round(pz / CELL))}`;
    cells.set(key, free && cells.get(key) !== false);
  };
  let area = 0;
  for (const { at } of seats) {
    if (Math.abs(at.y - level) > 0.04) continue;
    area += each;
    mark(at.x, at.z, true);
  }
  // It keeps a little away from whatever sticks out.
  for (const { at } of seats)
    if (at.y > level + 0.04)
      for (const [dx, dz] of [0, 1, 2, 3].map((i) => spin(0.2, 0, (i * Math.PI) / 2)))
        mark(at.x + dx, at.z + dz, false);
  if (area < PATCH) return null;
  const top = home.origin[1] + y + level;
  const land: Footing = {
    floor: () => top,
    clear: (wx, wz) => {
      const [hx, , hz] = home.toLocal([wx, 0, wz]);
      const [px, pz] = spin(hx - x, hz - z, -angle);
      return (
        cells.get(`${String(Math.round(px / CELL))},${String(Math.round(pz / CELL))}`) === true
      );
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
