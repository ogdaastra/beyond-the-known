/**
 * Fills the beds that the land has for its brooks. Reads the baked tiles and writes the water in
 * them to public/streamed/brooks.json: `npx tsx tools/terrain/streams.ts`.
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { brooks } from './land/basin';
import { smooth } from './noise';
import { readLand } from './scatter/survey';

type P2 = readonly [x: number, z: number];
const STEP = 1.25;
/** Points across the water, and the most that it spreads to either side. */
const ACROSS = 9;
const WIDEST = 6.5;
/** The least water over the bed, in metres. */
const SHALLOW = 0.16;
/** Steeper than this, metres down for each along, water does not stand. It clings to the rock. */
const STEEP = 0.3;
/** How thick it is there, and the least and the most that it reaches to either side. */
const FILM = 0.07;
const CLINGS: readonly [number, number] = [0.9, 2.1];
/** Metres a second at which water leaves an edge: from a level bed, and what a steep one adds. */
const RUSH: readonly [number, number] = [1.4, 1.5];
const GRAVITY = 9.8;
/** The least that water has to be in the air, in metres down, to be drawn as a fall. */
const LEAP = 0.75;

/**
 * Still water that is wider than a stream: a point in it, how far it may reach, which way it drains,
 * and the stretch over which the stream takes over from it.
 */
interface Still {
  readonly at: P2;
  readonly low: P2;
  readonly high: P2;
  readonly outlet: readonly [from: P2, to: P2];
}
const stills: Readonly<Record<string, Still>> = {
  river: {
    at: [4, 245],
    low: [-6, 236],
    high: [12, 253],
    outlet: [
      [-1.8, 242],
      [-4.4, 240.8],
    ],
  },
};
/** Metres between the points of still water. */
const GRID = 0.6;

/** Where each one starts, when that is under a roof, and the level of the water it runs into. */
const ends: Readonly<Record<string, { below: number; into: number }>> = {
  river: { below: 20, into: 0 },
  fall: { below: Infinity, into: 14.1 },
  drain: { below: 20, into: 0 },
};

const land = await readLand();
const round = (n: number) => Math.round(n * 100) / 100;

/** A smooth line through every mark, in even steps. */
function smoothed(marks: readonly P2[]): P2[] {
  const line: P2[] = [];
  for (let i = 0; i + 1 < marks.length; i++) {
    const [a, b, c, d] = [marks[Math.max(0, i - 1)], marks[i], marks[i + 1], marks[i + 2]];
    if (!a || !b || !c) continue;
    const e = d ?? c;
    const n = Math.max(1, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / STEP));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      const at = (j: 0 | 1) =>
        0.5 *
        (2 * b[j] +
          (c[j] - a[j]) * t +
          (2 * a[j] - 5 * b[j] + 4 * c[j] - e[j]) * t * t +
          (3 * b[j] - a[j] - 3 * c[j] + e[j]) * t ** 3);
      line.push([at(0), at(1)]);
    }
  }
  const last = marks[marks.length - 1];
  if (last) line.push([last[0], last[1]]);
  return line;
}

interface Station {
  x: number;
  z: number;
  /** Across the stream, to the right of the way it runs. */
  side: [number, number];
  bed: number;
  level: number;
}

interface Fall {
  /** The edge it leaves, which way it goes, how wide and how fast, how far down, and room for foam. */
  at: number[];
  way: number[];
  half: number;
  speed: number;
  drop: number;
  foot: number;
}
/** The water of the stream that is being filled, for what falls into it. */
let levels: { x: number; z: number; level: number; next: number }[] = [];

