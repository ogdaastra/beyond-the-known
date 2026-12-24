import type { BufferGeometry } from 'three';
import type { Vec3 } from '../contracts';
import { Forge } from './forge';
import type { Fixing } from './wreck-models';

/** Paint and metal of everything that was sent down from the ship. */
export const ivory = 0xded5bb;
export const pale = 0xefe8d2;
export const orange = 0xe5652b;
export const steel = 0x5d6f7a;
export const bright = 0x8d9ba3;
export const dark = 0x212c33;
export const char = 0x2a2523;
export const foam = 0x35454d;
export const hazard = 0xd9a227;
export const copper = 0xc8703a;
export const screen = 0x0b2b33;

export const plate = (at: Vec3): Fixing => ({
  at,
  half: [0.16, 0.24, 0.32],
  work: [at[0], at[1] + 0.05, at[2]],
});

/** A tilted reading plate that faces back along the wreck. */
export function plaque(f: Forge, [x, y, z]: Vec3): void {
  f.panel(dark, [0.09, 0.3, 0.1], { at: [x + 0.06, y - 0.18, z], grain: 0 }, 0.02);
  f.panel(ivory, [0.07, 0.34, 0.46], { at: [x, y, z], turn: [0, 0, 0.42], grain: 0.03 }, 0.025);
  f.panel(screen, [0.02, 0.26, 0.38], { at: [x - 0.034, y + 0.016, z], turn: [0, 0, 0.42] }, 0.01);
  for (let i = 0; i < 4; i++)
    f.box(i ? 0x3f9fa8 : orange, [0.012, 0.014, 0.28 - i * 0.045], {
      at: [x - 0.018 - i * 0.021, y + 0.098 - i * 0.05, z - 0.02 - i * 0.018],
      turn: [0, 0, 0.42],
      grain: 0,
    });
}

/** A lid with its hinge along the origin. A sealed one has to be cut. */
export function hatch(
  half: readonly [number, number],
  tint = ivory,
  sealed = false,
): BufferGeometry {
  const f = new Forge(0);
  const [w, d] = half;
  f.panel(tint, [w * 2, 0.06, d * 2], { at: [0, 0.03, d], tip: 0xf3edda, grain: 0.05 }, 0.025);
  f.box(foam, [w * 1.8, 0.012, d * 1.8], { at: [0, -0.004, d], grain: 0.03 });
  for (const x of [-0.7, 0.7])
    f.panel(steel, [0.1, 0.05, 0.08], { at: [x * w, 0.045, 0.03] }, 0.01);
  if (sealed) {
    for (const x of [-1, 1])
      f.box(hazard, [0.04, 0.014, d * 1.86], { at: [x * (w - 0.04), 0.062, d], grain: 0.1 });
    for (const z of [0.05, 2 * d - 0.04])
      f.box(hazard, [w * 1.86, 0.014, 0.04], { at: [0, 0.062, z], grain: 0.1 });
    f.panel(orange, [0.2, 0.03, 0.2], { at: [0, 0.07, d], turn: [0, 0.785, 0] }, 0.01);
  } else {
    f.panel(orange, [w * 1.86, 0.02, 0.08], { at: [0, 0.065, d * 0.6], grain: 0 }, 0.008);
    f.panel(dark, [0.24, 0.05, 0.07], { at: [0, 0.075, 2 * d - 0.1], grain: 0 }, 0.012);
  }
  return f.buildSmooth(0, 0.5);
}

/** Something small, drawn by itself. */
export const loose = (make: (f: Forge) => void) => () => {
  const f = new Forge(0);
  make(f);
  return f.buildSmooth(0, 0.5);
};
