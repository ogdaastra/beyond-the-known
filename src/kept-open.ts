import type { ContentBundle } from './contracts';
import { DECK as bellDeck, HUNG as bellHung } from './expedition/bell/places';
import { keepOpen } from './expedition/habitat-ground';
import type { KeepOut } from './expedition/habitats';
import { lodeClearings } from './expedition/lodes';
import { craftOrigin } from './expedition/survey-craft';
import { openGround } from './world/basin/plan';
import { builtOver } from './world/city/plan';
import { farPlaces } from './world/far-places';

/** Everywhere that nobody can build. `landing` is where every expedition begins. */
export function keptOpen(
  bundle: ContentBundle,
  landing: readonly [x: number, z: number],
): KeepOut[] {
  return keepOpen(bundle, [
    {
      at: [craftOrigin[0], craftOrigin[2]],
      radius: 5.5,
      reason: 'The survey craft needs space around it.',
    },
    { at: landing, radius: 3, reason: 'Too close to the landing place.' },
    {
      at: [bellHung[0], bellHung[2]],
      radius: bellDeck.half + 6,
      reason: 'The float needs open water around it.',
    },
    ...[...openGround, ...builtOver(), ...farPlaces].map((place) => ({
      ...place,
      reason: 'The old stone will not take a footing.',
    })),
    ...lodeClearings,
  ]);
}
