import type { Vec3 } from '../../contracts';
import type { Mason } from '../city/mason';
import { loggia } from './plan';
import { old, pick } from './stone';

/** Levels between the courses, from the top down, and how far out over the sea each one stands. */
const courses: readonly (readonly [level: number, out: number])[] = [
  [4.44, -100.05],
  [3.5, -100.05],
  [2.5, -99.3],
  [1.4, -98.2],
  [0.2, -96.9],
  [-1.2, -95.5],
  [-2.8, -94.2],
];
/** The courses run this far back, well into the rock. */
const back = -88;

/**
 * What carries the room with no fourth wall: courses of stone that stand further and further out
 * of the cliff, and three ribs in front of them. All of it is closed, from below as well.
 */
export function buildFooting(m: Mason) {
  const x0 = loggia.min[0] - 0.7;
  const x1 = loggia.max[0] + 0.7;
  /** One stone, from side to side and between two levels, with a front that leans out upwards. */
  const stone = (
    [a, b]: readonly [number, number],
    [low, high]: readonly [number, number],
    [foot, crown]: readonly [number, number],
    colour: number,
  ) => {
    const ring = (y: number, front: number): Vec3[] => [
      [a, y, front],
      [a, y, back],
      [b, y, back],
      [b, y, front],
    ];
    m.loft([ring(low, foot), ring(high, crown)], [colour]);
  };
  for (let i = 1; i < courses.length; i++) {
    const [high, out] = courses[i - 1] ?? [0, 0];
    const [low, under] = courses[i] ?? [0, 0];
    // The top course is one long lip. Those below it are set back behind the ribs.
    const lip = i === 1;
    const set = lip ? 0 : 0.7;
    const parts = lip ? 5 : 7 + (i % 2);
    const wide = (x1 - x0) / parts;
    for (let j = 0; j < parts; j++) {
      const a = x0 + j * wide;
      const chance = pick(a, low, out);
      const proud = (chance - 0.5) * 0.08;
      stone(
        [a + 0.008, a + wide - 0.008],
        [low + 0.008, high - 0.008],
        [under + set + proud, out + set + proud],
        lip ? old.mid : chance > 0.75 ? old.mid : chance < 0.2 ? old.deep : old.slate,
      );
    }
    if (lip) continue;
    for (const x of [x0 + 1.1, (x0 + x1) / 2, x1 - 1.1])
      stone([x - 0.55, x + 0.55], [low, high - 0.02], [under, out], i % 2 ? old.pale : old.mid);
  }
  // One line of metal along the lip.
  m.beam([x0 + 0.1, 3.97, -100.06], [x1 - 0.1, 3.97, -100.06], 0.05, 0.09, old.alloy, {
    loose: true,
  });
}
