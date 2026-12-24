import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { cache, load, RIM, save, SPAN } from './voxels';
import { TILE, type Land } from './world';

/** Every tile at once, as runs of rock in each column a metre across. */
export interface Columns {
  readonly x0: number;
  readonly z0: number;
  readonly wide: number;
  readonly deep: number;
  /** Where each column's runs start in `runs`, which holds [lowest, highest] rock. */
  readonly start: Uint32Array;
  readonly runs: Int16Array;
  readonly charted: Uint8Array;
}

const BELOW = -32000;

/**
 * Lets go of rock that hangs in the air with nothing under it, and fills in hollows that nobody can
 * ever reach. Then writes down what is left, for everything that has to know the whole land.
 */
export function joinUp(land: Land): Columns {
  const xs = land.tiles.map(({ x }) => x),
    zs = land.tiles.map(({ z }) => z);
  const x0 = Math.min(...xs) * TILE,
    z0 = Math.min(...zs) * TILE;
  const wide = (Math.max(...xs) + 1) * TILE - x0,
    deep = (Math.max(...zs) + 1) * TILE - z0;
  const lists: number[][] = Array.from({ length: wide * deep }, () => []);
  const charted = new Uint8Array(wide * deep);
  for (const tile of land.tiles) {
    if (tile.under) continue;
    const { x: tx, z: tz } = tile;
    const layers = [load(tile)];
    const below = land.tiles.find((t) => t.under && t.x === tx && t.z === tz);
    if (below) {
      const [over] = layers,
        under = load(below);
      if (!over || under.low + under.tall - 2 !== over.low)
        throw new Error(`The two tiles at ${tx},${tz} do not meet`);
      // Where they overlap the upper one is right.
      under.data.set(over.data.subarray(0, 2 * SPAN * SPAN), (under.tall - 2) * SPAN * SPAN);
      save(below, under);
      layers.unshift({ ...under, tall: under.tall - 2 });
    }
    for (let k = 0; k < TILE; k++)
      for (let i = 0; i < TILE; i++) {
        const at = (tz * TILE + k - z0) * wide + tx * TILE + i - x0;
        const list = lists[at] ?? [];
        charted[at] = 1;
        let from = BELOW,
          rock = true,
          top = 0;
        for (const { low, tall, data } of layers) {
          for (let j = 0; j < tall; j++) {
            const solid = (data[(j * SPAN + k + RIM) * SPAN + i + RIM] ?? 0) < 0;
            if (solid === rock) continue;
            if (solid) from = low + j;
            else list.push(from, low + j - 1);
            rock = solid;
          }
          top = low + tall;
        }
        if (rock) list.push(from, top);
      }
  }

  // Rock runs and the air between them, joined to whatever touches them in the next column.
  const counts = lists.map((list) => list.length / 2);
  const first = new Uint32Array(counts.length + 1);
  counts.forEach((n, i) => (first[i + 1] = (first[i] ?? 0) + n));
  const total = first[counts.length] ?? 0;
  const parent = new Uint32Array(2 * total + 2);
  for (let i = 0; i < parent.length; i++) parent[i] = i;
  const root = (i: number) => {
    let a = i;
    while (parent[a] !== a) {
      parent[a] = parent[parent[a] ?? a] ?? a;
      a = parent[a] ?? a;
    }
    return a;
  };
  const tie = (a: number, b: number) => {
    const [p, q] = [root(a), root(b)];
    if (p !== q) parent[Math.max(p, q)] = Math.min(p, q);
  };
  const ROCK = 2 * total,
    AIR = 2 * total + 1;
  // Rock run n is node n. The air above rock run n is node total + n.
  for (let at = 0; at < counts.length; at++) {
    const n = counts[at] ?? 0;
    if (!n) continue;
    const base = first[at] ?? 0;
    tie(base, ROCK);
    tie(total + base + n - 1, AIR);
    const list = lists[at] ?? [];
    for (const next of [at + 1, at + wide]) {
      if (next === at + 1 && (at + 1) % wide === 0) continue;
      const other = lists[next];
      if (!other?.length) continue;
      const far = first[next] ?? 0;
      for (let a = 0; a < list.length; a += 2) {
        const [lo = 0, hi = 0] = [list[a], list[a + 1]];
        const roof = list[a + 2] ?? 32000;
        for (let b = 0; b < other.length; b += 2) {
          const [lo2 = 0, hi2 = 0] = [other[b], other[b + 1]];
          const roof2 = other[b + 2] ?? 32000;
          if (lo <= hi2 && lo2 <= hi) tie(base + a / 2, far + b / 2);
          if (hi + 1 < roof2 && hi2 + 1 < roof) tie(total + base + a / 2, total + far + b / 2);
        }
      }
    }
  }
  const adrift = (at: number, lo: number, hi: number) => {
    const x = x0 + (at % wide),
      z = z0 + Math.floor(at / wide);
    return (land.adrift ?? []).some(
      ([a, b, c, d, e, f]) => x >= a && x <= d && z >= c && z <= f && lo >= b && hi <= e,
    );
  };
  let loose = 0,
    sealed = 0;
  const shut = new Map<number, { count: number; x: number; y: number; z: number }>();
  /** What has to change in each column: from, to, and whether it becomes rock. */
  const changes = new Map<number, [number, number, boolean][]>();
  const kept: number[][] = lists.map((list, at) => {
    const base = first[at] ?? 0;
    const out: number[] = [];
    for (let a = 0; a < list.length; a += 2) {
      const [lo = 0, hi = 0] = [list[a], list[a + 1]];
      if (root(base + a / 2) !== root(ROCK) && !adrift(at, lo, hi)) {
        changes.set(at, [...(changes.get(at) ?? []), [lo, hi, false]]);
        loose++;
        continue;
      }
      const under = list[a - 1];
      if (out.length && under !== undefined && root(total + base + a / 2 - 1) !== root(AIR)) {
        changes.set(at, [...(changes.get(at) ?? []), [under + 1, lo - 1, true]]);
        sealed++;
        const hollow = root(total + base + a / 2 - 1);
        const known = shut.get(hollow);
        if (known) known.count++;
        else
          shut.set(hollow, {
            count: 1,
            x: x0 + (at % wide),
            y: under + 1,
            z: z0 + Math.floor(at / wide),
          });
        out[out.length - 1] = hi;
      } else out.push(lo, hi);
    }
    return out;
  });
  console.log(`let go of ${loose} loose columns, filled ${sealed} sealed ones`);
  // A hollow of any size was meant to be somewhere, so say where it is.
  for (const { count, x, y, z } of shut.values())
    if (count > 20) console.log(`  sealed: ${count} columns round ${x}, ${y}, ${z}`);
  if (changes.size)
    for (const tile of land.tiles) {
      const { x: tx, z: tz } = tile;
      const voxels = load(tile);
      const { low, tall, data } = voxels;
      let touched = false;
      for (let k = 0; k < SPAN; k++)
        for (let i = 0; i < SPAN; i++) {
          const gx = tx * TILE + i - RIM - x0,
            gz = tz * TILE + k - RIM - z0;
          if (gx < 0 || gz < 0 || gx >= wide || gz >= deep) continue;
          for (const [lo, hi, solid] of changes.get(gz * wide + gx) ?? [])
            for (let y = Math.max(lo, low); y <= Math.min(hi, low + tall - 1); y++) {
              const n = ((y - low) * SPAN + k) * SPAN + i;
              const size = Math.max(1200, Math.abs(data[n] ?? 0));
              data[n] = solid ? -size : size;
              touched = true;
            }
        }
      if (touched) save(tile, voxels);
    }
  const start = new Uint32Array(kept.length + 1);
  kept.forEach((list, i) => (start[i + 1] = (start[i] ?? 0) + list.length));
  const runs = new Int16Array(start[kept.length] ?? 0);
  kept.forEach((list, i) => {
    runs.set(list, start[i]);
  });
  const columns = { x0, z0, wide, deep, start, runs, charted };
  store(columns);
  return columns;
}

