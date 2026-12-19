import { BoxGeometry, Group, Mesh, MeshStandardMaterial, Scene, type Object3D } from 'three';
import { expect, it, vi } from 'vitest';
import { buildStudy } from '../../src/rendering/materials/study';

function fixture(fail = false) {
  const scene = new Scene();
  const source = new Group();
  const original = new Mesh(new BoxGeometry(), new MeshStandardMaterial());
  source.add(original);
  const dispose = vi.fn();
  original.material.addEventListener('dispose', dispose);
  original.geometry.addEventListener('dispose', dispose);
  const releases: ReturnType<typeof vi.fn>[] = [];
  const render = {
    add(object: Object3D) {
      scene.add(object);
    },
    remove(object: Object3D) {
      scene.remove(object);
    },
    assets: {
      async loadModel(url: string) {
        await Promise.resolve();
        if (fail && url.includes('stairs-lod1')) throw new Error('missing lease');
        const release = vi.fn();
        releases.push(release);
        return { asset: { scene: source }, release };
      },
      loadTexture() {
        throw new Error('Unexpected texture request');
      },
    },
  };
  return { scene, render, original, dispose, releases, source };
}

it('places independent copies and holds every lease until teardown', async () => {
  const { scene, render, original, dispose, releases, source } = fixture();
  const study = await buildStudy(render, () => {
    throw new Error('Unexpected fallback');
  });
  const placements: Object3D[] = [];
  scene.traverse((o) => {
    if (o instanceof Mesh && o.geometry === original.geometry) placements.push(o);
  });
  expect(placements.length).toBeGreaterThanOrEqual(16);
  expect(original.parent).toBe(source);
  expect(original.position.toArray()).toEqual([0, 0, 0]);
  expect(original.castShadow).toBe(false);
  expect(placements).not.toContain(original);
  study.setLevel(1);
  expect(releases.length).toBeGreaterThanOrEqual(16);
  for (const release of releases) expect(release).not.toHaveBeenCalled();
  study.dispose();
  study.dispose();
  for (const release of releases) expect(release).toHaveBeenCalledTimes(1);
  expect(dispose).not.toHaveBeenCalled();
  expect(scene.children).toHaveLength(0);
});

it('returns successful leases even after partial failure without falling back', async () => {
  const { scene, render, dispose, releases } = fixture(true);
  await expect(buildStudy(render)).rejects.toThrow('missing lease');
  expect(scene.children).toHaveLength(0);
  expect(releases.length).toBeGreaterThanOrEqual(15);
  for (const release of releases) expect(release).toHaveBeenCalledTimes(1);
  expect(dispose).not.toHaveBeenCalled();
});
