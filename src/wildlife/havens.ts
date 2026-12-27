import type { Vec3 } from '../contracts';
import { flat } from './land';

/**
 * Ways from somebody's home to the nearest place with rock overhead, as corners on the ground. The
 * last one is out of the rain, for whoever gets there. They were found by walking the real land,
 * and `tests/integration/havens.test.ts` walks them again.
 */
export const havens: readonly (readonly Vec3[])[] = [
  [
    [48, 17.4, 164],
    [23, 15.2, 163],
    [8.5, 11.7, 155.5],
    [-4.5, 11.1, 152.5],
    [-7, 11, 153],
  ],
  [
    [70, 7.8, 24],
    [70, 8.1, 54],
    [68.5, 9.3, 58.5],
    [70, 9.9, 88.5],
    [78, 9.4, 96.5],
    [81.5, 9.4, 98],
  ],
  [
    [-96, 16.3, 252],
    [-93, 17.6, 229.5],
    [-93.5, 18.6, 228.5],
    [-112.5, 18.9, 198.5],
    [-120.5, 19.1, 190.5],
  ],
  [
    [-228, 17.4, 244],
    [-258, 18.5, 266],
    [-260.5, 18.8, 268],
  ],
];

/** The way that starts here, if there is one. */
export const havenFrom = (home: Vec3): readonly Vec3[] =>
  havens.find(([from]) => from && flat(from, home) < 1) ?? [];
