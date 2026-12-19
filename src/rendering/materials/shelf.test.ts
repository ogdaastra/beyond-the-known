import { InstancedMesh, Matrix4, PerspectiveCamera, Points, Scene, type Object3D } from 'three';
import { it, expect } from 'vitest';
import { TypedEventBus } from '../../core/event-bus';
import { attachShelf } from './shelf';

function setup() {
  const scene = new Scene();
  const camera = new PerspectiveCamera();
  camera.position.set(-48, -9, -40);
  const bus = new TypedEventBus();
  let floor: number | null = null;
  const art = attachShelf(
    bus,
    { camera, add: (o: Object3D) => scene.add(o), remove: (o: Object3D) => scene.remove(o) },
    { heightAt: () => floor },
  );
  const plants = scene.getObjectByName('shelf-funnels');
  const motes = scene.getObjectByName('shelf-drift');
  if (!(plants instanceof InstancedMesh) || !(motes instanceof Points))
    throw new Error('Missing garden');
  return {
    scene,
    camera,
    bus,
    plants: plants as InstancedMesh,
    motes: motes as Points,
    art,
    ground: (n: number | null) => {
      floor = n;
    },
  };
}
it('restores each colony at the latest resident floor without duplicates', () => {
  const { art, plants, scene, ground, bus } = setup();
  const chunk = '-1,-1';
  expect(plants.count).toBe(0);
  ground(-10);
  bus.emit('world:chunk-loaded', { chunk, lod: 'full' });
  bus.emit('world:chunk-loaded', { chunk, lod: 'low' });
  expect(plants.count).toBe(48);
  const m = new Matrix4();
  plants.getMatrixAt(4, m);
  expect(m.elements[13]).toBeCloseTo(-10.055, 4);
  expect(plants.geometry.index?.count).toBeLessThanOrEqual(300 * 3);
  ground(null);
  bus.emit('world:chunk-unloaded', { chunk });
  expect(plants.count).toBe(0);
  ground(-1);
  bus.emit('world:chunk-loaded', { chunk, lod: 'full' });
  expect(plants.count).toBe(0);
  art.dispose();
  expect(scene.children).toHaveLength(0);
  expect(bus.listenerCount('world:chunk-loaded')).toBe(0);
  expect(bus.listenerCount('player:medium-changed')).toBe(0);
});
it('keeps the drifting volume submerged, still when requested and hidden in air', () => {
  const { art, camera, bus, motes } = setup();
  const pos = motes.geometry.getAttribute('position');
  expect(motes.visible).toBe(false);
  bus.emit('player:medium-changed', { medium: 'water', depth: 9 });
  art.update(1, false);
  const initial = pos.getX(1);
  art.update(2, false);
  expect(pos.getX(1)).not.toBe(initial);
  art.update(2, true);
  const rest = pos.array.slice();
  art.update(10, true);
  expect(pos.array).toEqual(rest);
  camera.position.y = -0.15;
  art.update(11, true);
  for (let i = 0; i < pos.count; i++) expect(pos.getY(i)).toBeLessThan(0);
  bus.emit('player:medium-changed', { medium: 'air', depth: 0 });
  expect(motes.visible).toBe(false);
  art.dispose();
});
