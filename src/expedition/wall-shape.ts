import { Vector3, type BufferGeometry, type Matrix4 } from 'three';

/** A place for a card on a wall: its middle, and the way out of the wall. */
export interface Place {
  readonly at: Vector3;
  readonly out: Vector3;
}
/** Something that a room is drawn with, and where it stands in the frame of the home. */
export interface Panel {
  readonly geometry: BufferGeometry;
  readonly matrix: Matrix4;
}

/** A wall may lean this much, as the sine of it, before it is a floor or a ceiling. */
const LEANS = 0.36;
/** Metres by which a corner may stand off the wall, or a rib stand out of it. */
const UNEVEN = 0.026;
/** Metres in front of a wall from which its corners are felt for. */
const FEEL = 0.14;
/** Metres between the back of a card and the highest part of the wall under it. */
const PROUD = 0.004;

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
      const total = index ? index.count : place.count;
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

  /** Where a card of this size goes for somebody who looks along `way`. Null where it cannot. */
  fit(
    from: Vector3,
    way: Vector3,
    far: number,
    [wide, high]: readonly [number, number],
  ): Place | null {
    const out = new Vector3();
    const t = this.hit(from, way, far, out);
    if (t === null || Math.abs(out.y) > LEANS) return null;
    const at = from.clone().addScaledVector(way, t);
    const right = new Vector3().crossVectors(Y, out).normalize();
    const up = new Vector3().crossVectors(out, right);
    const feel = new Vector3();
    const back = out.clone().negate();
    let [least, most] = [Infinity, -Infinity];
    for (const x of [-0.5, 0, 0.5])
      for (const y of [-0.5, 0, 0.5]) {
        feel
          .copy(at)
          .addScaledVector(right, x * wide)
          .addScaledVector(up, y * high)
          .addScaledVector(out, FEEL);
        const deep = this.hit(feel, back, FEEL * 2);
        if (deep === null) return null;
        least = Math.min(least, deep);
        most = Math.max(most, deep);
      }
    if (most - least > UNEVEN) return null;
    at.addScaledVector(out, FEEL - least + PROUD);
    return { at, out };
  }

  /** Whether there still is a wall behind a card. */
  holds({ at, out }: Place): boolean {
    const deep = this.hit(at.clone().addScaledVector(out, 0.1), out.clone().negate(), 0.2);
    return deep !== null && deep > 0.06 && deep < 0.16;
  }
}
