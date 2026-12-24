import type { Vec3 } from './contracts';
import type { Hollow } from './scenery';
import { gasIn, halls, type Halls } from './world/deep/halls';
import { LIP, round } from './world/sounding';

const { floor, hypot, max, min } = Math;

/** What every one of them is called by whatever grows in it. */
export const DEEP_HALLS = 'deep_halls';
/** Metres that the noise in a wall can move it by, and half of one square of growth. */
const RAGGED = 14;
/** How far over its roof a hall begins, where the rock over it is open. */
const OVER = 5;

/** The way of the great one, where it comes up through the floor of the largest, every few metres. */
const great = round.flatMap(([x, y, z], i) => {
  const [bx, by, bz] = round[i + 1] ?? [x, y, z];
  return min(y, by) < LIP - 45
    ? []
    : [0, 0.2, 0.4, 0.6, 0.8].map(
        (t) => [x + (bx - x) * t, y + (by - y) * t, z + (bz - z) * t, 9] as const,
      );
});

function hollow(each: Halls, eye: () => Vec3, free: Hollow['free'] = []): Hollow {
  const { rooms, heart } = each;
  const top = max(...rooms.map(([, , , , roof]) => roof)) + OVER;
  const foot = min(...rooms.map(([, , , low]) => low)) - 14;
  const near = (x: number, z: number, more: number) =>
    rooms.some(([hx, hz, r]) => hypot(x - hx, z - hz) < r + more);
  const edge = (side: 0 | 1, way: -1 | 1) => {
    const most = max(...rooms.map((room) => way * room[side] + room[2] + RAGGED));
    return 16 * floor((way * most) / 16) + (way > 0 ? 16 : 0);
  };
  const within = ([x, y, z]: Vec3) => y < top && y > foot && near(x, z, RAGGED);
  return {
    id: DEEP_HALLS,
    field: { minX: edge(0, -1), maxX: edge(0, 1), minZ: edge(1, -1), maxZ: edge(1, 1) },
    covers: (x, z) => near(x, z, RAGGED),
    sea: 0,
    top,
    foot,
    heart,
    // No sun ever gets here, and hardly any swell.
    sun: 0.1,
    swing: 0.4,
    free: [...free, ...gasIn(each).map(({ at: [x, y, z], r }) => [x, y, z, r + 1] as const)],
    doors: [heart],
    within,
    inside: () => within(eye()),
  };
}

/** The halls under the slopes, for whatever grows in them. `eye` is where the player looks from. */
export const deepGrowth = (eye: () => Vec3): Hollow[] =>
  halls.map((each) => hollow(each, eye, each.id === 'rift' ? great : []));
