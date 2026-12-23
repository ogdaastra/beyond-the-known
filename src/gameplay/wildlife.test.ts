import { Group, PerspectiveCamera, type Object3D } from 'three';
import { expect, it, vi } from 'vitest';
import type { RenderAssets } from '../contracts';
import { TypedEventBus } from '../core';
import { Wildlife } from './wildlife';

function habitat(assets?: RenderAssets) {
  const camera = new PerspectiveCamera();
  const bus = new TypedEventBus();
  const sound = vi.fn();
  bus.on('audio:cue', sound);
  const views: Object3D[] = [];
  const addCollider = vi.fn(() => ({ id: 1 }));
  const removeCollider = vi.fn();
  const world = { heightAt: (): number | null => 1 };
  const clock = { paused: false };
  const system = new Wildlife({ register: () => vi.fn() });
  system.init({
    clock,
    world,
    bus,
    content: { creature: () => undefined },
    physics: { addCollider, removeCollider },
    render: {
      ...(assets ? { assets } : {}),
      camera,
      add: (o) => {
        views.push(o);
      },
      remove: vi.fn(),
    },
  });
  const advance = (n: number) => {
    for (let i = 0; i < n; i++) system.fixedUpdate(1 / 60);
  };
  return { camera, clock, bus, sound, system, views, world, advance, addCollider, removeCollider };
}
it('reacts once, resumes in quiet and respects cooldown', () => {
  const { camera, sound, advance, views } = habitat();
  camera.position.set(105.6, 2.62, -52);
  advance(30);
  expect(sound).toHaveBeenCalledOnce();
  expect(views[1]?.position.y).toBeCloseTo(0.95);
  advance(320);
  expect(views[1]?.position.y).toBeCloseTo(1);
  camera.position.z = -51.9;
  advance(3);
  expect(sound).toHaveBeenCalledOnce();
  camera.position.z = -31;
  advance(180);
  camera.position.z = -52;
  advance(2);
  expect(sound).toHaveBeenCalledTimes(2);
});
it('moves on loaded ground, suspends while paused and releases sensors on unload', () => {
  const { advance, world, views, clock, system, addCollider, removeCollider } = habitat();
  advance(1);
  expect(addCollider).toHaveBeenCalledWith(
    expect.objectContaining({ sensor: true, group: 'creature' }),
  );
  clock.paused = true;
  advance(600);
  expect(views[0]?.position.z).toBe(-57.4);
  clock.paused = false;
  advance(320);
  expect(views[0]?.position.z).not.toBe(-57.4);
  world.heightAt = () => null;
  advance(1);
  expect(views.every((v) => !v.visible)).toBe(true);
  expect(removeCollider.mock.calls.length).toBe(addCollider.mock.calls.length);
  world.heightAt = () => 1;
  advance(1);
  system.dispose();
  expect(removeCollider.mock.calls.length).toBe(addCollider.mock.calls.length);
});
it('responds to a landing farther away and rejects steep travel', () => {
  const { advance, bus, camera, sound, world, views } = habitat();
  camera.position.set(105.6, 2.62, -49);
  advance(2);
  expect(sound).not.toHaveBeenCalled();
  bus.emit('player:movement-mode-changed', { previous: 'airborne', mode: 'walking' });
  advance(1);
  expect(sound).toHaveBeenCalledOnce();
  world.heightAt = vi.fn((x?: number) => (x === 103 ? 1 : 3));
  advance(320);
  expect(views[0]?.position.x).toBe(103);
});

it('shares both model leases and releases late results after teardown', async () => {
  const release = vi.fn();
  const scene = new Group();
  const loadModel = vi.fn(() => Promise.resolve({ asset: { scene }, release }));
  const assets = { loadModel, loadTexture: vi.fn() };
  const live = habitat(assets);
  await Promise.resolve();
  expect(loadModel).toHaveBeenCalledTimes(2);
  for (const view of live.views) {
    expect(view.getObjectsByProperty('name', 'wildlife-model')).toHaveLength(2);
  }
  expect(scene.parent).toBeNull();
  live.system.dispose();
  expect(release).toHaveBeenCalledTimes(2);
  const late = habitat(assets);
  late.system.dispose();
  await Promise.resolve();
  expect(release).toHaveBeenCalledTimes(4);
  expect(late.views[0]?.getObjectByName('wildlife-model')).toBeUndefined();
});
