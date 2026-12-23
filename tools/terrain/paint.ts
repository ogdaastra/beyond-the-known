import type { Kind } from '../../src/world/terrain/tile-file';
import { clamp, mix, noise, rough, smooth } from './noise';
import type { Paint } from './shapes';

type Rgb = readonly [number, number, number];
const hex = (value: number): Rgb =>
  [16, 8, 0].map((shift) => {
    const s = ((value >> shift) & 255) / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as unknown as Rgb;
const lerp = (a: Rgb, b: Rgb, t: number): Rgb => [
  mix(a[0], b[0], t),
  mix(a[1], b[1], t),
  mix(a[2], b[2], t),
];

const colours = {
  sand: hex(0xd8c39c),
  wetSand: hex(0x8d7a66),
  pale: hex(0xeadcbd),
  soil: hex(0x9c8260),
  iron: hex(0xa9694f),
  moss: hex(0x6f7d4c),
  mud: hex(0x6a5648),
  gravel: hex(0x9a8c80),
  ash: hex(0x6d6a70),
  salt: hex(0xf0e8d6),
  shale: hex(0x4f6071),
  dark: hex(0x5b5054),
  tuff: hex(0xc9a37c),
  chalk: hex(0xe6cda2),
  basalt: hex(0x2c3a4c),
  weed: hex(0x4c5f45),
  bed: hex(0x5d7f7d),
  silt: hex(0xa9c09a),
  deep: hex(0x2f4a58),
  cave: hex(0x7d6a5c),
  damp: hex(0x4b4240),
};
/** The high ground in the east is another rock: violet dust over dark basalt with pale veins. */
const east = {
  dust: hex(0xa79aa6),
  crust: hex(0xc9bcc8),
  face: hex(0x4d465f),
  vein: hex(0x9a8f9c),
  rust: hex(0x8d6a5c),
  growth: hex(0xb69981),
  bed: hex(0x3e4a63),
  silt: hex(0x8f8fb0),
};

export interface Spot {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Upward part of the direction that the surface faces. */
  readonly up: number;
  readonly damp: number;
  readonly open: number;
  readonly paint: Paint;
  readonly strength: number;
}

/** What a place is made of, and its colour in linear light. */
export function paintAt({ x, y, z, up, damp, open, paint, strength }: Spot): [Kind, Rgb] {
  const patch = rough(x / 23, 11, z / 23);
  const fleck = rough(x / 5.5, y / 5.5, z / 5.5);
  const rock = 1 - smooth(up + 0.07 * fleck, 0.6, 0.78);
  const inside = 1 - smooth(open, 0.12, 0.42);

  // Rock: the same beds that the faces are cut in, from pale and soft to dark and hard.
  const level = y + 0.05 * x - 0.07 * z + 1.3 * noise(x / 37, 5, z / 37);
  const bed = level / 3.4;
  const part = bed - Math.floor(bed);
  const soft = 1 - smooth(part, 0.02, 0.12) * (1 - smooth(part, 0.6, 0.72));
  const series = 0.5 + 0.5 * noise(Math.floor(bed) * 0.37 + 0.5, 3.3, 0.7);
  let stone = lerp(colours.shale, colours.dark, smooth(series, 0.3, 0.7));
  stone = lerp(stone, lerp(colours.tuff, colours.chalk, smooth(series, 0.35, 0.75)), soft * 0.8);
  stone = lerp(stone, colours.iron, 0.42 * smooth(patch + 0.5 * fleck, 0.1, 0.9));
  // Weather leaves a pale crust on the open tops, and drip lines down the damp faces.
  stone = lerp(stone, colours.pale, 0.34 * smooth(up, 0.35, 0.8) * open);
  const far = smooth(x + 9 * patch + 0.06 * Math.min(0, z + 40), 147, 163);
  if (far > 0) {
    let violet = lerp(east.face, east.vein, soft * smooth(series, 0.25, 0.7) * 0.75);
    violet = lerp(violet, east.rust, 0.34 * smooth(patch + 0.6 * fleck, 0.25, 1));
    violet = lerp(violet, east.crust, 0.4 * smooth(up, 0.35, 0.8) * open);
    stone = lerp(stone, violet, far);
  }
  const drip = smooth(noise(x / 2.1, y / 17, z / 2.1), 0.15, 0.55);
  stone = lerp(stone, colours.damp, 0.5 * drip * (1 - up) * mix(0.35, 1, damp));
  stone = lerp(stone, colours.cave, 0.45 * inside);

  let kind: Kind = 'soil';
  let ground: Rgb = lerp(colours.soil, colours.sand, smooth(patch, -0.5, 0.7));
  ground = lerp(ground, colours.iron, 0.35 * smooth(-patch + 0.4 * fleck, 0.15, 0.9));
  if (far > 0) {
    let dust = lerp(east.dust, east.crust, 0.7 * smooth(patch, -0.3, 0.7));
    dust = lerp(dust, east.growth, 0.55 * smooth(-patch + 0.4 * fleck, -0.2, 0.7) * open);
    ground = lerp(ground, dust, far);
  }
  if (damp > 0.35) {
    ground = lerp(ground, colours.moss, 0.85 * smooth(damp + 0.2 * fleck, 0.3, 0.75) * open);
    if (damp > 0.5) kind = 'moss';
  }
  const beach = (1 - smooth(y + 0.8 * fleck, 2.2, 4.4)) * (1 - inside);
  if (beach > 0) {
    const sand = lerp(colours.sand, colours.pale, smooth(patch, -0.2, 0.8));
    ground = lerp(ground, lerp(sand, east.crust, 0.6 * far), beach);
    if (beach > 0.5) kind = 'sand';
  }
  if (inside > 0.45) {
    ground = lerp(ground, lerp(colours.cave, colours.gravel, smooth(patch, -0.4, 0.5)), inside);
    kind = 'cave';
  }
  if (paint !== 'none' && strength > 0) {
    const to: Record<Exclude<Paint, 'none'>, [Kind, Rgb]> = {
      sand: ['sand', lerp(colours.sand, colours.pale, smooth(patch, -0.3, 0.8))],
      gravel: ['gravel', lerp(colours.gravel, colours.tuff, 0.3 + 0.3 * fleck)],
      soil: ['soil', colours.soil],
      rock: ['rock', stone],
      moss: ['moss', lerp(colours.moss, colours.soil, 0.25 + 0.25 * fleck)],
      salt: ['salt', colours.salt],
      ash: ['ash', lerp(colours.ash, colours.dark, 0.3 + 0.3 * fleck)],
      mud: ['mud', lerp(colours.pale, colours.mud, 0.3 + 0.2 * fleck)],
    };
    const [name, tone] = to[paint];
    ground = lerp(ground, tone, strength);
    if (strength > 0.5) kind = name;
  }
  if (y < 0.9) {
    // The edge of the sea, and everything under it.
    const wet = 1 - smooth(y + 0.25 * fleck, 0.05, 0.9);
    ground = lerp(ground, colours.wetSand, 0.75 * wet);
    stone = lerp(stone, colours.damp, 0.6 * wet);
  }
  if (y < 0) {
    const under = smooth(-y, 0.2, 6);
    const ripple = Math.sin(0.64 * z - 0.31 * x + 2 * patch + y * 0.47);
    ground = lerp(
      ground,
      lerp(colours.bed, colours.silt, smooth(ripple, -0.35, 0.97)),
      under * 0.85,
    );
    stone = lerp(stone, lerp(colours.basalt, colours.weed, smooth(patch, -0.1, 0.8)), under * 0.7);
    ground = lerp(ground, lerp(east.bed, east.silt, smooth(ripple, -0.3, 1)), 0.7 * under * far);
    stone = lerp(stone, east.bed, 0.5 * under * far);
    ground = lerp(ground, colours.deep, 0.6 * smooth(-y, 24, 60));
    if (kind === 'soil' || kind === 'moss') kind = 'sand';
  }
  if (rock > 0.5) kind = inside > 0.45 ? 'cave' : 'rock';
  const shade = 1 + 0.09 * fleck;
  const [r, g, b] = lerp(ground, stone, rock);
  return [kind, [clamp(r * shade), clamp(g * shade), clamp(b * shade)]];
}
