import { basinMarkers } from './basin-sites';
import { shelfPassages } from './shelf-passages';
import { CHUNK_SIZE } from './chunk-grid';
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
function stop(id: string, width: number): Section {
  const marker = basinMarkers.placements.find((m) => m.id === id);
  if (!marker) throw new Error('Missing trail marker ' + id);
  return [marker.position[0], marker.position[2], width];
}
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
  stop('basin_site_03', 1.2),
  [7, 46, 1],
  [5.4, 44, 1.13],
  [3.1, 42, 1.38],
  [1.35, 40, 1.2],
  [0, 38, 1.42],
  [-2.9, 34, 1.3],
  [-6.15, 30, 1.53],
  stop('basin_site_04', 1.7),
  [-10, 26, 1.48],
  [-12.7, 23, 1.52],
  [-14.4, 20, 1.25],
  [-16, 17, 1.58],
  stop('basin_site_08', 1.65),
  [-20.5, 10, 1.85],
] as const;

// The half-metre grid follows the same diagonal as each two-metre ground
// triangle, so it stays flush without displacing feet or adding collision.
export function makeApproach(chunk: Chunk, ground: TerrainMesh) {
  if (chunk.lod !== 'full') return undefined;
  if (chunk.x === 0 && chunk.z === 0)
    return strip(chunk, ground, approach, 0, 20, 'basin-trail', false);
  if (chunk.x === -1 && chunk.z === 0)
    return strip(chunk, ground, approach, -24, 0, 'basin-trail', false);
  const passage = shelfPassages.find(
    ({ position: [x, , z] }) =>
      Math.floor(x / CHUNK_SIZE) === chunk.x && Math.floor(z / CHUNK_SIZE) === chunk.z,
  );
  if (!passage) return undefined;
  const {
    position: [x, , z],
    name,
  } = passage;
  const lean = x < 0 ? 1 : -1;
  // Pale scoured sand under each roof. Flare and split into ripples in
  // the open water so the swimmer can recognise the edges from inside.
  const sections: Section[] = [
    [x - lean * 0.5, z + 7, 1.75],
    [x + lean * 0.25, z + 4, 1.3],
    [x, z, 1.05],
    [x + lean * 0.2, z - 3, 1.15],
    [x - lean * 0.15, z - 7, 0.9],
    [x, z - 10, 1.2],
    [x - lean * 0.45, z - 13, 1.65],
    [x + lean * 0.25, z - 17, 1.9],
  ];
  return strip(chunk, ground, sections, x - 4, x + 4, name + '-sand', true);
}

type Section = readonly [number, number, number];
function strip(
  chunk: Chunk,
  ground: TerrainMesh,
  profile: readonly Section[],
  left: number,
  right: number,
  name: string,
  wet: boolean,
) {
  const top = profile[0]?.[1],
    bottom = profile.at(-1)?.[1];
  if (top === undefined || bottom === undefined) throw new Error('Missing trail profile');
  const positions: number[] = [],
    colours: number[] = [],
    indices: number[] = [];
  const sand = new Color(wet ? 0xbdf8dc : 0xffe2a5);
  const gravel = new Color(wet ? 0x1f6058 : 0x783e29);
  const colour = new Color();
  const { smoothstep } = MathUtils;
  const columns = (right - left) * 2 + 1;
  const visible = (i: number) => (colours[4 * i + 3] ?? 0) > 0;
  let section = 1;
  for (let z = top; z >= bottom; z -= 0.5) {
    while (z < (profile[section]?.[1] ?? -Infinity)) section++;
    const a = profile[section - 1],
      b = profile[section];
    if (!a || !b) throw new RangeError('Missing approach width');
    const t = (a[1] - z) / (a[1] - b[1]);
    const centre = a[0] + t * (b[0] - a[0]);
    const width = a[2] + t * (b[2] - a[2]);
    const fade = smoothstep(z, bottom, bottom + 5) * (1 - smoothstep(z, top - 4, top));
    for (let k = 0; k < columns; k++) {
      const x = left + k / 2;
      const i = positions.length / 3;
      const grain = Math.sin(7.4 * x + z * 3.7) * Math.sin(1.3 * z - x);
      const distance = Math.abs(x - centre) / width + grain * 0.19;
      const edge = smoothstep(distance, 0.48, 1.05);
      colour.copy(sand).lerp(gravel, edge);
      const ripple = wet ? 0.65 + 0.35 * Math.cos(5 * z + Math.sin(x * 2)) : 1;
      const alpha =
        ripple * (0.48 + 0.17 * grain - 0.14 * edge) * fade * (1 - smoothstep(distance, 1, 1.75));
      colours.push(colour.r, colour.g, colour.b, alpha);
      const u = x - chunk.x * CHUNK_SIZE,
        v = z - chunk.z * CHUNK_SIZE;
      positions.push(x, groundHeight(ground, Math.min(u, CHUNK_SIZE - 1e-7), v), z);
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
    emissive: wet ? 0x427769 : 0x000000,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const mesh = new Mesh(geometry, material);
  mesh.name = name;
  return mesh;
}