const out = Object.entries(brooks).map(([name, marks]) => {
  const { below, into } = ends[name] ?? { below: Infinity, into: 0 };
  const line = smoothed(marks);
  let roof = below;
  const stations: Station[] = [];
  line.forEach(([x, z], i) => {
    const here: readonly [number, number] = [x, z];
    const a = line[i - 1] ?? here,
      b = line[i + 1] ?? here;
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const side: [number, number] = [-(b[1] - a[1]) / long, (b[0] - a[0]) / long];
    let bed = Infinity;
    for (let o = -1.6; o <= 1.6; o += 0.4)
      bed = Math.min(bed, land.heightAt(x + side[0] * o, z + side[1] * o, roof) ?? Infinity);
    if (bed === Infinity) return;
    roof = bed + 2.6;
    stations.push({ x, z, side, bed, level: 0 });
  });
  // Water stands behind every sill until it is as high as the sill.
  let level = into + 0.01;
  for (let i = stations.length - 1; i >= 0; i--) {
    const at = stations[i];
    if (!at) continue;
    level = Math.max(level + 0.002, at.bed + SHALLOW);
    at.level = level;
  }
  levels = stations.map(({ x, z, level }, i) => ({
    x,
    z,
    level,
    next: stations[i + 1]?.level ?? level,
  }));
  const floorAt = (x: number, z: number, y: number) => land.heightAt(x, z, y + 2.4);

  // How much of the water at a place is the stream's, and how much is that of the pool it leaves.
  const still = stills[name];
  const share = (x: number, z: number) => {
    if (!still) return 1;
    const [[ax, az], [bx, bz]] = still.outlet;
    const [dx, dz] = [bx - ax, bz - az];
    return smooth(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
  };
  const top = still && stations.reduce((a, b) => (far(b, still.at) < far(a, still.at) ? b : a));
  const inside = (x: number, z: number, y: number) =>
    still && top && Math.abs(y - top.level) < 0.1
      ? x > still.low[0] && x < still.high[0] && z > still.low[1] && z < still.high[1]
      : false;

  /** Stretches of running water. Between one and the next it is in the air. */
  const runs: number[][][] = [[]];
  const falls: Fall[] = [];
  let clock = 0;
  /** Water that lies in its bed, level from bank to bank. */
  const lie = ({ x, z, side, level: y }: Station, quick: number) => {
    const reach = [-1, 1].map((hand) => {
      let out = 0.4;
      for (; out < WIDEST; out += 0.3) {
        const o = hand * out;
        const floor = floorAt(x + side[0] * o, z + side[1] * o, y);
        if (floor === null || floor > y + 0.03) break;
      }
      return Math.min(WIDEST, out + 0.25);
    }) as [number, number];
    const part = inside(x, z, y) ? share(x, z) : 1;
    const deep = Array.from({ length: ACROSS }, (_, k) => {
      const o = -reach[0] + ((reach[0] + reach[1]) * k) / (ACROSS - 1);
      const floor = floorAt(x + side[0] * o, z + side[1] * o, y);
      // It ends where the water it runs into has the same level, and is there to be seen instead.
      const own = smooth(y - into, 0.02, 0.15);
      // Where nothing holds it in, it runs out thin.
      const open = (k === 0 && reach[0] >= WIDEST) || (k === ACROSS - 1 && reach[1] >= WIDEST);
      return floor === null || open ? 0 : Math.max(0, y - floor) * own;
    });
    runs.at(-1)?.push([x, y, z, ...side, ...reach, clock, quick, part, ...deep].map(round));
  };
  /** How far to either side the last fall reaches where it lands. */
  let landing = 0;
  /** Water that runs down steep rock follows every part of it. */
  const cling = (x: number, z: number, side: P2, bed: number) => {
    const before = runs.at(-1)?.at(-1);
    const wet = Math.max(CLINGS[0], Math.min(CLINGS[1], wetAt(x, z, side, bed + 0.14)));
    // It draws together or spreads little by little.
    const was = before ? Math.min(2.6, ((before[5] ?? 0) + (before[6] ?? 0)) / 2) : landing;
    const wide = 0.45 * (was || wet) + 0.55 * wet;
    // It does not turn white all at once.
    const quick = before ? 0.7 * (before[8] ?? 0) + 0.3 * 0.95 : 0.95;
    const lift: number[] = [];
    const deep = Array.from({ length: ACROSS }, (_, k) => {
      const u = (2 * k) / (ACROSS - 1) - 1;
      const floor = land.heightAt(x + side[0] * u * wide, z + side[1] * u * wide, bed + 1.2);
      const off = floor === null ? 0 : floor - bed;
      lift.push(Math.max(-0.5, Math.min(0.5, off)));
      // It does not climb the banks, and it does not hang in the air.
      return 0.2 * (1 - u * u) * (1 - smooth(off, 0.06, 0.24)) * (1 - smooth(-off, 0.2, 0.42));
    });
    runs
      .at(-1)
      ?.push([x, bed + FILM, z, ...side, wide, wide, clock, quick, 1, ...deep, ...lift].map(round));
  };

  let landed: { x: number; z: number; surface: number } | null = null;
  for (let i = 0; i < stations.length; i++) {
    const at = stations[i];
    const next = stations[i + 1];
    if (!at) continue;
    if (!next) {
      lie(at, 0);
      break;
    }
    const long = Math.hypot(next.x - at.x, next.z - at.z) || STEP;
    const [dx, dz] = [(next.x - at.x) / long, (next.z - at.z) / long];
    const slope = (at.level - next.level) / long;
    const quick = Math.min(1, slope * 3.2);
    let from = 0;
    let surface = at.level;
    if (landed) {
      from = (landed.x - at.x) * dx + (landed.z - at.z) * dz;
      surface = landed.surface;
      if (from >= long) continue;
      landed = null;
    }
    // Where it has landed, it goes on from there.
    const middle = floorAt(at.x, at.z, at.level);
    const smoothly = slope <= STEEP && (slope < 0.1 || middle === null || middle < at.level);
    if (from > 0.01 && smoothly)
      lie(
        {
          ...at,
          x: at.x + dx * from,
          z: at.z + dz * from,
          level: surface,
        },
        0.3,
      );
    if (smoothly) {
      if (from <= 0.01 || at.level - next.level < 0.05) lie(at, Math.min(quick, 0.9));
      clock += long / (0.7 + 2.2 * quick);
      continue;
    }
    // Down something steep, in small steps, until there is nothing under it any more.
    let roofed = at.level + 1.5;
    if (from <= 0.01 && (middle === null || middle < at.level)) lie(at, Math.min(quick, 0.9));
    for (
      let s = Math.max(from, middle !== null && middle > at.level ? 0 : 0.25);
      s < long;
      s += 0.25
    ) {
      const [x, z] = [at.x + dx * s, at.z + dz * s];
      const bed = land.heightAt(x, z, roofed);
      if (bed === null) break;
      roofed = bed + 1.5;
      const before = runs.at(-1)?.at(-1);
      const steep = before ? ((before[1] ?? 0) - bed) / 0.25 : 0;
      const above = stations[Math.max(0, i - 2)] ?? at;
      const coming = (above.level - at.level) / (far(above, [at.x, at.z]) || 1);
      let out = RUSH[0] + RUSH[1] * Math.min(1, coming * 2.5);
      let down = air(x, bed + 0.12, z, dx, dz, out);
      // One long fall is better than two with a ledge between them, if it can nearly clear that.
      if (down && down.drop > 3) {
        const clear = air(x, bed + 0.12, z, dx, dz, out + 0.6);
        if (clear && clear.drop > 1.5 * down.drop) [down, out] = [clear, out + 0.6];
      }
      if (down && down.drop > LEAP) {
        cling(x, z, at.side, bed);
        const half = 0.94 * Math.max(down.drop > 6 ? 0.95 : 0.5, runs.at(-1)?.at(-1)?.[5] ?? 0);
        falls.push({
          at: [x, bed + 0.12, z].map(round),
          way: [dx, dz].map(round),
          half: round(half),
          speed: round(out),
          drop: round(down.drop),
          foot: round(down.pool),
        });
        landed = { x: down.x, z: down.z, surface: bed + 0.12 - down.drop };
        landing = half + 0.1;
        clock += Math.sqrt((2 * down.drop) / GRAVITY);
        runs.push([]);
        break;
      }
      clock += 0.25 / (1.4 + Math.min(2.4, Math.max(0, steep)));
      cling(x, z, at.side, bed);
    }
  }

  const pools = still && top ? [flood(still, top.level, share)] : [];
  const kept = runs.filter((rows) => rows.length > 1);
  console.log(
    `${name}: ${kept.map((rows) => String(rows.length)).join(' + ')} rows, falls ${falls.map((f) => `${String(f.drop)} m at ${f.at.join(' ')}, foot ${String(f.foot)}`).join('; ') || 'none'}`,
  );
  return { name, runs: kept, falls, pools };
});
writeFileSync(
  join(import.meta.dirname, '../../public/streamed/brooks.json'),
  JSON.stringify({ across: ACROSS, brooks: out }) + '\n',
);

function far({ x, z }: Station, [px, pz]: P2): number {
  return Math.hypot(x - px, z - pz);
}

/** How far to either side of an edge the water on it reaches. */
function wetAt(x: number, z: number, side: P2, y: number): number {
  let out = 0.3;
  for (; out < 2; out += 0.1)
    if (
      [-1, 1].some((hand) => {
        const floor = land.heightAt(x + side[0] * hand * out, z + side[1] * hand * out, y + 1);
        return floor === null || floor > y;
      })
    )
      break;
  return out;
}

/** Follows water that leaves an edge until it lands, on ground or on the water that stands there. */
function air(x: number, y: number, z: number, dx: number, dz: number, speed: number) {
  for (let t = 0.04; t < 4; t += 0.02) {
    const [px, pz] = [x + dx * speed * t, z + dz * speed * t];
    const py = y - 0.5 * GRAVITY * t * t;
    const bed = land.heightAt(px, pz, y + 0.3);
    if (bed === null) return null;
    const away = (l: { x: number; z: number }) => Math.hypot(l.x - px, l.z - pz);
    const near = levels.reduce((a, b) => (away(b) < away(a) ? b : a));
    const held = away(near) < 1.3 && near.level < y - 0.3 ? near : undefined;
    const surface = Math.max(bed + 0.03, held && held.level - bed < 1.6 ? held.level : -Infinity);
    if (py > surface) continue;
    // Foam lies only as far out as there is something under it.
    let pool = 0.4;
    for (; pool < 3; pool += 0.2) {
      const reach = pool;
      const holds = Array.from({ length: 12 }, (_, k) => (k * Math.PI) / 6).every((a) => {
        const floor = land.heightAt(
          px + reach * Math.cos(a),
          pz + reach * Math.sin(a),
          surface + 2,
        );
        return (
          floor !== null && floor > surface - (held && held.level - held.next < 0.12 ? 1.6 : 0.3)
        );
      });
      if (!holds) break;
    }
    return { x: px, z: pz, drop: y - surface, pool };
  }
  return null;
}

/** Fills a hollow up to a level, as a grid of depths. Dry ground is below zero. */
function flood(still: Still, level: number, share: (x: number, z: number) => number) {
  const { at, low, high, outlet } = still;
  const wide = Math.ceil((high[0] - low[0]) / GRID) + 1;
  const long = Math.ceil((high[1] - low[1]) / GRID) + 1;
  const depth = (i: number, k: number) => {
    const [x, z] = [low[0] + i * GRID, low[1] + k * GRID];
    const floor = land.heightAt(x, z, level + 2.4);
    return floor === null ? -1 : Math.max(-1, level - floor);
  };
  const deep = Array.from({ length: wide * long }, (_, n) => depth(n % wide, Math.floor(n / wide)));
  // Only what the water can get to.
  const wet = new Set<number>();
  const open = [Math.round((at[0] - low[0]) / GRID) + wide * Math.round((at[1] - low[1]) / GRID)];
  while (open.length) {
    const n = open.pop() ?? 0;
    if (wet.has(n)) continue;
    wet.add(n);
    if ((deep[n] ?? -1) <= 0) continue;
    const [i, k] = [n % wide, Math.floor(n / wide)];
    for (const [a, b] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
      [1, 1],
      [-1, -1],
      [1, -1],
      [-1, 1],
    ] as const)
      if (i + a >= 0 && i + a < wide && k + b >= 0 && k + b < long) open.push(n + a + b * wide);
  }
  const [[ax, az], [bx, bz]] = outlet;
  const run = Math.hypot(bx - ax, bz - az);
  return {
    from: [round(low[0]), round(level), round(low[1])],
    step: GRID,
    wide,
    way: [round((bx - ax) / run), round((bz - az) / run)],
    deep: deep.map((d, n) => (wet.has(n) ? round(d) : -1)),
    share: deep.map((_, n) =>
      round(1 - share(low[0] + (n % wide) * GRID, low[1] + Math.floor(n / wide) * GRID)),
    ),
  };
}