const file = join(cache, 'columns.bin');
function store({ x0, z0, wide, deep, start, runs, charted }: Columns): void {
  mkdirSync(cache, { recursive: true });
  writeFileSync(
    file,
    Buffer.concat([
      Buffer.from(Int32Array.of(x0, z0, wide, deep, runs.length).buffer),
      Buffer.from(start.buffer),
      Buffer.from(charted.buffer),
      Buffer.from(runs.buffer),
    ]),
  );
}
export function readColumns(): Columns {
  const bytes = new Uint8Array(readFileSync(file)).buffer;
  const [x0 = 0, z0 = 0, wide = 0, deep = 0, length = 0] = new Int32Array(bytes, 0, 5);
  const start = new Uint32Array(bytes, 20, wide * deep + 1);
  const charted = new Uint8Array(bytes, 20 + start.byteLength, wide * deep);
  const from = 20 + start.byteLength + charted.byteLength;
  return {
    x0,
    z0,
    wide,
    deep,
    start,
    charted,
    runs: new Int16Array(bytes.slice(from, from + 2 * length)),
  };
}

/** Highest rock in a column, or null off the map. */
export function topOf({ x0, z0, wide, deep, start, runs }: Columns, x: number, z: number) {
  const i = Math.round(x) - x0,
    k = Math.round(z) - z0;
  if (i < 0 || k < 0 || i >= wide || k >= deep) return null;
  const at = k * wide + i;
  const end = start[at + 1] ?? 0;
  return end > (start[at] ?? 0) ? (runs[end - 1] ?? null) : null;
}
export function solidAt(
  { x0, z0, wide, deep, start, runs }: Columns,
  x: number,
  y: number,
  z: number,
) {
  const i = Math.round(x) - x0,
    k = Math.round(z) - z0;
  if (i < 0 || k < 0 || i >= wide || k >= deep) return false;
  const at = k * wide + i;
  for (let n = start[at] ?? 0; n < (start[at + 1] ?? 0); n += 2)
    if (y >= (runs[n] ?? 0) - 0.5 && y <= (runs[n + 1] ?? 0) + 0.5) return true;
  return false;
}
