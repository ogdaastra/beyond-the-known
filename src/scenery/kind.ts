import type { GroundSample } from '../contracts';
import type { Shell } from '../core/shell';
import { clamp, smooth } from './growth';
import type { Form } from './land-forms';
import type { Area } from './places';

/** One place on the ground, and what the ground is like there. */
export interface Spot {
  readonly x: number;
  /** Metres above the sea, or above the other one under the land. */
  readonly y: number;
  readonly z: number;
  /** 1 is flat and 0 is a wall. */
  readonly up: number;
  readonly ground: GroundSample['kind'];
  /** 0 is dry, and 1 is where water runs or stands. */
  readonly damp: number;
  /** 1 under the whole sky, and 0 deep in a cave. */
  readonly open: number;
  /** Which patch of growth this is, at three sizes. 0 to 1. */
  readonly broad: number;
  readonly patch: number;
  readonly tuft: number;
  /** How much there is here of what this place lives on, from 0 to 1. Only some places say. */
  readonly rich: number;
  /** Metres to the nearest edge of brine, across the ground, and endless where there is none. */
  readonly brim: number;
  /** Metres to the middle of the nearest crack or worn track, and endless where there is none. */
  readonly seam: number;
  /** Metres that the land climbs within a few steps of here. Stones come to rest below a climb. */
  readonly rise: () => number;
  /** Metres that this stands above the ground round it: more than 0 on a crest, less in a crease. */
  readonly crest: () => number;
}

export interface Kind {
  readonly name: string;
  /**
   * Its page in the journal, which the scanner opens. Left out, that is `plant_` and its name. Only
   * what looks the same can share one. Grass, ground cover and tiny plants have none and are not
   * scanned: nobody would stop to look at them.
   */
  readonly page?: string | null;
  readonly form: Form;
  /** Metres tall, from the smallest to the largest. */
  readonly size: readonly [number, number];
  /** Width as a share of height, from the narrowest to the widest. */
  readonly girth?: readonly [number, number];
  /** Every one of them is tinted somewhere between these two. */
  readonly tints: readonly [number, number];
  readonly glow?: number;
  /** Shines at any hour. The rest wait for dark, or for deep water. */
  readonly always?: true;
  /**
   * Share of its light that comes and goes with the wave that goes out from the heart of a place,
   * again and again. Such a kind also leans away from the wave as it passes.
   */
  readonly keeps?: number;
  /**
   * Stands upright, lies square to the ground, or hangs down the slope. The others need no ground:
   * they grow out of a cliff, hang from a roof of rock, or lie on still water.
   */
  readonly stance?: 'up' | 'ground' | 'hang' | 'wall' | 'roof' | 'afloat';
  /** The only parts of the land that have it. Left out, it grows wherever it suits. */
  readonly area?: readonly Area[];
  /** Its own +X is turned to where the wind mostly goes. */
  readonly lee?: true;
  /** Lit like the ground it covers, and not blade by blade. Its form has to be `downy`. */
  readonly soft?: true;
  /** Neighbours are tinted alike, so that a stand of them changes colour from one end to the other. */
  readonly drifts?: true;
  /**
   * When a form that folds is folded: after dark, by day, in and out like breath, near somebody, or
   * for as long as the wave takes that it `keeps` time with.
   */
  readonly folds?: 'dark' | 'day' | 'breath' | 'shy' | 'beat';
  /** Turned across the current, not at random. */
  readonly across?: true;
  readonly stone?: 'dry' | 'wet';
  /** How many spots to try in each square of ground. */
  readonly tries: number;
  readonly cluster?: readonly [most: number, spread: number];
  /** Metres to keep from any path or find, on top of the space that those ask for. */
  readonly clear: number;
  /** Large enough to give a view its shape, so it is never thinned out. */
  readonly tall?: true;
  /** Also takes on ground that has rock over it. */
  readonly under?: true;
  /** Needs the sea over it. */
  readonly sea?: true;
  /** Lives where no daylight comes, and keeps its own light there. The rest stops well above that. */
  readonly deep?: true;
  /** The only regions that have it. Left out, a stone or a sea plant is at home everywhere, and
   * whatever needs the land only in the first three. */
  readonly home?: readonly string[];
  /** Grows only where a place sends it, and not wherever it suits. */
  readonly wild?: false;
  /** Its own +X is turned to what shines in the middle of the hollow. */
  readonly faces?: 'heart';
  /** Metres that it leaves free over the floor, for one that hangs from a roof. */
  readonly headroom?: number;
  /** How far up a cliff it can grow, for one that hangs on a wall. */
  readonly climb?: number;
  /** Large enough to be missed from the reflection in the water. */
  readonly mirrored?: true;
  /** Half of the room that a solid one takes from the others, as shares of its height. */
  readonly solid?: { readonly half: readonly [number, number, number]; readonly from: number };
  /** What of it is hard, from this many metres tall. Left out, anybody goes straight through it. */
  readonly shell?: Shell & { readonly from: number };
  /** Radius of the soft dark under it, as a share of its height. */
  readonly shade?: number;
  /** Radius of the light it lets fall on the ground, as a share of its height. */
  readonly halo?: number;
  /** How far off the full shape is drawn, and how far off any of it is. */
  readonly near: number;
  readonly reach: number;
  readonly most: number;
  /** How likely it is to have taken here. */
  readonly chance: (spot: Spot) => number;
  /**
   * The same for the rock that it hangs from, by the metres that this juts out past the rock round
   * it: more than 0 along an edge, and less in a crease.
   */
  readonly perch?: (jut: number) => number;
  /**
   * Grows in stands. Every one of them has to suit its own place, keeps some room to the others of its
   * kind, and is smaller the less it suits. So a stand is thick in the middle and thins out.
   */
  readonly stands?: true;
}

/** The page in the journal for one of these, or null for stone and whatever is not worth one. */
export const pageOf = ({ name, page, stone }: Pick<Kind, 'name' | 'page' | 'stone'>) =>
  stone || page === null ? null : (page ?? `plant_${name.replaceAll('-', '_')}`);

export const between = (n: number, low: number, high: number, soft: number) =>
  smooth(n, low - soft, low + soft) * (1 - smooth(n, high - soft, high + soft));

/** How well each kind of ground holds a root. */
const bedding: Readonly<Record<Spot['ground'], number>> = {
  moss: 1,
  soil: 1,
  mud: 0.8,
  cave: 0.6,
  cut: 0,
  gravel: 0.5,
  sand: 0.4,
  rock: 0.14,
  ash: 0.06,
  salt: 0,
};
/** The same, less where water runs over it. */
export const rooting = ({ ground, damp }: Spot) =>
  bedding[ground] *
  (ground === 'gravel' || ground === 'cave' ? 1 - 0.96 * smooth(damp, 0.8, 0.95) : 1);
/** Near water, or out of the sun and the wind. Most of the high ground is neither. */
export const kept = ({ damp, open }: Spot) =>
  clamp(0.85 * smooth(damp, 0.05, 0.5) + 0.6 * (1 - smooth(open, 0.55, 0.96)));
export const shade = ({ open }: Spot) => 1 - smooth(open, 0.5, 0.9);
/** The foot of a cliff. */
export const below = ({ rise }: Pick<Spot, 'rise'>) => smooth(rise(), 1.8, 5);
