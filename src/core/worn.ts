import { DataTexture, type Texture } from 'three';

/** Metres that the map of worn ground covers. Past its edge it begins again from the other side. */
export const WORN_SPAN = 256;
/** Metres from the eye at which wear begins to be left out, and at which the map is no longer true. */
export const WORN_SEEN = [86, 108] as const;

const blank = new DataTexture(new Uint8Array(4), 1, 1);
blank.name = 'unworn';
blank.needsUpdate = true;

/**
 * How worn the ground round the eye is, for whatever lies or grows on it. All of them share this one
 * uniform, and whoever keeps the map puts it here.
 */
export const wornMap: { value: Texture } = { value: blank };

/** How worn the ground is at `at`, a vec2 of the world, seen from `far` metres away. 0 to 1. */
export const wornAt = (at: string, far: string): string =>
  `(texture2D(wornMap, ${at} * ${(1 / WORN_SPAN).toFixed(8)}).r * (1.0 - smoothstep(${WORN_SEEN.map((m) => m.toFixed(1)).join(', ')}, ${far})))`;
