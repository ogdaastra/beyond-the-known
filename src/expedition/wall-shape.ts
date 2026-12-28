import { Vector3, type BufferGeometry, type Matrix4 } from 'three';

/** A place for a card on a wall: its middle, and the way out of the wall. */
export interface Place {
  readonly at: Vector3;
  readonly out: Vector3;
}
/** The same, and the point on the wall that the look met. */
export interface Fit extends Place {
  readonly met: Vector3;
}
/** Something that a room is drawn with, and where it stands in the frame of the home. */
export interface Panel {
  readonly geometry: BufferGeometry;
  readonly matrix: Matrix4;
}

/** A wall may lean this much, as the sine of it, before it is a floor or a ceiling. */
const LEANS = 0.36;
/** Metres by which a rib may stand out of the wall, or the middle of a card stand off it. */
const UNEVEN = 0.026;
/** Metres by which its edges may stand off, as they do over the gap beside the door of a locker. */
const LOOSE = 0.05;
/** An edge right over a gap is felt for this much further in, in metres. */
const INSET = 0.03;
/** Metres between the places that are tried round the look, where a card may go a little beside it. */
const TRIES = 0.06;
/** Metres in front of a wall from which its corners are felt for. */
const FEEL = 0.14;
/** Metres between the back of a card and the highest part of the wall under it. */
const PROUD = 0.004;

/** Steps to the side and up, the smallest first. */
const triesOf = (aside: number): readonly (readonly [number, number])[] => {
  const known = tries.get(aside);
  if (known) return known;
  const steps = Math.floor(aside / TRIES);
  const all: [number, number][] = [];
  for (let x = -steps; x <= steps; x++)
    for (let y = -steps; y <= steps; y++)
      if (Math.hypot(x, y) <= steps) all.push([x * TRIES, y * TRIES]);
  all.sort((one, two) => Math.hypot(...one) - Math.hypot(...two));
  tries.set(aside, all);
  return all;
};
const tries = new Map<number, readonly (readonly [number, number])[]>();

const Y = new Vector3(0, 1, 0);
const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
const [ab, ac, p, q, s] = [
  new Vector3(),
  new Vector3(),
  new Vector3(),
  new Vector3(),
  new Vector3(),
];

/**
 * The walls of a home as they are drawn, near one place. Panels, ribs and lockers stand out of the
 * plain boxes that stop somebody, and a card has to lie on what is seen.
 */
export class WallShape {
  private faces: Float32Array = new Float32Array(0);
  private count = 0;

  /** Keep all that faces a point and is within so many metres of it. */
  gather(panels: readonly Panel[], from: Vector3, metres: number): void {
    let count = 0;
    const room = (more: number) => {
      if (count + more <= this.faces.length) return;
      const next = new Float32Array(Math.max(9 * 512, this.faces.length * 2, count + more));
      next.set(this.faces.subarray(0, count));
      this.faces = next;
    };
    for (const { geometry, matrix } of panels) {
      const place = geometry.getAttribute('position');
      const index = geometry.getIndex();
      // Past that there may be simpler copies of the same.
      const total = Math.min(index ? index.count : place.count, geometry.drawRange.count);
      for (let i = 0; i + 2 < total; i += 3) {
        for (const [k, corner] of [a, b, c].entries())
          corner.fromBufferAttribute(place, index ? index.getX(i + k) : i + k).applyMatrix4(matrix);
        // Large plates may have no corner close by.
        const reach = Math.max(
          a.distanceToSquared(b),
          b.distanceToSquared(c),
          c.distanceToSquared(a),
        );
        const least = Math.min(
          a.distanceToSquared(from),
          b.distanceToSquared(from),
          c.distanceToSquared(from),
        );
        if (least > (Math.sqrt(reach) + metres) ** 2) continue;
        room(9);
        a.toArray(this.faces, count);
        b.toArray(this.faces, count + 3);
        c.toArray(this.faces, count + 6);
        count += 9;
      }
    }
    this.count = count;
  }

