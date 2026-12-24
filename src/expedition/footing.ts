import type { Vec3 } from '../contracts';
import { craftClass } from './crafts';
import type { Expedition } from './expedition';
import { craftOrigin, inCabin } from './survey-craft';

/** Lengths of the craft's ramp, from its own middle. */
const RAMP = { from: -5.2, to: -3.3, half: 1.4 } as const;

/** Rooms that are mostly open metalwork: their steps ring, where a floor would not. */
const OPEN = new Set(['stairs', 'slope', 'shaft']);

/** The closed space around a point: one of the player's homes, or the landing craft. */
export function enclosureAt({ habitats }: Expedition, position: Vec3): string | null {
  if (inCabin(position)) return 'craft';
  const found = habitats.roomAt(position);
  return found && `home ${String(found.home.id)}`;
}

/** Underfoot, where somebody built it: a room's deck, or bare plates. Null on open ground. */
export function floorAt({ habitats, fleet }: Expedition, [x, y, z]: Vec3): 'deck' | 'plate' | null {
  const stood: Vec3 = [x, y + 0.2, z];
  if (inCabin(stood)) return 'deck';
  const [cx, cy, cz] = craftOrigin;
  const along = x - cx;
  if (along > RAMP.from && along < RAMP.to && Math.abs(z - cz) < RAMP.half && y > cy + 0.03)
    return 'plate';
  const found = habitats.roomAt(stood);
  if (found) return OPEN.has(habitats.module(found.piece.module).shape) ? 'plate' : 'deck';
  const above = fleet.vessels.some(({ craft, heading, position: [vx, vy, vz] }) => {
    const [across, low, high, long = across] = craftClass(craft).deck;
    if (y < vy + low || y > vy + high) return false;
    const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
    const side = (x - vx) * cos - (z - vz) * sin;
    const along = (x - vx) * sin + (z - vz) * cos;
    return Math.hypot(side, (along * across) / long) < across;
  });
  return above ? 'plate' : null;
}

/** Metres, on the level, to the nearest place that is home. */
export function homeward(
  { habitats }: Expedition,
  { x, z }: { readonly x: number; readonly z: number },
): number {
  let least = Math.hypot(x - craftOrigin[0], z - craftOrigin[2]);
  for (const { origin } of habitats.homes)
    least = Math.min(least, Math.hypot(x - origin[0], z - origin[2]));
  return least;
}
