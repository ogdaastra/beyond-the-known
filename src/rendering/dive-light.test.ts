import { it, expect } from 'vitest';
import { TypedEventBus } from '../core/event-bus';
import { puzzleId, saveSlotId } from '../contracts';
import { createDiveLight } from './dive-light';

const bounds = { min: [-40, -50, -100], max: [40, 0, -20] } satisfies Parameters<
  ReturnType<typeof createDiveLight>['bind']
>[0];

it('eases across the region boundary without needing an active control', () => {
  const light = createDiveLight();
  const { deepZone } = light.uniforms;
  light.bind(bounds, new TypedEventBus());
  light.focus(0, -18);
  expect(deepZone.value).toBe(0);
  light.focus(0, -32);
  expect(deepZone.value).toBeCloseTo(0.5);
  light.focus(0, -50);
  expect(deepZone.value).toBe(1);
  light.focus(40, -50);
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

it('holds once, leaves a local change and never replays a camera move on restore', () => {
  const light = createDiveLight();
  const bus = new TypedEventBus();
  const id = puzzleId('test_bank');
  const stage = light.uniforms.stageLight.value;
  let active = false;
  light.bind(bounds, bus, [1, -24, -36], { id, stage: true, active: () => active });
  const sample = (dt: number) => {
    light.advance(dt);
    light.focus(1, -36, -23);
    return stage.y;
  };
  active = true;
  const solve = () => {
    bus.emit('puzzle:state-changed', { puzzle: id, state: 'solved' });
  };
  solve();
  expect(sample(0)).toBe(0);
  expect(sample(1.5)).toBe(1);
  solve();
  expect(sample(1.5)).toBe(1);
  expect(sample(2)).toBe(0);
  expect(stage.x).toBe(1);
  light.focus(1, -76, -23);
  expect(stage.x).toBe(0);
  bus.emit('save:loaded', { slot: saveSlotId('test_slot') });
  expect(sample(2)).toBe(0);
  expect(stage.x).toBe(1);
  active = false;
  bus.emit('save:loaded', { slot: saveSlotId('test_slot') });
  light.reduce(true);
  solve();
  expect(sample(1.6)).toBe(0);
  expect(stage.x).toBe(1);
  light.dispose();
});
