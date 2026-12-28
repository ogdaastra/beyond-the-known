import { Matrix4, Vector3, type Object3D } from 'three';
import type { Grasp, Vec3 } from '../contracts';

const [x, y, z] = [new Vector3(), new Vector3(), new Vector3()];

/** A place on something that is used, which faces `normal`. `up` is up on it, or along its bar. */
export function facing(at: Vec3, normal: Vec3, up: Vec3 = [0, 1, 0], out = new Matrix4()): Matrix4 {
  z.fromArray(normal).normalize();
  y.fromArray(up);
  y.addScaledVector(z, -y.dot(z));
  // Something that lies flat has its far side up.
  if (y.lengthSq() < 1e-6) y.set(0, 0, -1).addScaledVector(z, z.z);
  y.normalize();
  return out.makeBasis(x.crossVectors(y, z), y, z).setPosition(...at);
}

/** From something towards whoever stands at `eye`, on the level. */
export const level = ([x, , z]: Vec3, eye: Vec3): Vec3 => [eye[0] - x, 0, eye[2] - z];

/** It stands still in the world. */
export const still =
  (place: Matrix4): Grasp['at'] =>
  (out) => {
    out.copy(place);
    return true;
  };

/** It is a part of something that is drawn, at `place` in the space of that. */
export const riding =
  (on: Object3D, place?: Matrix4): Grasp['at'] =>
  (out) => {
    if (!on.parent) return false;
    on.updateWorldMatrix(true, false);
    out.copy(on.matrixWorld);
    if (place) out.multiply(place);
    return true;
  };

/**
 * The point `tip` on something that leans or turns. It is taken hold of from the same side whichever
 * way that leans: from `side`, in the space that it stands in.
 */
export const tipOf = (on: Object3D, tip: Vector3, side: Matrix4): Grasp['at'] => {
  const spot = new Vector3();
  return (out) => {
    if (!on.parent) return false;
    on.updateWorldMatrix(true, false);
    spot.copy(tip).applyMatrix4(on.matrixWorld);
    out.multiplyMatrices(on.parent.matrixWorld, side).setPosition(spot);
    return true;
  };
};
