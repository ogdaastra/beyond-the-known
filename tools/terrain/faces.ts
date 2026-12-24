import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { readTile } from '../../src/world/terrain/decode';
import { TILE } from './world';

/**
 * Every face of something in the columns it lies over. The game's own `Ground` only knows faces that
 * look up, which is all that feet need. This also has the undersides, so it can tell rock from air.
 */
export interface Level {
  readonly y: number;
  /** It looks up: rock below and air above. */
  readonly up: boolean;
}

const BIN = 2;
const bin = (i: number, k: number) => (k + 4096) * 16384 + i + 4096;

export class Faces {
  private readonly bins = new Map<number, number[]>();
  private readonly corners: number[] = [];

  add(a: readonly number[], b: readonly number[], c: readonly number[]): void {
    const n = this.corners.length;
    for (const p of [a, b, c]) this.corners.push(p[0] ?? 0, p[1] ?? 0, p[2] ?? 0);
    const span = (k: number) => {
      const all = [a[k] ?? 0, b[k] ?? 0, c[k] ?? 0];
      return [Math.floor(Math.min(...all) / BIN), Math.floor(Math.max(...all) / BIN)] as const;
    };
    const [west, east] = span(0),
      [north, south] = span(2);
    for (let k = north; k <= south; k++)
      for (let i = west; i <= east; i++) {
        const list = this.bins.get(bin(i, k));
        if (list) list.push(n);
        else this.bins.set(bin(i, k), [n]);
      }
  }

  /** From the top down. */
  column(x: number, z: number): Level[] {
    const c = this.corners;
    const found: Level[] = [];
    for (const n of this.bins.get(bin(Math.floor(x / BIN), Math.floor(z / BIN))) ?? []) {
      const [ax, ay, az] = [c[n] ?? 0, c[n + 1] ?? 0, c[n + 2] ?? 0];
      const ux = (c[n + 3] ?? 0) - ax,
        uz = (c[n + 5] ?? 0) - az,
        vx = (c[n + 6] ?? 0) - ax,
        vz = (c[n + 8] ?? 0) - az;
      const area = uz * vx - ux * vz;
      if (Math.abs(area) < 1e-7) continue;
      const u = ((z - az) * vx - (x - ax) * vz) / area,
        v = (uz * (x - ax) - ux * (z - az)) / area;
      if (u < -1e-4 || v < -1e-4 || u + v > 1.0001) continue;
      const y = ay + u * ((c[n + 4] ?? 0) - ay) + v * ((c[n + 7] ?? 0) - ay);
      found.push({ y, up: area > 0 });
    }
    found.sort((a, b) => b.y - a.y);
    // A point right on an edge is in two faces.
    return found.filter(({ y, up }, i) => {
      const last = found[i - 1];
      return !last || last.up !== up || last.y - y > 0.002;
    });
  }
}

/** All the land, undersides too. */
export async function readFaces(): Promise<Faces> {
  const tiles = join(import.meta.dirname, '../../public/streamed');
  const land = new Faces();
  for (const file of readdirSync(tiles)) {
    const name = /^(?:land|under)_([ew])(\d+)_([ns])(\d+)\.bin$/.exec(file);
    if (!name) continue;
    const x0 = Number(name[2]) * (name[1] === 'w' ? -TILE : TILE),
      z0 = Number(name[4]) * (name[3] === 'n' ? -TILE : TILE);
    const { positions, solid } = await readTile(gunzipSync(readFileSync(join(tiles, file))), false);
    if (!solid) continue;
    const corner = (n: number) => {
      const i = 3 * (solid[n] ?? 0);
      return [(positions[i] ?? 0) + x0, positions[i + 1] ?? 0, (positions[i + 2] ?? 0) + z0];
    };
    for (let n = 0; n < solid.length; n += 3) land.add(corner(n), corner(n + 1), corner(n + 2));
  }
  return land;
}
