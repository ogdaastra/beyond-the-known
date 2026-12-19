import { readFile } from 'node:fs/promises';
import { Scene, Mesh, type Object3D } from 'three';
import { expect, it, vi } from 'vitest';
import { buildStudy } from '../../src/rendering/materials/study';

function renderer(scene: Scene) {
  return {
    add(object: Object3D) {
      scene.add(object);
    },
    remove(object: Object3D) {
      scene.remove(object);
    },
  };
}

async function read(url: string) {
  const file = url.split('?')[0];
  if (!file?.startsWith('/assets/models/modular/')) throw new Error('Unexpected URL ' + url);
  return Uint8Array.from(await readFile('.' + file)).buffer;
}

it('switches the eight real meshes together and releases shared geometry once', async () => {
  const scene = new Scene();
  const study = await buildStudy(renderer(scene), read);
  function visible() {
    const pieces: Mesh[] = [];
    scene.traverseVisible((o) => {
      if (o instanceof Mesh && /-lod[01]$/.test(o.name)) pieces.push(o as Mesh);
    });
    return pieces;
  }
  const near = visible();
  expect(near).toHaveLength(8);
  expect(near.every((p) => p.name.endsWith('-lod0'))).toBe(true);
  const surfaces = near.map((piece) => piece.material);
  expect(new Set(surfaces).size).toBe(1);
  study.setLevel(1);
  const far = visible();
  expect(far).toHaveLength(8);
  for (const mesh of far) {
    expect(mesh.name).toMatch(/-lod1$/);
    expect(mesh.position).toEqual(
      near.find((n) => n.name === mesh.name.replace('lod1', 'lod0'))?.position,
    );
  }
  const released = vi.fn();
  (scene.getObjectByName('pillar-spire-lod1') as Mesh).geometry.addEventListener(
    'dispose',
    released,
  );
  study.dispose();
  study.dispose();
  expect(scene.children).toHaveLength(0);
  expect(released).toHaveBeenCalledTimes(1);
});

it('does not attach a partial scene if one download fails', async () => {
  const scene = new Scene();
  await expect(
    buildStudy(renderer(scene), async (url) => {
      if (url.includes('stairs-lod1')) throw new Error('missing file');
      return read(url);
    }),
  ).rejects.toThrow('missing file');
  expect(scene.children).toHaveLength(0);
});

it('switches the three plant forms with the kit and releases their batches once', async () => {
  const scene = new Scene();
  const study = await buildStudy(renderer(scene), read);
  function active() {
    const result: Mesh[] = [];
    scene.traverseVisible((child) => {
      if (child instanceof Mesh && child.name.startsWith('coastal-')) result.push(child as Mesh);
    });
    return result;
  }
  const near = active();
  expect(near).toHaveLength(3);
  study.setLevel(1);
  const far = active();
  expect(far.map((b) => b.name)).toEqual(near.map((b) => b.name));
  const release = vi.fn();
  for (const batch of [...near, ...far]) batch.geometry.addEventListener('dispose', release);
  study.dispose();
  expect(release).toHaveBeenCalledTimes(6);
});
