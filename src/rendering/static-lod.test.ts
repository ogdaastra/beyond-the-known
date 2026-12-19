import { Group, Object3D, PerspectiveCamera } from 'three';
import { expect, it } from 'vitest';
import { QUALITY_PRESETS, type RenderService } from '../contracts';
import { TypedEventBus } from '../core/event-bus';
import { createStaticLod } from './static-lod';

function setup() {
  const render = { quality: QUALITY_PRESETS.medium } as RenderService;
  const bus = new TypedEventBus();
  const levels = [0, 40, 80].map((distance) => ({ distance, object: new Object3D() }));
  return { render, bus, levels };
}

it('selects one level in world space and keeps it across small distance reversals', () => {
  const services = setup();
  const lod = createStaticLod(services, services.levels);
  const camera = new PerspectiveCamera();
  const parent = new Group();
  parent.position.z = 15;
  parent.add(lod.root);
  parent.updateMatrixWorld();
  function select(distance: number) {
    camera.position.z = 15 + distance;
    camera.updateMatrixWorld();
    lod.root.update(camera);
    return services.levels.filter(({ object }) => object.visible).map(({ distance }) => distance);
  }
  expect(select(39)).toEqual([0]);
  expect(select(40)).toEqual([40]);
  expect(select(37)).toEqual([40]);
  expect(select(35)).toEqual([0]);
  expect(select(90)).toEqual([80]);
  services.bus.emit('engine:quality-changed', { preset: 'low' });
  expect(select(61)).toEqual([80]);
  expect(select(53)).toEqual([40]);
  services.bus.emit('engine:quality-changed', { preset: 'high' });
  expect(select(35)).toEqual([0]);
  camera.zoom = 2;
  expect(select(75)).toEqual([0]);
  lod.dispose();
  lod.dispose();
  services.bus.emit('engine:quality-changed', { preset: 'low' });
  expect(parent.children).toHaveLength(0);
  expect(lod.root.levels).toHaveLength(0);
  expect(services.levels.every(({ object }) => object.parent === null)).toBe(true);
});

it('rejects invalid input before mutating any placement', () => {
  const services = setup();
  const a = new Object3D(),
    b = new Object3D();
  const first = { object: a, distance: 0 };
  for (const distance of [0, -1, Infinity, NaN]) {
    expect(() => createStaticLod(services, [first, { object: b, distance }])).toThrow(RangeError);
  }
  expect(() => createStaticLod(services, [first, { object: a, distance: 1 }])).toThrow('distinct');
  const parent = new Group().add(b);
  expect(() => createStaticLod(services, [first, { object: b, distance: 1 }])).toThrow('detached');
  expect(a.parent).toBeNull();
  expect(b.parent).toBe(parent);
});
