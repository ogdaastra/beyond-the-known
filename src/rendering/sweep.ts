import { Matrix3, Matrix4, Quaternion, Vector3, type PerspectiveCamera } from 'three';

/** Seconds that light falls on one picture. A film camera takes twice as long, which is a lot here. */
const OPEN = 1 / 240;
/** However fast they turn, a picture never smears further than this. In radians. */
const MOST = 0.013;
/** Below this it is less than a pixel, and not worth a look. */
const LEAST = 0.0006;
/** Seconds in which it follows the head. A mouse does not send a move for every picture. */
const LAG = 0.025;

/**
 * How far the view turns while one picture is taken, for a trace of motion blur. Only turning counts:
 * it moves everything by the same angle, so nothing has to be known about how far away things are.
 */
export function createSweep() {
  /** Radians a second about each axis of the camera. */
  const speed = new Vector3();
  const now = new Quaternion();
  const last = new Quaternion();
  const turn = new Quaternion();
  const axis = new Vector3();
  const turned = new Matrix4();
  const back = new Matrix3();
  const rays = new Matrix3();
  const spots = new Matrix3();
  let on = false;
  let aboard = false;
  return {
    /** What the head does in a cabin that turns itself is measured against the cabin, `hull`. */
    follow(
      { quaternion }: Pick<PerspectiveCamera, 'quaternion'>,
      hull: Quaternion | null,
      dt: number,
    ) {
      now.copy(quaternion);
      if (hull) now.premultiply(turn.copy(hull).invert());
      const fresh = !on || aboard !== !!hull;
      on = true;
      aboard = !!hull;
      if (fresh) speed.set(0, 0, 0);
      else if (dt > 0) {
        turn.copy(last).invert().multiply(now);
        if (turn.w < 0) turn.set(-turn.x, -turn.y, -turn.z, -turn.w);
        axis.set(turn.x, turn.y, turn.z);
        const half = axis.length();
        axis.multiplyScalar(half > 1e-9 ? (2 * Math.atan2(half, turn.w)) / half / dt : 0);
        speed.lerp(axis, 1 - Math.exp(-dt / LAG));
      }
      last.copy(now);
    },
    stop() {
      on = false;
    },
    /**
     * Takes a place in the picture, from 0 to 1 each way and with a third number to divide by, to where
     * the same thing was when the picture began. Null while it would not show.
     */
    trail({ projectionMatrix: { elements: p } }: PerspectiveCamera): Matrix3 | null {
      if (!on) return null;
      const angle = Math.min(MOST, speed.length() * OPEN);
      if (angle < LEAST) return null;
      back.setFromMatrix4(turned.makeRotationAxis(axis.copy(speed).normalize(), angle));
      rays.set(2 / p[0], 0, -1 / p[0], 0, 2 / p[5], -1 / p[5], 0, 0, -1);
      spots.set(p[0] / 2, 0, -0.5, 0, p[5] / 2, -0.5, 0, 0, -1);
      return back.multiply(rays).premultiply(spots);
    },
  };
}
