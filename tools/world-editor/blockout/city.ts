import type { Vec2, Vec3 } from '../../../src/contracts';
import {
  archive,
  backWay,
  cistern,
  cisternWay,
  COURT,
  courtEdge,
  crest,
  incline,
  leeFields,
  poolCourt,
  quay,
  ROOF,
  roofEdge,
  undercroft,
  viaduct,
  ways,
  type Way,
} from '../../../src/world/city/plan';

const { min, max, abs, hypot, sin, floor } = Math;
const clamp = (v: number, lo = 0, hi = 1) => max(lo, min(hi, v));
const smooth = (v: number, lo: number, hi: number) => {
  const t = clamp((v - lo) / (hi - lo));
  return t * t * (3 - 2 * t);
};

const roll = (i: number, j: number) => {
  const n = sin(i * 127.1 + j * 311.7) * 43758.5453;
  return n - floor(n);
};
/** Smooth noise from -1 to 1, one bump for every `size` metres. */
function bumps(x: number, z: number, size: number): number {
  const u = x / size;
  const v = z / size;
  const i = floor(u);
  const j = floor(v);
  const s = smooth(u - i, 0, 1);
  const t = smooth(v - j, 0, 1);
  const a = roll(i, j) * (1 - s) + roll(i + 1, j) * s;
  const b = roll(i, j + 1) * (1 - s) + roll(i + 1, j + 1) * s;
  return 2 * (a * (1 - t) + b * t) - 1;
}

/** Metres from the edge of a shape. Below zero inside it. */
function outside(edge: readonly Vec2[], x: number, z: number): number {
  let least = Infinity;
  let within = false;
  for (let i = 0; i < edge.length; i++) {
    const [ax, az] = edge[i] ?? [0, 0];
    const [bx, bz] = edge[(i + 1) % edge.length] ?? [0, 0];
    const dx = bx - ax;
    const dz = bz - az;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz));
    least = min(least, hypot(x - ax - t * dx, z - az - t * dz));
    if (az > z !== bz > z && x < ax + ((z - az) / (bz - az)) * dx) within = !within;
  }
  return within ? -least : least;
}
const box = ([x0, z0]: Vec2, [x1, z1]: Vec2, x: number, z: number) =>
  max(x0 - x, x - x1, z0 - z, z - z1);

/** The nearest point of a way: how far off it is, and its level there. */
export function along({ at }: Pick<Way, 'at'>, x: number, z: number): [away: number, y: number] {
  let away = Infinity;
  let level = 0;
  for (let i = 1; i < at.length; i++) {
    const [ax, ay, az] = at[i - 1] ?? [0, 0, 0];
    const [bx, by, bz] = at[i] ?? [0, 0, 0];
    const dx = bx - ax;
    const dz = bz - az;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz));
    const off = hypot(x - ax - t * dx, z - az - t * dz);
    if (off < away) {
      away = off;
      level = ay + (by - ay) * t;
    }
  }
  return [away, level];
}

/** The rock of the crest, before any path is cut in it. */
function massif(x: number, z: number): number {
  const spine: readonly (readonly [Vec3, number])[] = [
    [crest.gallery.at, crest.gallery.r],
    [crest.dome.at, crest.dome.r],
    [crest.prism.at, crest.prism.r],
    [crest.array.at, crest.array.r],
  ];
  const lump = 2.6 * bumps(x, z, 11) + 1.1 * bumps(x + 40, z, 4.6);
  let top = -Infinity;
  for (let i = 1; i < spine.length; i++) {
    const [[ax, ay, az], ar] = spine[i - 1] ?? [[0, 0, 0], 0];
    const [[bx, by, bz], br] = spine[i] ?? [[0, 0, 0], 0];
    const dx = bx - ax;
    const dz = bz - az;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz));
    const off = hypot(x - ax - t * dx, z - az - t * dz) - (ar + (br - ar) * t);
    // Shelves in the rock, and sheer seaward faces.
    const steep = 2.3 + 1.3 * smooth(x, 340, 366);
    top = max(top, ay + (by - ay) * t - max(0, off + lump * smooth(off, 0, 6)) * steep);
  }
  return top;
}

/** Open ground at the foot of the crest. Without it there is a gully here with no way out. */
const apron: readonly Vec2[] = [
  [256, 14],
  [274, 14],
  [284, 38],
  [286, 72],
  [278, 106],
  [252, 106],
];

