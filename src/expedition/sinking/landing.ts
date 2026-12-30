import type { ItemAmount, Vec3 } from '../../contracts';
import { FLOOR_CLEARANCE, indoors, spin } from '../habitat-shapes';
import {
  heights,
  YARD,
  type Ground,
  type Habitats,
  type HomeSave,
  type Piece,
  type Stood,
} from '../habitats';

/** Somewhere on the bottom of the sea where a home can come to rest. */
export interface Site {
  /** The sea bed in the middle of it. */
  readonly at: Vec3;
  /** Metres of water over that, up to the waves or to the rock overhead. */
  readonly over: number;
}

/** A home as it would stand at a place, and what of it cannot come along. */
export interface Landing {
  readonly saved: HomeSave;
  readonly lost: readonly Piece[];
}

/** Ways round that a home is tried, and the most that the bed may rise or fall under it. */
const TURNS = 12;
const UNEVEN = 5;
/** Metres over the middle of a place at which the ground is another ground, or a roof. */
const ROOF = 9;
/** Rock over a roof must leave this much water between them. */
const HEADROOM = 3;
/** Metres between two places that are tried for a machine in the yard, and ways round for each. */
const STEP = 2.2;
/** The highest that the ground may stand inside something in the yard, and fall away under it. */
const [YARD_SUNK, YARD_FALLS] = [0.3, 3.5];
/** Metres under the waves at which a room is still well clear of them. */
const AWASH = 5;

/** A home by itself, without what stands in its yard. */
export const roomsOnly = (habitats: Habitats, pieces: readonly Piece[]): Piece[] =>
  pieces.filter((piece) => habitats.shape(piece).socket !== 'yard');
const yardOf = (habitats: Habitats, pieces: readonly Piece[]): Piece[] =>
  pieces.filter((piece) => habitats.shape(piece).socket === 'yard');

/** Metres of sea over the deepest floor of a home. 0 for one that stands on land. */
export const depthOf = (habitats: Habitats, pieces: readonly Piece[]): number =>
  Math.max(
    0,
    ...pieces.filter((piece) => habitats.shape(piece).inside).map(({ depth }) => depth),
  );

/** The deepest that a home may stand, and the name of the room that says so. */
export function rating(
  habitats: Habitats,
  pieces: readonly Piece[],
): { readonly metres: number; readonly room: string } {
  let [metres, room] = [Infinity, ''];
  for (const piece of pieces) {
    if (!habitats.shape(piece).inside) continue;
    const { depth, name } = habitats.module(piece.module);
    // An upper floor hangs higher in the water, and its walls are asked the same.
    if (depth >= metres) continue;
    [metres, room] = [depth, name];
  }
  return { metres, room };
}

/** The same rooms with their floors clear of the ground here, or null where they cannot stand. */
function seated(
  habitats: Habitats,
  saved: HomeSave,
  rooms: readonly Piece[],
  { at: [x, bed, z], over }: Site,
  heading: number,
  ground: Ground,
): HomeSave | null {
  const home = { pieces: rooms };
  let [low, high, top] = [Infinity, -Infinity, 0];
  for (const piece of rooms) {
    const shape = habitats.shape(piece);
    if (indoors(shape.socket)) continue;
    const pose = habitats.pose(home, piece);
    const [dx, dz] = spin(pose.x, pose.z, heading);
    const land = heights(
      x + dx,
      z + dz,
      heading + pose.angle,
      shape.foot,
      ground,
      bed + ROOF,
      shape,
    );
    if (!land) return null;
    high = Math.max(high, land.high - pose.y);
    top = Math.max(top, pose.y + shape.top);
    // An upper floor stands on the one below it.
    if (pose.y < 1) low = Math.min(low, land.low - pose.y);
    if (high - low > UNEVEN) return null;
  }
  if (high === -Infinity) return null;
  const y = high + FLOOR_CLEARANCE;
  if (y + top + HEADROOM > bed + over || y + top > -AWASH) return null;
  const depths = new Map<number, number>();
  const moved = rooms.map((piece) => {
    if (indoors(habitats.shape(piece).socket)) return piece;
    const [dx, dz] = spin(piece.x, piece.z, heading);
    const depth = ground.depthAt([x + dx, y + piece.y, z + dz]);
    depths.set(piece.id, depth);
    return { ...piece, depth };
  });
  return {
    ...saved,
    origin: [x, y, z],
    heading,
    pieces: moved.map((piece) =>
      piece.host === null ? piece : { ...piece, depth: depths.get(piece.host) ?? piece.depth },
    ),
  };
}

