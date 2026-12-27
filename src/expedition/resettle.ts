import { Euler, Quaternion } from 'three';
import type { Vec3 } from '../contracts';
import { craftClass } from './crafts';
import { bedUnder, DRAUGHT, HULL, type Fleet } from './fleet';
import { FLOOR_CLEARANCE, indoors, spin } from './habitat-shapes';
import { heights, YARD, type Ground, type Habitats, type HomeSave, type Piece } from './habitats';
import { FLOAT } from './manta';
import type { Pose as Stance } from './strider';
import type { Bag } from './survival';

/** What can be asked of the land as it is now. */
export interface Survey extends Ground {
  /** Resolves when all the land round a point is there to be measured. */
  load(at: Vec3): Promise<void>;
  /** How a craft that goes over the ground would stand here, or null where it cannot. */
  stand?(craft: string, x: number, z: number, heading: number): Stance | null;
  /** The land round this point is just as it was in the older save, so nothing there has to move. */
  kept?(at: Vec3): boolean;
  /** Where every expedition begins. There is always room there. */
  readonly landing: Vec3;
}

/** Somebody who was in the middle of something when the game was saved. */
export interface Explorer {
  readonly position: Vec3;
  /** They were in the sea, and not on their feet. */
  readonly wet: boolean;
}

interface Belongings {
  readonly habitats: Habitats;
  readonly fleet: Fleet;
  readonly bags: readonly Bag[];
}

/** Metres that anything is moved before the search starts again from the landing. */
const FAR = 110;
/** Steps of a walk, or of a swim, that show a place is not shut in. */
const ROOM = { dry: 900, wet: 260 } as const;
/** Metres kept between a home and whatever is put down after it. */
const CLEAR = 8;

/** Points round a place, nearest first. */
export function* around([x, , z]: Vec3, step: number): Generator<readonly [number, number]> {
  yield [x, z];
  for (let r = step; r <= FAR; r += step) {
    const count = Math.ceil((2 * Math.PI * r) / step);
    for (let i = 0; i < count; i++) {
      const angle = (2 * Math.PI * i) / count;
      yield [x + Math.cos(angle) * r, z + Math.sin(angle) * r];
    }
  }
}

/**
 * Is there a way on from here, on foot or through the water? Under open sky, either way. `clear`
 * knows what else stands between two points on the way, one metre over the ground or under the waves.
 */
