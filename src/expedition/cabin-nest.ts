import { onFloor, paints, type Triple } from './cabin-bits';
import { Forge } from './forge';
import type { Parts } from './habitat-models';
import { ease, Joiner, made, rounded, TAU, through, type Look } from './joinery';

const { abs, cos, PI, sin } = Math;
const { cream, brass, dark, oak, steel } = paints;

/** Metres from the floor to the hollow of its cushion, where an egg stands. */
export const HOLLOW = 0.66;
/** How far its rim is from its middle, and from the floor. */
const [WIDE, RIM] = [0.262, 0.8];

/**
 * A bowl at the height of somebody's hands, quilted inside, with a warm coil under it. The front of
 * it is +X.
 */
export function warmNest(): Parts {
  const j = new Joiner();
  // Three legs of bent oak, which hold the bowl under its rim.
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + PI / 3;
    const [c, s] = [cos(a), sin(a)];
    const on = (r: number, y: number): Triple => [c * r, y, s * r];
    j.tube(
      oak,
      through([on(0.27, 0), on(0.2, 0.2), on(0.185, 0.42), on(0.245, 0.66), on(0.276, 0.752)], 16),
      (t) => 0.0135 + 0.006 * sin(PI * t),
      { sides: 10 },
    );
    j.cushion(paints.rubber, [0.045, 0.024, 0.045], { at: on(0.27, 0.012), full: 3, steps: 4 });
    j.tube(brass, [on(0.262, 0.752), on(0.296, 0.752)], 0.0065, { sides: 8 });
  }
  // A shelf between them, with a folded cloth on it.
  j.turned(
    dark,
    rounded(
      [
        [0, 0.228],
        [0.18, 0.228, 0.006],
        [0.18, 0.246, 0.006],
        [0, 0.246],
      ],
      3,
      false,
    ),
    { sides: 36 },
  );
  for (const [i, tint] of [0x7f9ea2, 0xd9b27a].entries())
    j.cushion({ tint, of: made.wool }, [0.2 - 0.02 * i, 0.03, 0.14], {
      at: [0.01, 0.262 + 0.027 * i, 0.012 * i],
      turn: [0, 0.35 + 0.12 * i, 0],
      full: 4,
      steps: 6,
    });
  // The bowl, enamelled, with a rolled rim.
  j.turned(
    { ...cream, tint: (_x, y) => (y > RIM - 0.012 ? 0xe0662f : 0xe9e1cc) },
    rounded(
      [
        [0.05, 0.545],
        [0.12, 0.553, 0.02],
        [0.212, 0.625, 0.05],
        [0.25, 0.72, 0.03],
        [WIDE, RIM - 0.008, 0.004],
        [WIDE + 0.007, RIM, 0.004],
        [WIDE - 0.004, RIM + 0.008, 0.005],
        [WIDE - 0.014, RIM, 0.004],
        [WIDE - 0.022, 0.74],
      ],
      4,
      false,
    ),
    { sides: 52, solid: true },
  );
  // Its lining is sewn down in rings and rays, so that it stands up in soft squares between them.
  const cloth: Look = {
    tint: (x, y, z) => (sin(x * 60 + z * 23) * sin(z * 51 - y * 40) > 0.86 ? 0xd98a5a : 0xeec39c),
    of: made.wool,
    dim: (x, y, z) => {
      const seam = abs(sin(Math.atan2(z, x) * 7));
      return 0.62 + 0.38 * ease(seam / 0.35) - 0.16 * ease((0.7 - y) / 0.09);
    },
  };
  j.sheet(
    cloth,
    (u, v) => {
      const a = u * TAU;
      const r = 0.018 + 0.232 * v;
      const puff = abs(sin(a * 7)) ** 0.5 * abs(sin(v * PI * 3)) ** 0.5;
      const deep = HOLLOW - 0.012 + 0.155 * (r / 0.25) ** 2.4;
      const lift = 0.013 * puff * ease(v / 0.25);
      return [cos(a) * (r - lift * 0.7), deep + lift, sin(a) * (r - lift * 0.7)];
    },
    84,
    18,
  );
  j.cushion(cloth, [0.05, 0.016, 0.05], { at: [0, HOLLOW - 0.01, 0], full: 2.4, steps: 5 });
  // A dial on the front that says how warm it is, and the lead that goes down one leg.
  j.group({ at: [0.244, 0.672, 0], turn: [0, 0, -PI / 2 - 0.42] }, () => {
    j.turned(
      brass,
      rounded(
        [
          [0, 0.002],
          [0.032, 0.002],
          [0.036, 0.016, 0.004],
          [0.03, 0.019, 0.002],
          [0.029, 0.014],
        ],
        2,
        false,
      ),
      { sides: 26 },
    );
    j.turned(
      paints.pale,
      [
        [0.03, 0.0135],
        [0, 0.0138],
      ],
      { sides: 24 },
    );
    j.tube(
      paints.orange,
      [
        [-0.006, 0.0165, -0.004],
        [0.017, 0.0165, 0.012],
      ],
      0.0014,
      { sides: 5 },
    );
  });
  j.tube(
    paints.rubber,
    through(
      [
        [-0.05, 0.55, 0],
        [-0.13, 0.5, 0.02],
        [-0.2, 0.34, 0.01],
        [-0.215, 0.14, 0],
        [-0.27, 0.012, 0],
        [-0.32, 0.007, 0.02],
      ],
      18,
    ),
    0.0052,
    { sides: 6 },
  );
  // Warmth comes from a coil under the bowl, behind a guard.
  j.turned(
    steel,
    [
      [0.13, 0.47],
      [0.142, 0.466],
      [0.148, 0.476],
      [0.13, 0.545],
    ],
    { sides: 32, solid: true },
  );
  const g = new Forge(0);
  const coil = Array.from({ length: 61 }, (_, i): Triple => {
    const a = (i / 60) * TAU * 3;
    const r = 0.045 + 0.065 * (i / 60);
    return [cos(a) * r, 0.492, sin(a) * r];
  });
  for (let i = 0; i + 1 < coil.length; i++) {
    const [a, b] = [coil[i] ?? [0, 0, 0], coil[i + 1] ?? [0, 0, 0]];
    const mid: Triple = [(a[0] + b[0]) / 2, a[1], (a[2] + b[2]) / 2];
    const turn = Math.atan2(-(b[2] - a[2]), b[0] - a[0]);
    const long = Math.hypot(b[0] - a[0], b[2] - a[2]) + 0.004;
    g.box(0xff8a3c, [long, 0.008, 0.008], { at: mid, turn: [0, turn, 0], grain: 0 });
  }
  return {
    cabin: onFloor(j, { at: [0, 0.4, 0], colour: 0xff9a50, power: 0.8, reach: 0.36 }),
    glow: g.build(0.001),
  };
}
