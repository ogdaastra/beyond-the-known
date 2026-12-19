import { readFileSync } from 'node:fs';
import { Box3, Mesh, Raycaster, Vector3 } from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { it, expect } from 'vitest';
import { kit } from './kit';

const dimensions = [
  ['pillar-split', 1, 4, 1],
  ['pillar-spire', 1, 6, 1],
  ['slab-bridge', 4, 0.5, 2],
  ['slab-deck', 4, 0.5, 4],
  ['arch-bay', 4, 4, 1, 2.5, 2.5],
  ['arch-span', 8, 6, 1, 6, 3.5],
  ['doorway', 3, 3.5, 1, 1.5, 2.25],
  ['stairs', 2, 2, 4],
] as const;
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

for (const row of dimensions) {
  const [id, w, h, d, clearWidth, clearHeight] = row;
  it(id + ' keeps its footprint and passage across both LODs', async () => {
    let previous = 5001;
    for (const level of ['lod0', 'lod1']) {
      const name = id + '-' + level;
      expect(kit.filter((item) => item.name === name)).toHaveLength(1);
      const bytes = readFileSync('assets/models/modular/' + name + '.glb');
      const { scene } = await loader.parseAsync(Uint8Array.from(bytes).buffer, '');
      expect(scene.children).toHaveLength(1);
      const mesh = scene.children[0];
      if (!(mesh instanceof Mesh)) throw new Error('Expected mesh');
      expect(mesh.name).toBe(name);
      const geometry = (mesh as Mesh).geometry;
      const triangles = geometry.getAttribute('position').count / 3;
      expect(triangles).toBeLessThan(previous);
      previous = triangles;
      const bounds = new Box3().setFromObject(scene);
      expect(bounds.min.toArray()).toEqual([-w / 2, 0, -d / 2]);
      expect(bounds.max.toArray()).toEqual([w / 2, h, d / 2]);
      if (clearWidth && clearHeight) {
        for (const x of [-clearWidth / 2 + 0.01, 0, clearWidth / 2 - 0.01]) {
          const ray = new Raycaster(new Vector3(x, clearHeight - 0.01, 2), new Vector3(0, 0, -1));
          expect(ray.intersectObject(scene)).toHaveLength(0);
          ray.ray.origin.y = 0.01;
          expect(ray.intersectObject(scene)).toHaveLength(0);
        }
      }
      if (id === 'stairs') {
        for (let i = 0; i < 10; i++) {
          const ray = new Raycaster(new Vector3(0, 3, 1.8 - i * 0.4), new Vector3(0, -1, 0));
          expect(ray.intersectObject(scene)[0]?.point.y).toBeCloseTo((i + 1) * 0.2, 5);
        }
      }
    }
  });
}
