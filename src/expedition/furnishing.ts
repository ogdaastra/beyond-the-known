import type { Vec3 } from '../contracts';
import type { Expedition } from './expedition';

/**
 * How much of a round room's echo each thing in it swallows, where 1 is all that anybody would notice.
 * Cloth and leaves take the most, and metal next to nothing.
 */
const swallows: Readonly<Record<string, number>> = {
  ...{ rug: 0.35, bunk: 0.35, armchair: 0.3 },
  ...{ shelf: 0.2, garden: 0.2, planter: 0.15, pot: 0.12, locker: 0.1, chart: 0.1 },
  ...{ galley: 0.1, lab: 0.1, fabricator: 0.08, vitrine: 0.08, tape: 0.08, tank: 0.08 },
  ...{ cradle: 0.06, battery: 0.06, holo: 0.06, hearth: 0.05, lamp: 0.05, plug: 0.04 },
};

/**
 * How bare the room around a point is: 1 with nothing in it, and 0 once it is furnished. A passage or
 * an airlock has no place for a chair, so nobody is asked to put one there.
 */
export function bareAt({ habitats }: Pick<Expedition, 'habitats'>, position: Vec3): number {
  const found = habitats.roomAt(position);
  if (!found) return 0;
  const { home, piece: room } = found;
  if (!habitats.shape(room).walls) return 0;
  let left = 1;
  for (const { host, module } of home.pieces)
    if (host === room.id) left -= swallows[habitats.module(module).shape] ?? 0;
  return Math.max(0, left);
}
