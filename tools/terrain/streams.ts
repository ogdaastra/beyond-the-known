/**
 * Fills the beds that the land has for its brooks. Reads the baked tiles and writes the water in
 * them to public/streamed/brooks.json: `npx tsx tools/terrain/streams.ts`.
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { brooks } from './land/basin';
import { smooth } from './noise';
import { readLand } from './scatter/survey';

const STEP = 1.25;
/** Points across the water, and the most that it spreads to either side. */
const ACROSS = 9;
const WIDEST = 6.5;
/** The least water over the bed, in metres. */
const SHALLOW = 0.16;
/** Falls further than this in one step leave the rock, at this many metres a second. */
const LEAP = 3;
const RUSH = 1.5;

/** Where each one starts, when that is under a roof, and the level of the water it runs into. */
const ends: Readonly<Record<string, { below: number; into: number }>> = {
  river: { below: 24, into: 0 },
  fall: { below: Infinity, into: 14.1 },
  drain: { below: 20, into: 0 },
};

const land = await readLand();
const round = (n: number) => Math.round(n * 100) / 100;

/** A smooth line through every mark, in even steps. */
function smoothed(marks: readonly (readonly [number, number])[]): [number, number][] {
  const line: [number, number][] = [];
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
  const rows: number[][] = [];
  let clock = 0;
  stations.forEach((at, i) => {
    // The water is in the air over these.
    if (at.level === -Infinity) return;
    const next = stations[i + 1];
    const reach = [-1, 1].map((hand) => {
      let far = 0.4;
      for (; far < WIDEST; far += 0.3) {
        const o = hand * far;
        const y = land.heightAt(at.x + at.side[0] * o, at.z + at.side[1] * o, at.level + 2.4);
        if (y === null || y > at.level + 0.03) break;
      }
      return Math.min(WIDEST, far + 0.25);
    }) as [number, number];
    const drop = next ? at.level - next.level : 0;
    const run = next ? Math.hypot(next.x - at.x, next.z - at.z) || STEP : STEP;
    const fast = Math.min(1, (drop / run) * 3.2);
    const write = (
      x: number,
      y: number,
      z: number,
      wide: [number, number],
      quick: number,
      sheet = false,
    ) => {
      const deep = Array.from({ length: ACROSS }, (_, k) => {
        const o = -wide[0] + ((wide[0] + wide[1]) * k) / (ACROSS - 1);
        if (sheet) return k === 0 || k === ACROSS - 1 ? 0 : 1;
        const floor = land.heightAt(x + at.side[0] * o, z + at.side[1] * o, y + 2.4);
        // It ends where the water it runs into has the same level, and is there to be seen instead.
        const own = smooth(y - into, 0.02, 0.15);
        const under = floor === null ? 0 : Math.max(0, y - floor) * own;
        // Where nothing holds it in, it runs out thin.
        return (k === 0 && wide[0] >= WIDEST) || (k === ACROSS - 1 && wide[1] >= WIDEST)
          ? 0
          : under;
      });
      rows.push([x, y, z, at.side[0], at.side[1], ...wide, clock, quick, ...deep].map(round));
    };
    write(at.x, at.level, at.z, reach, fast);
    if (next && drop > LEAP && drop !== Infinity) {
      const [dx, dz] = [(next.x - at.x) / run, (next.z - at.z) / run];
      // It lands on the first water that the leap can reach.
      const foot = stations.slice(i + 1).find((to, k) => {
        const out = STEP * (k + 1);
        return RUSH * Math.sqrt((at.level - to.level) / 4.9) <= out;
      });
      const fall = at.level - (foot?.level ?? next.level);
      const last = Math.sqrt(fall / 4.9);
      const n = Math.ceil(last / 0.16);
      for (let k = 1; k <= n; k++) {
        const t = (last * k) / n;
        clock += last / n / 1.4;
        const y = at.level - 4.9 * t * t;
        const wide = 1.3 + 0.62 * t;
        write(at.x + dx * RUSH * t, y, at.z + dz * RUSH * t, [wide, wide], 1, true);
      }
      stations.slice(i + 1, foot ? stations.indexOf(foot) : undefined).forEach((under) => {
        under.level = -Infinity;
      });
    }
    clock += run / (0.7 + 2.2 * fast);
  });
  const least = Math.min(...stations.filter((s) => s.level > -999).map((s) => s.level - s.bed));
  console.log(
    `${name}: ${String(rows.length)} rows, ${String(round(rows[0]?.[1] ?? 0))} m to ${String(round(rows[rows.length - 1]?.[1] ?? 0))} m, least ${String(round(least))} m deep`,
  );
  return { name, rows: rows };
});
writeFileSync(
  join(import.meta.dirname, '../../public/streamed/brooks.json'),
  JSON.stringify({ across: ACROSS, brooks: out }) + '\n',
);
