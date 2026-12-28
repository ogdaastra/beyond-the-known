import { Box3, Matrix4, Vector3, type BufferGeometry, type Sphere } from 'three';
import type { InSight } from '../contracts';
import type { Habitats, Home, Piece } from './habitats';
import { DOOR_HALF, DOOR_HEIGHT, floorAt, turnPoint } from './habitat-shapes';
import { HomeSight, OUTSIDE, type Opening } from './home-sight';

/** Half as thick as a doorway is, with the frames on both sides of it. */
const DEEP = 0.25;
/** A window that is no thicker than this, in metres, lies in one plane. */
const FLAT = 0.4;
/** How far a hand or a camera may be past the wall and still be in the room. */
const ROUND = 0.05;

/** Which way a side of a room faces. */
const wayOut = (side: number): Vector3 => {
  const [x, z] = turnPoint(1, 0, side);
  return new Vector3(x, 0, z);
};

/** All of the glass, with the frame round it. */
const boxOf = (glass?: BufferGeometry): Box3 => {
  glass?.computeBoundingBox();
  return (glass?.boundingBox ?? new Box3()).clone().expandByScalar(0.06);
};

const point = new Vector3();
const back = new Matrix4();

/** The rooms of a home and everything that leads from one to the next, or out to the sea. */
export class HomeSpaces {
  /** Which space each room is, by its id. */
  private readonly spaces = new Map<number, number>();
  private readonly rooms: Piece[] = [];
  private readonly sight: HomeSight;

  constructor(
    private readonly habitats: Habitats,
    home: Home,
    pieces: readonly Piece[],
    /** The panes in a room, in its frame, and those in the plate over an opening. */
    glassOf: (piece: Piece | null) => BufferGeometry | undefined,
    /** How a room stands. */
    standing: (piece: Piece) => Matrix4,
  ) {
    for (const piece of pieces) {
      if (!habitats.shape(piece).inside) continue;
      this.rooms.push(piece);
      this.spaces.set(piece.id, this.rooms.length);
    }
    const openings: Opening[] = [];
    for (const [i, piece] of this.rooms.entries()) {
      const here = i + 1;
      for (const { x, y, z, side } of habitats.ports(piece)) {
        const next = habitats.beyond(home, { x, y, z, side }, piece.id);
        // What is still being built there is drawn by somebody else, and has no plate over the hole.
        const there = (next && this.spaces.get(next.id)) ?? OUTSIDE;
        if (there > here) continue;
        if (!next) {
          openings.push({
            between: [here, OUTSIDE],
            way: wayOut(side),
            box: boxOf(glassOf(null)).applyMatrix4(
              new Matrix4().makeRotationY((side * Math.PI) / 2).setPosition(x, y, z),
            ),
          });
          continue;
        }
        const wide = DOOR_HALF + 0.1;
        const [dx, dz] = side % 2 ? [wide, DEEP] : [DEEP, wide];
        openings.push({
          between: [here, there],
          way: wayOut(side),
          box: new Box3(
            new Vector3(x - dx, y - 0.1, z - dz),
            new Vector3(x + dx, y + DOOR_HEIGHT + 0.15, z + dz),
          ),
        });
      }
      const [glass, matrix] = [glassOf(piece), standing(piece)];
      if (glass) {
        const box = boxOf(glass);
        const size = box.getSize(new Vector3());
        const flat = (['x', 'y', 'z'] as const).find((k) => size[k] < FLAT);
        const way = flat && new Vector3();
        if (way) way[flat] = Math.sign(box.min[flat] + box.max[flat] - (flat === 'y' ? 2 : 0));
        openings.push({
          between: [here, OUTSIDE],
          box: box.applyMatrix4(matrix),
          ...(way && { way: way.transformDirection(matrix) }),
        });
      }
      const { door } = habitats.shape(piece);
      if (door)
        openings.push({
          between: [here, OUTSIDE],
          way: new Vector3(1, 0, 0).transformDirection(matrix),
          box: new Box3(
            new Vector3(door.outer - DEEP, -0.1, -DOOR_HALF - 0.1),
            new Vector3(door.outer + DEEP, DOOR_HEIGHT + 0.15, DOOR_HALF + 0.1),
          ).applyMatrix4(matrix),
        });
    }
    this.sight = new HomeSight(this.rooms.length + 1, openings);
  }

  /** The space that something in the home stands in. */
  of(piece: Piece): number {
    return this.spaces.get(piece.id) ?? this.spaces.get(piece.host ?? -1) ?? OUTSIDE;
  }

  /** Every space that a point in the frame of the home may be in. */
  private at({ x, y, z }: Vector3): number[] {
    const maybe = [OUTSIDE];
    for (const [i, piece] of this.rooms.entries()) {
      const shape = this.habitats.shape(piece);
      const { foot, inside, ceiling = 0, cut = Infinity } = shape;
      const [px, pz] = turnPoint(x - piece.x, z - piece.z, -piece.turn);
      const up = y - piece.y;
      const within = (r: typeof foot, by: number) =>
        px > r.x0 - by && px < r.x1 + by && pz > r.z0 - by && pz < r.z1 + by;
      const floor = floorAt(shape, px);
      if (
        inside &&
        within(inside, 0) &&
        up > floor &&
        up < floor + ceiling &&
        Math.abs(px) + Math.abs(pz) < cut
      )
        return [i + 1];
      if (within(foot, ROUND) && up > -0.4 && up < shape.top) maybe.push(i + 1);
    }
    return maybe;
  }

  /** For parts that each stand in one of the spaces, and the balls round them. */
  over(owners: readonly number[], balls: readonly Sphere[]): InSight {
    return (eye, matrixWorld) => {
      point.setFromMatrixPosition(eye.matrixWorld).applyMatrix4(back.copy(matrixWorld).invert());
      this.sight.look(eye, matrixWorld, this.at(point));
      return (part) => {
        const [owner, ball] = [owners[part], balls[part]];
        return owner === undefined || !ball || this.sight.sees(owner, ball);
      };
    };
  }
}