export function opens(
  ground: Pick<Ground, 'heightAt' | 'depthAt'>,
  x0: number,
  z0: number,
  wet: boolean,
  clear: (from: Vec3, to: Vec3) => boolean = () => true,
): boolean {
  const step = wet ? 4 : 1;
  const start = ground.heightAt(x0, z0);
  if (start === null) return false;
  const reached: [number, number, number][] = [[0, 0, start]];
  const seen = new Set(['0,0']);
  for (const [i, j, y] of reached) {
    if (reached.length > ROOM[wet ? 'wet' : 'dry']) return true;
    for (const [di, dj] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const [ni, nj] = [i + di, j + dj];
      const key = `${String(ni)},${String(nj)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const [x, z] = [x0 + ni * step, z0 + nj * step];
      const next = ground.heightAt(x, z);
      if (next === null) continue;
      const depth = ground.depthAt([x, next + 0.1, z]);
      if (wet ? depth <= 2.8 : depth > 0 || Math.abs(next - y) >= 0.8) continue;
      const from: Vec3 = [x0 + i * step, wet ? -1 : y + 1, z0 + j * step];
      if (clear(from, [x, wet ? -1 : next + 1, z])) reached.push([ni, nj, next]);
      // It may still be got to from another side.
      else seen.delete(key);
    }
  }
  return false;
}

/** Metres under the sea at which a suit that walks stood on the bed, with the sea closed over it. */
const SUNKEN = -4;

/** The first point round a place that will do, or else the first round the landing. */
async function search<T>(
  from: Vec3,
  step: number,
  survey: Survey,
  wet: boolean,
  suits: (x: number, z: number) => T | null,
): Promise<T | null> {
  for (const centre of [from, survey.landing]) {
    await survey.load(centre);
    for (const [x, z] of around(centre, step)) {
      const found = suits(x, z);
      if (found !== null && opens(survey, x, z, wet)) return found;
    }
  }
  return null;
}

/** The same rooms on other ground: raised or lowered to suit, with everything in the yard too. */
function seat(
  habitats: Habitats,
  saved: HomeSave,
  [x, z]: readonly [number, number],
  ground: Ground,
  uneven: number,
): HomeSave | null {
  const { heading, pieces } = saved;
  const at = (px: number, pz: number) => {
    const [dx, dz] = spin(px, pz, heading);
    return [x + dx, z + dz] as const;
  };
  let high = -Infinity;
  let low = Infinity;
  for (const piece of pieces) {
    const shape = habitats.shape(piece);
    if (!shape.inside) continue;
    const pose = habitats.pose(saved, piece);
    const [wx, wz] = at(pose.x, pose.z);
    const land = heights(wx, wz, heading + pose.angle, shape.foot, ground, Infinity, shape);
    if (!land) return null;
    high = Math.max(high, land.high - pose.y);
    // An upper floor stands on the one below it.
    if (pose.y < 1) low = Math.min(low, land.low - pose.y);
    if (high - low > uneven) return null;
  }
  if (high === -Infinity) return null;
  const y = high + FLOOR_CLEARANCE;
  const depths = new Map<number, number>();
  const moved = pieces.map((piece) => {
    const shape = habitats.shape(piece);
    if (indoors(shape.socket)) return piece;
    const [wx, wz] = at(piece.x, piece.z);
    const yard = shape.socket === 'yard';
    const own = yard ? (ground.heightAt(wx, wz) ?? y) - y : piece.y;
    const depth = ground.depthAt([wx, y + own + (yard ? 0.2 : 0), wz]);
    depths.set(piece.id, depth);
    return { ...piece, y: own, depth };
  });
  // What was built to keep the sea out stays in the sea, and the rest stays out of it.
  const dry = (list: HomeSave['pieces']) =>
    list.map((piece) => !!habitats.shape(piece).inside && piece.depth === 0);
  const before = dry(pieces);
  if (dry(moved).some((now, i) => now !== before[i])) return null;
  return {
    ...saved,
    origin: [x, y, z],
    pieces: moved.map((piece) =>
      piece.host === null ? piece : { ...piece, depth: depths.get(piece.host) ?? piece.depth },
    ),
  };
}

/** Moves a home with its yard. What stands far out on a cable stays where it is, on the ground there. */
async function moveHome(habitats: Habitats, saved: HomeSave, survey: Survey): Promise<HomeSave> {
  if (survey.kept?.(saved.origin)) return saved;
  const rooms = saved.pieces.filter((piece) => habitats.shape(piece).inside);
  const far = new Set(
    saved.pieces.filter(
      (piece) =>
        habitats.shape(piece).socket === 'yard' &&
        rooms.every(({ x, z }) => Math.hypot(x - piece.x, z - piece.z) > YARD),
    ),
  );
  if (!rooms.length || !far.size) return moveRooms(habitats, saved, survey);
  const near = { ...saved, pieces: saved.pieces.filter((piece) => !far.has(piece)) };
  const home = await moveRooms(habitats, near, survey);
  const [ox, oy, oz] = home.origin;
  const pieces: Piece[] = [];
  for (const piece of saved.pieces) {
    if (!far.has(piece)) {
      pieces.push(home.pieces.find(({ id }) => id === piece.id) ?? piece);
      continue;
    }
    const [dx, dz] = spin(piece.x, piece.z, saved.heading);
    const [wx, wz] = [saved.origin[0] + dx, saved.origin[2] + dz];
    const was = saved.origin[1] + piece.y;
    await survey.load([wx, was, wz]);
    const wy = survey.heightAt(wx, wz) ?? was;
    const [x, z] = spin(wx - ox, wz - oz, -saved.heading);
    pieces.push({ ...piece, x, y: wy - oy, z, depth: survey.depthAt([wx, wy + 0.2, wz]) });
  }
  return { ...home, pieces };
}

async function moveRooms(habitats: Habitats, saved: HomeSave, survey: Survey): Promise<HomeSave> {
  const wet = habitats.wet(saved);
  const deep = (home: HomeSave) => Math.max(...home.pieces.map(({ depth }) => depth));
  // Machines that live off something in the ground go where there is some of it.
  const { x, z, source } = saved.pieces
    .map((piece) => ({ x: piece.x, z: piece.z, source: habitats.module(piece.module).beside }))
    .find((piece) => piece.source) ?? { x: 0, z: 0, source: undefined };
  const [dx, dz] = spin(x, z, saved.heading);
  const vents = source ? survey.sites(source.deposit) : [];
  const [ox, oy, oz] = saved.origin;
  const far = ([vx, vz]: readonly [number, number]) => Math.hypot(vx - dx - ox, vz - dz - oz);
  const [vent] = vents.toSorted((a, b) => far(a) - far(b));
  const settle = (from: Vec3, uneven: number, deeper: number, reach = Infinity) =>
    search(from, 4, survey, wet, (sx, sz) => {
      if (Math.hypot(sx - from[0], sz - from[2]) > reach) return null;
      const home = seat(habitats, saved, [sx, sz], survey, uneven);
      if (!home || Math.abs(deep(home) - deep(saved)) > deeper) return null;
      return habitats.misfit(home, survey) === null ? home : null;
    });
  return (
    (source && vent
      ? await settle([vent[0] - dx, oy, vent[1] - dz], 6, Infinity, source.metres)
      : null) ??
    (await settle(saved.origin, 2.4, 8)) ??
    (await settle(saved.origin, 6, Infinity)) ??
    saved
  );
}

/**
 * Moves everything that an older save put down on land that has since changed shape. Homes keep
 * their rooms and what is in them, vehicles their cargo, and all of it goes as short a way as it
 * can. Returns where the explorer is now.
 */
export async function resettle(
  { habitats, fleet, bags }: Belongings,
  explorer: Explorer,
  survey: Survey,
): Promise<Vec3> {
  const room = habitats.roomAt(explorer.position);
  const inside = room && { id: room.home.id, at: room.home.toLocal(explorer.position) };
  const docks = new Map(habitats.berths().map(({ key, at }) => [key, at]));

  const homes = habitats.capture();
  habitats.restore([]);
  try {
    for (const home of homes)
      habitats.restore([...habitats.capture(), await moveHome(habitats, home, survey)]);
  } catch (error) {
    // Nobody loses a home because some of the land would not load.
    habitats.restore(homes);
    throw error;
  }

  const clear = (x: number, z: number) =>
    habitats.homes.every((home) =>
      home.pieces.every((piece) => {
        const { x: px, z: pz } = habitats.pose(home, piece);
        const [wx, , wz] = home.toWorld(px, 0, pz);
        return Math.hypot(wx - x, wz - z) > CLEAR;
      }),
    );
  /** Level ground to stand on, or water to hang in at about the same depth. */
  const spot = async ([x, y, z]: Vec3, wet: boolean, floor = false): Promise<Vec3 | null> =>
    search([x, y, z], 2, survey, wet, (sx, sz) => {
      const bed = survey.heightAt(sx, sz);
      if (bed === null || !clear(sx, sz)) return null;
      const depth = survey.depthAt([sx, bed + 0.1, sz]);
      if (wet) {
        if (depth < 3) return null;
        const at = floor ? bed + 0.1 : Math.max(bed + 0.6, Math.min(-1.5, y));
        return survey.blocked([sx, at + 0.9, sz], [0.6, 0.8, 0.6], 0) ? null : [sx, at, sz];
      }
      if (depth) return null;
      for (const [dx, dz] of [
        [0.7, 0],
        [-0.7, 0],
        [0, 0.7],
        [0, -0.7],
      ] as const) {
        const beside = survey.heightAt(sx + dx, sz + dz);
        if (beside === null || Math.abs(beside - bed) > 0.35) return null;
      }
      return survey.blocked([sx, bed + 1.2, sz], [0.6, 0.8, 0.6], 0) ? null : [sx, bed + 0.05, sz];
    });

  let ridden: Vec3 | null = null;
  const berths = new Map(habitats.berths().map((berth) => [berth.key, berth]));
  const parked: Vec3[] = [];
  for (const vessel of fleet.vessels) {
    const [x, y, z] = vessel.position;
    if (survey.kept?.([x, y, z])) {
      parked.push([x, y, z]);
      if (vessel.piloted || vessel.aboard) ridden = [x, y, z];
      continue;
    }
    if (craftClass(vessel.craft).cabin) {
      // One that walks may have been left at the bottom of the sea, and that is where it looks first.
      const found = await search([x, y, z], 4, survey, y < SUNKEN, (sx, sz) =>
        clear(sx, sz) && !parked.some((other) => Math.hypot(other[0] - sx, other[2] - sz) < 7)
          ? (survey.stand?.(vessel.craft, sx, sz, vessel.heading) ?? null)
          : null,
      );
      if (!found) continue;
      parked.push(found.position);
      const {
        x: pitch,
        y: yaw,
        z: roll,
      } = new Euler().setFromQuaternion(new Quaternion(...found.turn), 'YXZ');
      found.position.forEach((value, i) => (vessel.position[i] = value));
      vessel.heading = yaw;
      vessel.tilt.splice(0, 2, pitch, roll);
      vessel.course = null;
      vessel.anchor = null;
      if (vessel.piloted || vessel.aboard) ridden = found.position;
      continue;
    }
    const [held] =
      [...docks].find(([, at]) => Math.hypot(at[0] - x, at[1] - y, at[2] - z) < 0.8) ?? [];
    const berth = held === undefined ? undefined : berths.get(held);
    if (berth) vessel.heading = berth.heading;
    const at =
      berth?.at ??
      (await search<Vec3>([x, y, z], 4, survey, true, (sx, sz) => {
        const bed = bedUnder(sx, sz, vessel.heading, survey);
        if (bed === null || bed + DRAUGHT > -FLOAT || !clear(sx, sz)) return null;
        const sy = Math.max(bed + DRAUGHT, Math.min(-FLOAT, y));
        if (parked.some((other) => Math.hypot(other[0] - sx, other[2] - sz) < 6)) return null;
        const hull: Vec3 = [HULL.wide, HULL.high, HULL.long];
        return survey.blocked([sx, sy, sz], hull, vessel.heading) ? null : [sx, sy, sz];
      }));
    if (!at) continue;
    parked.push(at);
    for (const i of [0, 1, 2] as const) vessel.position[i] = at[i];
    if (vessel.piloted) ridden = at;
  }

  for (const bag of bags) {
    if (survey.kept?.(bag.position)) continue;
    const at = await spot(bag.position, bag.position[1] < -0.5, true);
    if (at) bag.position = [...at];
  }

  const home = inside && habitats.homes.find(({ id }) => id === inside.id);
  return (
    ridden ??
    (home ? home.toWorld(...inside.at) : null) ??
    (survey.kept?.(explorer.position) ? explorer.position : null) ??
    (await spot(explorer.position, explorer.wet)) ??
    survey.landing
  );
}
