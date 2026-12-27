import type { BufferGeometry } from 'three';
import { bump, dye, Flesh, flowing, soft, type Ring } from './flesh';
import type { Look } from './herd';
import { swim } from './skin';

const ring = (z: number, half: number, low: number, high: number, square = 2.2): Ring => ({
  ...{ z, half, low, high, square },
});

const PALE = 0xdfe0cc;
const SLATE = 0x5f8088;
const INK = 0x16242c;

/** How much larger it is than the numbers below, which came from one a foot long. */
const GROWN = 1.4;

/**
 * Rides along under wings: 45 cm, slim and rather flat, pale with dark bands. A white tip on every
 * fin is what the others behind it go by.
 */
function escort(): BufferGeometry {
  const flesh = new Flesh().loft(
    flowing(
      [
        ring(0.155, 0.006, -0.006, 0.004, 2),
        ring(0.145, 0.018, -0.014, 0.012, 2),
        ring(0.115, 0.031, -0.024, 0.024),
        ring(0.06, 0.038, -0.031, 0.034),
        ring(0, 0.036, -0.03, 0.033),
        ring(-0.06, 0.026, -0.022, 0.024),
        ring(-0.11, 0.013, -0.012, 0.013, 2),
        ring(-0.14, 0.007, -0.009, 0.009, 2),
      ],
      0.028,
    ),
    12,
    (_x, _y, z, around) => {
      const back = dye(PALE, SLATE, soft(around, -0.1, 0.85));
      // Bands that lean back, and are widest over its shoulders.
      const at = z + 0.012 * around;
      const band =
        bump(at, 0.082, 0.011) +
        bump(at, 0.03, 0.013) +
        bump(at, -0.026, 0.012) +
        bump(at, -0.08, 0.01);
      const lit = bump(around, 0.12, 0.16) * soft(z, 0.1, 0.05) * soft(z, -0.13, -0.09);
      return [dye(back, INK, 0.94 * band * soft(around, -0.95, -0.35)), lit * (1 - band)];
    },
  );
  flesh.gaze([0.0265, 0.006, 0.112], [1, 0.12, 0.35], 0.0095, 0x2a3338, 0xd9c27a, {
    glow: 0.08,
    round: 10,
  });
  flesh.gaze([-0.0265, 0.006, 0.112], [-1, 0.12, 0.35], 0.0095, 0x2a3338, 0xd9c27a, {
    glow: 0.08,
    round: 10,
  });
  flesh
    .grows(0.012)
    // Side fins, held out flat like the wings that it swims under.
    .pair({
      root: [
        [0.03, -0.008, 0.066],
        [0.028, -0.008, 0.026],
      ],
      tip: [
        [0.1, -0.014, 0.012],
        [0.084, -0.014, -0.012],
      ],
      ...{ thick: 0.007, steps: 4, bow: 0.008, tint: SLATE, edge: 0xffffff, glow: 0.8, beat: 0 },
    })
    // Both lobes of the tail, one up and one down.
    .fin({
      root: [
        [0, 0.004, -0.125],
        [0, 0, -0.145],
      ],
      tip: [
        [0, 0.066, -0.185],
        [0, 0.054, -0.2],
      ],
      ...{ thick: 0.005, steps: 3, tint: PALE, edge: 0xffffff, glow: 0.9 },
    })
    .fin({
      root: [
        [0, -0.004, -0.125],
        [0, 0, -0.145],
      ],
      tip: [
        [0, -0.058, -0.182],
        [0, -0.046, -0.196],
      ],
      ...{ thick: 0.005, steps: 3, tint: PALE, edge: 0xffffff, glow: 0.9 },
    })
    .fin({
      root: [
        [0, 0.028, 0.036],
        [0, 0.02, -0.056],
      ],
      tip: [
        [0, 0.062, -0.014],
        [0, 0.036, -0.07],
      ],
      ...{ thick: 0.005, steps: 3, tint: SLATE, edge: 0xf1efe0, glow: 0.2 },
    });
  return flesh.build().scale(GROWN, GROWN, GROWN);
}

export const escortLook: Look = {
  name: 'sea-escort',
  body: escort,
  hide: {
    name: 'escort',
    frame: swim(0.155 * GROWN, 0.35 * GROWN, 0.04 * GROWN, 3, { flap: 0.04, head: 0.12 }),
    marks: 24,
    depth: 0.14,
    glow: 0xd8f0ff,
  },
};
