import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { readTile } from '../../../src/world/terrain/decode';
import { Ground } from '../../../src/world/terrain/ground';
import type { Kind } from '../../../src/world/terrain/tile-file';
import { TILE } from '../world';

const tiles = join(import.meta.dirname, '../../../public/streamed');

/** The land as the game will load it: all of it at once, or only what is within reach of a place. */
export async function readLand(near?: readonly [x: number, z: number], reach = 0): Promise<Ground> {
  const ground = new Ground();
  for (const file of readdirSync(tiles)) {
    const name = /^(?:land|under)_([ew])(\d+)_([ns])(\d+)\.bin$/.exec(file);
    if (!name) continue;
    const [, west, east, north, south] = name;
    const x = Number(east) * (west === 'w' ? -1 : 1);
    const z = Number(south) * (north === 'n' ? -1 : 1);
    if (near && near.some((at, i) => Math.abs(((i ? z : x) + 0.5) * TILE - at) > TILE / 2 + reach))
      continue;
    ground.add(x, z, await readTile(gunzipSync(readFileSync(join(tiles, file))), false));
  }
  return ground;
}

/** What anything that grows, settles or walks here would notice about a place. */
export interface Spot {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly kind: Kind;
  /** 1 on the level and 0 on a wall. */
  readonly up: number;
  readonly damp: number;
  /** 1 under the whole sky. */
  readonly open: number;
  /** Metres that the land climbs within a few steps, and that it falls. */
  readonly wall: number;
  readonly drop: number;
  /** Below zero on a slope that faces away from the midday sun, down to -1. */
  readonly sunny: number;
  /** There is rock overhead. */
  readonly roofed: boolean;
}

export function spotAt(land: Ground, x: number, z: number, below?: number): Spot | null {
  const here = land.groundAt(x, z, below);
  if (!here) return null;
  const { y, kind, up, damp, open } = here;
  let [high, low] = [y, y];
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    for (const far of [2, 4]) {
      const next = land.heightAt(x + far * Math.sin(a), z + far * Math.cos(a), below) ?? y;
      high = Math.max(high, next);
      low = Math.min(low, next);
    }
  }
  const level = (dz: number) => land.heightAt(x, z + dz, below) ?? y;
  const tilt = (level(-0.8) - level(0.8)) / 1.6;
  const roof = land.heightAt(x, z) ?? y;
  return {
    x,
    y,
    z,
    kind,
    up,
    damp,
    open,
    wall: high - y,
    drop: y - low,
    sunny: Math.max(-1, Math.min(1, tilt)),
    roofed: roof > y + 1.5,
  };
}

/** The same scatter for the same numbers, from 0 to 1. */
export function roll(...seeds: number[]): number {
  let h = 2166136261;
  for (const seed of seeds) {
    h ^= Math.round(seed * 1000);
    h = Math.imul(h, 16777619);
    h ^= h >>> 13;
  }
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}
