import { Vector3 } from 'three';
import type { GameServices, Vec3 } from '../contracts';

export type Spot = [number, number, number];

const gaze = new Vector3();

/**
 * Just in front of the explorer, at the height of their hands, with the height of whatever is under
 * it. Says why not where there is no place.
 */
export function setDown({
  render,
  world,
  physics,
}: Pick<GameServices, 'render' | 'world' | 'physics'>):
  string | { readonly position: Spot; readonly bed: number } {
  const eye = render.camera.position;
  render.camera.getWorldDirection(gaze).setY(0);
  if (gaze.lengthSq() < 0.01) gaze.set(0, 0, -1);
  gaze.normalize();
  const way: Vec3 = [gaze.x, 0, gaze.z];
  const from: Vec3 = [eye.x, eye.y - 0.4, eye.z];
  // No further than the first thing in the way.
  const wall = physics.raycast(from, way, 2.4, ['terrain', 'static']);
  const far = Math.min(1.9, (wall?.distance ?? 2.4) - 0.35);
  if (far < 0.4) return 'There is no room for it there.';
  const position: Spot = [eye.x + way[0] * far, from[1], eye.z + way[2] * far];
  const below = physics.raycast(position, [0, -1, 0], 60, ['terrain', 'static']);
  const bed = below ? position[1] - below.distance : world.heightAt(position[0], position[2]);
  return bed === null ? 'There is no ground to put it on.' : { position, bed };
}

/** Down to where it comes to rest: slowly through water, and like a stone through air. */
export function sink(
  one: { readonly position: Spot; readonly rest: number; readonly wet: boolean; fall: number },
  dt: number,
): void {
  const { position, rest } = one;
  if (position[1] <= rest) return;
  one.fall = one.wet ? Math.min(1.1, one.fall + 2.4 * dt) : one.fall + 14 * dt;
  position[1] = Math.max(rest, position[1] - one.fall * dt);
}