/** Points round a place in the yard, nearest first. */
function* spots(x: number, z: number): Generator<readonly [number, number]> {
  yield [x, z];
  for (let r = STEP; r <= YARD * 1.6; r += STEP) {
    const count = Math.ceil((2 * Math.PI * r) / STEP);
    for (let i = 0; i < count; i++) {
      const angle = (2 * Math.PI * i) / count;
      yield [x + Math.cos(angle) * r, z + Math.sin(angle) * r];
    }
  }
}

/** One machine of the yard on the ground near its home, as close as it can be to where it stood. */
function planted(
  habitats: Habitats,
  home: HomeSave,
  piece: Piece,
  bed: number,
  ground: Ground,
): Piece | null {
  const shape = habitats.shape(piece);
  const { beside } = habitats.module(piece.module);
  const rooms = home.pieces.filter((other) => habitats.shape(other).inside);
  const [ox, oy, oz] = home.origin;
  // What stood far out on a long cable starts at the edge of the yard.
  const far = Math.hypot(piece.x, piece.z);
  const near = Math.min(1, (YARD - 2) / Math.max(far, 1));
  let tries = 0;
  const from = beside
    ? ground.sites(beside.deposit).flatMap(([sx, sz]): (readonly [number, number])[] => {
        const [lx, lz] = spin(sx - ox, sz - oz, -home.heading);
        return Math.hypot(lx, lz) < YARD ? [[lx, lz]] : [];
      })
    : [[piece.x * near, piece.z * near] as const];
  for (const [fx, fz] of from)
    for (const [x, z] of spots(fx, fz)) {
      if (beside && Math.hypot(x - fx, z - fz) > beside.metres) break;
      const out = Math.min(...rooms.map((room) => Math.hypot(room.x - x, room.z - z)));
      if (out > YARD || out < 2) continue;
      const [dx, dz] = spin(x, z, home.heading);
      const [wx, wz] = [ox + dx, oz + dz];
      const land = heights(
        wx,
        wz,
        home.heading + piece.turn,
        shape.foot,
        ground,
        bed + ROOF,
      );
      const middle = ground.heightAt(wx, wz, bed + ROOF);
      if (!land || middle === null || land.high - land.low > YARD_FALLS) continue;
      const y = Math.max(middle, land.high - YARD_SUNK);
      const stood = { ...piece, x, y: y - oy, z, depth: ground.depthAt([wx, y + 0.2, wz]) };
      if (!habitats.unfitted(home, stood, ground, [], true)) return stood;
      // Where nothing at all has been found by now, there is nothing.
      if (++tries > 160) return null;
    }
  return null;
}

/**
 * How a home could stand at a place: whichever way round it leaves the least behind. Null where its
 * rooms cannot stand at all. Nothing is changed by asking.
 */
