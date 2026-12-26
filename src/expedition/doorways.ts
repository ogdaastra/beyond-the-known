import type { Vec3 } from '../contracts';
import type { Expedition } from './expedition';
import { DOOR_HEIGHT, HATCH, turnPoint } from './habitat-shapes';
import type { Habitats, Home, Piece } from './habitats';
import { craftOrigin, inCabin } from './survey-craft';

/** Middle of the open bay of the landing craft. */
const bay: Vec3 = [craftOrigin[0] - 3.6, craftOrigin[1] + 1.4, craftOrigin[2]];

/** From one room into the next, or out of doors where `to` is null. */
interface Doorway {
  readonly at: Vec3;
  readonly to: number | null;
}

/** Every doorway of a home by the room it leads out of. */
type Plan = ReadonlyMap<number, readonly Doorway[]>;

/** Rooms are never changed in place, so a list of them always has the same doorways. */
const plans = new WeakMap<Home['pieces'], Plan>();

function planOf(habitats: Habitats, home: Home): Plan {
  const known = plans.get(home.pieces);
  if (known) return known;
  const middle = DOOR_HEIGHT / 2;
  const plan = new Map(
    habitats.rooms(home).map((piece) => {
      const doorways: Doorway[] = habitats.ports(piece).flatMap((port) => {
        const next = habitats.beyond(home, port, piece.id);
        return next ? [{ at: home.toWorld(port.x, port.y + middle, port.z), to: next.id }] : [];
      });
      const { door } = habitats.shape(piece);
      if (door) {
        const [x, z] = turnPoint(door.outer, 0, piece.turn);
        doorways.push({
          at: home.toWorld(piece.x + x, piece.y + middle, piece.z + z),
          to: null,
        });
      }
      return [piece.id, doorways] as const;
    }),
  );
  plans.set(home.pieces, plan);
  return plan;
}

interface Walk {
  readonly room: number | null;
  readonly at: Vec3;
  readonly far: number;
  readonly doors: readonly Vec3[];
}

const apart = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** The shortest way through a home, from a point in a room to one in another or out of doors. */
function walk(
  habitats: Habitats,
  { home, piece }: { readonly home: Home; readonly piece: Piece },
  from: Vec3,
  to: Vec3,
  last: Piece | null,
): readonly Vec3[] {
  const plan = planOf(habitats, home);
  const goal = last?.id ?? null;
  const been = new Set<number | null>();
  const open: Walk[] = [{ room: piece.id, at: from, far: 0, doors: [] }];
  for (;;) {
    let best = 0;
    const whole = ({ far, at }: Walk) => far + apart(at, to);
    for (const [i, step] of open.entries()) {
      const least = open[best];
      if (least && whole(step) < whole(least)) best = i;
    }
    const [step] = open.splice(best, 1);
    if (!step) return [];
    const { room, at, far, doors } = step;
    if (room === goal) return doors;
    if (room === null || been.has(room)) continue;
    been.add(room);
    const shaft = home.pieces.find(({ id }) => id === room);
    const storey = shaft && habitats.shape(shaft).storey;
    for (const door of plan.get(room) ?? []) {
      const way = [...doors];
      // From one floor of a shaft to the other it goes through the hatch.
      if (storey && Math.abs(door.at[1] - at[1]) > storey / 2) {
        const [x, z] = turnPoint((HATCH.x0 + HATCH.x1) / 2, 0, shaft.turn);
        way.push(home.toWorld(shaft.x + x, shaft.y + storey, shaft.z + z));
      }
      way.push(door.at);
      open.push({ room: door.to, at: door.at, far: far + apart(at, door.at), doors: way });
    }
  }
}

/**
 * The doorways on the way from one point to another, where at least one of them is indoors. They may
 * be open or shut. There are none if both are in one room, or if nothing leads there.
 */
export function doorsBetween({ habitats }: Expedition, from: Vec3, to: Vec3): readonly Vec3[] {
  const [here, there] = [inCabin(from), inCabin(to)];
  if (here || there) return here && there ? [] : [bay];
  const [a, b] = [habitats.roomAt(from), habitats.roomAt(to)];
  if (a && b) return a.home === b.home ? walk(habitats, a, from, to, b.piece) : [];
  if (a) return walk(habitats, a, from, to, null);
  if (b) return [...walk(habitats, b, to, from, null)].reverse();
  return [];
}
