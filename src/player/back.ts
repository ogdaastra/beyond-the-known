import { Matrix4, Vector3, type BufferGeometry, type Quaternion } from 'three';
import type { Mount } from '../contracts';
import { clamp } from './springs';

const { abs, floor, hypot, max, min } = Math;
type Point = [number, number, number];

/** Its skin is looked through in squares that are so many metres wide. */
const CELL = 0.4;
const cell = (i: number, j: number) => (i + 500) * 1000 + j + 500;
/** Skin that leans further over than this is its side, and nobody lies on that. */
const STEEP = 0.42;
/** Metres to either side of a point that its slope is felt over, and behind and ahead of it. */
const FEEL = 0.09;
const HEEL = 0.13;
const TOES = 0.035;
const TIPS = 0.12;

/** The upper side of an animal at rest: how high its skin is over any place on it. */
export class Back {
  private readonly cells = new Map<number, number[]>();
  private readonly corners: Float32Array;

  constructor(skin: BufferGeometry, { fore, aft, wide }: Mount['back']) {
    const at = skin.getAttribute('position');
    const limb = skin.getAttribute('limb');
    const index = skin.getIndex();
    const kept: number[] = [];
    const count = (index?.count ?? at.count) / 3;
    const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
    const [ab, ac] = [new Vector3(), new Vector3()];
    for (let n = 0; n < count; n++) {
      const [i, j, k] = [0, 1, 2].map((m) => index?.getX(n * 3 + m) ?? n * 3 + m) as Point;
      // What moves by itself is not to be held on to.
      if (max(limb.getX(i), limb.getX(j), limb.getX(k)) > 1e-4) continue;
      a.fromBufferAttribute(at, i);
      b.fromBufferAttribute(at, j);
      c.fromBufferAttribute(at, k);
      if (min(a.z, b.z, c.z) > fore + 1 || max(a.z, b.z, c.z) < aft - 1) continue;
      if (min(abs(a.x), abs(b.x), abs(c.x)) > wide + 0.5) continue;
      ab.subVectors(b, a);
      ac.subVectors(c, a);
      ab.cross(ac);
      if (abs(ab.y) < 1e-7 || ab.y < 0.3 * ab.length()) continue;
      const first = kept.length;
      kept.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
      const [west, east] = [floor(min(a.x, b.x, c.x) / CELL), floor(max(a.x, b.x, c.x) / CELL)];
      const [from, to] = [floor(min(a.z, b.z, c.z) / CELL), floor(max(a.z, b.z, c.z) / CELL)];
      for (let i = west; i <= east; i++)
        for (let j = from; j <= to; j++) {
          const found = this.cells.get(cell(i, j));
          if (found) found.push(first);
          else this.cells.set(cell(i, j), [first]);
        }
    }
    this.corners = Float32Array.from(kept);
  }

  /** How high its skin is there, or null where there is none to lie on. */
  height(x: number, z: number): number | null {
    const { corners } = this;
    let best: number | null = null;
    const found = this.cells.get(cell(floor(x / CELL), floor(z / CELL)));
    if (!found) return null;
    for (const o of found) {
      const ax = corners[o] ?? 0;
      const ay = corners[o + 1] ?? 0;
      const az = corners[o + 2] ?? 0;
      const ux = (corners[o + 3] ?? 0) - ax;
      const uz = (corners[o + 5] ?? 0) - az;
      const vx = (corners[o + 6] ?? 0) - ax;
      const vz = (corners[o + 8] ?? 0) - az;
      const area = ux * vz - uz * vx;
      const px = x - ax;
      const pz = z - az;
      const s = (px * vz - pz * vx) / area;
      const t = (ux * pz - uz * px) / area;
      if (!(s >= -1e-4 && t >= -1e-4 && s + t <= 1.0002)) continue;
      const y = ay + ((corners[o + 4] ?? 0) - ay) * s + ((corners[o + 7] ?? 0) - ay) * t;
      if (best === null || y > best) best = y;
    }
    return best;
  }

