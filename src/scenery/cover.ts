import { DataTexture, LinearFilter, RGBAFormat } from 'three';
import { mix, smooth } from './growth';
import { belongs, drift, stray, type Area } from './places';

/** Metres across one point of the map, and the ground that it covers. */
const STEP = 4;
const [WEST, NORTH, WIDE, DEEP] = [-512, -384, 1024, 768] as const;

/** Where the carpets are. The planting and the ground under it both ask here, so they agree. */
export const stands = {
  mane: (broad: number, patch: number) => smooth(broad * 0.55 + patch * 0.45, 0.36, 0.5),
  bloom: (broad: number, patch: number) => smooth(1 - broad * 0.35 - patch * 0.65, 0.5, 0.64),
  sedum: (patch: number, tuft: number) => smooth(patch * 0.55 + tuft * 0.45, 0.5, 0.64),
} as const;
export const grounds = {
  mane: ['landing', 'terrace', 'ridge', 'fins', 'crest'],
  mist: ['hill', 'headland', 'strand', 'tarn', 'karst', 'lee'],
} as const satisfies Readonly<Record<string, readonly Area[]>>;

/** The tone of the bare ground itself: slate at 0, bone at a third, gold at two thirds, rose at 1. */
const tones: readonly (readonly [area: readonly Area[], tone: number])[] = [
  [['landing'], 0.62],
  [['terrace'], 0.94],
  [['strand'], 0.4],
  [['beach'], 0.5],
  [['gorge'], 0.3],
  [['tarn'], 0.5],
  [['karst'], 0.16],
  [['flats'], 0.08],
  [['fins'], 1],
  [['headland'], 0.12],
  [['hill'], 0.72],
  [['ridge'], 0.84],
  [['lee'], 0.42],
  [['crest'], 0.06],
];

/**
 * What covers the ground, for the ground's own colours: warm grass in red, cool grass in green,
 * stonecrop in blue, and the tone of what is bare in alpha. Plants are only drawn near by, and this
 * lets a meadow be seen from the other side of the bay.
 */
export function coverMap(): { readonly texture: DataTexture; readonly frame: readonly number[] } {
  const [across, down] = [WIDE / STEP, DEEP / STEP];
  const data = new Uint8Array(across * down * 4);
  for (let j = 0; j < down; j++)
    for (let i = 0; i < across; i++) {
      const [x, z] = [WEST + (i + 0.5) * STEP, NORTH + (j + 0.5) * STEP];
      const [broad, patch, tuft] = [drift(x, z, 46, 3), drift(x, z, 19, 11), drift(x, z, 7, 29)];
      const wander = stray(x, z);
      // Nothing at the edges, because the last of it is stretched over all that lies outside.
      const inside = smooth(Math.min(i, across - 1 - i, j, down - 1 - j), 0, 5);
      let tone = mix(0.2, 0.75, drift(x, z, 90, 41));
      for (const [area, own] of tones)
        tone = mix(tone, own + 0.3 * (broad - 0.5), 0.8 * belongs(area, x, z, wander));
      data.set(
        [
          inside * belongs(grounds.mane, x, z, wander) * stands.mane(broad, patch),
          inside * belongs(grounds.mist, x, z, wander) * stands.mane(broad, patch),
          inside * stands.sedum(patch, tuft),
          mix(0.34, tone, inside),
        ].map((share) => Math.round(255 * Math.min(1, Math.max(0, share)))),
        (j * across + i) * 4,
      );
    }
  const texture = new DataTexture(data, across, down, RGBAFormat);
  texture.name = 'land-cover';
  texture.minFilter = texture.magFilter = LinearFilter;
  texture.needsUpdate = true;
  return { texture, frame: [WEST, NORTH, 1 / WIDE, 1 / DEEP] };
}
