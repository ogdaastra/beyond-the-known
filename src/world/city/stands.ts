import type { Vec3 } from '../../contracts';
import { Loose, Mason, tone, type CityServices } from './mason';

export interface Dial {
  /** The foot of the stand. */
  readonly at: Vec3;
  /** Its front is towards +Z before this turn. */
  readonly turn: number;
}

export const ease = (value: number, goal: number, rate: number) =>
  Math.abs(goal - value) <= rate ? goal : value + Math.sign(goal - value) * rate;

/** A point given across, up and out from the foot of something that faces `turn`. */
export const put = ([x, y, z]: Vec3, turn: number, u: number, h: number, v: number): Vec3 => [
  x + u * Math.cos(turn) + v * Math.sin(turn),
  y + h,
  z - u * Math.sin(turn) + v * Math.cos(turn),
];

/** Waist-high stands with a sloping face, a row of marks, and a slider over one of them. */
export function buildStands(
  name: string,
  services: CityServices,
  dials: readonly Dial[],
  stops = 4,
) {
  const m = new Mason();
  const step = 0.54 / Math.max(1, stops - 1);
  for (const { at, turn } of dials) {
    m.within([at[0], at[2]], () => {
      m.block(put(at, turn, 0, 0.12, 0), [0.46, 0.14, 0.4], tone.deep, { turn });
      m.block(put(at, turn, 0, 0.6, 0), [0.34, 0.38, 0.28], tone.slate, { turn, taper: 0.08 });
      m.block(put(at, turn, 0, 1.03, 0), [0.42, 0.08, 0.34], tone.alloy, { turn });
      for (let i = 0; i < stops; i++) {
        const u = -0.27 + i * step;
        for (let k = 0; k <= i; k++)
          m.block(put(at, turn, u, 1.115, 0.2 - k * 0.055), [0.05, 0.012, 0.014], tone.bright, {
            turn,
            bevel: 0,
            loose: true,
          });
      }
      m.block(put(at, turn, 0, 1.115, -0.13), [0.36, 0.012, 0.035], tone.deep, {
        turn,
        bevel: 0,
        loose: true,
      });
    });
  }
  const off = m.build(`${name}-stands`, services);
  // The slider sits in its groove, over one of the marks.
  const sliders = dials.map(({ at, turn }, i) => {
    const part = new Loose(`${name}-slider-${String(i + 1)}`, services, (s) => {
      s.block([0, 0.03, 0], [0.055, 0.05, 0.075], tone.bright, { bevel: 0.02 });
      s.block([0, 0.1, 0], [0.03, 0.03, 0.03], tone.bone, { bevel: 0.01 });
    });
    const { group } = part;
    group.rotation.y = turn;
    services.render.add(group, 'world');
    const place = (u: number) => {
      group.position.fromArray(put(at, turn, u, 1.115, -0.13));
    };
    place(-0.27);
    return { part, place, at: -0.27, goal: -0.27 };
  });
  return {
    /** Moves the sliders from this one on to their marks, 1 and up. */
    slide(first: number, values: readonly number[], now: boolean) {
      values.forEach((value, i) => {
        const slider = sliders[first + i];
        if (!slider) return;
        slider.goal = -0.27 + (value - 1) * step;
        if (now) slider.place((slider.at = slider.goal));
      });
    },
    update(dt: number, still: boolean) {
      for (const slider of sliders)
        if (slider.at !== slider.goal)
          slider.place((slider.at = still ? slider.goal : ease(slider.at, slider.goal, dt * 0.6)));
    },
    dispose() {
      off();
      for (const { part } of sliders) {
        services.render.remove(part.group);
        part.dispose();
      }
    },
  };
}
