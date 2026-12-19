import type { ChunkLod } from '../../contracts';
import { CHUNK_SIZE } from '../chunk-grid';

const PITCH = 2;
const CELLS = CHUNK_SIZE / PITCH;
const PADDED = CELLS + 3;

export interface TerrainMesh {
  readonly positions: Float32Array<ArrayBuffer>;
  readonly normals: Float32Array<ArrayBuffer>;
  readonly indices: Uint32Array<ArrayBuffer>;
}

/** Worker kernel. The caller supplies the authored grid plus one neighbour sample per edge. */
export function meshTerrain(heights: Float32Array, lod: ChunkLod): TerrainMesh {
  if (heights.length !== PADDED * PADDED) throw new Error('Expected a 67 × 67 height tile');
  for (const height of heights) {
    if (!Number.isFinite(height) || Math.abs(height) > 512)
      throw new Error('Invalid terrain height');
  }
  const stride = lod === 'full' ? 1 : 4;
  const side = CELLS / stride;
  const fans = stride === 1 ? 0 : 4 * (side - 1);
  const extra = 4 * side * (stride - 1);
  const vertices = (side + 1) ** 2 + fans + extra;
  // Each fan replaces two triangles with four, plus one per extra edge sample.
  const triangles = 2 * side ** 2 + 2 * fans + extra;
  const positions = new Float32Array(vertices * 3);
  const normals = new Float32Array(vertices * 3);
  const indices = new Uint32Array(triangles * 3);
  const lookup = new Uint16Array(PADDED * PADDED);
  let vertexCount = 0;
  let cursor = 0;

  function sample(i: number): number {
    const value = heights[i];
    if (value === undefined) throw new Error('Missing height sample');
    return value;
  }

  function vertex(x: number, z: number): number {
    const i = (z + 1) * PADDED + x + 1;
    const existing = lookup[i];
    if (existing) return existing - 1;
    const id = vertexCount++;
    lookup[i] = id + 1;
    const offset = id * 3;
    positions[offset] = x * PITCH;
    positions[offset + 1] = sample(i);
    positions[offset + 2] = z * PITCH;
    // The same full-pitch stencil on both sides also prevents a lighting seam.
    const nx = sample(i - 1) - sample(i + 1);
    const nz = sample(i - PADDED) - sample(i + PADDED);
    const ny = 2 * PITCH;
    const length = Math.hypot(nx, ny, nz);
    normals[offset] = nx / length;
    normals[offset + 1] = ny / length;
    normals[offset + 2] = nz / length;
    return id;
  }

  function face(a: number, b: number, c: number): void {
    indices[cursor++] = a;
    indices[cursor++] = b;
    indices[cursor++] = c;
  }

  function fanSide(
    centre: number,
    x: number,
    z: number,
    dx: number,
    dz: number,
    edge: boolean,
  ): void {
    const step = edge ? 1 : stride;
    for (let i = 0; i < stride; i += step) {
      face(
        centre,
        vertex(x + dx * i, z + dz * i),
        vertex(x + dx * (i + step), z + dz * (i + step)),
      );
    }
  }

  for (let z = 0; z < CELLS; z += stride) {
    for (let x = 0; x < CELLS; x += stride) {
      const east = x + stride;
      const south = z + stride;
      if (stride > 1 && (x === 0 || z === 0 || east === CELLS || south === CELLS)) {
        // Subdivide only the outside sides, including both sides at corners.
        const centre = vertex(x + stride / 2, z + stride / 2);
        fanSide(centre, x, z, 0, 1, x === 0);
        fanSide(centre, x, south, 1, 0, south === CELLS);
        fanSide(centre, east, south, 0, -1, east === CELLS);
        fanSide(centre, east, z, -1, 0, z === 0);
      } else {
        const sw = vertex(x, south);
        const ne = vertex(east, z);
        face(vertex(x, z), sw, ne);
        face(ne, sw, vertex(east, south));
      }
    }
  }
  return { positions, normals, indices };
}

/** Full meshes emit [NW, SW, NE, NE, SW, SE] per row-major cell. */
export function groundHeight(mesh: TerrainMesh, x: number, z: number): number {
  const i = Math.floor(x / PITCH);
  const j = Math.floor(z / PITCH);
  const u = x / PITCH - i;
  const v = z / PITCH - j;
  const start = (j * CELLS + i) * 6;
  const sw = vertexHeight(mesh, start + 1);
  const ne = vertexHeight(mesh, start + 2);
  if (u + v <= 1) return vertexHeight(mesh, start) * (1 - u - v) + sw * v + ne * u;
  return vertexHeight(mesh, start + 5) * (u + v - 1) + sw * (1 - u) + ne * (1 - v);
}

function vertexHeight(mesh: TerrainMesh, index: number): number {
  const vertex = mesh.indices[index];
  const y = vertex === undefined ? undefined : mesh.positions[vertex * 3 + 1];
  if (y === undefined) throw new RangeError('Missing ground vertex');
  return y;
}
