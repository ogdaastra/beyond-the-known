import type { Vec3 } from '../../contracts';
import { fallen, steps } from './beds';

/**
 * The first way down, from long before the towers: stone bowls with air in them, mouth down, each one
 * the same measure deeper than the last. Whoever goes down any slope of the deep meets them in order,
 * and sees the gas that they spill from the water above.
 */

/** Metres of water over the mouth of the first, and between each one and the next. */
export const MEASURE = 36;
/** Which of the four it is: that many measures down, with that many rings of light on it. */
export type Stage = 1 | 2 | 3 | 4;

export interface Bowl {
  readonly stage: Stage;
  readonly x: number;
  readonly z: number;
  /** Radians about +Y. */
  readonly turn: number;
  /** Where the arm that it hangs from stands. Left out, it has legs. */
  readonly arm?: Vec3;
}
export const levelOf = ({ stage }: Pick<Bowl, 'stage'>) => -MEASURE * stage;

/** Metres from its middle to the inside and the outside of its mouth, and how high its crown is. */
export const bowl = { inner: 1.72, outer: 1.94, high: 2.35, thick: 0.2 } as const;

export const bowls: readonly Bowl[] = [
  // North of the works, on the way that they themselves took.
  { stage: 1, x: 68, z: -268, turn: 0.4 },
  { stage: 2, x: 36, z: -296, turn: 1.1 },
  { stage: 3, x: 68, z: -340, turn: 2.3 },
  { stage: 4, x: 84, z: -416, turn: 0.2, arm: [90.5, -120.3, -413.3] },
  // Down the west.
  { stage: 1, x: -408, z: -272, turn: 0.9 },
  { stage: 1, x: -736, z: -120, turn: 2 },
  { stage: 2, x: -516, z: -44, turn: 0.1 },
  { stage: 2, x: -560, z: 244, turn: 1.7 },
  { stage: 4, x: -608, z: -160, turn: 0.6, arm: [-609.9, -126, -164.6] },
  // In from the far north-west.
  { stage: 1, x: -416, z: -596, turn: 1.4 },
  { stage: 2, x: -376, z: -464, turn: 0.3 },
  { stage: 3, x: -236, z: -368, turn: 1.2 },
  // In from the north-east.
  { stage: 1, x: 340, z: -548, turn: 2.6 },
  { stage: 2, x: 248, z: -520, turn: 0.7 },
  { stage: 3, x: 184, z: -484, turn: 1.9 },
  { stage: 4, x: 132, z: -572, turn: 1, arm: [136.9, -126.5, -567.1] },
  // And down the crack in the south.
  { stage: 1, x: 336, z: 436, turn: 0.5 },
  { stage: 2, x: 240, z: 580, turn: 2.2 },
  { stage: 1, x: -632, z: 644, turn: 1.3 },
];

/** The air in them, down to the level of the mouth. */
export const breaths = bowls.map((one) => ({
  at: [one.x, levelOf(one), one.z] as Vec3,
  r: bowl.inner,
  top: levelOf(one) + bowl.high - bowl.thick,
  walled: true as const,
}));

/** Where on its rim each one spills what it cannot hold: a thread of gas, all the way up. */
export const spills = bowls.map((one) => {
  const a = one.turn + 0.55;
  const r = bowl.outer + 0.12;
  return {
    at: [one.x + r * Math.cos(a), levelOf(one) + 0.05, one.z - r * Math.sin(a)] as Vec3,
    r: 0.34,
  };
});

/** Where a very large animal came down, on the one flat shelf that there is. */
export const fall: Vec3 = [fallen.middle[0], -103.3, fallen.middle[1]];
/** Where a line of prints comes to an end, on the floor of a hall. */
export const row: Vec3 = [307.5, -245, 704];

/** What nothing may grow or settle in: under the bowl, where the arm stands, and among bones. */
export const standing = bowls
  .flatMap((one) => [
    { at: [one.x, one.z] as [number, number], y: levelOf(one) - 3.5, radius: 3.8 },
    ...(one.arm
      ? [{ at: [one.arm[0], one.arm[2]] as [number, number], y: one.arm[1], radius: 3 }]
      : []),
  ])
  .concat(
    { at: [fall[0], fall[2]], y: fall[1], radius: 9 },
    steps.filter((_, i) => i % 6 === 0).map(([x, y, z]) => ({ at: [x, z], y, radius: 1.6 })),
  );
