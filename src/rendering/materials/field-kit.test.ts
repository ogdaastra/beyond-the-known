import { Group, Mesh } from 'three';
import { it, expect, vi } from 'vitest';
import { makeFieldKit } from './field-kit';

function fixture() {
  const scene = new Group();
  const suit = new Mesh();
  suit.name = 'suit';
  scene.add(suit);
  const release = vi.fn();
  const kit = makeFieldKit({
    loadModel: () => Promise.resolve({ asset: { scene }, release }),
    loadTexture: vi.fn(),
  });
  const worn = kit.body.getObjectByName('suit') as Mesh;
  return { kit, release, suit, worn, scene };
}

it('puts on the leased suit, keeping source ownership', async () => {
  const { kit, release, suit, worn, scene } = fixture();
  await Promise.resolve();
  expect(worn.geometry).toBe(suit.geometry);
  const disposed = vi.fn();
  suit.geometry.addEventListener('dispose', disposed);
  kit.dispose();
  kit.dispose();
  expect(suit.parent).toBe(scene);
  expect(disposed).not.toHaveBeenCalled();
  expect(release).toHaveBeenCalledOnce();
});

it('never installs a late model after shutdown', async () => {
  const { kit, release, suit, worn } = fixture();
  kit.dispose();
  await Promise.resolve();
  expect(worn.geometry).not.toBe(suit.geometry);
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
