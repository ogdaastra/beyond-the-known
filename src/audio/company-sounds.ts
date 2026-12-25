import { partials, type FieldSound } from './field-sounds';
import { arch, callsOf, throat } from './wildlife-sounds';

/** A pebble-sized bulb, struck once to start it. */
const lureLight: FieldSound = {
  seconds: 0.8,
  gain: 0.16,
  carry: 4,
  voice: () => {
    const glass = partials([
      [880, 0.5, 0.2],
      [1320, 0.35, 0.16],
      [2210, 0.15, 0.07],
    ]);
    return (t) => glass(t) * Math.min(1, t / 0.002);
  },
};

/** Two beats of a small engine that goes nowhere. It says this over and over. */
const lureHum: FieldSound = {
  seconds: 1.6,
  gain: 0.24,
  carry: 9,
  rate: 24000,
  voice: () => {
    const drum = throat(
      (t) => 58 + 6 * Math.sin(t * 3),
      [
        [116, 40, 10],
        [232, 60, 12],
        [480, 120, 8],
      ],
      0.04,
      1433,
    );
    return (t, dt) => drum(t, dt) * (arch(t, 0.02, 0.1, 0.65, 0.2) + arch(t, 0.8, 0.1, 1.45, 0.25));
  },
};

/** Animals that take an interest in people and their machines, and what is left out for them. */
export const companySounds = callsOf([
  ['lure_light', 'A small lamp chimes as it lights.', lureLight],
  ['lure_hum', 'A thumper hums, twice.', lureHum],
]);
