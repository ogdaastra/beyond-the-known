import { InstancedMesh, Matrix4, PerspectiveCamera, Scene, type Object3D } from 'three';
import { expect, it } from 'vitest';
import { TypedEventBus } from '../../core/event-bus';
import { attachRuinsSeabed } from './ruins-seabed';

function setup() {
  const scene = new Scene();
  const camera = new PerspectiveCamera();
  camera.position.set(0, -14, -196);
  const bus = new TypedEventBus();
  let floor: number | null = null;
  const art = attachRuinsSeabed(
    bus,
    { add: (o: Object3D) => scene.add(o), remove: (o: Object3D) => scene.remove(o) },
    { heightAt: () => floor },
  );
  const plates = scene.getObjectByName('ruins-shelf-plates');
  const clusters = scene.getObjectByName('ruins-seabed-clusters');
  if (!(plates instanceof InstancedMesh) || !(clusters instanceof InstancedMesh))
    throw new Error('Missing ruins seabed dressing');
  return {
    scene,
    camera,
    bus,
    plates: plates as InstancedMesh,
    clusters: clusters as InstancedMesh,
    art,
    ground: (n: number | null) => {
      floor = n;
    },
  };
}

it('anchors shelf plates and seabed clusters on deep resident ground and cleans up cleanly', () => {
  const { art, plates, clusters, scene, ground, bus } = setup();
  const chunk = '0,-4';
  expect(plates.count).toBe(0);
  expect(clusters.count).toBe(0);

  ground(-16);
  bus.emit('world:chunk-loaded', { chunk, lod: 'full' });
  expect(plates.count).toBe(24);
  expect(clusters.count).toBe(72);

  const m = new Matrix4();
  plates.getMatrixAt(0, m);
  expect(m.elements[13]).toBeCloseTo(-16.04, 4);

  // Shallow or unloaded ground clears instances.
  ground(-2);
  bus.emit('world:chunk-loaded', { chunk, lod: 'full' });
  expect(plates.count).toBe(0);
  expect(clusters.count).toBe(0);

  ground(null);
  bus.emit('world:chunk-unloaded', { chunk });
  expect(plates.count).toBe(0);
  expect(clusters.count).toBe(0);

  art.dispose();
  expect(scene.children).toHaveLength(0);
  expect(bus.listenerCount('world:chunk-loaded')).toBe(0);
  expect(bus.listenerCount('world:chunk-unloaded')).toBe(0);
});

it('stands there before anybody arrives, so that swimming in never makes it appear', () => {
  const { art, plates, clusters, camera, ground, bus } = setup();
  art.update();
  expect(plates.visible).toBe(false);
  ground(-18);
  bus.emit('world:chunk-loaded', { chunk: '0,-4', lod: 'full' });

  for (const z of [-196, 40]) {
    camera.position.set(0, -14, z);
    art.update();
    expect(plates.visible).toBe(true);
    expect(clusters.visible).toBe(true);
  }

  art.dispose();
});
