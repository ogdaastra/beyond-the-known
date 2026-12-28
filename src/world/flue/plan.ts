import type { Vec3 } from '../../contracts';

/**
 * A crack in the bed of the western deep, 900 m from its lips to its floor and nowhere wide. The tool
 * that bakes the land cuts it from these numbers, and the game hangs the bell in it, lights it and
 * puts whatever lives in it on its walls by the same ones. Water rises through all of it.
 */

const { abs, atan2, cos, hypot, max, min, sin } = Math;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (x: number, from: number, to: number) => {
  const t = max(0, min(1, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** Where the bell goes down, from the middle of the station straight to the floor. */
export const PLUMB = { x: -576, z: 192 } as const;
/** The bed round it, more or less. */
export const LIPS = -84;
/** The least that there is to see from the bed. Under this it is dark, whatever the hour. */
export const NIGHT = -150;
/** As much cable as there is on the drum, and the level of the last floor. */
export const CABLE = 880;
export const FLOOR = -990;

/** How wide it is at a level: half its length, and half its breadth. */
interface Waist {
  readonly y: number;
  readonly long: number;
  readonly broad: number;
}
const waists: readonly Waist[] = [
  { y: -20, long: 45, broad: 25 },
  { y: -70, long: 41, broad: 17 },
  { y: -98, long: 36, broad: 13 },
  { y: -150, long: 33, broad: 11.5 },
  { y: -210, long: 32, broad: 12 },
  { y: -285, long: 38, broad: 19 },
  { y: -350, long: 30, broad: 11 },
  { y: -410, long: 23, broad: 9 },
  { y: -470, long: 28, broad: 12 },
  { y: -545, long: 42, broad: 23 },
  { y: -620, long: 31, broad: 11.5 },
  { y: -675, long: 25, broad: 9.5 },
  { y: -740, long: 33, broad: 14 },
  { y: -815, long: 43, broad: 24 },
  { y: -880, long: 42, broad: 24 },
  { y: -940, long: 46, broad: 40 },
  { y: -1000, long: 47, broad: 42 },
];

/** The middle of it at a level, which way it runs there, and how wide it is. */
export function across(y: number): {
  readonly x: number;
  readonly z: number;
  readonly turn: number;
  readonly long: number;
  readonly broad: number;
} {
  let i = 1;
  while (i < waists.length - 1 && y < (waists[i]?.y ?? 0)) i++;
  const [a, b] = [waists[i - 1], waists[i]];
  if (!a || !b) return { ...PLUMB, turn: 0, long: 1, broad: 1 };
  const t = smooth(-y, -a.y, -b.y);
  const [long, broad] = [mix(a.long, b.long, t), mix(a.broad, b.broad, t)];
  // It leans about, and never so far that a line from the top would touch it.
  const slack = min(5, broad - 6.6);
  return {
    x: PLUMB.x + slack * 0.75 * sin(-y / 88 + 0.4),
    z: PLUMB.z + slack * 0.75 * cos(-y / 121),
    turn: 0.5 + 0.34 * sin(-y / 205),
    long,
    broad,
  };
}

/** Metres to its walls before they are broken up, below zero inside. */
export function wall(x: number, y: number, z: number): number {
  const { x: mx, z: mz, turn, long, broad } = across(y);
  const [c, s] = [cos(turn), sin(turn)];
  const [u, v] = [
    abs((x - mx) * c + (z - mz) * s) / long,
    abs((z - mz) * c - (x - mx) * s) / broad,
  ];
  const p = 2.8;
  const n = (u ** p + v ** p) ** (1 / p);
  if (n < 1e-3) return -broad;
  const steep = hypot((u / n) ** (p - 1) / long, (v / n) ** (p - 1) / broad);
  return max((n - 1) / steep, -broad);
}

/** The square that holds all of it. Its rock ends a good way inside. */
export const field = { minX: -640, maxX: -512, minZ: 128, maxZ: 256 } as const;
const over = (x: number, z: number) =>
  x > field.minX && x < field.maxX && z > field.minZ && z < field.maxZ;
/** Whether this is between its walls, and not in the open sea. */
export const within = ([x, y, z]: Vec3): boolean => y < LIPS - 14 && over(x, z);
/** What is worth drawing from here: the bed of the sea over it, and the trench itself. */
export function drawn([x, y, z]: Vec3): { readonly over: boolean; readonly under: boolean } {
  const inside = over(x, z);
  return {
    // It is two pieces of land, cut where it is wide. Nobody sees one from beyond the next narrows.
    over: !(inside && y < -640),
    under: inside && y < -340,
  };
}

/** From 0 in the open sea to 1 where no light of the day has ever been. */
export const dark = ([x, y, z]: Vec3): number =>
  over(x, z) ? smooth(-y, -LIPS - 4, -NIGHT) * smooth(-wall(x, y, z), -26, -6) : 0;

/** Metres a second at which water comes up through it, when it does. No swimmer beats the narrows. */
export function rises([x, y, z]: Vec3): number {
  if (!over(x, z) || y > -40) return 0;
  const inside = smooth(-wall(x, y, z), -3, 1.5);
  if (y > LIPS) return 3.4 * smooth(-y, 40, -LIPS) * inside;
  return min(4.6, 3.4 * (14 / across(y).broad) ** 0.6) * inside;
}

/** A hollow in one of the walls: which side, how high its floor is, how wide, high and deep it goes. */
export interface Cleft {
  readonly id: string;
  /** Metres along the trench from the middle, and which of its two long walls. */
  readonly along: number;
  readonly side: 1 | -1;
  readonly y: number;
  readonly half: number;
  readonly high: number;
  readonly deep: number;
}
export const clefts: readonly Cleft[] = [
  { id: 'first', along: 6, side: 1, y: -262, half: 5, high: 7, deep: 9 },
  { id: 'lamps', along: -7, side: -1, y: -506, half: 6, high: 7, deep: 10 },
  { id: 'ripe', along: 5, side: 1, y: -772, half: 6, high: 8, deep: 10 },
];
/** A point in front of a cleft (`into` below 0), at its mouth (0) or so many metres inside it. */
export function inCleft({ along, side, y }: Cleft, into: number, up = 0, aside = 0): Vec3 {
  const { x, z, turn, long, broad } = across(y);
  const [c, s] = [cos(turn), sin(turn)];
  const u = along + aside;
  const v = side * (broad * (1 - (abs(u) / long) ** 2.8) ** (1 / 2.8) + into);
  return [x + u * c - v * s, y + up, z + u * s + v * c];
}
/** Which way somebody looks who looks out of a cleft, as a heading. */
export function outOf({ side, y }: Cleft): number {
  const { turn } = across(y);
  return atan2(-side * sin(turn), side * cos(turn));
}

/** Where the walls have been rubbed until they shine, which is as wide as whatever did it. */
export const polished = (y: number): number => smooth(-y, 560, 660);
/** The mark on the wall that goes furthest up, and the wall that it is on. */
export const scars = { along: -4, side: 1, y: -388 } as const;

/**
 * A limb of rock over the last floor, from wall to wall and close beside the line that the bell hangs
 * on: x, y, z and how thick it is. What she looks after hangs from it in a row, with one gap.
 */
export const limb: readonly (readonly [x: number, y: number, z: number, r: number])[] = [
  [-620, -951, 164, 5],
  [-598, -946.5, 175, 3],
  [-576.4, -945.5, 184.3, 2.3],
  [-558, -947, 199, 2.7],
  [-538, -952, 217, 5],
];
/** The gap in the row, where she wants it filled. */
export const gap: Vec3 = [-572.8, -952.6, 188];
