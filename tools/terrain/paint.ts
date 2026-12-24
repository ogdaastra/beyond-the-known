import type { Kind } from '../../src/world/terrain/tile-file';
import { clamp, mix, noise, rough, smooth } from './noise';
import { beyond, coast, near } from './land/far';
import { share } from './land/hollow';
import { share as shareOfSounding } from './land/sounding';
import { SEA } from '../../src/world/hollow/plan';
import { levels, type LevelId } from '../../src/world/sounding/plan';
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

/** Iron in the sheets of the south, bruised where they slid over each other. */
const red = {
  dust: hex(0xb27a60),
  pale: hex(0xd3a07c),
  face: hex(0x95594c),
  bruise: hex(0x432f37),
  vein: hex(0xc9805c),
  growth: hex(0xc49763),
  sand: hex(0xc79c7c),
  bed: hex(0x7b5a58),
  silt: hex(0xb08a78),
};
const abyss = {
  ground: hex(0x48767e),
  silt: hex(0x9fb795),
  face: hex(0x35505c),
  vein: hex(0x6c8f8e),
  deep: hex(0x2d4354),
};
/** Inside, where nothing has ever weathered. */
const inner = {
  face: hex(0x4c4944),
  mass: hex(0x2c2e36),
  vein: hex(0x8b7f62),
  ground: hex(0x5f5a4d),
  growth: hex(0x899c68),
  sand: hex(0xa39b7e),
  bed: hex(0x4f5f56),
  silt: hex(0x9aa67c),
};

