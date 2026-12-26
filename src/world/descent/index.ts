import type { Object3D } from 'three';
import type { Vec3 } from '../../contracts';
import { Mason, stone, type CityServices } from '../city/mason';
import { glowing } from '../glow';
import { buildBowl } from './bowl';
import { bowls, levelOf } from './plan';

/** Metres from which a bowl is drawn. The water hides it before that. */
const SEEN = 100;

/** The bowls of air on the slopes of the deep. */
export function mountDescent(services: CityServices) {
  const off: (() => void)[] = [];
  const shown = bowls.map((one, n) => {
    const parts: Object3D[] = [];
    const render: CityServices['render'] = {
      add(object, layer) {
        parts.push(object);
        services.render.add(object, layer);
      },
      remove(object) {
        services.render.remove(object);
      },
    };
    const [m, lights] = [new Mason(), new Mason()];
    buildBowl(m, lights, one);
    const name = `bowl-${String(n)}`;
    off.push(
      m.build(name, { ...services, render }, stone(0x101a20)),
      lights.build(`${name}-lights`, { ...services, render }, glowing({ base: 0.75, swing: 0.8 })),
    );
    return { at: [one.x, levelOf(one), one.z] as Vec3, parts };
  });
  return {
    update([x, y, z]: Vec3) {
      for (const { at, parts } of shown) {
        const near = Math.hypot(at[0] - x, at[1] - y, at[2] - z) < SEEN;
        for (const part of parts) part.visible = near;
      }
    },
    dispose() {
      for (const release of off.reverse()) release();
    },
  };
}
