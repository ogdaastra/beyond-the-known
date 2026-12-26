import type { Object3D } from 'three';
import type { Vec3 } from '../../contracts';
import { Mason, stone, type CityServices } from '../city/mason';
import { glowing } from '../glow';
import { buildBowl } from './bowl';
import { bowls, fall, levelOf, row } from './plan';
import { buildFall, buildSteps } from './remains';

/** Metres from which a bowl is drawn. The water hides it before that. */
const SEEN = 100;

/** What there is to come across on the slopes of the deep and in the halls under them. */
export function mountDescent(services: CityServices) {
  const off: (() => void)[] = [];
  const mount = (
    name: string,
    at: Vec3,
    lay: (m: Mason, lights: Mason) => void,
    own = 0x101a20,
  ) => {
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
    lay(m, lights);
    off.push(
      m.build(name, { ...services, render }, stone(own)),
      lights.build(`${name}-lights`, { ...services, render }, glowing({ base: 0.75, swing: 0.8 })),
    );
    return { at, parts };
  };
  const shown = [
    ...bowls.map((one, n) =>
      mount(`bowl-${String(n)}`, [one.x, levelOf(one), one.z], (m, lights) => {
        buildBowl(m, lights, one);
      }),
    ),
    // Bone is pale enough to be made out from a long way up the slope.
    mount('great-fall', fall, buildFall, 0x6a7e7c),
    mount('same-prints', row, buildSteps),
  ];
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
