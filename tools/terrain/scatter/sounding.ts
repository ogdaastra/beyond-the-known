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

export const soundingMaterials: Readonly<Record<string, Rule>> = {
  // Round the lip first, where the suit that got somebody this far can still take it.
  dep_leaning_spar: {
    suits: (s) =>
      inside(s, fall) *
      over(s.up, 0.66, 0.84) *
      buried(s) *
      (s.y > -400 ? within(s.y, -329, -316, 1.5) : 0.4 + 0.4 * over(s.wall, 1, 4)),
    gap: 5,
    size: [0.9, 1.45],
    zones: [],
    sounding: [[mouth.x, mouth.z, 46, 8], [outlet.x, outlet.z, 28, 4], ...halls(fall, 4, 3, 3)],
  },
  dep_sand_lace: {
    suits: (s) => within(s.up, 0.74, 0.995, 0.06) * +(s.kind === 'sand') * buried(s),
    gap: 6,
    size: [0.9, 1.6],
    zones: [],
    sounding: [
      [cone.x, cone.z, cone.r - 8, 7, fall.roof - 6],
      [2, -566, 14, 2, fall.roof - 16],
      [148, -552, 16, 2, fall.roof - 16],
      [96, -432, 10, 1, fall.roof - 22],
    ],
  },
  // It drops first, so it lies lowest.
  dep_winnowed_garnet: {
    suits: (s) =>
      inside(s, fall) * level(s, 0.95) * over(-s.y, 414, 421) * +(s.kind === 'sand') * buried(s),
    gap: 7,
    zones: [],
    sounding: halls(fall, 6, 4, 4),
  },
  dep_bladder_skin: {
    suits: (s) => level(s, 0.9) * over(s.y, wood.foot + 4, wood.foot + 11),
    gap: 9,
    zones: [],
    sounding: halls(wood, 6, 5, 3, 3),
  },
  dep_hangwood: {
    suits: (s) =>
      level(s, 0.95) * over(s.y, wood.foot + 4, wood.foot + 11) * over(2.4 - s.wall, 0, 1),
    gap: 11,
    room: 2.4,
    size: [0.95, 1.4],
    zones: [],
    sounding: halls(wood, 6, 4, 3, 2),
  },
  // As far down the second way as the first of the three new suits is any good.
  dep_kiln_hair: {
    suits: (s) => over(s.up, 0.62, 0.8) * over(s.y, -558.5, -556) * (0.3 + over(s.wall, 0.4, 2)),
    gap: 3.4,
    size: [0.8, 1.3],
    zones: [],
    sounding: [
      [(start[0] + later[0]) / 2, (start[2] + later[2]) / 2, 15, 6, -539],
      [start[0] + 22, start[2], 15, 4, wood.roof - 30],
    ],
  },
  dep_peacock_ore: {
    suits: (s) =>
      over(s.up, 0.7, 0.86) *
      scalding(s) *
      over(12 - clear(s.x, s.z, feet), 0, 5) *
      over(s.y, BRINE + 0.3, BRINE + 1.2),
    gap: 6,
    size: [0.9, 1.35],
    zones: [],
    sounding: halls(kilns, 7, 5, 3),
  },
  dep_brine_rose: {
    suits: (s) =>
      over(s.up, 0.8, 0.9) *
      scalding(s) *
      within(s.y, BRINE - 0.2, BRINE + 1.8, 0.5) *
      over(9 - Math.abs(clear(s.x, s.z, lakes)), 0, 5),
    gap: 5,
    size: [0.85, 1.3],
    zones: [],
    sounding: lakes.map(([x, z, r], i): Zone => [x, z, r + 7, i === 2 ? 4 : 3, kilns.roof - 40]),
  },
  dep_slow_pearl: {
    suits: (s) => level(s, 0.95) * +(s.kind === 'sand') * over(-s.y, 738, 743),
    gap: 16,
    room: 2.6,
    zones: [],
    sounding: halls(still, 4, 5, 5, 3),
  },
};
