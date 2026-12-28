import type { BufferGeometry } from 'three';
import { bump, dye, Flesh, smooth, soft } from './flesh';

type Triple = readonly [number, number, number];
const { cos, PI, sin } = Math;
const TURN = PI * 2;

const ARMS = 15;
/** Barbs down each side of an arm. */
const BARBS = 14;
/** Metres up to the cup that the arms come out of. */
const CUP = 0.35;

/** Where the middle of an arm is `t` of the way out along it: how far out, and how high up. */
const arch = (i: number, t: number): readonly [out: number, high: number] => {
  const inner = i % 3 === 0;
  const long = (inner ? 0.2 : 0.34) + 0.04 * sin(i * 2.6);
  const top = inner ? 0.79 : 0.68;
  return [
    0.03 + (long - 0.03) * t ** (inner ? 1.5 : 1.15),
    CUP + (top - CUP) * sin(t * PI * 0.5) - (inner ? 0.02 : 0.1) * t ** 3,
  ];
};

/**
 * A rooted fan: a stalk with a cup on top, and fifteen feathered arms, 70 cm across when it is out.
 * There are dozens in a bed, so each arm of those further off is one leaf.
 */
export function fan(fine = true): BufferGeometry {
  // From its mouth out over the lip of the cup, and down the outside to a foot that holds the rock.
  const flesh = new Flesh().turned(
    smooth(
      [
        [0.385, 0.001],
        [0.38, 0.014],
        [0.357, 0.03],
        [0.352, 0.043],
        [0.364, 0.054],
        [0.36, 0.062],
        [0.335, 0.056],
        [0.27, 0.04],
        [0.13, 0.033],
        [0.02, 0.037],
        [-0.045, 0.054],
        [-0.085, 0.086],
        [-0.12, 0.115],
      ],
      fine ? 0.022 : 0.075,
    ),
    fine ? 15 : 7,
    (_x, y, _z, around) => {
      if (y > 0.35) return [dye(0x7c3f5e, 0xf3cdc4, soft(y, 0.362, 0.353)), 0.25];
      const ring = fine ? bump(sin(y * 52 + 0.6 * sin(around * PI * 2)), 1, 0.45) : 0.2;
      const stalk = dye(0xb58c95, 0x7c5a6c, soft(y, 0.2, -0.05));
      return [dye(dye(stalk, 0xe0b9b4, 0.55 * ring), 0xd9a7ae, soft(y, 0.29, 0.35))];
    },
    { lobes: 5, depth: 0.05 },
  );
  for (let i = 0; i < ARMS; i++) {
    const a = (i / ARMS) * TURN + 0.1 * sin(i * 3.7);
    const [c, s] = [cos(a), sin(a)];
    /** `side` metres across the arm at `t`, and `on` metres further out along it. */
    const at = (t: number, side: number, on = 0, up = 0): Triple => {
      const [out, high] = arch(i, t);
      const [far, higher] = arch(i, Math.min(1, t + 0.02));
      const [fore, rise] = [far - out + 1e-5, higher - high];
      const long = Math.hypot(fore, rise);
      const r = out + (on * fore) / long;
      return [c * r - s * side, high + (on * rise) / long + up, s * r + c * side];
    };
    const skin = (t: number, edge: number): readonly [number, number] => [
      dye(dye(0xa8607f, 0xd79bb0, soft(t, 0, 0.7)), 0xffe9d6, soft(0.55 * t + 0.6 * edge, 0.45, 1)),
      1.5 * t * (0.25 + 0.75 * edge),
    ];
    if (!fine) {
      flesh.patch(
        4,
        2,
        (u, v) => {
          const wide = 0.04 * sin(PI * (0.1 + 0.86 * u)) ** 0.8;
          return at(u, (v - 0.5) * 2 * wide, 0, v === 0.5 ? 0 : 0.012 * sin(PI * u));
        },
        (u, v) => skin(u, v === 0.5 ? 0.15 : 0.7),
        { limb: (u) => [Math.max(0.001, u), a] },
      );
      continue;
    }
    flesh.tube(
      Array.from({ length: 10 }, (_, n) => at(n / 9, 0)),
      (t) => 0.0075 * (1 - 0.78 * t),
      ...[4, a],
      (t) => skin(t, 0.1),
    );
    // Down both sides of it stand fine barbs. They lean towards the tip, and curl up at their ends.
    for (let n = 0; n < BARBS; n++)
      for (const side of [-1, 1]) {
        const t = 0.12 + (0.87 * (n + (side > 0 ? 0.5 : 0))) / BARBS;
        const long = 0.058 * sin(PI * (0.14 + 0.78 * t)) ** 0.75;
        flesh.patch(
          2,
          1,
          (u, v) => {
            const wide = 0.0072 * (1 - u ** 1.5) + 0.0004;
            const out = long * sin(u * 1.25);
            return at(
              t,
              side * out,
              long * u * (0.45 + 0.75 * u) + (v - 0.5) * wide,
              0.3 * out * u,
            );
          },
          (u) => skin(t, 0.15 + 0.85 * u),
          { limb: () => [t, a] },
        );
      }
  }
  return flesh.build();
}
