import { Object3D } from 'three';
import type { Handles, Vec3 } from '../contracts';

/** The place on something that moves where a hand closes round it, for `side` -1 left or 1 right. */
export function handhold(
  on: Object3D,
  side: -1 | 1,
  at: Vec3,
  /** Pitch, yaw and roll of the fist. The yaw brings the knuckles in, on either side. */
  [pitch, yaw, roll]: Vec3 = [0, 0.2, 0],
): Object3D {
  const hold = new Object3D();
  hold.position.set(...at);
  hold.rotation.set(pitch, yaw * side, roll * side);
  on.add(hold);
  return hold;
}

/** Where the soles of both feet rest, level or with the toes `up` in radians. */
export function footholds(root: Object3D, [x, y, z]: Vec3, up = 0): Handles['soles'] {
  const sole = (side: -1 | 1) => {
    const rest = fixture(root, [x * side, y, z]);
    rest.rotation.set(up, -0.12 * side, 0);
    return rest;
  };
  return [sole(-1), sole(1)];
}

/** Fixed to the hull, for the arms of whoever sits in it. */
export function fixture(root: Object3D, at: Vec3): Object3D {
  const point = new Object3D();
  point.position.set(...at);
  root.add(point);
  return point;
}
