import type { Blend, Layer } from './source';
import { usc } from './source';

const coil = usc(
  'ia601601.us.archive.org/9/items/SSE_Library_ELECTRICITY',
  'BUZZ & HUM/ELECBuzz_Tesla coil hum_CHS_USC',
  [],
);
const motor = usc(
  'ia601609.us.archive.org/21/items/Red_Library_Machines_1',
  'R12-51-Steady Motor Running',
  [],
);
/** Hertz that the coil and the motor hold on their tapes, all the way through. */
const COIL = 293.27;
const MOTOR = 195.9;

/** Seconds of a hum, and how many of them its end runs into its start for. */
const LONG = 13.5;
const LAP = 1.5;

/** The coil again, so many times as high as the hum. A little beside the note, it makes it breathe. */
const over = (hertz: number, times: number, level: number, from: number, beside = 0): Layer => {
  const speed = (hertz * times + beside) / COIL;
  return {
    ...{ from: coil, at: [from, from + LONG * speed], speed, level },
    ...{ below: 4000, fade: [0.002, 0.002] },
  };
};

/**
 * Something heavy that runs evenly behind a panel: the hum of a coil and the notes over it, as any
 * transformer has them, and the turning of a small motor that holds the same note.
 */
const hum = (hertz: number, bright: number, grain: number): readonly Layer[] => {
  const speed = hertz / MOTOR;
  return [
    over(hertz, 1, 1, 3),
    over(hertz, 1, 0.4, 14, 2 / (LONG - LAP)),
    over(hertz, 2, 0.5 * bright, 6),
    over(hertz, 3, 0.26 * bright, 4),
    over(hertz, 4, 0.1 * bright, 2, 3 / (LONG - LAP)),
    {
      ...{ from: motor, at: [1, 1 + LONG * speed], speed, level: grain },
      ...{ above: 0.8 * MOTOR, below: 5 * MOTOR, fade: [0.002, 0.002] },
    },
  ];
};

/** Hertz of the two hums. A home tunes them to the notes that it has, up and down from here. */
export const HUMS = { low: 110, high: 220 } as const;

/** What the rooms and the machines of a home hum, for as long as they have power. */
export const hums: readonly Blend[] = [
  { name: 'hum-low', takes: [hum(HUMS.low, 1, 0.3)], round: [LAP, HUMS.low] },
  { name: 'hum-high', takes: [hum(HUMS.high, 0.6, 0.22)], round: [LAP, HUMS.high] },
];
