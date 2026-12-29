import type { Ground } from '../../../src/world/terrain/ground';
import { within } from '../../../src/core/flue';
import { carriedBack, inPylon } from '../../fragments/open-water';

type Point = readonly [x: number, y: number, z: number];

/** Metres between the places that are looked at. */
const PACE = 6;
const STEP = 4;
/** What is dry, and what somebody can stand up in, belongs to the land. */
const WET = -2.5;
const FAR = 760;

export interface Bed {
  readonly at: Point;
  /** Metres to the nearest thing worth stopping for. */
  gap: number;
}

/**
 * The open bed of the sea, as far as anybody can swim, and how far each piece of it is from
 * something to do. Caves are left out: whoever is in one is somewhere already. So is the crack that
 * the bell goes down in, which is far deeper than anybody swims.
 */
export function openBed(land: Ground, leave: (at: Point) => boolean = () => false): Bed[] {
  const out: Bed[] = [];
  for (let z = -FAR; z <= FAR; z += PACE)
    for (let x = -FAR; x <= FAR; x += PACE) {
      const y = land.heightAt(x, z);
      if (y === null || y > WET || carriedBack(x, z) || inPylon(x, y, z, 1)) continue;
      const at: Point = [x, y, z];
      if (!within([x, y, z]) && !leave(at)) out.push({ at, gap: Infinity });
    }
  return out;
}

/** The city has its own stores, and hardly any ground that was not laid by somebody. */
const city = (x: number, z: number) => x > 160 && x < 384 && z > -30 && z < 236;

/** The dry land under the open sky, wherever it could be stood on. */
export function dryGround(land: Ground): Bed[] {
  const out: Bed[] = [];
  for (let z = -FAR; z <= FAR; z += STEP)
    for (let x = -FAR; x <= FAR; x += STEP) {
      const y = land.heightAt(x, z);
      if (y !== null && y > 0.4 && !city(x, z)) out.push({ at: [x, y, z], gap: Infinity });
    }
  return out;
}

export function fill(beds: readonly Bed[], [x, y, z]: Point): void {
  for (const bed of beds) {
    const far = Math.hypot(bed.at[0] - x, bed.at[1] - y, bed.at[2] - z);
    if (far < bed.gap) bed.gap = far;
  }
}

/** The gap that this share of the bed stays under. */
export function gapAt(beds: readonly Bed[], share: number): number {
  const gaps = beds.map(({ gap }) => gap).sort((a, b) => a - b);
  return gaps[Math.min(gaps.length - 1, Math.floor(share * gaps.length))] ?? 0;
}
