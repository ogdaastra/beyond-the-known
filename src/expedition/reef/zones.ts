import { Vector3, type BufferGeometry } from 'three';
import { floorAt, spin, type Shape } from '../habitat-shapes';
import type { Habitats, Home, Piece, Pose } from '../habitats';

/** Metres of open water that a window keeps in front of it. */
const VIEW = 1.7;
/** Half the width that a way in needs, or a room that may be joined there later. */
const WAY = 1.3;

/** A pane, as a disc that looks out one way. */
interface Pane {
  readonly at: Vector3;
  readonly out: Vector3;
  readonly wide: number;
}
/** A box in the frame of one piece. `lean` is a piece whose floor climbs. */
interface Room {
  readonly pose: Pose;
  readonly x0: number;
  readonly x1: number;
  readonly z0: number;
  readonly z1: number;
  readonly y0: number;
  readonly y1: number;
  readonly cut?: number;
  readonly climbs?: Shape;
}

/** What nothing may grow into, in the frame of the home. */
export interface Zones {
  /** The outside of every piece, by its id, so that a plant on one may touch only that. */
  readonly hulls: ReadonlyMap<number, Room>;
  /** Behind the walls. */
  readonly cabins: readonly Room[];
  /** Doors and what is in front of them, berths, and every opening that a room could join. */
  readonly ways: readonly Room[];
  readonly panes: readonly Pane[];
}

const inRoom = (room: Room, x: number, y: number, z: number, give = 0): boolean => {
  const { pose, x0, x1, z0, z1, y0, y1, cut = Infinity, climbs } = room;
  const [lx, lz] = spin(x - pose.x, z - pose.z, -pose.angle);
  if (lx < x0 - give || lx > x1 + give || lz < z0 - give || lz > z1 + give) return false;
  if (Math.abs(lx) + Math.abs(lz) > cut + give) return false;
  const up = y - pose.y - (climbs ? floorAt(climbs, lx) : 0);
  return up > y0 - give && up < y1 + give;
};

function panesOf(glass: BufferGeometry, pose: Pose): Pane[] {
  const points = glass.getAttribute('position');
  const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
  const middle = new Vector3(pose.x, pose.y + 1.3, pose.z);
  const panes: Pane[] = [];
  for (let i = 0; i + 2 < points.count; i += 3) {
    const at = new Vector3();
    [a, b, c].forEach((corner, j) => {
      corner.fromBufferAttribute(points, i + j);
      const [x, z] = spin(corner.x, corner.z, pose.angle);
      corner.set(pose.x + x, pose.y + corner.y, pose.z + z);
      at.addScaledVector(corner, 1 / 3);
    });
    const wide = Math.max(at.distanceTo(a), at.distanceTo(b), at.distanceTo(c));
    const out = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
    if (!out.lengthSq()) continue;
    if (out.dot(at.clone().sub(middle)) < 0) out.negate();
    panes.push({ at, out, wide });
  }
  return panes;
}

/** `glassOf` is the glass of a piece in its own frame, if it has any. */
export function zonesOf(
  habitats: Habitats,
  home: Home,
  glassOf: (piece: Piece) => BufferGeometry | undefined,
): Zones {
  const hulls = new Map<number, Room>();
  const cabins: Room[] = [];
  const ways: Room[] = [];
  const panes: Pane[] = [];
  for (const piece of home.pieces) {
    const shape = habitats.shape(piece);
    const { foot, top, inside, ceiling = 0, cut, climb, apron, berth, door, socket } = shape;
    if (!inside && socket !== 'yard') continue;
    const pose = habitats.pose(home, piece);
    const climbs = climb && { climbs: shape };
    hulls.set(piece.id, {
      ...{ pose, ...foot, y0: -0.3, y1: top - (climb?.rise ?? 0) },
      ...{ ...(cut && { cut }), ...climbs },
    });
    if (inside)
      cabins.push({
        pose,
        x0: Math.max(inside.x0 - 0.05, foot.x0 + 0.14),
        x1: Math.min(inside.x1 + 0.05, foot.x1 - 0.14),
        z0: Math.max(inside.z0 - 0.05, foot.z0 + 0.14),
        z1: Math.min(inside.z1 + 0.05, foot.z1 - 0.14),
        ...{ y0: -0.2, y1: ceiling + 0.06 },
        ...{ ...(cut && { cut: cut - 0.2 }), ...climbs },
      });
    for (const { x, y, z, side } of habitats.ports(piece))
      ways.push({
        pose: { x, y, z, angle: (side * Math.PI) / 2 },
        ...{ x0: -0.3, x1: 1.5, z0: -WAY, z1: WAY, y0: -0.4, y1: 2.55 },
      });
    // From well below its sill, for somebody who comes up to it from the sea bed.
    if (apron)
      ways.push({
        pose,
        ...{ x0: (door?.outer ?? apron.x0) - 0.3, x1: apron.x1 + 0.6 },
        ...{ z0: apron.z0 - 0.3, z1: apron.z1 + 0.3, y0: -7, y1: 2.75 },
      });
    if (berth) ways.push({ pose, ...berth, x0: foot.x1 - 0.5, y0: -7, y1: 3.6 });
    const glass = glassOf(piece);
    if (glass) panes.push(...panesOf(glass, pose));
  }
  return { hulls, cabins, ways, panes };
}

/** Whether there is open water for `reach` metres all round a place. */
export function open(zones: Zones, { x, y, z }: Vector3, reach: number): boolean {
  for (const hull of zones.hulls.values()) if (inRoom(hull, x, y, z, reach)) return false;
  return true;
}

/** The part of them that can matter within `reach` of a place. */
export function zonesNear(zones: Zones, { x, y, z }: Vector3, reach: number): Zones {
  const near = ({ pose }: Room) => Math.hypot(pose.x - x, pose.z - z) < reach + 8;
  return {
    hulls: new Map([...zones.hulls].filter(([, room]) => near(room))),
    cabins: zones.cabins.filter(near),
    ways: zones.ways.filter(near),
    panes: zones.panes.filter(
      ({ at, wide }) => Math.hypot(at.x - x, at.y - y, at.z - z) < reach + wide + VIEW,
    ),
  };
}

/** Whether a point is in the way of somebody, or of what they look at. `own` is what it grows on. */
export function kept(zones: Zones, { x, y, z }: Vector3, own: number | null): boolean {
  for (const [id, hull] of zones.hulls)
    if (id !== own && inRoom(hull, x, y, z, own === null ? 0 : 0.08)) return true;
  if (zones.cabins.some((room) => inRoom(room, x, y, z))) return true;
  if (zones.ways.some((room) => inRoom(room, x, y, z))) return true;
  return zones.panes.some(({ at, out, wide }) => {
    const [dx, dy, dz] = [x - at.x, y - at.y, z - at.z];
    const along = dx * out.x + dy * out.y + dz * out.z;
    if (along < -0.12 || along > VIEW) return false;
    return dx * dx + dy * dy + dz * dz - along * along < (0.92 * wide) ** 2;
  });
}
