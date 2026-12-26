import type { Blend, Layer } from './source';
import { usc } from './source';

const oxygen = usc(
  'ia601607.us.archive.org/22/items/SSE_Library_MACHINES',
  'MEDICAL/MACHMed_Oxygen gas fed into mask or aqualung_CS_USC',
  [],
);
const latches = usc(
  'ia600804.us.archive.org/33/items/Red_Library_Machines_2',
  'R18-26-Open and Close Latches on Wooden Case',
  [],
);
const plunger = usc(
  'ia601600.us.archive.org/10/items/GOLD_TAPE_39_Miscellaneous',
  'G39-14-Rubber Plunger',
  [],
);
const tub = usc(
  'ia600800.us.archive.org/16/items/Red_Library_Water_2',
  'R27-11-Water Splash Into and Out of Tub.',
  [],
);
const cloth = usc(
  'ia601609.us.archive.org/22/items/Red_Library_Foley_Props_3',
  'R26-10-Shaking Heavy Cloth',
  [],
);

/** One small latch. The case under it is wood, and is left out. */
const click = (from: number, after: number, level: number): Layer => ({
  from: latches,
  at: [from, from + 0.15],
  after,
  level,
  above: 420,
  below: 7000,
  fade: [0.002, 0.09],
});
const burst = usc(
  'ia601600.us.archive.org/35/items/SSE_Library_AIR',
  'BURST/AIRBrst_Steam or fire extinguisher blasts_CS_USC',
  [],
);
/** The valve opens with a knock, and what is left in the hose runs out after it. */
const hiss = (from: number): readonly Layer[] => [
  { from: burst, at: [2.45, 3.1], after: 0.05, above: 160, below: 5200, fade: [0.004, 0.2] },
  {
    ...{ from: oxygen, at: [from, from + 1.15], after: 0.44, level: 0.62 },
    ...{ above: 160, below: 4600, fade: [0.05, 1.05] },
  },
];
const pop = (from: number, to: number): Layer => ({
  from: plunger,
  at: [from, to],
  above: 150,
  below: 4200,
  fade: [0.004, 0.06],
});
/** A wet glove across the glass: water that it pushes along, and the rubber under it. */
const pass = (water: number, rub: readonly [number, number], after: number): readonly Layer[] => [
  {
    ...{ from: tub, at: [water, water + 0.52], after, level: 0.8 },
    ...{ above: 200, below: 3000, fade: [0.12, 0.22] },
  },
  {
    ...{ from: cloth, at: [11.432, 11.84], after: after + 0.03, level: 0.45 },
    ...{ above: 200, below: 2600, fade: [0.08, 0.2] },
  },
  {
    ...{ from: plunger, at: rub, after: after + 0.1, level: 0.42 },
    ...{ above: 300, below: 3400, fade: [0.04, 0.12] },
  },
];

/**
 * What the dive mask does, from things that have been recorded. Oxygen on its way into a real mask
 * is the hiss of the hose, a rubber plunger is the skirt that lets go of the face, and the clips are
 * latches.
 */
export const mask: readonly Blend[] = [
  {
    name: 'mask-unlock',
    takes: [
      [click(4.1, 0, 0.9), ...hiss(5.6)],
      [click(7.17, 0, 0.9), ...hiss(2.2)],
    ],
  },
  { name: 'mask-lock', takes: [[click(4.1, 0, 0.5), click(7.17, 0.07, 1)]] },
  {
    name: 'mask-clips',
    takes: [
      [click(6.3, 0, 0.8), click(7.17, 0.09, 1)],
      [click(4.1, 0, 0.7), click(6.3, 0.12, 1)],
    ],
  },
  { name: 'mask-off', takes: [[pop(4.4, 4.6)], [pop(8.33, 8.49)], [pop(5.79, 5.95)]] },
  { name: 'mask-on', takes: [[pop(8.77, 8.93)], [pop(7.35, 7.54)]] },
  {
    name: 'mask-wipe',
    takes: [
      [...pass(22.4, [8.92, 9.14], 0), ...pass(23.1, [9.71, 9.98], 0.62)],
      [...pass(37.4, [11.26, 11.52], 0), ...pass(38.2, [12.11, 12.34], 0.62)],
    ],
  },
];
