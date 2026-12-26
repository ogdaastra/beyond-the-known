import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { expect, it } from 'vitest';
import { readTile } from '../../src/world/terrain/decode';
import { TILE } from './world';

const streamed = join(import.meta.dirname, '../../public/streamed');
/** Past this, tiles have no neighbour to meet: it is the edge of the map. */
const INNER = 4 * TILE;
/** Metres that the last points of a tile can be from its border. */
const SLACK = 1.6;

type Point = readonly [number, number, number];
/** An edge of the ground that only one triangle has. */
interface Brim {
  readonly tile: string;
  readonly a: Point;
  readonly b: Point;
}

/** How far a point is from an edge. */
function off(p: Point, { a, b }: Brim): number {
  const way = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const;
  const from = [p[0] - a[0], p[1] - a[1], p[2] - a[2]] as const;
  const long = way[0] ** 2 + way[1] ** 2 + way[2] ** 2 || 1e-9;
  const t = (way[0] * from[0] + way[1] * from[1] + way[2] * from[2]) / long;
  const at = Math.max(0, Math.min(1, t));
  return Math.hypot(from[0] - at * way[0], from[1] - at * way[1], from[2] - at * way[2]);
}

/** Every open edge of a tile along its borders, by the line that the border is on. */
async function brims(file: string, into: Map<string, Brim[]>): Promise<void> {
  const [, ew, x, ns, z] = /^(?:under|land)_([ew])(\d+)_([ns])(\d+)/.exec(file) ?? [];
  const x0 = Number(x) * (ew === 'w' ? -TILE : TILE),
    z0 = Number(z) * (ns === 'n' ? -TILE : TILE);
  const bytes = gunzipSync(readFileSync(join(streamed, file)));
  const { positions, solid } = await readTile(bytes, false);
  if (!solid) throw new Error(`${file} has no ground`);
  const side = (v: number) => v < SLACK || v > TILE - SLACK;
  // Corners in one place can be several, one for each paint.
  const place = (v: number) =>
    `${String(positions[3 * v])},${String(positions[3 * v + 1])},${String(positions[3 * v + 2])}`;
  const point = (v: number): Point => [
    (positions[3 * v] ?? 0) + x0,
    positions[3 * v + 1] ?? 0,
    (positions[3 * v + 2] ?? 0) + z0,
  ];
  const open = new Map<string, Brim>();
  for (let i = 0; i < solid.length; i += 3) {
    const near = [0, 1, 2].filter((n) => {
      const v = 3 * (solid[i + n] ?? 0);
      return side(positions[v] ?? 0) || side(positions[v + 2] ?? 0);
    });
    if (near.length < 2) continue;
    for (const n of near) {
      const v = solid[i + n] ?? 0,
        w = solid[i + ((n + 1) % 3)] ?? 0;
      const [p, q] = [place(v), place(w)];
      if (p === q) continue;
      const key = p < q ? `${p}|${q}` : `${q}|${p}`;
      if (!open.delete(key)) open.set(key, { tile: file, a: point(v), b: point(w) });
    }
  }
  for (const brim of open.values())
    for (const [axis, low] of [
      [0, x0],
      [2, z0],
    ] as const)
      for (const line of [low, low + TILE]) {
        if (Math.abs(line) > INNER) continue;
        if (Math.abs(brim.a[axis] - line) > SLACK || Math.abs(brim.b[axis] - line) > SLACK)
          continue;
        const key = `${axis ? 'z' : 'x'} ${String(line)}`;
        const list = into.get(key);
        if (list) list.push(brim);
        else into.set(key, [brim]);
      }
}

it('leaves no tear in the ground where two tiles meet', async () => {
  const lines = new Map<string, Brim[]>();
  for (const file of readdirSync(streamed))
    if (/^(under|land)_/.test(file)) await brims(file, lines);
  const torn: string[] = [];
  for (const [line, list] of lines) {
    // Whatever lies below another tile meets that one too, so all of them count as one.
    const along = line.startsWith('x') ? 2 : 0;
    const cells = new Map<number, Brim[]>();
    for (const brim of list) {
      const [from, to] = [brim.a[along], brim.b[along]].map(Math.floor) as [number, number];
      for (let c = Math.min(from, to) - 1; c <= Math.max(from, to) + 1; c++) {
        const cell = cells.get(c);
        if (cell) cell.push(brim);
        else cells.set(c, [brim]);
      }
    }
    let long = 0;
    let at: Point | null = null;
    for (const { tile, a, b } of list) {
      const middle: Point = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
      if (Math.abs(middle[along]) > INNER) continue;
      const met = cells
        .get(Math.floor(middle[along]))
        ?.some((other) => other.tile !== tile && off(middle, other) < 0.3);
      if (met) continue;
      long += Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
      at ??= middle;
    }
    // Both tiles have to be baked whenever something changes at the border between them.
    if (long > 2) torn.push(`${line}: ${long.toFixed(1)} m, at ${String(at?.map(Math.round))}`);
  }
  expect(torn).toEqual([]);
}, 60_000);