/** The rooms under the trench, each with rock and ground of its own. */
interface Room {
  readonly face: Rgb;
  readonly mass: Rgb;
  readonly vein: Rgb;
  /** What lies on the open tops, and how much of them it covers. */
  readonly crust: Rgb;
  readonly much: number;
  readonly bed: Rgb;
  readonly silt: Rgb;
}
const rooms: Readonly<Record<LevelId, Room>> = {
  // Pale broken slabs, and sand that has only just come down.
  fall: {
    face: hex(0x6f8291),
    mass: hex(0x43566a),
    vein: hex(0xd3dfe2),
    crust: hex(0xe4dcc4),
    much: 0.75,
    bed: hex(0xb9ae94),
    silt: hex(0xefe6cc),
  },
  // Soft dark rock under a felt of living things.
  wood: {
    face: hex(0x2c4247),
    mass: hex(0x1d2a3a),
    vein: hex(0x5b4a78),
    crust: hex(0x3f7a63),
    much: 0.7,
    bed: hex(0x274a45),
    silt: hex(0x5d8f74),
  },
  // Burnt black, with rust and sulphur where the heat comes through.
  kilns: {
    face: hex(0x35302f),
    mass: hex(0x1f1b1e),
    vein: hex(0xa8552b),
    crust: hex(0xb59a4a),
    much: 0.35,
    bed: hex(0x3a2f2c),
    silt: hex(0x7d5a43),
  },
  // Ooze that has never been moved.
  still: {
    face: hex(0x3b3d47),
    mass: hex(0x22242d),
    vein: hex(0x6a6c78),
    crust: hex(0xd9d5cb),
    much: 0.85,
    bed: hex(0xb4b0a8),
    silt: hex(0xe6e2d8),
  },
};
/** What the two rooms nearest to this level come to between them. */
function roomAt(y: number): Room {
  const n = Math.max(
    0,
    levels.findIndex(({ foot }) => y > foot),
  );
  const [here, next, before] = [levels[n], levels[n + 1], levels[n - 1]].map(
    (level) => level && rooms[level.id],
  );
  const own = here ?? rooms.still;
  const foot = levels[n]?.foot ?? -Infinity,
    top = levels[n - 1]?.foot ?? Infinity;
  const down = next ? 0.5 * (1 - smooth(y, foot, foot + 9)) : 0,
    up = before ? 0.5 * smooth(y, top - 9, top) : 0;
  if (!down && !up) return own;
  const [other, t] = down ? [next ?? own, down] : [before ?? own, up];
  return {
    face: lerp(own.face, other.face, t),
    mass: lerp(own.mass, other.mass, t),
    vein: lerp(own.vein, other.vein, t),
    crust: lerp(own.crust, other.crust, t),
    much: mix(own.much, other.much, t),
    bed: lerp(own.bed, other.bed, t),
    silt: lerp(own.silt, other.silt, t),
  };
}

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
  // The later regions, each with rock of its own.
  const rust = (1 - near(x, z)) * (1 - smooth(coast(x, z) + 7 * patch, 6, 34));
  const under = share(x, y, z);
  const sounding = shareOfSounding(x, y, z);
  const room = sounding > 0 ? roomAt(y + 3 * patch) : null;
  const deep =
    (1 - under) * (1 - sounding) * smooth(-y + 5 * patch, 30, 62) * smooth(beyond(x, z), -44, -10);
  if (rust > 0) {
    let iron = lerp(red.face, red.bruise, smooth(series, 0.42, 0.78));
    iron = lerp(iron, red.vein, soft * 0.6 * smooth(series, 0.2, 0.6));
    iron = lerp(iron, red.growth, 0.3 * smooth(patch + 0.5 * fleck, 0.25, 0.9) * open);
    iron = lerp(iron, red.pale, 0.42 * smooth(up, 0.35, 0.8) * open);
    stone = lerp(stone, iron, rust);
  }
  if (deep > 0) {
    let cold = lerp(abyss.face, abyss.deep, smooth(series, 0.35, 0.7));
    cold = lerp(cold, abyss.vein, soft * 0.5);
    stone = lerp(stone, cold, deep);
  }
  if (under > 0) {
    let old = lerp(inner.face, inner.mass, smooth(series, 0.3, 0.7));
    // Bright threads run through it, like the ones that hold up what hangs in the middle.
    const thread = 1 - smooth(Math.abs(noise(x / 13, y / 17, z / 13)), 0.02, 0.075);
    old = lerp(old, inner.vein, 0.75 * thread + 0.25 * soft);
    old = lerp(old, inner.growth, 0.4 * smooth(patch + 0.4 * fleck, 0.1, 0.8) * smooth(up, 0, 0.6));
    stone = lerp(stone, old, under);
  }
  if (room) {
    let own = lerp(room.face, room.mass, smooth(series, 0.3, 0.72));
    const thread = 1 - smooth(Math.abs(noise(x / 11, y / 14, z / 11)), 0.015, 0.07);
    own = lerp(own, room.vein, 0.7 * thread + 0.4 * soft * smooth(series, 0.2, 0.6));
    own = lerp(own, room.crust, room.much * smooth(up + 0.15 * fleck, 0.25, 0.75));
    stone = lerp(stone, own, sounding);
  }
  const drip = (1 - 0.8 * sounding) * smooth(noise(x / 2.1, y / 17, z / 2.1), 0.15, 0.55);
  stone = lerp(stone, colours.damp, 0.5 * drip * (1 - up) * mix(0.35, 1, damp));
  stone = lerp(
    stone,
    colours.cave,
    0.45 * inside * (1 - 0.8 * Math.max(under, deep, rust, sounding)),
  );

  let kind: Kind = 'soil';
  let ground: Rgb = lerp(colours.soil, colours.sand, smooth(patch, -0.5, 0.7));
  ground = lerp(ground, colours.iron, 0.35 * smooth(-patch + 0.4 * fleck, 0.15, 0.9));
  if (far > 0) {
    let dust = lerp(east.dust, east.crust, 0.7 * smooth(patch, -0.3, 0.7));
    dust = lerp(dust, east.growth, 0.55 * smooth(-patch + 0.4 * fleck, -0.2, 0.7) * open);
    ground = lerp(ground, dust, far);
  }
  if (rust > 0) {
    let grit = lerp(red.dust, red.pale, 0.7 * smooth(patch, -0.4, 0.7));
    grit = lerp(grit, red.growth, 0.75 * smooth(-patch + 0.4 * fleck, -0.1, 0.7) * open);
    ground = lerp(ground, grit, rust);
  }
  if (under > 0) {
    const turf = lerp(inner.ground, inner.growth, 0.9 * smooth(patch + 0.4 * fleck, -0.45, 0.5));
    ground = lerp(ground, turf, under);
  }
  if (damp > 0.35 && under < 0.5) {
    ground = lerp(
      ground,
      rust > 0.5 ? red.growth : colours.moss,
      0.85 * smooth(damp + 0.2 * fleck, 0.3, 0.75) * open,
    );
    if (damp > 0.5) kind = 'moss';
  }
  /** Metres above the sea that this place has. */
  const over = under > 0.5 ? y - SEA : y;
  const beach = (1 - smooth(over + 0.8 * fleck, 2.2, 4.4)) * (1 - inside);
  if (beach > 0) {
    const sand = lerp(colours.sand, colours.pale, smooth(patch, -0.2, 0.8));
    const own = lerp(lerp(sand, east.crust, 0.6 * far), red.sand, 0.8 * rust);
    ground = lerp(ground, lerp(own, inner.sand, under), beach);
    if (beach > 0.5) kind = 'sand';
  }
  if (inside > 0.45) {
    const grit = lerp(colours.cave, colours.gravel, smooth(patch, -0.4, 0.5));
    const own = lerp(grit, inner.ground, under);
    ground = lerp(ground, lerp(lerp(own, red.bruise, 0.5 * rust), abyss.ground, deep), inside);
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
  if (over < 0.9) {
    // The edge of the sea, and everything under it.
    const wet = 1 - smooth(over + 0.25 * fleck, 0.05, 0.9);
    ground = lerp(ground, colours.wetSand, 0.75 * wet);
    stone = lerp(stone, colours.damp, 0.6 * wet);
  }
  if (over < 0) {
    const sunk = smooth(-over, 0.2, 6);
    const ripple = Math.sin(0.64 * z - 0.31 * x + 2 * patch + y * 0.47);
    const mine = (bed: Rgb, silt: Rgb) => lerp(bed, silt, smooth(ripple, -0.35, 0.97));
    let floor = mine(colours.bed, colours.silt);
    floor = lerp(floor, mine(east.bed, east.silt), 0.75 * far);
    floor = lerp(floor, mine(red.bed, red.silt), 0.8 * rust);
    floor = lerp(floor, colours.deep, 0.6 * smooth(-y, 24, 60));
    floor = lerp(
      floor,
      lerp(mine(abyss.ground, abyss.silt), abyss.deep, smooth(-y, 90, 300) * 0.6),
      deep,
    );
    floor = lerp(floor, mine(inner.bed, inner.silt), under);
    if (room) {
      const own = lerp(mine(room.bed, room.silt), room.crust, 0.3 * smooth(patch, -0.2, 0.7));
      floor = lerp(floor, own, sounding);
    }
    ground = lerp(ground, floor, sunk * 0.88);
    const weed = lerp(colours.basalt, colours.weed, smooth(patch, -0.1, 0.8));
    stone = lerp(stone, weed, sunk * 0.7 * (1 - Math.max(deep, under, sounding, 0.7 * rust)));
    stone = lerp(stone, east.bed, 0.5 * sunk * far * (1 - deep));
    if (kind === 'soil' || kind === 'moss') kind = 'sand';
  }
  if (rock > 0.5) kind = inside > 0.45 ? 'cave' : 'rock';
  const shade = 1 + 0.09 * fleck;
  const [r, g, b] = lerp(ground, stone, rock);
  return [kind, [clamp(r * shade), clamp(g * shade), clamp(b * shade)]];
}
