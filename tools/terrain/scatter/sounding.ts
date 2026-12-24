import {
  BRINE,
  chimneys,
  cone,
  lakes,
  levels,
  mouth,
  outlet,
  sandfalls,
  ways,
} from '../../../src/world/sounding/plan';
import type { Rule, Zone } from './materials';
import type { Spot } from './survey';

/**
 * What lies in the rooms under the trench. All of it is placed after everything else, so that
 * nothing nearer has to move for it.
 */
const { hypot, max, min } = Math;
const over = (v: number, from: number, to: number) => max(0, min(1, (v - from) / (to - from)));
const within = (v: number, low: number, high: number, soft: number) =>
  max(0, min(1, min(v - low, high - v) / soft));
const level = ({ up }: Spot, least = 0.94) => over(up, least - 0.04, least + 0.03);

const [fall, wood, kilns, still] = levels;
/** So many in each hall of a room, looked for a little way in from its walls. */
const halls = ({ roof, halls: all }: (typeof levels)[number], ...counts: number[]): Zone[] =>
  all.flatMap(([x, z, r], i) => (counts[i] ? [[x, z, r * 0.88, counts[i], roof - 9] as Zone] : []));

/** Metres to the nearest of these, from its edge. */
const clear = (x: number, z: number, all: readonly (readonly [number, number, number])[]) =>
  min(...all.map(([cx, cz, r]) => hypot(x - cx, z - cz) - r));
const falling = sandfalls.map(({ at, r }) => [at[0], at[2], r] as const);
const feet = chimneys.map(([x, z, r]) => [x, z, r] as const);
/** Sand comes down here, and would bury whatever lay in it. */
const buried = ({ x, z }: Spot) => over(clear(x, z, falling), 1.4, 2.6);
/** Nearer to a chimney than this and nobody could stand there to take it. */
const scalding = ({ x, z }: Spot) => over(clear(x, z, feet), 3, 4.4);

/** Where the floor of one room has given way, what is found under it belongs to another. */
const inside = (s: Spot, room: (typeof levels)[number]) => +(s.y > room.foot);

const start = ways[1]?.[0] ?? [0, 0, 0];
const later = ways[1]?.[1] ?? [0, 0, 0];

// These three are where `../land/sounding.ts` has put them.
/** Plates that have come down out of the first roof. */
const fallen = [
  [164, -574],
  [112, -558],
  [18, -606],
  [116, -428],
  [-10, -552],
] as const;
/** Feet of the trunks in the second room: what lets go of the roof comes down along them. */
const trunks = [
  [-196, -576, 8],
  [-114, -560, 6.5],
  [-206, -628, 7],
  [-268, -566, 6.5],
  [-100, -640, 7],
] as const;
/** And the pillars of the last one. Every drop that ever ran down one of them ended at its foot. */
const pillars = [
  [-196, -524, 11],
  [-62, -540, 9],
  [-40, -612, 12],
  [74, -540, 10],
  [-300, -470, 7],
] as const;