/** Metres above the sea at any point of the city. */
export function cityHeight(x: number, z: number): number {
  const crag = 1.5 * bumps(x, z, 8) + 0.8 * bumps(x, z + 90, 3.6);
  // The sea bed, deeper towards the open side.
  let y = -11.5 + 1.6 * bumps(x, z, 19) + 0.5 * bumps(x, z, 6);
  y -= 3 * smooth(max(x - 366, z - 238), 0, 16);
  /** A tableland with broken sides that go down at `steep`. */
  const mesa = (level: number, off: number, steep: number, rough = 1) => {
    if (off <= 0) y = max(y, level);
    else y = max(y, level - max(0, off + crag * rough * smooth(off, 0, 4)) * steep);
  };

  // The headland that shuts the lagoon off from the west. North of it the cut runs clear.
  const head = max(x - 141 + 5 * smooth(z, 214, 238), z - 236);
  const crown = 41 + 4 * bumps(x, z, 14) - 16 * smooth(z, 196, 236) - 0.35 * max(0, x - 131);
  mesa(crown * smooth(z, 104, 134) - 14 * (1 - smooth(z, 104, 134)), head, 4.4, 1.6);
  mesa(COURT, outside(courtEdge, x, z), 4.6);
  mesa(COURT - 0.6, outside(apron, x, z), 4.6);
  mesa(ROOF, outside(roofEdge, x, z), 4);
  for (const { level, edge } of leeFields) mesa(level, outside(edge, x, z), 2.4, 0.6);
  y = max(y, massif(x, z));
  // The rock already climbs towards the prism here, and the dome stands on a level floor.
  const { at: floorAt, r } = crest.dome;
  const rim = hypot(x - floorAt[0], z - floorAt[2]) - r + 1;
  y = floorAt[1] + (y - floorAt[1]) * smooth(rim, 0, 4);
  // The fields are not paved. They roll a little.
  if (x > 316 && z > 140) y += 0.28 * bumps(x, z, 13) * smooth(y, 1, 4);

  for (const way of ways) {
    const [away, level] = along(way, x, z);
    const off = away - way.half;
    if (off < 5) y = level + (y - level) * smooth(off, 0, 5) ** 1.5;
  }

  // The rail to the crest runs in a slot of its own.
  const slot = abs(z - incline.foot[2]) - incline.half - 0.6;
  if (x > 250 && x < incline.head[0] + incline.half - 0.3)
    y = min(y, max(COURT, COURT + 2.26 * (x - 259.6)) + max(0, slot) * 9);

  // Everything below here is cut out of the finished ground, and most of it is roofed with stone.
  const cut = (level: number, off: number, steep = 14) => {
    y = min(y, level + max(0, off) * steep);
  };
  cut(poolCourt.floor, box(poolCourt.min, poolCourt.max, x, z), 0.6);
  for (const way of [undercroft, backWay, archive.way, cisternWay]) {
    const [away, level] = along(way, x, z);
    cut(level, away - way.half);
  }
  cut(cistern.at[1], hypot(x - cistern.at[0], z - cistern.at[2]) - cistern.half);
  cut(quay.at[1], max(abs(x - quay.at[0]), abs(z - quay.at[2])) - quay.half);
  cut(archive.floor, box(archive.min, archive.max, x, z));
  return y;
}

const offset = (i: number, j: number) => 4 * (j * 67 + i);
const between = (v: number, lo: number, hi: number) => max(lo, min(hi, v));

/** One of the four tiles. `west` is the last tile of the basin, which shares a face with the first. */
export function bakeCity(tx: number, tz: number, west: Buffer): Buffer {
  const data = Buffer.alloc(67 * 67 * 4);
  const shared = (i: number, j: number) => west.readFloatLE(offset(i, between(j, 0, 66)));
  for (let j = 0; j < 67; j++)
    for (let i = 0; i < 67; i++) {
      const x = between(tx * 128 + (i - 1) * 2, 126, 384);
      const z = between(tz * 128 + (j - 1) * 2, 0, 256);
      let y = cityHeight(max(128, x), z);
      // The corner belongs to three tiles, so their surveys agree one sample past it as well.
      if (z === 130 && x <= 130) y = shared((x - 126) / 2 + 64, 66);
      else if (z <= 128 && x <= 138) {
        // The face that both regions share is the basin's, with two samples past it for normals.
        const row = z / 2 + 1;
        if (x <= 130) y = shared((x - 126) / 2 + 64, tz === 0 ? j : row);
        else {
          const edge = shared(66, row);
          // The bridge lands on level ground. Everywhere else the bank drops away at once.
          const landing = abs(z - viaduct.z) < 4;
          const t = landing ? smooth(x, 131, 135) : smooth(x, 130, 137) ** 0.7;
          const [away] = along(ways.find(({ id }) => id === 'far_stair') ?? { at: [] }, x, z);
          if (away > 2.4) y = edge + (y - edge) * t;
        }
      }
      data.writeFloatLE(y, offset(i, j));
    }
  return data;
}
