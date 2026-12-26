import type { Kind } from '../../../src/world/terrain/tile-file';
import { clamp, mix, noise, smooth } from '../noise';
import { outline } from '../shapes';
import { walls } from './basin';
import { hex, lerp, type Rgb } from './sounding-paint';

/**
 * The colours of the first land. Each follows from where a place lies: bare rock along the rims, what
 * came off the walls at the foot of them, soil where nothing carries it away, and pale dust in the lee.
 * Corners of the land are metres apart, so nothing here changes faster than that.
 */
const tones = {
  rock: hex(0x8a7166),
  cold: hex(0x6c6869),
  crust: hex(0xc4ab8c),
  scree: hex(0xa48a74),
  soil: hex(0x93764f),
  dust: hex(0xd0b88c),
  iron: hex(0xa8745a),
};

export interface Lie {
  readonly share: number;
  readonly stone: Rgb;
  readonly ground: Rgb;
  readonly kind: Kind;
}

/** How much of this is the dry land of the first region. */
const shareOf = (x: number, y: number, z: number) =>
  smooth(y, 0.6, 3) *
  (1 - smooth(x, 138, 152)) *
  smooth(x, -420, -400) *
  (1 - smooth(z + 8 * noise(x / 23, 3, z / 23), 404, 426)) *
  smooth(z, -130, -110);

/** Metres to the nearest edge of high ground: below zero on top of it. */
function rim(x: number, z: number): number {
  let least = Infinity;
  for (const edge of walls) {
    const off = outline(edge, x, z);
    if (Math.abs(off) < Math.abs(least)) least = off;
  }
  return least;
}

export function lieOfBasin(x: number, y: number, z: number, up: number): Lie | null {
  const share = shareOf(x, y, z);
  if (share <= 0) return null;
  const off = rim(x, z) + 2.5 * noise(x / 14, 61, z / 14);
  const wide = noise(x / 71, 62, z / 71),
    slow = noise(x / 33, 63, z / 33);
  // Rock takes most of its look from its beds, which are drawn on it. This is only what they lie in.
  let stone = lerp(tones.rock, tones.cold, smooth(wide + 0.4 * slow, -0.1, 0.55));
  stone = lerp(stone, tones.iron, 0.4 * smooth(slow - 0.5 * wide, 0.1, 0.6));
  stone = lerp(stone, tones.crust, 0.55 * smooth(up, 0.4, 0.85));

  // Wind takes the dust off whatever is high and open, and leaves it where the ground is low.
  let ground = lerp(tones.soil, tones.dust, smooth(slow + 0.5 * wide, -0.35, 0.6));
  ground = lerp(ground, tones.iron, 0.4 * smooth(-wide + 0.3 * slow, 0.2, 0.7));
  const under = off > 0 ? 1 - smooth(off, 3, 17) : 0;
  const bare = off <= 0 ? smooth(off, -13, -3) : 0;
  const slope = 1 - smooth(up, 0.8, 0.95);
  const fallen = clamp(0.85 * under + 0.6 * slope * (1 - bare));
  ground = lerp(ground, lerp(tones.scree, stone, 0.35), fallen);
  ground = lerp(ground, lerp(stone, tones.crust, 0.35), 0.85 * bare);
  const kind: Kind = bare > 0.55 ? 'rock' : fallen > 0.5 ? 'gravel' : 'soil';
  return { share: mix(0, 1, share), stone, ground, kind };
}
