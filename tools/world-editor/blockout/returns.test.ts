import { expect, it } from 'vitest';
import { DoubleSide, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { basinStones } from '../../../src/world/basin-sites';
import { shelfStones } from '../../../src/world/shelf-sites';
import { stoneBatch } from '../../../src/world/stone';
import { groundHeight, meshTerrain } from '../../../src/world/terrain/mesh';
import layout from '../../../public/streamed/world.json';
import { bake } from './basin';

it('keeps the shoulders of the swim lanes clear of rock and the actual floor in both directions', () => {
  const tiles = layout.tiles.map(({ x, z }) => ({
    x,
    z,
    mesh: meshTerrain(new Float32Array(bake(x, z).buffer), 'full'),
  }));
  const material = new MeshBasicMaterial({ side: DoubleSide });
  const { mesh } = stoneBatch([...basinStones, ...shelfStones], material, true);
  const ray = new Raycaster();
  for (const [x, z, end, y] of [
    [-60, -104, -132, -3],
    [0, -166, -179, -7.8],
    [-32, -176, -190, -11.5],
    [24, -196, -210, -18.5],
    [0, -180, -224, -10],
  ] as const) {
    for (const side of [-0.5, 0, 0.5]) {
      const u = x + side;
      for (let v = z; v >= end; v -= 0.25) {
        const tile = tiles.find((t) => t.x === Math.floor(u / 128) && t.z === Math.floor(v / 128));
        if (!tile) throw new Error('Missing tile');
        const bed = groundHeight(tile.mesh, u - tile.x * 128, v - tile.z * 128);
        expect(bed, [u, v].join(',')).toBeLessThan(y);
      }
      ray.far = z - end;
      for (const h of [y + 0.1, y + 0.9, y + 1.6]) {
        for (const sign of [1, -1]) {
          ray.set(new Vector3(u, h, sign > 0 ? end : z), new Vector3(0, 0, sign));
          expect(ray.intersectObject(mesh), [u, h, z, end].join(',')).toHaveLength(0);
        }
      }
    }
  }
  mesh.dispose();
  mesh.geometry.dispose();
  material.dispose();
});
