import { floorAt, indoors, spin } from './habitat-shapes';
import { OVER, type Ground, type Habitats, type Home, type Piece } from './habitats';

/** How far under its floor a leg is fixed to a room. */
const FIXED = 0.24;
/** Under a machine in the yard, a gap smaller than this needs no leg. */
const GAP = 0.6;

/** One leg under a room, in the habitat's own frame. */
export interface Leg {
  readonly x: number;
  readonly z: number;
  readonly top: number;
  readonly base: number;
  /** It stands on the roof of another module, not on the ground. */
  readonly onRoof: boolean;
}

/** The highest module under a point, and where a leg could stand on it. Null is open ground. */
export function beneath(
  habitats: Habitats,
  home: Home,
  [x, y, z]: readonly [number, number, number],
  pieces: readonly Piece[] = home.pieces,
  except?: Piece,
): { readonly roof: number | null } | null {
  let found: { roof: number | null } | null = null;
  let highest = -Infinity;
  for (const piece of pieces) {
    const { foot, cut, socket, roof } = habitats.shape(piece);
    if (piece === except || indoors(socket) || piece.y >= y - 0.5 || piece.y <= highest) continue;
    const pose = habitats.pose(home, piece);
    const [lx, lz] = spin(x - pose.x, z - pose.z, -pose.angle);
    if (lx < foot.x0 || lx > foot.x1 || lz < foot.z0 || lz > foot.z1) continue;
    if (cut !== undefined && Math.abs(lx) + Math.abs(lz) > cut + 0.2) continue;
    highest = piece.y;
    found = { roof: roof === undefined ? null : piece.y + roof };
  }
  return found;
}

/**
 * The four legs of a room, in order round it. Each reaches down to the ground, or to the roof
 * below. Over glass there is nothing to stand on, so that one is left out. A machine in the yard
 * only has legs where a slope falls away from it.
 */
export function legsOf(
  habitats: Habitats,
  home: Home,
  piece: Piece,
  ground: Pick<Ground, 'heightAt'>,
  pieces: readonly Piece[] = home.pieces,
): (Leg | null)[] {
  const shape = habitats.shape(piece);
  const yard = shape.socket === 'yard';
  if (!shape.inside && !yard) return [];
  const pose = habitats.pose(home, piece);
  const { x0, x1, z0, z1 } = shape.foot;
  const inset = Math.min(0.95, (x1 - x0) * 0.2);
  return (
    [
      [x0 + inset, z0 + inset],
      [x1 - inset, z0 + inset],
      [x1 - inset, z1 - inset],
      [x0 + inset, z1 - inset],
    ] as const
  ).map(([across, along]) => {
    const [dx, dz] = spin(across, along, pose.angle);
    const [x, z] = [pose.x + dx, pose.z + dz];
    const top = pose.y + floorAt(shape, across) - (yard ? 0 : FIXED);
    const below = beneath(habitats, home, [x, top, z], pieces, piece);
    if (below) return below.roof === null ? null : { x, z, top, base: below.roof, onRoof: true };
    const [wx, , wz] = home.toWorld(x, 0, z);
    const land = ground.heightAt(wx, wz, home.origin[1] + top + OVER);
    const base = land === null ? top - 0.1 : Math.min(top - 0.1, land - home.origin[1]);
    if (yard && top - base < GAP) return null;
    return { x, z, top, base, onRoof: false };
  });
}
