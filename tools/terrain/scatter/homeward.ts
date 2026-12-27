/**
 * Works out the shortest way on foot from every part of the sea bed to the hoard.
 *
 *   npx tsx tools/terrain/scatter/homeward.ts          rewrites src/wildlife/homeward-ways.ts
 *
 * Run it again when the sea bed was baked anew, or when the hoard has moved.
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CELL, GOAL, middle, SIDE, STEPS, writeWays } from '../../../src/wildlife/homeward';
import type { Ground } from '../../../src/world/terrain/ground';
import { readLand } from './survey';

/** How deep it has to be, how far apart its feet are tried, and what it still climbs. */
const DEEP = -1.2;
const FEET = 0.5;
export const CLIMBS = 0.86;

/** What it costs to walk in a straight line, or Infinity where that cannot be done. */
export function straight(land: Ground, a: readonly number[], b: readonly number[]): number {
  const [[ax = 0, az = 0], [bx = 0, bz = 0]] = [a, b];
  const far = Math.hypot(bx - ax, bz - az);
  const n = Math.ceil(far / FEET);
  const high = (k: number) =>
    land.heightAt(ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n) ?? 99;
  let last = high(0);
  let cost = 0;
  for (let k = 1; k <= n; k++) {
    const y = high(k);
    const climb = Math.abs(y - last) / (far / n);
    if (y > DEEP + 0.3 || climb > CLIMBS) return Infinity;
    cost += (far / n) * (1 + 1.5 * climb);
    last = y;
  }
  return cost;
}

/** The cheapest place first. */
class Heap {
  private readonly all: [cost: number, cell: number][] = [];
  get size(): number {
    return this.all.length;
  }
  push(one: [number, number]): void {
    const { all } = this;
    let i = all.length;
    for (;;) {
      const up = (i - 1) >> 1;
      const over = all[up];
      if (!i || !over || over[0] <= one[0]) break;
      all[i] = over;
      i = up;
    }
    all[i] = one;
  }
  pop(): [number, number] | undefined {
    const { all } = this;
    const [first] = all;
    const last = all.pop();
    if (!all.length || !last) return first;
    let i = 0;
    for (;;) {
      let next = 2 * i + 1;
      if ((all[next + 1]?.[0] ?? Infinity) < (all[next]?.[0] ?? Infinity)) next++;
      const under = all[next];
      if (!under || under[0] >= last[0]) break;
      all[i] = under;
      i = next;
    }
    all[i] = last;
    return first;
  }
}

export function homeward(land: Ground): Uint8Array {
  const at = (cell: number) => [middle(cell % SIDE), middle(Math.floor(cell / SIDE))] as const;
  const cost = new Float64Array(SIDE * SIDE).fill(Infinity);
  const steps = new Uint8Array(SIDE * SIDE);
  const heap = new Heap();
  cost[GOAL] = 0;
  heap.push([0, GOAL]);
  while (heap.size) {
    const [so = 0, cell = 0] = heap.pop() ?? [];
    if (so > (cost[cell] ?? 0)) continue;
    STEPS.forEach(([dx, dz], n) => {
      const [i, j] = [(cell % SIDE) + dx, Math.floor(cell / SIDE) + dz];
      const next = j * SIDE + i;
      if (i < 0 || j < 0 || i >= SIDE || j >= SIDE || (cost[next] ?? 0) <= so + CELL) return;
      const all = so + straight(land, at(next), at(cell));
      if (all >= (cost[next] ?? 0)) return;
      cost[next] = all;
      steps[next] = ((n + 4) % 8) + 1;
      heap.push([all, next]);
    });
  }
  return steps;
}

if (process.argv[1]?.endsWith('homeward.ts')) {
  const steps = homeward(await readLand());
  const text = writeWays(steps);
  writeFileSync(
    join(import.meta.dirname, '../../../src/wildlife/homeward-ways.ts'),
    `/** Written by tools/terrain/scatter/homeward.ts. See \`readWays\` for what it says. */\nexport const ways =\n  '${text}';\n`,
  );
  console.log(`${String(steps.filter(Boolean).length)} squares, ${String(text.length)} letters`);
}