export const soundingMaterials: Readonly<Record<string, Rule>> = {
  // Broken out of the pale beds: round the lip, where the suit that got somebody this far can still
  // take it, and then wherever a plate of the roof has come down.
  dep_leaning_spar: {
    suits: (s) =>
      inside(s, fall) *
      over(s.up, 0.62, 0.8) *
      buried(s) *
      (s.y > -400 ? within(s.y, -329, -316, 1.5) : over(s.wall, 0.7, 2.2)),
    gap: 14,
    bunch: [4, 4.5],
    size: [0.75, 1.5],
    zones: [],
    sounding: [
      [mouth.x, mouth.z, 46, 10],
      [outlet.x, outlet.z, 28, 4],
      ...fallen.map(([x, z], i): Zone => [x, z, 15, i < 3 ? 3 : 2, fall.floor + 34]),
    ],
  },
  // Grows in sand that has only just settled, so on the heap and under each of the falls.
  dep_sand_lace: {
    suits: (s) => within(s.up, 0.74, 0.995, 0.06) * +(s.kind === 'sand') * buried(s),
    gap: 15,
    bunch: [3, 4.5],
    size: [0.8, 1.65],
    zones: [],
    sounding: [
      [cone.x, cone.z, cone.r - 8, 8, fall.roof - 6],
      [2, -566, 14, 3, fall.roof - 16],
      [148, -552, 16, 3, fall.roof - 16],
      [96, -432, 10, 2, fall.roof - 22],
    ],
  },
  // It drops out of the water first, so it lies where the dunes are lowest.
  dep_winnowed_garnet: {
    suits: (s) =>
      inside(s, fall) *
      level(s, 0.95) *
      over(s.wall - s.drop, -0.2, 0.9) *
      +(s.kind === 'sand') *
      buried(s),
    gap: 17,
    bunch: [3, 5],
    zones: [],
    sounding: halls(fall, 7, 4, 4),
  },
  // They come down empty and roll into the creases between the mounds.
  dep_bladder_skin: {
    suits: (s) =>
      level(s, 0.86) * over(s.y, wood.foot + 4, wood.foot + 11) * over(s.wall - s.drop, 0, 1.4),
    gap: 18,
    bunch: [3, 5],
    zones: [],
    sounding: halls(wood, 7, 6, 3, 3),
  },
  dep_hangwood: {
    suits: (s) => over(s.up, 0.8, 0.9) * over(s.y, wood.foot + 4, wood.foot + 11),
    gap: 10,
    room: 2.4,
    bunch: [2, 5],
    size: [0.9, 1.45],
    zones: [],
    sounding: trunks.map(([x, z, r]): Zone => [x, z, r + 12, 3, wood.floor + 18]),
  },
  // As far down the second way as the first of the three new suits is any good.
  dep_kiln_hair: {
    suits: (s) => over(s.up, 0.62, 0.8) * over(s.y, -558.5, -556) * (0.3 + over(s.wall, 0.4, 2)),
    gap: 7,
    bunch: [4, 4],
    size: [0.7, 1.35],
    zones: [],
    sounding: [
      [(start[0] + later[0]) / 2, (start[2] + later[2]) / 2, 15, 7, -539],
      [start[0] + 22, start[2], 15, 4, wood.roof - 30],
    ],
  },
  // What the water leaves as it cools, close round the feet of the chimneys.
  dep_peacock_ore: {
    suits: (s) =>
      over(s.up, 0.68, 0.84) *
      scalding(s) *
      over(9 - clear(s.x, s.z, feet), 0, 4) *
      over(s.y, BRINE + 0.3, BRINE + 1.2),
    gap: 12,
    bunch: [3, 4.5],
    size: [0.75, 1.4],
    zones: [],
    sounding: chimneys
      .filter((_, i) => i % 3 !== 1)
      .map(([x, z, r]): Zone => [x, z, r + 10, r > 5.2 ? 3 : 2, kilns.roof - 30]),
  },
  // Salt, on the rims that salt has built.
  dep_brine_rose: {
    suits: (s) =>
      over(s.up, 0.8, 0.9) *
      scalding(s) *
      within(s.y, BRINE + 0.1, BRINE + 2.4, 0.5) *
      over(5 - Math.abs(clear(s.x, s.z, lakes) - 1.5), 0, 3),
    gap: 12,
    bunch: [4, 4],
    size: [0.7, 1.35],
    zones: [],
    sounding: lakes.map(([x, z, r], i): Zone => [x, z, r + 7, i === 2 ? 5 : 3, kilns.roof - 40]),
  },
  // In bowls in the ooze, close in under the pillars.
  dep_slow_pearl: {
    suits: (s) =>
      over(s.up, 0.8, 0.9) *
      +(s.kind === 'mud') *
      within(clear(s.x, s.z, pillars), 1.5, 9, 2) *
      over(s.wall - s.drop, -3, 1),
    gap: 12,
    room: 2.4,
    bunch: [3, 5],
    size: [0.75, 1.35],
    zones: [],
    sounding: pillars.map(([x, z, r], i): Zone => [x, z, r + 10, i < 2 ? 4 : 3, still.floor + 30]),
  },
};
