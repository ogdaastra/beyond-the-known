import type { AirSample, GameServices, Realm, Vec3 } from '../../contracts';
import { anchor, SEA, water, within } from './plan';

const air: AirSample = { level: SEA, stale: false, apart: true };
/** Seconds from one swell of its light to the next. The city keeps the same time. */
export const SWELL = 12;

type Services = Pick<GameServices, 'world'> & {
  render: Pick<GameServices['render'], 'camera' | 'setRealm'>;
};
interface Shelter {
  sheltered: boolean;
}

/**
 * Gives the hollow its own air, sea and light. All of them change over at the same line in the
 * rock, where neither side can be seen from the other.
 */
export function holdRealm({ world, render }: Services, sky: Shelter | undefined) {
  const realm: { -readonly [K in keyof Realm]: Realm[K] } = {
    surfaces: [{ min: water.min, max: water.max, surfaceY: SEA }],
    light: { at: anchor.at, beat: SWELL, swing: 1, power: 1 },
  };
  let inside = false;
  const drop = world.addAirPocket?.({ sample: (at) => (within(at) ? air : null) });
  const show = () => {
    render.setRealm?.(inside ? realm : null);
    if (sky) sky.sheltered = inside;
  };
  return {
    get inside() {
      return inside;
    },
    /** What hangs in the middle has been changed, and its light with it. */
    light(power: number, swing: number) {
      if (realm.light.power === power && realm.light.swing === swing) return;
      realm.light = { ...realm.light, power, swing };
      if (inside) show();
    },
    update(eye: Vec3) {
      if (within(eye) === inside) return;
      inside = !inside;
      show();
    },
    dispose() {
      drop?.();
      if (inside) render.setRealm?.(null);
      if (sky) sky.sheltered = false;
    },
  };
}
export type HollowRealm = ReturnType<typeof holdRealm>;