  /**
   * How it slopes under a palm that lies there, and how far ahead of it that was felt: only as far as
   * the palm goes where it falls away in front of it, and up to the fingertips where it rises.
   */
  slope(x: number, z: number): readonly [slope: number, ahead: number] {
    const y = this.height(x, z) ?? 0;
    const heel = this.height(x, z - HEEL) ?? y;
    const [toes, tips] = [this.height(x, z + TOES) ?? y, this.height(x, z + TIPS) ?? y];
    const [near, far] = [(toes - heel) / (TOES + HEEL), (tips - heel) / (TIPS + HEEL)];
    return far > near ? [far, TIPS] : [near, TOES];
  }

  /** Whether somebody could lie there: on top of it, and not down its side. */
  flat(x: number, z: number): boolean {
    const y = [this.height(x - 0.2, z), this.height(x + 0.2, z), this.height(x, z)] as const;
    if (y.includes(null)) return false;
    const slope = ((y[1] ?? 0) - (y[0] ?? 0)) / 0.4;
    return 1 / hypot(1, slope) > STEEP;
  }
}

/** A point of a body, and which way it lies there: ahead towards its nose, off its skin and to its left. */
export interface Spot {
  readonly at: Vector3;
  readonly fore: Vector3;
  readonly off: Vector3;
}
export const spot = (): Spot => ({ at: new Vector3(), fore: new Vector3(), off: new Vector3() });

const out: Point = [0, 0, 0];
const side = new Vector3();
const far = new Vector3();

/** Where that place on its back is now. */
export function find(mount: Mount, back: Back, x: number, z: number, into: Spot): Spot {
  const y = back.height(x, z) ?? 0;
  const put = (dx: number, dz: number, to: Vector3) => {
    mount.place(x + dx, back.height(x + dx, z + dz) ?? y, z + dz, out);
    return to.fromArray(out);
  };
  put(FEEL, 0, side).sub(put(-FEEL, 0, far));
  put(0, back.slope(x, z)[1], into.fore).sub(put(0, -HEEL, far));
  into.off.crossVectors(into.fore, side).normalize();
  into.fore.normalize();
  put(0, 0, into.at);
  return into;
}

const [across, along, over] = [new Vector3(), new Vector3(), new Vector3()];
const frame = new Matrix4();
/** Which way its whole body is turned there: its left to +X, its back up to +Y and its nose to +Z. */
export function bearing(mount: Mount, z: number, into: Quaternion): Quaternion {
  mount.place(0, 0, z + 0.8, out);
  along.fromArray(out);
  mount.place(0, 0, z - 0.8, out);
  along.sub(far.fromArray(out)).normalize();
  mount.place(0.5, 0, z, out);
  across.fromArray(out);
  mount.place(-0.5, 0, z, out);
  across.sub(far.fromArray(out));
  over.crossVectors(along, across).normalize();
  across.crossVectors(over, along);
  return into.setFromRotationMatrix(frame.makeBasis(across, over, along));
}

/**
 * The place on its back that is nearest to `eye`, in metres on the body at rest, and how far off that
 * is. It only looks at a few dozen places, so it can be asked in every frame.
 */
export function nearest(
  mount: Mount,
  back: Back,
  eye: Vector3,
  into: { x: number; z: number },
): number {
  const { fore, aft, wide } = mount.back;
  let least = Infinity;
  const look = (x: number, z: number) => {
    if (z > fore || z < aft || abs(x) > wide || !back.flat(x, z)) return;
    mount.place(x, back.height(x, z) ?? 0, z, out);
    const gap = hypot(out[0] - eye.x, out[1] - eye.y, out[2] - eye.z);
    if (gap < least) {
      least = gap;
      into.x = x;
      into.z = z;
    }
  };
  for (let z = fore; z > aft; z -= 1.5) look(0, z);
  look(0, aft);
  if (least === Infinity) return least;
  for (const step of [0.8, 0.4, 0.2]) {
    const { x, z } = into;
    for (const dx of [-2, -1, 0, 1, 2])
      for (const dz of [-1, 0, 1]) look(clamp(x + dx * step, -wide, wide), z + dz * step);
  }
  return least;
}
