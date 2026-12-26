import { Color, MathUtils } from 'three';
import { carved } from '../city/mason';

const quiet = new Color(0x0a2130);
/** Far below the surface nothing is left of red, so it is given far more than it needs. */
const awake = new Color(0xdadc8d).multiply(new Color().setRGB(14, 2.5, 1.2));

/** The metal that is let into the lower works. It wakes when the water has been let through. */
export function shelfLight() {
  const metal = carved(0x0a2130);
  let [t, goal] = [0, 0];
  const paint = () => {
    metal.emissive.lerpColors(quiet, awake, MathUtils.smoothstep(t, 0, 1));
  };
  return {
    metal,
    set(active: boolean, snap: boolean) {
      goal = Number(active);
      if (!snap) return;
      t = goal;
      paint();
    },
    update(dt: number, reduced: boolean) {
      if (t === goal) return;
      t = MathUtils.clamp(t + Math.sign(goal - t) * (reduced ? 1 : dt / 2.5), 0, 1);
      paint();
    },
  };
}
