import type { Vec3 } from './contracts';
import type { Hollow } from './scenery';
import {
  BEAT,
  BRINE,
  chimneys,
  cracks,
  denAt,
  dens,
  domes,
  lakes,
  levelAt,
  levels,
  LIP,
  mouth,
  outlet,
  rise,
  round,
  sandfalls,
  TOP,
  wallsOf,
  ways,
  well,
  within,
  type Level,
  type LevelId,
} from './world/sounding';

const { abs, atan2, ceil, hypot, max, min, sin } = Math;

/** What each room does to whatever grows there. Its plants grow towards `heart`, and keep its time. */
const tempers: Readonly<Record<LevelId, Pick<Hollow, 'heart' | 'sun' | 'swing'>>> = {
  // Everything faces the sand that comes down.
  fall: { heart: [mouth.x, -400, mouth.z], sun: 0.3, swing: 0.8 },
  wood: { heart: [well.x, -520, well.z], sun: 0.22, swing: 0.9 },
  kilns: { heart: [-452, -640, -524], sun: 0.16, swing: 0.5 },
  still: { heart: [well.x, -700, well.z], sun: 0.05, swing: 0.2 },
};
/** Metres that the noise in a wall can move it by, and half of one square of growth. */
const RAGGED = 16;
/** Half as wide as the way that the great one needs. */
const LANE = 9;

/** The most that any of these comes to. */
const most = <T>(all: readonly T[], of: (one: T) => number) =>
  all.reduce((so, one) => max(so, of(one)), -Infinity);
/** 1 up to `from` metres away, and 0 from `over` metres further on. */
const close = (dx: number, dz: number, from: number, over: number) =>
  1 - min(1, max(0, hypot(dx, dz) - from) / over);

