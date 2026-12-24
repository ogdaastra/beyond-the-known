import type { Vec3 } from '../../contracts';
import type { CityServices } from '../city/mason';
import { inTheFall } from './works-fall';
import { pieces } from './works-forms';
import { inTheKilns } from './works-kilns';
import { inTheStill } from './works-still';
import { inTheWood, type Moving } from './works-wood';

/** What was left in the rooms under the trench by those who listened there, and by those they heard. */
export function mountSoundingWorks(services: CityServices) {
  const moving: Moving = { skin: null, bars: null };
  const all = pieces(services, [...inTheFall, ...inTheWood(moving), ...inTheKilns, ...inTheStill]);
  return {
    /** Lets one of the four bars sound, by its note. Nothing is seen of it from another room. */
    ring(note: number, hard: number) {
      moving.bars?.ring(note, hard);
    },
    update(dt: number, seconds: number, still: boolean, eye: Vec3) {
      all.update(eye);
      moving.skin?.sway(seconds, still);
      moving.bars?.update(dt, still);
    },
    dispose() {
      all.dispose();
    },
  };
}
