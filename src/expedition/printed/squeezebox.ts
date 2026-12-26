import { rope } from './components';
import { brushed, fibre, iron, ivory, rubber, steel } from './finishes';
import { HALF, type Pair, type Smith } from './smith';

const { cos, PI, sin } = Math;

/** Where the bag begins and ends while it is full, and how far out the rods stand. */
export const BAG = { foot: 1.1, top: 7.1 } as const;
const ROD = 3.55;
const FOLDS = 6;

const flakeiron = brushed(0x8d9aa6, 0.42);
/** Potgum over cloth: dark where it lies in the folds, and rubbed pale along their edges. */
const [gum, rubbed] = [rubber(0xc06a2a), rubber(0xe39a4b)];

/** What stands on the sea bed: a plate with claws, and the rods that the lid slides on. */
export function squeezeFoot(s: Smith): void {
  s.lathe(flakeiron, [
    [0, 0.45],
    [3.9, 0.45],
    [4.15, 0.6],
    [4.15, 0.95],
    [3.9, 1.1],
    [0, 1.1],
  ]);
  s.round(3, () => {
    s.rod(steel, 0.17, 8.1, [0, 4.9, ROD]);
    s.ball(iron, 0.34, [0, 9, ROD]);
    s.rod(iron, 0.42, 0.4, [0, 1.25, ROD]);
    s.hose(iron, 0.34, [
      [0, 0.75, 3.7],
      [0, 0.95, 4.7],
      [0, 0.6, 5.3],
      [0, 0, 5.5],
    ]);
  });
}

/** The bag, from its lower rim at 0 up. Pressed flat, its folds lie on each other. */
export function squeezeBag(s: Smith): void {
  const tall = BAG.top - BAG.foot;
  s.lathe(
    gum,
    Array.from({ length: FOLDS * 8 + 1 }, (_, i): Pair => {
      const t = i / (FOLDS * 8);
      // Wider at an edge than in a fold, and a little barrel-shaped as a whole.
      return [2.62 - 0.42 * cos(t * FOLDS * 2 * PI) + 0.16 * sin(t * PI), t * tall];
    }),
    undefined,
    undefined,
    48,
  );
  for (let i = 0; i < FOLDS; i++) {
    const t = (i + 0.5) / FOLDS;
    s.ring(rubbed, 3.02 + 0.16 * sin(t * PI), 0.09, [0, t * tall, 0]);
  }
}

/** What the beat throws down: a heavy lid with a horn on it, from its underside at 0 up. */
export function squeezeLid(s: Smith): void {
  s.lathe(flakeiron, [
    [0, 0],
    [3.95, 0],
    [4.1, 0.14],
    [4.1, 0.5],
    [3.95, 0.64],
    [0, 0.64],
  ]);
  s.round(3, () => s.rod(iron, 0.4, 0.95, [0, 0.35, ROD]));
  // Slabs of the raw stuff on top, for weight.
  for (const [r, y, turn] of [
    [2.9, 0.82, 0.2],
    [2.55, 1.18, 0.9],
  ] as const)
    s.slab(
      flakeiron,
      Array.from({ length: 7 }, (_, i) => {
        const [a, far] = [(i / 7) * 2 * PI, r * s.chance(0.88, 1.06)];
        return [cos(a) * far, sin(a) * far, 0.3] as const;
      }),
      0.34,
      [0, y, 0],
      [-HALF, 0, turn],
      0.08,
    );
  // The horn that it speaks through, and that somebody breathes from.
  s.lathe(ivory, [
    [0.62, 1.3],
    [0.5, 2],
    [0.52, 2.6],
    [0.8, 3.3],
    [1.5, 3.85],
    [1.62, 3.9],
    [1.5, 3.98],
    [0.62, 3.3],
    [0.3, 2.5],
    [0, 2.4],
  ]);
  s.ring(fibre(0xc97b4c), 0.62, 0.16, [0, 1.75, 0]);
  s.ring(fibre(0xb0683f), 0.6, 0.15, [0, 2.02, 0]);
  // Something to carry it by.
  rope(
    s,
    [0xc97b4c, 0xa85f38],
    0.17,
    (t) => [3.1 * cos(t * PI), 0.6 + 1.5 * sin(t * PI), 1.7 + 0.9 * sin(t * PI)],
    11,
    70,
  );
}

/** The whole of it, full. */
export function squeezebox(s: Smith): void {
  squeezeFoot(s);
  s.group([0, BAG.foot, 0], [0, 0, 0], 1, () => {
    squeezeBag(s);
  });
  s.group([0, BAG.top, 0], [0, 0, 0], 1, () => {
    squeezeLid(s);
  });
}
