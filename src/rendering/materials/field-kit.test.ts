import { Group, Mesh } from 'three';
import { it, expect, vi } from 'vitest';
import { makeFieldKit } from './field-kit';

function fixture() {
  const scene = new Group();
  const tool = new Mesh();
  tool.name = 'held-scanner';
  scene.add(tool);
  const release = vi.fn();
  const kit = makeFieldKit({
    loadModel: () => Promise.resolve({ asset: { scene }, release }),
    loadTexture: vi.fn(),
  });
  return { kit, release, tool, held: kit.scanner, scene };
}

it('takes up the leased tool, keeping source ownership', async () => {
  const { kit, release, tool, held, scene } = fixture();
  await Promise.resolve();
  expect(held.geometry).toBe(tool.geometry);
  const disposed = vi.fn();
  tool.geometry.addEventListener('dispose', disposed);
  kit.dispose();
  kit.dispose();
  expect(tool.parent).toBe(scene);
  expect(disposed).not.toHaveBeenCalled();
  expect(release).toHaveBeenCalledOnce();
});

it('never installs a late model after shutdown', async () => {
  const { kit, release, tool, held } = fixture();
  kit.dispose();
  await Promise.resolve();
  expect(held.geometry).not.toBe(tool.geometry);
  expect(release).toHaveBeenCalledOnce();
});

it('keeps a tool in the hand that holds it while the shared model loads', async () => {
  const { kit, scene } = fixture();
  const tool = new Mesh();
  tool.name = 'held-receiver';
  scene.add(tool);
  const hand = new Group();
  hand.add(kit.receiver);
  kit.receiver.visible = true;
  await Promise.resolve();
  expect(kit.receiver.geometry).toBe(tool.geometry);
  expect(kit.receiver.parent).toBe(hand);
  expect(kit.receiver.visible).toBe(true);
  kit.dispose();
});
