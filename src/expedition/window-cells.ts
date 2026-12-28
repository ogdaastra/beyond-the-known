import { Box3, BufferAttribute, BufferGeometry, Sphere, Vector3 } from 'three';
import type { Part, Run } from '../contracts';

/** A corner of a home, and which triangles it is made of. */
interface Cell {
  readonly start: number;
  readonly count: number;
  readonly around: Sphere;
}

/** Stitches and screws come last in each part (room-batch.ts), and no glass shows them. */
function runsOf({ userData, index, attributes }: BufferGeometry): readonly Run[] {
  const parts = userData['parts'] as readonly Part[] | undefined;
  if (parts) return parts.map(({ finest, simpler }) => simpler[1] ?? finest);
  return [{ start: 0, count: index?.count ?? attributes['position']?.count ?? 0 }];
}

/** Metres along each side of a cell. */
const WIDE = 1.6;
/** Corners that are sooner drawn unseen than left out with a call of their own. */
const SPARE = 1800;

/**
 * The rooms of a home, put in order, so that each pane draws only the corner that it shows. All of a
 * large home, once for every pane of a dome, would be more than the sea outside.
 */
export class Cells {
  private readonly order: BufferAttribute;
  private readonly cells: readonly Cell[];
  private readonly lent: BufferGeometry[] = [];

  constructor(private readonly rooms: BufferGeometry) {
    const position = rooms.getAttribute('position');
    const bins = new Map<string, { readonly corners: number[]; readonly box: Box3 }>();
    const middle = new Vector3();
    const points = [new Vector3(), new Vector3(), new Vector3()];
    const { index } = rooms;
    let shown = 0;
    for (const { start, count } of runsOf(rooms)) {
      shown += count;
      for (let i = start; i + 2 < start + count; i += 3) {
        const corners = [i, i + 1, i + 2].map((at) => (index ? index.getX(at) : at));
        middle.setScalar(0);
        for (const [n, point] of points.entries())
          middle.add(point.fromBufferAttribute(position, corners[n] ?? 0));
        middle.divideScalar(3 * WIDE).floor();
        const key = `${String(middle.x)},${String(middle.z)}`;
        let bin = bins.get(key);
        if (!bin) bins.set(key, (bin = { corners: [], box: new Box3() }));
        bin.corners.push(...corners);
        for (const point of points) bin.box.expandByPoint(point);
      }
    }
    const order = new Uint32Array(Math.floor(shown / 3) * 3);
    const cells: Cell[] = [];
    let start = 0;
    for (const { corners, box } of bins.values()) {
      order.set(corners, start);
      cells.push({ start, count: corners.length, around: box.getBoundingSphere(new Sphere()) });
      start += corners.length;
    }
    this.order = new BufferAttribute(order, 1);
    this.cells = cells;
  }

  /** The same rooms, to be drawn in part. */
  lend(): BufferGeometry {
    const part = new BufferGeometry();
    for (const name of ['position', 'color'])
      part.setAttribute(name, this.rooms.getAttribute(name));
    part.setIndex(this.order);
    this.lent.push(part);
    return part;
  }

  /** Leaves in `part` what is seen, and says whether that is anything. */
  choose(part: BufferGeometry, seen: (around: Sphere) => boolean): boolean {
    part.clearGroups();
    let last: { start: number; count: number } | undefined;
    for (const { start, count, around } of this.cells) {
      if (!seen(around)) continue;
      if (last && start - last.start - last.count < SPARE) last.count = start + count - last.start;
      else {
        part.addGroup(start, count, 0);
        last = part.groups.at(-1);
      }
    }
    return !!last;
  }

  /** The corners themselves belong to the home, which goes on drawing them. */
  dispose(): void {
    for (const [i, part] of this.lent.splice(0).entries()) {
      for (const name of ['position', 'color']) part.deleteAttribute(name);
      if (i) part.setIndex(null);
      part.dispose();
    }
  }
}
