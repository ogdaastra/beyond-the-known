import type { BufferGeometry } from 'three';
import { cityModels } from './city-deposits';
import type { BodyWork, Vec3 } from '../contracts';
import type { Skin } from './ember-vent';
import {
  bloomCrust,
  hornPlant,
  lanternBell,
  noduleBed,
  resinPod,
  ribbonWeed,
  saltPlates,
  sandDrift,
  shellBed,
  slateStack,
  sparCluster,
  sulphurCrust,
  weightColumns,
} from './early-finds';
import { greatSeams } from './great-seams';
import { farMaterials } from './far-materials';
import { materialModels } from './material-models';
import { soundingMaterials } from './sounding-materials';
import { waysideModels } from './wayside-models';

export interface DepositModel {
  readonly geometry: () => BufferGeometry;
  /** Every look it has, when there is more than one: with nothing gone and then a piece at a time. */
  readonly looks?: readonly (() => BufferGeometry)[];
  /** How it is shaped at any moment between tight shut, which is 0, and wide open. */
  readonly opens?: (open: number) => BufferGeometry;
  /** Paint that moves by itself. Everything else is painted with its plain colours. */
  readonly skin?: () => Skin;
  /** It stands there as before once something has been taken from it. */
  readonly stays?: boolean;
  /** Runs across a rock face. +Y points out of the rock and X lies level. */
  readonly seam?: boolean;
  /** Metres across, and solid. The middle of each piece, in the order that they come away. */
  readonly great?: readonly Vec3[];
  /** Own light, as a fraction of the surface colour. Most sites have none. */
  readonly glow?: number;
  /** Own light in step with its painted colours, so that dark parts stay dark. */
  readonly light?: number;
  /** That light rises and falls with everything else here that keeps time. */
  readonly pulse?: boolean;
  /** Metres that the top moves in wind or current. */
  readonly sway?: number;
  /** Every one of them is turned so that its +Z points at this place. */
  readonly faces?: readonly [x: number, z: number];
  /** Taken with nothing but the body, and with which part of it. */
  readonly by?: BodyWork;
  readonly material: 'stone' | 'plant' | 'crystal' | 'grain';
  /** Colour of the fragments that come loose. */
  readonly chips: number;
  /** Height of the part the player aims at. */
  readonly aim: number;
}

const models: Readonly<Record<string, DepositModel>> = {
  sand_drift: { geometry: sandDrift, material: 'grain', chips: 0xf4e4b4, aim: 0.18, by: 'scoop' },
  slate_stack: { geometry: slateStack, material: 'stone', chips: 0x7e8da1, aim: 0.36 },
  bloom_crust: { geometry: bloomCrust, material: 'stone', chips: 0x4fd0b0, aim: 0.34 },
  salt_plates: { geometry: saltPlates, material: 'grain', chips: 0xffffff, aim: 0.14, by: 'smash' },
  horn_plant: { geometry: hornPlant, material: 'plant', chips: 0xf0a066, aim: 0.5, sway: 0.05 },
  resin_pod: { geometry: resinPod, material: 'plant', chips: 0xffc35c, aim: 0.36 },
  clear_spar: {
    geometry: () =>
      sparCluster({
        base: [0x474b57, 0x7d8390, 0x9a9688],
        foot: 0x7793a0,
        body: 0xa9ccd8,
        tip: 0xffffff,
        count: 9,
        tall: 1.15,
        seed: 6,
      }),
    material: 'crystal',
    chips: 0xe6fbff,
    aim: 0.5,
    glow: 0.16,
  },
  charge_spar: {
    geometry: () =>
      sparCluster({
        base: [0x1f2838, 0x46546c, 0x5d6878],
        foot: 0x123f96,
        body: 0x2f78e8,
        tip: 0xc4f0ff,
        count: 10,
        tall: 0.98,
        seed: 9,
      }),
    material: 'crystal',
    chips: 0x7fd0ff,
    aim: 0.42,
    glow: 0.62,
  },
  lantern_bell: {
    geometry: lanternBell,
    material: 'plant',
    chips: 0x8dffe4,
    aim: 0.6,
    glow: 0.55,
    sway: 0.07,
  },
  shell_bed: { geometry: shellBed, material: 'grain', chips: 0xfff0e2, aim: 0.14 },
  ribbon_weed: {
    geometry: ribbonWeed,
    material: 'plant',
    chips: 0x9ddc6a,
    aim: 0.7,
    sway: 0.24,
    glow: 0.08,
  },
  nodule_bed: { geometry: noduleBed, material: 'stone', chips: 0x8d86a6, aim: 0.16, glow: 0.06 },
  weight_columns: {
    geometry: weightColumns,
    material: 'stone',
    chips: 0xe0a873,
    aim: 0.42,
    glow: 0.04,
  },
  sulphur_crust: {
    geometry: sulphurCrust,
    material: 'grain',
    chips: 0xffe45e,
    aim: 0.3,
    glow: 0.18,
  },
  ...materialModels,
  ...farMaterials,
  ...soundingMaterials,
  ...greatSeams,
  ...cityModels,
  ...waysideModels,
};

export function depositModel(name: string): DepositModel {
  const model = models[name];
  if (!model) throw new Error(`No model for gathering site "${name}"`);
  return model;
}
export const depositModelNames = Object.keys(models);
