import type { ContentService, Vec3 } from './contracts';
import type { InteractionSystem } from './gameplay';
import type { cityDials } from './gameplay/city-dials';
import type { CityServices } from './world/city/mason';

/** Joins the old work in the rooms under the trench to the hands of the explorer. Only main uses it. */
export function soundingWorks(
  _services: CityServices,
  _content: Pick<ContentService, 'puzzle'>,
  /** Left out when nobody is there to turn anything. */
  _interaction: InteractionSystem | undefined,
) {
  const dials: ReturnType<typeof cityDials>[] = [];
  return {
    dials,
    update(_dt: number, _seconds: number, _still: boolean, _eye: Vec3) {
      // Nothing moves here yet.
    },
    dispose() {
      // Nothing to put away yet.
    },
  };
}
