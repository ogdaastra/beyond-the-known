import type { Vec3 } from '../../contracts';
import { haul } from '../../core';
import { carved, Loose, Mason, tone, type CityServices } from './mason';
import { turned } from './turned';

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
  /** Colours of its foot and its stem. */
  paints: readonly number[] = [tone.deep, tone.slate],
) {
  const m = new Mason();
  const step = 0.54 / Math.max(1, stops - 1);
  for (const { at, turn } of dials) {
    m.within([at[0], at[2]], () => {
      const place = (u: number, h: number, v: number) => put(at, turn, u, h, v);
      // One stone with a narrow waist, that bows a little to whoever stands before it.
      turned(
        m,
        place,
        [
          { wide: 0.45, deep: 0.39, up: -0.18 },
          { wide: 0.44, deep: 0.38, up: 0.07 },
          { wide: 0.31, deep: 0.26, up: 0.2, on: -0.03 },
          { wide: 0.23, deep: 0.17, up: 0.45, on: -0.07 },
          { wide: 0.23, deep: 0.16, up: 0.62, on: -0.07 },
          { wide: 0.3, deep: 0.22, up: 0.82, on: -0.03 },
          { wide: 0.38, deep: 0.3, up: 0.96 },
        ],
        paints,
        { square: 3, sides: 20 },
      );
      turned(
        m,
        place,
        [
          { wide: 0.38, deep: 0.3, up: 0.945 },
          { wide: 0.42, deep: 0.34, up: 0.98 },
          { wide: 0.43, deep: 0.35, up: 1.07 },
          { wide: 0.41, deep: 0.33, up: 1.11 },
        ],
        [tone.alloy],
        { square: 5, sides: 24 },
      );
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
  const off = m.build(`${name}-stands`, services, carved());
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
      for (const slider of sliders) if (haul(slider, dt, 0.8, 0.14, still)) slider.place(slider.at);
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
