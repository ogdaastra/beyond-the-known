import type { Vec3 } from '../contracts';
import type { Point } from './round';
import { ease } from './sea';

/** One round part of something large. */
export interface Ball {
  readonly at: Vec3;
  readonly girth: number;
}

/**
 * The water that something large moves. Close to its side this is a firm push outwards, so that nobody
 * can swim into it, and further off a pull along the way it is going.
 */
export function shoved(
  [x, y, z]: Vec3,
  balls: Iterable<Ball>,
  way: Vec3,
  speed: number,
  out: Point,
): boolean {
  let least = 9;
  let far = 1;
  let best: Ball | null = null;
  for (const one of balls) {
    const { at, girth } = one;
    const off = Math.hypot(x - at[0], y - at[1], z - at[2]);
    if (off - girth >= least) continue;
    [least, best, far] = [off - girth, one, Math.max(0.2, off)];
  }
  if (!best) return false;
  const { at } = best;
  const push = 5.5 * (1 - ease(least, 0, 1.6));
  const pull = 0.4 * speed * (1 - ease(least, 0.8, 8));
  out[0] = ((x - at[0]) / far) * push + way[0] * pull;
  out[1] = ((y - at[1]) / far) * push * 0.7 + way[1] * pull;
  out[2] = ((z - at[2]) / far) * push + way[2] * pull;
  return true;
}
