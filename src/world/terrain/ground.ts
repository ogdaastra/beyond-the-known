import { CHUNK_SIZE, chunkIndex } from '../chunk-grid';
import type { GroundSample } from '../../contracts';
import { BIN, BIN_RIM, BINS, KINDS, type TerrainTile } from './tile-file';

/** Faces belong to the tile that their middle is in, so they can reach this far into the next. */
const SPILL = 6;

interface Entry {
  readonly x: number;
  readonly z: number;
  readonly tile: TerrainTile;
}

/** Finds the ground under any point, from the very faces that are drawn and stood on. */
export class Ground {
  /** Two of them share a square where there is land under the land. */
  private readonly tiles = new Map<number, Entry[]>();
  private readonly found = { face: -1, y: 0, u: 0, v: 0, tile: null as TerrainTile | null };
  private readonly toward: [number, number] = [0, 0];
  private readonly sample: { -readonly [K in keyof GroundSample]: GroundSample[K] } = {
    y: 0,
    up: 1,
    toward: this.toward,
    kind: 'rock',
    damp: 0,
    open: 1,
  };

  private key(x: number, z: number): number {
    return (z + 512) * 1024 + x + 512;
  }
  add(x: number, z: number, tile: TerrainTile): void {
    const key = this.key(x, z);
    const here = this.tiles.get(key) ?? [];
    // Another copy of one that is about to go may be here already.
    here.push({ x: x * CHUNK_SIZE, z: z * CHUNK_SIZE, tile });
    this.tiles.set(key, here);
  }
  remove(x: number, z: number, tile: TerrainTile): void {
    const key = this.key(x, z);
    const left = (this.tiles.get(key) ?? []).filter((entry) => entry.tile !== tile);
    if (left.length) this.tiles.set(key, left);
    else this.tiles.delete(key);
  }
  has(x: number, z: number): boolean {
    return this.tiles.has(this.key(x, z));
  }

  /** Highest ground at this point, or the highest that is not above `below`. */
  heightAt(x: number, z: number, below = Infinity): number | null {
    return this.search(x, z, below) ? this.found.y : null;
  }

  /** The same place, with what it is made of. The object is rewritten by the next call. */
  groundAt(x: number, z: number, below = Infinity): Readonly<GroundSample> | null {
    if (!this.search(x, z, below)) return null;
    const { found, sample } = this;
    const { tile, face, u, v } = found;
    if (!tile?.solid) return null;
    const a = tile.solid[face] ?? 0,
      b = tile.solid[face + 1] ?? 0,
      c = tile.solid[face + 2] ?? 0;
    const w = 1 - u - v;
    const blend = (field: ArrayLike<number>, size: number, k: number) =>
      (field[size * a + k] ?? 0) * w +
      (field[size * b + k] ?? 0) * u +
      (field[size * c + k] ?? 0) * v;
    const nx = blend(tile.normals, 4, 0),
      ny = blend(tile.normals, 4, 1),
      nz = blend(tile.normals, 4, 2);
    sample.y = found.y;
    const long = Math.hypot(nx, ny, nz) || 1;
    sample.up = ny / long;
    this.toward[0] = nx / long;
    this.toward[1] = nz / long;
    sample.open = blend(tile.colours, 4, 3) / 65535;
    const nearest = w >= u && w >= v ? a : u >= v ? b : c;
    const kind = tile.kinds[nearest] ?? 0;
    sample.kind = KINDS[kind >> 4] ?? 'rock';
    sample.damp =
      (((tile.kinds[a] ?? 0) & 15) * w +
        ((tile.kinds[b] ?? 0) & 15) * u +
        ((tile.kinds[c] ?? 0) & 15) * v) /
      15;
    return sample;
  }

  private search(x: number, z: number, below: number): boolean {
    const { found } = this;
    found.y = -Infinity;
    const cx = chunkIndex(x),
      cz = chunkIndex(z);
    // Off the chart there is nothing, even if a face pokes out over the edge of it.
    if (!this.has(cx, cz)) return false;
    this.look(cx, cz, x, z, below);
    const u = x - cx * CHUNK_SIZE,
      v = z - cz * CHUNK_SIZE;
    const west = u < SPILL ? -1 : u > CHUNK_SIZE - SPILL ? 1 : 0,
      north = v < SPILL ? -1 : v > CHUNK_SIZE - SPILL ? 1 : 0;
    if (west) this.look(cx + west, cz, x, z, below);
    if (north) this.look(cx, cz + north, x, z, below);
    if (west && north) this.look(cx + west, cz + north, x, z, below);
    return found.y > -Infinity;
  }

  private look(cx: number, cz: number, wx: number, wz: number, below: number): void {
    for (const entry of this.tiles.get(this.key(cx, cz)) ?? []) this.lookIn(entry, wx, wz, below);
  }
  private lookIn(entry: Entry, wx: number, wz: number, below: number): void {
    const { solid } = entry.tile;
    if (!solid) return;
    const { found } = this;
    const { positions, starts, faces } = entry.tile;
    const x = wx - entry.x,
      z = wz - entry.z;
    const i = Math.floor(x / BIN) + BIN_RIM,
      j = Math.floor(z / BIN) + BIN_RIM;
    if (i < 0 || j < 0 || i >= BINS || j >= BINS) return;
    const column = j * BINS + i;
    const end = starts[column + 1] ?? 0;
    for (let n = starts[column] ?? 0; n < end; n++) {
      const face = faces[n] ?? 0;
      const a = 3 * (solid[face] ?? 0),
        b = 3 * (solid[face + 1] ?? 0),
        c = 3 * (solid[face + 2] ?? 0);
      const ax = positions[a] ?? 0,
        az = positions[a + 2] ?? 0;
      const ux = (positions[b] ?? 0) - ax,
        uz = (positions[b + 2] ?? 0) - az,
        vx = (positions[c] ?? 0) - ax,
        vz = (positions[c + 2] ?? 0) - az;
      const px = x - ax,
        pz = z - az;
      const area = uz * vx - ux * vz;
      const u = (pz * vx - px * vz) / area,
        v = (uz * px - ux * pz) / area;
      // A hair outside still counts, or a point right on an edge would fall between two faces.
      if (u < -1e-4 || v < -1e-4 || u + v > 1.0001) continue;
      const ay = positions[a + 1] ?? 0;
      const y = ay + u * ((positions[b + 1] ?? 0) - ay) + v * ((positions[c + 1] ?? 0) - ay);
      if (y <= found.y || y > below) continue;
      found.y = y;
      found.face = face;
      found.u = u;
      found.v = v;
      found.tile = entry.tile;
    }
  }
}
