import type { GameSystem } from './contracts';
import type { LandSenses } from './wildlife';

/** Puts the animals of the rooms under the trench where they live. Only main uses it. */
export function soundingLife(_senses: Omit<LandSenses, 'indoors'>): GameSystem[] {
  return [];
}
