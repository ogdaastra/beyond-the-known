import { PerspectiveCamera, Points, Scene, type Object3D, type BufferGeometry } from 'three';
import { it, expect } from 'vitest';
import { TypedEventBus } from '../../core/event-bus';
import { attachDrift } from './drift';

it('keeps the drifting volume submerged, still when requested and hidden in air', () => {
  const scene = new Scene();
  const camera = new PerspectiveCamera();
  camera.position.set(-48, -9, -40);
  const bus = new TypedEventBus();
  const art = attachDrift(bus, {
    camera,
    add: (o: Object3D) => scene.add(o),
    remove: (o: Object3D) => scene.remove(o),
  });
  const motes = scene.getObjectByName('sea-drift');
  if (!(motes instanceof Points)) throw new Error('Missing drift');
  const { geometry } = motes as Points<BufferGeometry>;
  const pos = geometry.getAttribute('position');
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
  expect(scene.children).toHaveLength(0);
  expect(bus.listenerCount('player:medium-changed')).toBe(0);
});
