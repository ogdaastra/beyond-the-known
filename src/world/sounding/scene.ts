import type { Vec3 } from '../../contracts';
import type { CityServices } from '../city/mason';

/**
 * What the rooms under the trench are lit by and what moves in their water: crystal, falling sand,
 * embers over the chimneys, the skin of the brine. Nothing here can be touched or gathered.
 */
export function mountSoundingScene(_services: CityServices) {
  return {
    update(_dt: number, _seconds: number, _still: boolean, _eye: Vec3) {
      // Nothing moves here yet.
    },
    dispose() {
      // Nothing to put away yet.
    },
  };
}
