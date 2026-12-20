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

it('keeps the moving rig pose and selected tool while the shared model loads', async () => {
  const { kit, scene } = fixture();
  const tool = new Mesh();
  tool.name = 'held-receiver';
  scene.add(tool);
  kit.scanner.visible = false;
  kit.receiver.visible = true;
  kit.right.position.set(0.2, -0.2, -0.54);
  const wrist = kit.right.position.clone();
  await Promise.resolve();
  expect(kit.receiver.geometry).toBe(tool.geometry);
  expect(kit.receiver.parent).toBe(kit.right);
  expect(kit.right.position).toEqual(wrist);
  expect(kit.receiver.visible).toBe(true);
  expect(kit.scanner.visible).toBe(false);
  kit.dispose();
});
