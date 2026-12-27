import type { Neighbour, Vec2, Vec3 } from '../contracts';

const { acos, atan2, cos, floor, hypot, max, min, PI, sin, sqrt } = Math;

/** Half of the sun as it is painted, in radians. */
const SUN = 0.02;
/**
 * The next world in towards the sun. It is how far out it goes, with ours at 1, how far its path leans
 * from the sun's own, and half of what it covers as it passes between, in radians. It covers a little
 * more than the sun does, so that every time it passes there is a minute of dark in the day.
 */
const ORBIT = 0.5;
const LEAN = -0.1;
const PASSING = 0.0275;
/** It draws near faster than it would in truth, or it would stand in the evening like a moon. */
const NEARS = 2.5;

/** Seconds of sky at which it first passes, and from each time to the next: half an hour under sixteen days. */
export const FIRST = 20893;
export const EVERY = 16 * 28 * 60 - 35;
/** Seconds from the first bite out of the sun to the middle of it. */
export const HALF = ((SUN + PASSING) * EVERY * (1 - ORBIT)) / (ORBIT * 2 * PI);

/** The middle of the passage that is the nearest to this second, before it or after it. */
export function passageAt(seconds: number): number {
  return FIRST + max(0, floor((seconds - FIRST) / EVERY + 0.5)) * EVERY;
}

/** How much of the sun can be seen past a disc of this half width, this far from the middle of it. */
export function uncovered(size: number, apart: number): number {
  if (apart >= SUN + size) return 1;
  if (apart <= size - SUN) return 0;
  if (apart <= SUN - size) return 1 - (size / SUN) ** 2;
  const a = (apart ** 2 + SUN ** 2 - size ** 2) / (2 * apart);
  const b = apart - a;
  const cap = (r: number, d: number) =>
    r * r * acos(max(-1, min(1, d / r))) - d * sqrt(max(0, r * r - d * d));
  return max(0, 1 - (cap(SUN, a) + cap(size, b)) / (PI * SUN * SUN));
}

/** Where on its way round it is, with half a turn right between us and the sun. */
function onItsWay(seconds: number): { readonly px: number; readonly py: number } {
  const angle = PI + ((seconds - FIRST) / EVERY) * 2 * PI;
  return { px: 1 + ORBIT * cos(angle), py: ORBIT * sin(angle) };
}

/** How much of the sun it leaves. It is 1 on nearly every day there is. */
export function sunLeft(seconds: number): number {
  if (Math.abs(seconds - passageAt(seconds)) > HALF) return 1;
  const { px, py } = onItsWay(seconds);
  return uncovered(PASSING, atan2(Math.abs(py), px));
}

/**
 * How far the light has gone, as an eye finds it: half of the sun is still a day like any other, and
 * a tenth of it is not. It all goes in the last minute.
 */
export function eclipseAt(seconds: number): number {
  const left = sunLeft(seconds);
  return left >= 1 ? 0 : 1 - left ** 0.55;
}

/** Works out where it stands. The answer is written over each time. */
export function createNeighbour(pole: Vec3) {
  const way: [number, number, number] = [0, 1, 0];
  const comes: [number, number] = [1, 0];
  const now = { way: way as Vec3, comes: comes as Vec2, away: 1, size: 0, left: 1, along: 0 };
  return (seconds: number, sun: Vec3): Neighbour => {
    const [sx, sy, sz] = sun;
    const [ox, oy, oz] = pole;
    // It trails behind the sun along the sun's own path, and leans a little off it.
    let [tx, ty, tz] = [oy * sz - oz * sy, oz * sx - ox * sz, ox * sy - oy * sx];
    const long = hypot(tx, ty, tz);
    [tx, ty, tz] = [tx / long, ty / long, tz / long];
    const [nx, ny, nz] = [sy * tz - sz * ty, sz * tx - sx * tz, sx * ty - sy * tx];
    const [c, s] = [cos(LEAN), sin(LEAN)];
    const [ax, ay, az] = [tx * c + nx * s, ty * c + ny * s, tz * c + nz * s];
    const { px, py } = onItsWay(seconds);
    const away = hypot(px, py);
    way[0] = (sx * px + ax * py) / away;
    way[1] = (sy * px + ay * py) / away;
    way[2] = (sz * px + az * py) / away;
    const flat = max(1e-6, hypot(ax, az));
    comes[0] = ax / flat;
    comes[1] = az / flat;
    now.away = away;
    now.size = PASSING * ((1 - ORBIT) / away) ** NEARS;
    now.left = sunLeft(seconds);
    now.along = (seconds - passageAt(seconds)) / HALF;
    return now;
  };
}
