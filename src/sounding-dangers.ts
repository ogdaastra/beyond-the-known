import type { GameSystem } from './contracts';
import { AirBladders, type BladderSite } from './expedition/air-bladders';
import { DeepWater } from './expedition/deep-water';
import type { Expedition } from './expedition/expedition';
import { RoofGas } from './expedition/roof-gas';
import type { InteractionSystem } from './gameplay';
import { pockets } from './world/deep/pockets';
import { breaths } from './world/descent/plan';
import {
  boiling,
  BRINE,
  chimneys,
  cone,
  domes,
  draught,
  eruptions,
  lakes,
  levelAt,
  levels,
  LIP,
  mouth,
  rise,
  sandfalls,
  toMouth,
  within,
} from './world/sounding/plan';

export interface Explorer {
  readonly kit: Expedition;
  readonly interaction: InteractionSystem;
  /** Inside a home, or in the cabin of something. */
  sheltered(): boolean;
  /** At the controls of something that is moved by the water. */
  piloting(): boolean;
  still(): boolean;
  /** Fills the lungs by this share. False when they are full already. */
  breathe(share: number): boolean;
  /** They had no air at all until now. */
  gasping(): boolean;
}

const [fall, wood, kilns] = levels;

/** From the way in to the way on, never further apart than one of them lasts. */
const bladders: readonly BladderSite[] = [
  [-104, -588, 5.2],
  [-122, -630, 3.4],
  [-128, -558, 6.1],
  [-176, -594, 4.2],
  [-190, -622, 3],
  [-158, -532, 5.6],
  [-206, -562, 7],
  [-232, -518, 3.8],
  [-264, -546, 5],
  [-287, -526, 3.2],
  [-108, -520, 4.6],
  [-240, -654, 5.8],
  [-246, -616, 3.6],
  [-276, -558, 4.4],
];

/** Degrees by which the water differs from what it would be this deep in the open sea. */
const warmth = { fall: 0, wood: 3, kilns: 7, still: -6 } as const;

const [up, out] = rise;
const [last, first] = [up.at(-1), out[0]];
const plan = {
  mouth,
  lipY: LIP,
  coneY: fall.floor + cone.high,
  draught,
  // The two ways up are one stream. It crosses the first room between them.
  lifts: [up, ...(last && first ? [[last, first]] : []), out],
  sandfalls,
  chimneys,
  eruptions,
  boiling,
  roofY: kilns.roof - 4,
  brineY: BRINE,
  lakes,
  ambient: (y: number) => warmth[levelAt(y)?.id ?? 'fall'],
};

/** What the water does in the rooms under the trench, and where there is air. Only main uses it. */
export function soundingDangers(explorer: Explorer): GameSystem[] {
  const { kit, interaction } = explorer;
  const still = () => explorer.still();
  return [
    new DeepWater(
      plan,
      (at) => within(at) || (at[1] < LIP + 40 && at[1] > LIP - 40 && toMouth(at[0], at[2]) < 100),
      {
        survival: kit.survival,
        shielding: () => kit.loadout.shielding,
        dry: () => explorer.sheltered() || explorer.piloting(),
        still,
      },
    ),
    new RoofGas([...domes, ...pockets, ...breaths], still, () => explorer.gasping()),
    new AirBladders(bladders, wood.roof - 40, interaction, {
      breathe: (share) => explorer.breathe(share),
      still,
    }),
  ];
}
