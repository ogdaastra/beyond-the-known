import {
  BRINE,
  chimneys,
  cone,
  lakes,
  levels,
  mouth,
  type LevelId,
} from '../../../src/world/sounding/plan';
import type { Kind } from '../../../src/world/terrain/tile-file';
import { clamp, mix, noise, roll, smooth } from '../noise';
import type { Paint } from '../shapes';
import { bedAt, bedding, folds, toCrack, toWell } from './sounding-rock';

/**
 * The colours of the rooms under the trench. Each comes from what made the place: a bed of rock has
 * one colour all the way round its room, stone is stained where heat or salt has been at it, and
 * sand is only sand. All of it changes slowly, because there is not a corner in every metre here.
 */

export type Rgb = readonly [number, number, number];
export const hex = (value: number): Rgb =>
  [16, 8, 0].map((shift) => {
    const s = ((value >> shift) & 255) / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as unknown as Rgb;
export const lerp = (a: Rgb, b: Rgb, t: number): Rgb => [
  mix(a[0], b[0], t),
  mix(a[1], b[1], t),
  mix(a[2], b[2], t),
];

interface Place {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Upward part of the direction that the surface faces. */
  readonly up: number;
  readonly paint: Paint;
  readonly strength: number;
}
interface Look {
  readonly stone: Rgb;
  readonly ground: Rgb;
  readonly kind: Kind;
}
const { hypot, max, min } = Math;

const fall = {
  beds: [hex(0x7e909c), hex(0x5b6f80), hex(0xa3b1b6), hex(0x4c6074), hex(0x8b99a0)],
  hang: hex(0x4a5d70),
  sand: hex(0xd6cba9),
  fresh: hex(0xefe7cd),
};
const wood = {
  face: hex(0x33474c),
  high: hex(0x1f2c3b),
  rib: hex(0x66727f),
  crease: hex(0x4b3a68),
  felt: hex(0x3f7a63),
  hollow: hex(0x234640),
  mound: hex(0x6d9c7c),
};
const kilns = {
  face: hex(0x35312f),
  other: hex(0x4a4442),
  high: hex(0x1e1b1d),
  rust: hex(0x9a4c28),
  ember: hex(0xc06a34),
  sulphur: hex(0xc2a550),
  salt: hex(0xd9cfbd),
  ash: hex(0x463b38),
  drift: hex(0x6e5648),
};
const still = {
  face: hex(0x33353f),
  high: hex(0x20222b),
  rubbed: hex(0x5f626e),
  ooze: hex(0xcfcac0),
  soft: hex(0xe8e4da),
  old: hex(0x9d9a94),
};

/** Metres to the nearest of the chimneys, and to the edge of the nearest lake. */
const toChimney = (x: number, z: number) =>
  min(...chimneys.map(([cx, cz, r]) => hypot(x - cx, z - cz) - r));
const toLake = (x: number, z: number) =>
  min(...lakes.map(([lx, lz, r]) => hypot(x - lx, z - lz) - r));

const looks: Readonly<Record<LevelId, (place: Place) => Look>> = {
  fall({ x, y, z, up }) {
    const { n, thick, part } = bedAt(bedding(x, y, z));
    const own = (bed: number) => fall.beds[((bed % 5) + 5) % 5] ?? fall.hang;
    let stone = lerp(own(n + 1), own(n), smooth(thick - part, 0, 1));
    stone = lerp(stone, own(n + 2), 0.3 * smooth(noise(x / 41, y / 30, z / 41), 0, 0.5));
    // What looks down has never had the light on it, and what looks up holds some sand.
    stone = lerp(stone, fall.hang, 0.6 * smooth(-up, 0.2, 0.8));
    stone = lerp(stone, fall.sand, 0.6 * smooth(up, 0.35, 0.7));
    // It is palest where it has only just come down.
    const near = 1 - smooth(hypot(x - cone.x, z - cone.z), 20, cone.r + 25);
    const ground = lerp(fall.sand, fall.fresh, 0.75 * near + 0.25 * smooth(up, 0.9, 1));
    return { stone, ground, kind: 'sand' };
  },
  wood({ x, y, z, up }) {
    const relief = folds(x, y, z);
    let stone = lerp(wood.face, wood.high, smooth(y, -520, -462));
    stone = lerp(stone, wood.rib, 0.5 * smooth(relief, -0.2, 1));
    stone = lerp(stone, wood.crease, 0.7 * smooth(-relief, 0.35, 1.1));
    stone = lerp(stone, wood.felt, 0.8 * smooth(up, 0.2, 0.65));
    const mound = min(1, 1.9 * Math.abs(noise(x / 19, 225, z / 19))) ** 0.7;
    let ground = lerp(wood.hollow, wood.felt, smooth(mound, 0.15, 0.6));
    ground = lerp(ground, wood.mound, 0.7 * smooth(mound, 0.6, 1) * smooth(up, 0.8, 1));
    return { stone, ground, kind: 'moss' };
  },
  kilns({ x, y, z, up, paint, strength }) {
    const heat = min(toCrack(x, z), 0.8 * max(0, toChimney(x, z)));
    const column = roll(Math.round(x / 4.6), Math.round(z / 4), 12);
    let stone = lerp(kilns.face, kilns.other, column);
    stone = lerp(stone, kilns.high, smooth(y, -630, -585));
    const low = 1 - smooth(y, -652, -622);
    stone = lerp(stone, kilns.rust, 0.7 * low * (1 - smooth(heat, 8, 34)));
    const salt = 1 - smooth(Math.abs(toLake(x, z) - 1), 2, 9);
    stone = lerp(stone, kilns.salt, 0.8 * salt * (1 - smooth(y, BRINE + 1, BRINE + 6)));
    stone = lerp(stone, kilns.drift, 0.5 * smooth(up, 0.4, 0.8) * (1 - salt));
    if (paint === 'ash' && strength > 0) {
      // Minerals: rust at the foot, then yellow, and pale at the lip where it is still growing.
      const [, , , high = 20] =
        chimneys.find(([cx, cz, r]) => hypot(x - cx, z - cz) < 3.2 * r) ?? [];
      const t = clamp((y - levels[2].floor) / high);
      let crust = lerp(kilns.rust, kilns.ember, smooth(t, 0.05, 0.35));
      crust = lerp(crust, kilns.sulphur, smooth(t, 0.35, 0.8));
      crust = lerp(crust, kilns.salt, 0.8 * smooth(t, 0.85, 1));
      stone = lerp(stone, crust, 0.85 * strength);
    }
    let ground = lerp(kilns.ash, kilns.drift, smooth(noise(x / 29, 261, z / 29), -0.3, 0.4));
    ground = lerp(ground, kilns.sulphur, 0.55 * (1 - smooth(toChimney(x, z), 2, 13)));
    ground = lerp(ground, kilns.rust, 0.85 * (1 - smooth(toCrack(x, z), 1.5, 6)));
    ground = lerp(ground, kilns.salt, salt);
    return { stone, ground, kind: salt > 0.5 ? 'salt' : 'ash' };
  },
  still({ x, y, z, up }) {
    let stone = lerp(still.face, still.high, smooth(y, -712, -682));
    // Rubbed pale at the height that something goes past.
    const band = 1 - smooth(Math.abs(y + 714 - 3 * noise(x / 50, 262, z / 50)), 3, 13);
    stone = lerp(stone, still.rubbed, 0.75 * band);
    stone = lerp(stone, still.ooze, 0.8 * smooth(up, 0.35, 0.75));
    let ground = lerp(still.ooze, still.soft, smooth(noise(x / 47, 263, z / 47), -0.3, 0.4));
    ground = lerp(ground, still.old, 0.6 * (1 - smooth(toWell(x, z), 14, 40)));
    return { stone, ground, kind: 'mud' };
  },
};

/** What a place in these rooms is made of, and its colour. */
export function paintOf(place: Place): [Kind, Rgb] {
  const { x, y, z, up } = place;
  // Each room runs into the next in the way between them.
  const n = max(
    0,
    levels.findIndex(({ foot }) => y > foot),
  );
  const [here, next, before] = [levels[n] ?? levels[3], levels[n + 1], levels[n - 1]];
  let { stone, ground, kind } = looks[here.id](place);
  const other = next && y < here.foot + 10 ? next : before && y > before.foot - 10 ? before : null;
  if (other) {
    const edge = other === next ? here.foot : other.foot;
    const t = 0.5 * (1 - smooth(Math.abs(y - edge), 0, 10));
    const its = looks[other.id](place);
    stone = lerp(stone, its.stone, t);
    ground = lerp(ground, its.ground, t);
  }
  // Sand runs into the hole over whatever is there.
  if (hypot(x - mouth.x, z - mouth.z) < mouth.lip + 26 && y > levels[0].roof) kind = 'sand';
  const rock = 1 - smooth(up, 0.6, 0.78);
  return [rock > 0.5 ? 'rock' : kind, lerp(ground, stone, rock)];
}
