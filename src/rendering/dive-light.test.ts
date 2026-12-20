import { it, expect } from 'vitest';
import { TypedEventBus } from '../core/event-bus';
import { puzzleId, saveSlotId } from '../contracts';
import { createDiveLight } from './dive-light';

const bounds = { min: [-16, -50, -80], max: [16, 0, -20] } satisfies Parameters<
  ReturnType<typeof createDiveLight>['bind']
>[0];

it('eases across the region boundary without needing an active control', () => {
  const light = createDiveLight();
  const { deepZone } = light.uniforms;
  light.bind(bounds, new TypedEventBus());
  light.focus(0, -18);
  expect(deepZone.value).toBe(0);
  light.focus(0, -25);
  expect(deepZone.value).toBeCloseTo(0.5);
  light.focus(0, -40);
  expect(deepZone.value).toBe(1);
  light.focus(16, -40);
  expect(deepZone.value).toBe(0);
  light.dispose();
});

it('ramps only the bound local accent over 2.5 s and honours restore, reduced motion and disposal', () => {
  const light = createDiveLight();
  const bus = new TypedEventBus();
  const id = puzzleId('test_bank');
  const { localLight } = light.uniforms;
  let active = false;
  light.bind(bounds, bus, [1, -24, -36], { id, active: () => active });
  bus.emit('puzzle:state-changed', { puzzle: puzzleId('unrelated'), state: 'solved' });
  light.advance(3);
  expect(localLight.value.toArray()).toEqual([1, -24, -36, 0]);
  const solve = () => {
    bus.emit('puzzle:state-changed', { puzzle: id, state: 'solved' });
  };
  solve();
  light.advance(1.25);
  expect(localLight.value.w).toBeCloseTo(0.5);
  light.advance(1.25);
  expect(localLight.value.w).toBe(1);
  const restore = () => {
    bus.emit('save:loaded', { slot: saveSlotId('test_slot') });
  };
  restore();
  expect(localLight.value.w).toBe(0);
  active = true;
  restore();
  expect(localLight.value.w).toBe(1);
  active = false;
  restore();
  light.reduce(true);
  solve();
  expect(localLight.value.w).toBe(1);
  light.dispose();
  restore();
  expect(localLight.value.w).toBe(1);
});