type Flat = readonly [x: number, z: number];
/** Metres across the ground to the nearest of these lines. */
function toLines(lines: readonly (readonly Flat[])[], x: number, z: number): number {
  let least = Infinity;
  for (const line of lines)
    line.forEach(([bx, bz], i) => {
      const [ax, az] = line[i - 1] ?? [bx, bz];
      const [dx, dz] = [bx - ax, bz - az];
      const t = max(0, min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
      least = min(least, hypot(x - ax - t * dx, z - az - t * dz));
    });
  return least;
}
/** Rings round the sand that falls, by their middle and radius. */
const rows = sandfalls.flatMap(({ at: [x, , z], r }) =>
  (r > 5 ? [27, 39, 51] : [6 + r, 13 + r]).map((ring) => [x, z, ring] as const),
);
/** Where the herds of the second room feed, and the level that they reach up to. */
const pastures = [
  [-246, -532, 16],
  [-172, -578, 12],
] as const;
const BROWSED = -488;
/** What the great one has worn into the ooze of the last room. */
const track = [...round, ...round.slice(0, 1)]
  .filter(([, y]) => y < -700)
  .map(([x, , z]): Flat => [x, z]);

/** Warm water leaves the third room by the way up, so it passes that side of each chimney. */
const [goesX, , goesZ] = ways[1]?.at(-1) ?? [0, 0, 0];
const warmth = (x: number, z: number) =>
  most(chimneys, ([cx, cz, r]) => {
    const far = hypot(goesX - cx, goesZ - cz) || 1;
    const [dx, dz] = [(goesX - cx) / far, (goesZ - cz) / far];
    // Metres along that way from a little past the chimney, and to the side of it.
    const on = (x - cx) * dx + (z - cz) * dz - 1.4 * r;
    const aside = (x - cx) * dz - (z - cz) * dx;
    return close(on > 0 ? on / 2.4 : on, aside, 1.1 * r, 1.3 * r + 3);
  });

/** The level that this belongs to, or null in the open sea. */
const levelOf = (at: Vec3): Level | null => (within(at) ? levelAt(at[1]) : null);

/** Points along a line, no further from each other than `step`. */
const along = (line: readonly Vec3[], step: number): Vec3[] =>
  line.slice(1).flatMap((b, i) => {
    const a = line[i] ?? b;
    const [dx, dy, dz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const many = max(1, ceil(hypot(dx, dy, dz) / step));
    return Array.from({ length: many }, (_, n): Vec3 => {
      const t = (n + 1) / many;
      return [a[0] + dx * t, a[1] + dy * t, a[2] + dz * t];
    });
  });

const floors = ways.map((way) => way.map(([x, y, z]): Vec3 => [x, y, z]));
/** Every way that somebody can come by, and where on it one level ends and the next begins. */
const borders = [
  [[mouth.x, LIP, mouth.z] as Vec3, [mouth.x, -350, mouth.z] as Vec3],
  ...floors,
  [[well.x, well.top, well.z] as Vec3, [well.x, well.foot, well.z] as Vec3],
  [
    ...rise.flatMap((pipe) => pipe.map(([x, y, z]): Vec3 => [x, y, z])),
    [outlet.x, LIP, outlet.z] as Vec3,
  ],
].flatMap((line) => {
  const points = along(line, 2);
  return points.flatMap((at, i) => {
    const [from, to] = [levelOf(points[i - 1] ?? at), levelOf(at)];
    return from === to ? [] : [{ at, levels: [from, to] }];
  });
});

/** What stays bare: under sand that comes down, chimneys, cracks that glow, and along the ways. */
export const soundingOpen: readonly { at: readonly [number, number]; y: number; radius: number }[] =
  [
    ...sandfalls.map(({ at: [x, , z], r }) => ({
      at: [x, z] as const,
      y: levels[0].floor,
      radius: r,
    })),
    ...chimneys.map(([x, z, r]) => ({ at: [x, z] as const, y: levels[2].floor, radius: 0.8 * r })),
    ...cracks.flatMap((line) =>
      along(
        line.map(([x, z]): Vec3 => [x, levels[2].floor, z]),
        3,
      ).map(([x, y, z]) => ({ at: [x, z] as const, y, radius: 2 })),
    ),
    // Whoever looks into one of the small rooms sees what is in it.
    ...dens.flatMap((den) =>
      [0, 8].map((out) => ({
        at: denAt(den, out),
        y: levels.find(({ id }) => id === den.level)?.floor ?? 0,
        radius: 5,
      })),
    ),
    ...ways.flatMap((way) =>
      along(
        way.map(([x, y, z]): Vec3 => [x, y, z]),
        9,
      ).map(([x, y, z]) => ({ at: [x, z] as const, y, radius: 0.7 * (way[0]?.[3] ?? 0) })),
    ),
  ];

/**
 * The four rooms under the trench, for whatever grows in them. `eye` is where the player looks from.
 */
export function soundingGrowth(eye: () => Vec3): Hollow[] {
  let here: Level | null = null;
  /** Whoever hangs in the water at a border is still on the side that they came from. */
  const settle = (): Level | null => {
    const [x, y, z] = eye();
    const next = levelOf([x, y, z]);
    if (next !== here && [-1.5, 1.5].every((by) => levelOf([x, y + by, z]) === next)) here = next;
    return here;
  };
  return levels.map((level, i) => {
    const { id, home, halls, foot } = level;
    const top = levels[i - 1]?.foot ?? TOP;
    const own = floors.flatMap((line, n) =>
      along(line, 12)
        // The floor of a way slopes, so near a border it belongs to both.
        .filter(([, y]) => y - 6 <= top && y + 6 > foot)
        .map(([x, , z]) => [x, z, (ways[n]?.[0]?.[3] ?? 0) + RAGGED] as const),
    );
    const circles = [...halls.map(([x, z, r]) => [x, z, r + RAGGED] as const), ...own];
    const edge = (side: 0 | 1, way: -1 | 1) =>
      16 * Math.floor((way * max(...circles.map((c) => way * c[side] + c[2]))) / 16) +
      (way > 0 ? 16 : 0);
    return {
      id: home,
      field: { minX: edge(0, -1), maxX: edge(0, 1), minZ: edge(1, -1), maxZ: edge(1, 1) },
      covers: (x, z) =>
        wallsOf(halls, x, z) < RAGGED || own.some(([ox, oz, r]) => hypot(x - ox, z - oz) < r),
      sea: 0,
      top,
      foot,
      ...tempers[id],
      beat: BEAT,
      ...(id === 'fall' && {
        riches: (x: number, z: number) =>
          most(sandfalls, ({ at, r }) => close(x - at[0], z - at[2], 1.3 * r, 8 + 5 * r)),
        // Whatever lives on sand stands across the way that it runs, in rows like fences.
        seam: (x: number, z: number) =>
          -most(rows, ([rx, rz, r]) => {
            const [dx, dz] = [x - rx, z - rz];
            const turn = atan2(dz, dx);
            const wobble = 0.07 * r * (sin(3 * turn + r) + 0.6 * sin(5 * turn - 2 * r));
            return -abs(hypot(dx, dz) - r - wobble);
          }),
      }),
      ...(id === 'wood' && {
        riches: (x: number, z: number) =>
          most(pastures, ([px, pz, r]) => close(x - px, z - pz, 0.8 * r, 0.8 * r)),
        browsed: (x: number, z: number) =>
          pastures.some(([px, pz, r]) => hypot(x - px, z - pz) < 1.6 * r) ? BROWSED : null,
      }),
      ...(id === 'kilns' && {
        brine: BRINE,
        brim: (x: number, z: number) => -most(lakes, ([lx, lz, r]) => r - hypot(x - lx, z - lz)),
        riches: warmth,
        seam: (x: number, z: number) => toLines(cracks, x, z),
      }),
      ...(id === 'still' && {
        // Everything that has ever come down the straight hole.
        riches: (x: number, z: number) => close(x - well.x, z - well.z, 10, 38),
        seam: (x: number, z: number) => toLines([track], x, z),
      }),
      free: [
        ...along([...round, ...round.slice(0, 1)], 4).map(([x, y, z]) => [x, y, z, LANE] as const),
        ...domes.map(({ at: [x, y, z], r }) => [x, y, z, r + 1] as const),
      ].filter(([x, y, z]) => levelOf([x, y, z]) === level),
      doors: borders.filter((one) => one.levels.includes(level)).map(({ at }) => at),
      within: (at) => levelOf(at) === level,
      inside: () => settle() === level,
    };
  });
}
