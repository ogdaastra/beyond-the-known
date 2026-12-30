import { Object3D } from 'three';

/** Position, rotation and size as they were when an object's matrix was last made, and in what. */
type Pose = [number, number, number, number, number, number, number, number, number, number];
const POSE = Symbol('pose');
const PLACE = Symbol('place');
/** Set on what is hidden for as long as something over it has moved and it has not heard of that. */
const BEHIND = Symbol('behind');
type Posed = Object3D & { [POSE]?: Pose; [PLACE]?: Object3D | null; [BEHIND]?: boolean };
/** Nobody sees what is hidden, so it gets its turn only once in so many frames. */
const TURNS = 4;
let frame = 0;
const { updateMatrixWorld: plain } = Object3D.prototype as { updateMatrixWorld: unknown };

function moved(object: Posed): boolean {
  const { position: p, quaternion: q, scale: s } = object;
  const was = object[POSE];
  if (
    was &&
    object[PLACE] === object.parent &&
    was[0] === p.x &&
    was[1] === p.y &&
    was[2] === p.z &&
    was[3] === q.x &&
    was[4] === q.y &&
    was[5] === q.z &&
    was[6] === q.w &&
    was[7] === s.x &&
    was[8] === s.y &&
    was[9] === s.z
  )
    return false;
  object[PLACE] = object.parent;
  object[POSE] = [p.x, p.y, p.z, q.x, q.y, q.z, q.w, s.x, s.y, s.z];
  return true;
}

/**
 * Bring every matrix in the scene up to date, as `updateMatrixWorld` does. Thousands of things
 * stand still for each one that moves, so make a matrix again only for what has a new pose, and for
 * what hangs from it. What is hidden follows within a few frames, or as soon as it is shown.
 */
export function settle(scene: Object3D): void {
  frame++;
  visit(scene, false);
}

function visit(object: Posed, force: boolean): void {
  if (object[BEHIND]) {
    force = true;
    object[BEHIND] = false;
  }
  if ((object.updateMatrixWorld as unknown) !== plain) {
    // Skinned meshes, cameras and the like have more of their own to do.
    object.updateMatrixWorld(force);
    return;
  }
  if (object.matrixAutoUpdate && moved(object)) object.updateMatrix();
  let below = force;
  if (object.matrixWorldNeedsUpdate || force) {
    if (object.matrixWorldAutoUpdate) {
      if (object.parent === null) object.matrixWorld.copy(object.matrix);
      else object.matrixWorld.multiplyMatrices(object.parent.matrixWorld, object.matrix);
    }
    object.matrixWorldNeedsUpdate = false;
    below = true;
  }
  const { children } = object;
  for (let i = 0; i < children.length; i++) {
    const child = children[i];
    if (!child) continue;
    // Whatever is new has its place found at once, and so has what comes into view.
    if (!child.visible && PLACE in child && (child.id + frame) % TURNS) {
      if (below) (child as Posed)[BEHIND] = true;
    } else visit(child, below);
  }
}
