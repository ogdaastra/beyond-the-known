import type { BufferGeometry } from 'three';
import { battery, bunk, cradle, locker, planter, shelf, tank } from './cabin-fittings';
import { charger, fabricator } from './cabin-machines';
import { Forge } from './forge';

/** Furniture and machines. Each stands with its back to -X and faces +X, on a floor at 0. */
interface Fitting {
  readonly cabin: BufferGeometry;
  readonly glow?: BufferGeometry;
}

/** Where the plants stand. They are drawn separately, because they grow. */
export const sprouts = Array.from({ length: 8 }, (_, i) => ({
  at: [-0.18 + (i % 2) * 0.3, 0.74, -0.56 + Math.floor(i / 2) * 0.37] as const,
  turn: i * 1.7,
  size: 0.85 + ((i * 7) % 5) * 0.08,
}));

/** Inner water volume of the tank, for whatever swims in it. */
export const tankWater = { at: [-0.04, 1.2, 0], half: [0.24, 0.3, 0.62] } as const;
export function fish(): BufferGeometry {
  return new Forge(0)
    .rock(0xff9a5c, 0.05, { scale: [1.5, 0.75, 0.5], tip: 0xffe0a0 }, 1)
    .cone(0xff7a4a, 0.04, 0.07, 4, {
      at: [-0.09, 0, 0],
      turn: [0, 0, -Math.PI / 2],
      scale: [1, 1, 0.4],
    })
    .build(0.001);
}

export const fittings: Readonly<Record<string, () => Fitting>> = {
  fabricator,
  locker,
  bunk,
  planter,
  battery,
  cradle,
  charger,
  tank,
  shelf,
};
