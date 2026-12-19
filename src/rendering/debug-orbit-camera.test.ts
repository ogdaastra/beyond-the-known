import { PerspectiveCamera } from 'three';
import { expect, it, vi } from 'vitest';
import type { GameServices } from '../contracts';
import { TypedEventBus } from '../core/event-bus';
import { createDebugOrbitCameraSystem } from './debug-orbit-camera';

it('holds a requested view until the player takes over and releases listeners', async () => {
  const bus = new TypedEventBus();
  const camera = new PerspectiveCamera();
  const setFocus = vi.fn();
  const orbit = createDebugOrbitCameraSystem();
  await orbit.init?.({ bus, render: { camera }, world: { setFocus } } as unknown as GameServices);
  orbit.update?.(1, 0);
  bus.emit('debug:teleport-requested', { position: [-4, 2, 10] });
  orbit.update?.(1, 0);
  expect(camera.position.toArray()).toEqual([-4, 3.65, 10]);
  expect(setFocus).toHaveBeenCalledWith([-4, 2, 10]);
  bus.emit('player:spawned', { position: [0, 0, 0] });
  camera.position.set(1, 2, 3);
  bus.emit('debug:teleport-requested', { position: [0, 0, 0] });
  orbit.update?.(1, 0);
  expect(camera.position.toArray()).toEqual([1, 2, 3]);
  expect(setFocus).toHaveBeenCalledOnce();
  orbit.dispose?.();
  expect(bus.listenerCount('debug:teleport-requested')).toBe(0);
  expect(bus.listenerCount('player:spawned')).toBe(0);
});
