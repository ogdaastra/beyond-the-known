import { Group, Mesh } from 'three';
import { it, expect, vi } from 'vitest';
import { makeFieldKit } from './field-kit';

function fixture() {
  const scene = new Group();
  const leg = new Mesh();
  leg.name = 'leg';
  scene.add(leg);
  const release = vi.fn();
  const kit = makeFieldKit({
    loadModel: () => Promise.resolve({ asset: { scene }, release }),
    loadTexture: vi.fn(),
  });
  return { kit, release, leg, scene };
}

it('instances one leased leg at two hip joints, keeping source ownership', async () => {
  const { kit, release, leg, scene } = fixture();
  await Promise.resolve();
  expect(kit.leftLeg.geometry).toBe(leg.geometry);
  expect(kit.rightLeg.geometry).toBe(leg.geometry);
  expect(kit.rightLeg.position.x).toBe(-kit.leftLeg.position.x);
  const disposed = vi.fn();
  leg.geometry.addEventListener('dispose', disposed);
  kit.dispose();
  kit.dispose();
  expect(leg.parent).toBe(scene);
  expect(disposed).not.toHaveBeenCalled();
  expect(release).toHaveBeenCalledOnce();
});

it('never installs a late model after shutdown', async () => {
  const { kit, release, leg } = fixture();
  kit.dispose();
  await Promise.resolve();
  expect(kit.leftLeg.geometry).not.toBe(leg.geometry);
  expect(release).toHaveBeenCalledOnce();
});
