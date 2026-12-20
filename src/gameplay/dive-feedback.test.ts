import { Scene, PerspectiveCamera } from 'three';
import { expect, it, vi } from 'vitest';
import { discoveryId, regionId, saveSlotId } from '../contracts';
import { TypedEventBus } from '../core';
import { DiveFeedback } from './dive-feedback';

it('confirms only new wet observations and clears on pause, load, expiry and exit', () => {
  const scene = new Scene(),
    bus = new TypedEventBus(),
    clock = { paused: false };
  let still = false;
  const feedback = new DiveFeedback(() => still);
  feedback.init({
    bus,
    clock,
    world: { sampleWater: () => ({ submerged: false, surfaceY: null, depth: 0, current: null }) },
    render: {
      camera: new PerspectiveCamera(),
      add: (object, layer) => {
        expect(layer).toBe('viewmodel');
        scene.add(object);
      },
      remove: (object) => scene.remove(object),
    },
  });
  const root = scene.getObjectByName(feedback.id);
  const bubbles = root?.getObjectByName('confirmation-bubbles');
  if (!root || !bubbles) throw new Error('Missing feedback');
  const record = () => {
    bus.emit('discovery:recorded', {
      discovery: discoveryId('test_under'),
      region: regionId('test_region'),
      playtimeSeconds: 1,
    });
    feedback.update(0.1);
  };
  record();
  expect(root.visible).toBe(false);
  bus.emit('player:medium-changed', { medium: 'water', depth: 1 });
  expect(root.visible).toBe(false);
  record();
  expect(root.visible && bubbles.visible).toBe(true);
  feedback.update(1.2);
  expect(root.visible).toBe(false);
  still = true;
  record();
  expect(root.visible).toBe(true);
  expect(bubbles.visible).toBe(false);
  clock.paused = true;
  feedback.update(0);
  expect(root.visible).toBe(false);
  clock.paused = false;
  record();
  bus.emit('save:loaded', { slot: saveSlotId('slot_1') });
  expect(root.visible).toBe(false);
  record();
  bus.emit('player:medium-changed', { medium: 'air', depth: 0 });
  expect(root.visible).toBe(false);
  const remove = vi.fn();
  root.addEventListener('removed', remove);
  feedback.dispose();
  feedback.dispose();
  expect(remove).toHaveBeenCalledOnce();
  expect(scene.children).toHaveLength(0);
});