export function land(
  habitats: Habitats,
  saved: HomeSave,
  site: Site,
  ground: Ground,
): Landing | null {
  const rooms = roomsOnly(habitats, saved.pieces);
  const others = habitats.homes.filter(({ id }) => id !== saved.id);
  let best: Landing | null = null;
  for (let turn = 0; turn < TURNS; turn++) {
    const heading = saved.heading + (turn * 2 * Math.PI) / TURNS;
    const home = seated(habitats, saved, rooms, site, heading, ground);
    if (!home || habitats.misfit(home, ground, others)) continue;
    let standing = home;
    const lost: Piece[] = [];
    for (const piece of yardOf(habitats, saved.pieces)) {
      const stood = planted(habitats, standing, piece, site.at[1], ground);
      if (stood) standing = { ...standing, pieces: [...standing.pieces, stood] };
      else lost.push(piece);
    }
    if (!best || lost.length < best.lost.length)
      best = { saved: inOrder(saved, standing), lost };
    if (!best.lost.length) break;
  }
  return best;
}
/** Pieces in the order in which they were built, which is what other things go by. */
const inOrder = (was: HomeSave, now: HomeSave): HomeSave => {
  const by = new Map(now.pieces.map((piece) => [piece.id, piece]));
  return { ...now, pieces: was.pieces.flatMap(({ id }) => by.get(id) ?? []) };
};

/** Where a home stands now, to come back to. */
export function standing(habitats: Habitats, { origin, heading, pieces }: HomeSave): Stood {
  return {
    origin: [...origin],
    heading,
    yard: yardOf(habitats, pieces).map(({ id, x, y, z, turn }) => ({ id, x, y, z, turn })),
  };
}

/** The way back up to where a home was built, with its yard as it was. Null once that is taken. */
export function regained(
  habitats: Habitats,
  saved: HomeSave,
  { origin, heading, yard }: Stood,
  ground: Ground,
): Landing | null {
  const depth = (x: number, y: number, z: number) => {
    const [dx, dz] = spin(x, z, heading);
    return ground.depthAt([origin[0] + dx, origin[1] + y, origin[2] + dz]);
  };
  const places = new Map(yard.map((place) => [place.id, place]));
  const rooms = roomsOnly(habitats, saved.pieces).map((piece) =>
    indoors(habitats.shape(piece).socket)
      ? piece
      : { ...piece, depth: depth(piece.x, piece.y, piece.z) },
  );
  const depths = new Map(rooms.map((piece) => [piece.id, piece.depth]));
  let home: HomeSave = {
    ...saved,
    origin: [...origin],
    heading,
    pieces: rooms.map((piece) =>
      piece.host === null ? piece : { ...piece, depth: depths.get(piece.host) ?? piece.depth },
    ),
  };
  const others = habitats.homes.filter(({ id }) => id !== saved.id);
  if (habitats.misfit(home, ground, others)) return null;
  const lost: Piece[] = [];
  for (const piece of yardOf(habitats, saved.pieces)) {
    const place = places.get(piece.id);
    const before = place && {
      ...piece,
      ...place,
      depth: depth(place.x, place.y + 0.2, place.z),
    };
    const stood =
      before && !habitats.unfitted(home, before, ground, others, true)
        ? before
        : planted(habitats, home, piece, origin[1], ground);
    if (stood) home = { ...home, pieces: [...home.pieces, stood] };
    else lost.push(piece);
  }
  return { saved: inOrder(saved, home), lost };
}

/** What comes off a home is taken apart, and what it was made of lies in the lockers. */
export function salvaged(
  habitats: Habitats,
  { saved, lost }: Landing,
  stackSize: (item: string) => number,
): HomeSave {
  const parts = new Map<string, number>();
  for (const piece of lost)
    for (const { item, count } of habitats.cost(piece) as readonly ItemAmount[])
      parts.set(item, (parts.get(item) ?? 0) + count);
  const storage = saved.storage.map((slot) => slot && { ...slot });
  for (const [item, count] of parts) {
    let left = count;
    const most = Math.min(999, Math.max(1, stackSize(item)));
    const put = (i: number, held: number) => {
      const more = Math.min(left, most - held);
      if (more <= 0) return;
      storage[i] = { item, count: held + more };
      left -= more;
    };
    for (const [i, slot] of storage.entries())
      if (slot?.item === item && slot.charge === undefined) put(i, slot.count);
    for (const [i, slot] of storage.entries()) if (!slot && left > 0) put(i, 0);
    // Whatever is too much for the lockers stands beside them. None of it is ever thrown away.
    while (left > 0) put(storage.length, 0);
  }
  return { ...saved, storage };
}
