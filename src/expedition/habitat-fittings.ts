import type { BufferGeometry } from 'three';
import { chargerAt, chargerShape } from './charger-model';
import { battery, bunk, cradle, locker, planter, shelf, tank } from './cabin-fittings';
import { fabricatorShape } from './fabricator-shape';
import { Forge, type Lamp } from './forge';

/** Furniture and machines. Each stands with its back to -X and faces +X, on a floor at 0. */
interface Fitting {
  readonly cabin: BufferGeometry;
  readonly glow?: BufferGeometry;
}

const room = { min: [-0.5, 0, -9], max: [9, 9, 9] } as const;
/** The ceiling ring, seen from a corner of the room. */
const overhead: Lamp = { at: [1.7, 2.5, 0], colour: 0xffc98a, power: 1.75, reach: 1.7 };
const bounce: Lamp = { at: [1.4, 0.9, 0], colour: 0xffd9a8, power: 0.5, reach: 1.6 };
const bake = (f: Forge, ...lamps: Lamp[]) =>
  f.bakeRoom([overhead, bounce, ...lamps], 0x6e685e, room);

function fabricator(): Fitting {
  const { body, glow } = fabricatorShape(new Forge());
  return {
    cabin: bake(
      body,
      { at: [0.2, 1.16, 0], colour: 0x9aeaff, power: 1.2, reach: 0.42 },
      { at: [-0.04, 1.92, 0], colour: 0x9aeaff, power: 0.9, reach: 0.4 },
    ),
    glow: glow.build(0.001),
  };
}

/** Where the plants stand. They are drawn separately, because they grow. */
export const sprouts = Array.from({ length: 8 }, (_, i) => ({
  at: [-0.18 + (i % 2) * 0.3, 0.74, -0.56 + Math.floor(i / 2) * 0.37] as const,
  turn: i * 1.7,
  size: 0.85 + ((i * 7) % 5) * 0.08,
}));

function charger(): Fitting {
  const { body, glow } = chargerShape();
  const over: Lamp = {
    at: [0.12, chargerAt.up + chargerAt.high - 0.06, 0],
    colour: 0xffd9a8,
    power: 0.7,
    reach: 0.3,
  };
  return { cabin: bake(body, over), glow: glow.build(0.001) };
}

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
