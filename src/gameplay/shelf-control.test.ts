import { Group, PerspectiveCamera } from 'three';
import { it, expect, vi } from 'vitest';
import { TypedEventBus } from '../core';
import { entityId, type EntityId } from '../contracts';
import { puzzleSave } from './puzzle-save';
import { ShelfControl } from './shelf-control';

function setup() {
  const bus = new TypedEventBus();
  const scene = new Group();
  const clock = { paused: false };
  const live = new Set<number>();
  const targets: EntityId[] = [];
  const solve = vi.fn(() => []);
  const save = vi.fn();
  const release = vi.fn();
  bus.on('save:requested', save);
  const control = new ShelfControl(
    [0, 0, 0],
    {
      register: (target) => {
        targets.push(target);
        return release;
      },
    },
    () => false,
  );
  let next = 0;
  control.init({
    bus,
    clock,
    render: {
      camera: new PerspectiveCamera(),
      add: (item) => {
        scene.add(item);
      },
      remove: (item) => {
        scene.remove(item);
      },
    },
    physics: {
      addCollider: () => {
        const id = ++next;
        live.add(id);
        return { id };
      },
      removeCollider: ({ id }) => {
        expect(live.delete(id)).toBe(true);
      },
    },
    discovery: { notifyPuzzleSolved: solve },
  });
  const use = (index: number) => {
    bus.emit('interaction:performed', {
      target: targets[index] ?? entityId('unknown'),
      verb: 'use',
    });
  };
  const state = puzzleSave([control.binding()]);
  const panel = scene.getObjectByName('shelf-panel');
  if (!panel) throw new Error('Missing panel');
  return { clock, live, solve, save, use, state, panel, control, release };
}

it('restores partial progress and open geometry without new awards or saves', () => {
  const { clock, live, solve, save, use, state, panel, control, release } = setup();
  const reveal = panel.parent?.getObjectByName('shelf-reveal');
  expect(reveal?.visible).toBe(false);
  const closed = state.capture();
  use(9);
  use(1);
  const partial = state.capture();
  use(1);
  expect(state.capture()).toEqual(closed);
  state.restore(partial);
  expect(solve).not.toHaveBeenCalled();
  use(0);
  const solved = state.capture();
  expect(solve).toHaveBeenCalledOnce();
  clock.paused = true;
  control.update(2);
  expect(panel.position.y).toBe(0);
  clock.paused = false;
  control.update(0.5);
  expect(panel.position.y).toBeLessThan(0);
  expect(reveal?.visible).toBe(true);
  expect(reveal?.position.y).toBeLessThan(0);
  state.restore(closed);
  expect(reveal?.visible).toBe(false);
  control.update(2);
  expect(panel.visible).toBe(true);
  expect(panel.position.y).toBe(0);
  expect(live.size).toBe(4);
  state.restore(solved);
  expect(reveal?.visible).toBe(true);
  expect(reveal?.position.y).toBeCloseTo(0);
  use(1);
  expect(panel.visible).toBe(false);
  expect(live.size).toBe(3);
  expect(save).toHaveBeenCalledTimes(3);
  expect(solve).toHaveBeenCalledOnce();
  state.restore({});
  expect(state.capture()).toEqual(closed);
  expect(live.size).toBe(4);
  control.dispose();
  control.dispose();
  use(1);
  expect(save).toHaveBeenCalledTimes(3);
  expect(release).toHaveBeenCalledTimes(2);
  expect(live.size).toBe(0);
});

it('keeps the refuge on the approach side within reach of the streams', () => {
  const { control, panel } = setup();
  expect(control.inAirStream([2.1, 0.5, 0])).toBe(true);
  for (const point of [
    [-0.8, 0, 0],
    [1, 3.2, 0],
    [1, 0, 3],
    [3, 0, 0],
  ] as const)
    expect(control.inAirStream(point)).toBe(false);
  control.update(0.05);
  expect(panel.parent?.getObjectByName('vent-plumes')?.visible).toBe(true);
  control.dispose();
});
