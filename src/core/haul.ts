/** Something with weight, and where it should be. */
export interface Hauled {
  at: number;
  goal: number;
  /** In units a second. */
  speed?: number;
}

/**
 * One step on its way there. It gathers speed for `gather` seconds until it runs at `pace` units a
 * second, and is brought to rest in the same way, just where it should be. Returns whether it moved.
 */
export function haul(
  part: Hauled,
  dt: number,
  pace: number,
  gather = 0.3,
  /** Nothing moves for somebody who asked for that. It is there at once. */
  still = false,
): boolean {
  const left = part.goal - part.at;
  if (left === 0) {
    part.speed = 0;
    return false;
  }
  if (still) {
    part.at = part.goal;
    part.speed = 0;
    return true;
  }
  const force = pace / gather;
  const way = Math.sign(left);
  // As fast as can still be stopped in time.
  const most = Math.min(pace, Math.sqrt(2 * force * Math.abs(left)));
  const speed = Math.min((part.speed ?? 0) * way + force * dt, most);
  part.speed = speed * way;
  const step = speed * dt;
  if (step >= Math.abs(left) || Math.abs(left) < pace * 1e-3) {
    part.at = part.goal;
    part.speed = 0;
  } else part.at += step * way;
  return true;
}
