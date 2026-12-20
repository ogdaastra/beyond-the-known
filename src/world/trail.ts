import type { Chunk } from './chunk-grid';
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  MathUtils,
  Mesh,
  MeshLambertMaterial,
} from 'three';
import { groundHeight, type TerrainMesh } from './terrain/mesh';

// Cross-sections of the worn sand. X, Z and half-width in metres, walking
// downhill. The open middle bends away from the rocks on alternate sides.
const approach = [
  [16, 82, 1.9],
  [15.8, 78, 1.55],
  [14, 74, 1.85],
  [14, 71, 1.5],
  [12, 66, 1.85],
  [11, 63, 1.35],
  [11.3, 60, 1.6],
  [10.6, 57, 1.85],
  [8.3, 52, 1.55],
  [8, 48, 1.2],
  [7, 46, 1],
] as const;

// The half-metre grid follows the same diagonal as each two-metre ground
// triangle, so it stays flush without displacing feet or adding collision.
export function makeApproach(chunk: Chunk, ground: TerrainMesh) {
  if (chunk.x !== 0 || chunk.z !== 0 || chunk.lod !== 'full') return undefined;
  const positions: number[] = [],
    colours: number[] = [],
    indices: number[] = [];
  const sand = new Color(0xffe2a5);
  const gravel = new Color(0x783e29);
  const colour = new Color();
  const { smoothstep } = MathUtils;
  const columns = 33;
  const visible = (i: number) => (colours[4 * i + 3] ?? 0) > 0;
  let section = 1;
  for (let z = 82; z >= 46; z -= 0.5) {
    while (z < (approach[section]?.[1] ?? -Infinity)) section++;
    const a = approach[section - 1],
      b = approach[section];
    if (!a || !b) throw new RangeError('Missing approach width');
    const t = (a[1] - z) / (a[1] - b[1]);
    const centre = a[0] + t * (b[0] - a[0]);
    const width = a[2] + t * (b[2] - a[2]);
    const fade = smoothstep(z, 46, 51) * (1 - smoothstep(z, 78, 82));
    for (let k = 0; k < columns; k++) {
      const x = 4 + k / 2;
      const i = positions.length / 3;
      const grain = Math.sin(7.4 * x + z * 3.7) * Math.sin(1.3 * z - x);
      const distance = Math.abs(x - centre) / width + grain * 0.19;
      const edge = smoothstep(distance, 0.48, 1.05);
      colour.copy(sand).lerp(gravel, edge);
      const alpha =
        (0.48 + 0.17 * grain - 0.14 * edge) * fade * (1 - smoothstep(distance, 1, 1.75));
      colours.push(colour.r, colour.g, colour.b, alpha);
      positions.push(x, groundHeight(ground, x, z), z);
      if (k && i >= columns) {
        const nw = i - 1,
          sw = nw - columns;
        // Discard fully transparent triangles outside the track.
        if (visible(nw) || visible(sw) || visible(i) || visible(sw + 1))
          indices.push(nw, sw, i, i, sw, sw + 1);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(colours), 4));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const material = new MeshLambertMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const mesh = new Mesh(geometry, material);
  mesh.name = 'basin-trail';
  return mesh;
}