  /** Metres along a line to the first face that is turned towards it. Its normal goes into `normal`. */
  hit(from: Vector3, way: Vector3, far: number, normal?: Vector3): number | null {
    const { faces, count } = this;
    let best = far;
    let found = false;
    for (let i = 0; i < count; i += 9) {
      a.fromArray(faces, i);
      ab.fromArray(faces, i + 3).sub(a);
      ac.fromArray(faces, i + 6).sub(a);
      p.crossVectors(way, ac);
      const det = ab.dot(p);
      // The back of a face is not drawn either.
      if (det < 1e-9) continue;
      s.subVectors(from, a);
      const u = s.dot(p);
      if (u < 0 || u > det) continue;
      q.crossVectors(s, ab);
      const v = way.dot(q);
      if (v < 0 || u + v > det) continue;
      const t = ac.dot(q) / det;
      if (t <= 0 || t >= best) continue;
      best = t;
      found = true;
      normal?.crossVectors(ab, ac).normalize();
    }
    return found ? best : null;
  }

  /**
   * Where a card of this size goes for somebody who looks along `way`. Null where it cannot. It may
   * go up to `aside` metres beside the look, to the closest place where there is nothing in its way.
   * `front` is the way out of the whole thing, for where the look is on a handle or in a gap.
   */
  fit(
    from: Vector3,
    way: Vector3,
    far: number,
    size: readonly [number, number],
    aside = 0,
    front: Vector3 | null = null,
  ): Fit | null {
    const out = new Vector3();
    const t = this.hit(from, way, far, out);
    if (front) out.copy(front);
    if (t === null || Math.abs(out.y) > LEANS) return null;
    const met = from.clone().addScaledVector(way, t);
    const right = new Vector3().crossVectors(Y, out).normalize();
    const up = new Vector3().crossVectors(out, right);
    const { faces, count } = this;
    const bumps: Vector3[] = [];
    for (let i = 0; i < count; i += 3) {
      s.fromArray(faces, i).sub(met);
      const [x, y, z] = [s.dot(right), s.dot(up), s.dot(out)];
      if (Math.abs(x) > size[0] / 2 + aside || Math.abs(y) > size[1] / 2 + aside) continue;
      if (Math.abs(z) < FEEL * 2) bumps.push(new Vector3(x, y, z));
    }
    for (const [x, y] of triesOf(aside)) {
      const at = met.clone().addScaledVector(right, x).addScaledVector(up, y);
      const near = bumps.filter(
        (bump) => Math.abs(bump.x - x) < size[0] / 2 && Math.abs(bump.y - y) < size[1] / 2,
      );
      const proud = this.lies(at, out, right, up, size, near);
      if (proud !== null) return { at: at.addScaledVector(out, proud + PROUD), out, met };
    }
    return null;
  }

  /** How far out of its middle a card has to lie to clear all that is under it. Null if it cannot. */
  private lies(
    at: Vector3,
    out: Vector3,
    right: Vector3,
    up: Vector3,
    [wide, high]: readonly [number, number],
    bumps: readonly Vector3[],
  ): number | null {
    const back = out.clone().negate();
    const feel = new Vector3();
    /** Metres that the wall stands out there, which is less than nothing where it lies further back. */
    const felt = (x: number, y: number): number | null => {
      feel.copy(at).addScaledVector(right, x).addScaledVector(up, y).addScaledVector(out, FEEL);
      const deep = this.hit(feel, back, FEEL * 2);
      return deep === null ? null : FEEL - deep;
    };
    const middle = felt(0, 0);
    if (middle === null) return null;
    let [most, least] = [middle, middle];
    const all = [middle];
    // What is narrow, such as a handle, lies between the points that are felt for.
    for (const { z } of bumps) if (z > most && z < middle + FEEL) most = z;
    if (most - middle > UNEVEN) return null;
    for (const x of [-1, 0, 1])
      for (const y of [-1, 0, 1]) {
        if (!x && !y) continue;
        let there = felt((x * wide) / 2, (y * high) / 2);
        if (there === null || there < middle - LOOSE)
          there = felt(x * (wide / 2 - INSET), y * (high / 2 - INSET));
        if (there === null) return null;
        most = Math.max(most, there);
        least = Math.min(least, there);
        all.push(there);
      }
    // On a single knob it would only balance.
    if (all.filter((there) => most - there < UNEVEN).length < 3) return null;
    return most - middle > UNEVEN || most - least > LOOSE ? null : most;
  }

  /** Whether there still is a wall behind a card. */
  holds({ at, out }: Place): boolean {
    const deep = this.hit(at.clone().addScaledVector(out, 0.1), out.clone().negate(), 0.2);
    return deep !== null && deep > 0.06 && deep < 0.16;
  }
}
