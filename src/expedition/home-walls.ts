import type { Vec3 } from '../contracts';
import { Structure, upright, type Block } from '../core/walls';
import type { Fixture, Frame } from './moving-room';
import { spin } from './habitat-shapes';
import { solidsOf } from './habitat-solids';
import type { Habitats, Home, Piece } from './habitats';

/** Metres that a room reaches down below its floor. */
const KEEL = 0.3;

/** What one piece of a home takes up of the sea. An airlock counts whether or not it is flooded. */
function* blocksOf(habitats: Habitats, home: Home, piece: Piece): Generator<Block> {
  const shape = habitats.shape(piece);
  const { foot, top, cut, climb, inside, socket } = shape;
  const { x, y, z, angle } = habitats.pose(home, piece);
  const block = (at: Vec3, half: Vec3, turn = 0, lean = 0): Block => {
    const [dx, dz] = spin(at[0], at[2], angle);
    return {
      at: home.toWorld(x + dx, y + at[1], z + dz),
      half,
      axes: upright(home.heading + angle + turn, lean),
    };
  };
  if (inside) {
    const [wide, deep] = [(foot.x1 - foot.x0) / 2, (foot.z1 - foot.z0) / 2];
    const middle: Vec3 = [(foot.x0 + foot.x1) / 2, (top - KEEL) / 2, (foot.z0 + foot.z1) / 2];
    if (climb) {
      const lean = Math.atan2(climb.rise, 2 * wide);
      const high = ((top - climb.rise + KEEL) / 2) * Math.cos(lean);
      yield block(middle, [Math.hypot(wide, climb.rise / 2), high, deep], 0, lean);
    } else yield { ...block(middle, [wide, (top + KEEL) / 2, deep]), cut };
  }
  // Whatever stands in the open, and what sticks out over a berth.
  if (inside ? shape.berth : socket === 'yard')
    for (const { at, half, turn, lean } of solidsOf(habitats.module(piece.module).shape))
      if (!inside || at[0] > foot.x1) yield block(at, half, turn, lean);
}

/** Every home, as whatever swims there has to go round it. Each is worked out again once it changes. */
export class HomeWalls {
  private readonly known = new Map<
    Home,
    { readonly pieces: Home['pieces']; readonly walls: Structure | null }
  >();

  constructor(private readonly habitats: Habitats) {}

  *all(): Generator<Structure> {
    const { known, habitats } = this;
    const { homes } = habitats;
    if (known.size > homes.length)
      for (const home of known.keys()) if (!homes.includes(home)) known.delete(home);
    for (const home of homes) {
      let one = known.get(home);
      if (one?.pieces !== home.pieces) {
        const { pieces } = home;
        const blocks = pieces.flatMap((piece) => [...blocksOf(habitats, home, piece)]);
        one = { pieces, walls: blocks.length ? new Structure(blocks) : null };
        known.set(home, one);
      }
      if (one.walls) yield one.walls;
    }
  }
}

/** The boxes that a vehicle is made of, wherever it is now. */
export class HullWalls {
  private readonly was: number[] = [];
  private made: Structure | null = null;

  constructor(private readonly hull: readonly Fixture[]) {}

  /** `parked` is one that stays where it is until somebody gets in. */
  at({ position: p, turn: q }: Frame, parked: boolean): Structure {
    const now = [p.x, p.y, p.z, q.x, q.y, q.z, q.w, parked ? 1 : 0];
    const { was } = this;
    if (this.made && now.every((value, i) => Math.abs(value - (was[i] ?? NaN)) < 0.004))
      return this.made;
    this.was.splice(0, Infinity, ...now);
    const { x, y, z, w } = q;
    const axes = [
      ...[1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w)],
      ...[2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w)],
      ...[2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y)],
    ];
    const from = [p.x, p.y, p.z] as const;
    const blocks = this.hull.map(({ at: [a, b, c], half }): Block => {
      const at = [0, 1, 2].map(
        (k) =>
          (from[k] ?? 0) + a * (axes[k] ?? 0) + b * (axes[3 + k] ?? 0) + c * (axes[6 + k] ?? 0),
      ) as unknown as Vec3;
      return { at, half, axes, moves: !parked };
    });
    return (this.made = new Structure(blocks, parked));
  }
}
