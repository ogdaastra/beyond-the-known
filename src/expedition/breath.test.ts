import { PerspectiveCamera } from 'three';
import { expect, it } from 'vitest';
import type { GameServices } from '../contracts';
import { Breath } from './breath';

const STEP = 0.05;

function diver() {
  const breaths: string[] = [];
  const listeners = new Map<string, (event: never) => void>();
  const breath = new Breath(
    () => false,
    () => false,
    (out) => breaths.push(out ? 'out' : 'in'),
  );
  breath.init({
    bus: {
      on: (name: string, listener: (event: never) => void) => {
        listeners.set(name, listener);
        return () => undefined;
      },
    },
    clock: { paused: false },
    render: { camera: new PerspectiveCamera(), add: () => undefined, remove: () => undefined },
    world: { sampleWater: () => ({ depth: 9, surfaceY: 9 }) },
  } as unknown as GameServices);
  const run = (seconds: number) => {
    for (let t = 0; t < seconds; t += STEP) breath.update(STEP);
  };
  const tell = (name: string, event: object) => listeners.get(name)?.(event as never);
  tell('player:medium-changed', { medium: 'water' });
  return { breath, breaths, run, tell };
}

it('stops on a full chest when something takes it away, and goes on with a breath out', () => {
  const { breath, breaths, run } = diver();
  run(20);
  expect(breaths).toContain('in');
  breaths.length = 0;
  breath.stop(2.4);
  run(2.2);
  expect(breaths).toEqual([]);
  expect(breath.lungs.held).toBe(true);
  expect(breath.lungs.phase).toBeGreaterThan(0.8);
  run(0.3);
  expect(breaths).toEqual(['out']);
  expect(breath.lungs.held).toBe(false);
  run(4);
  expect(breaths).toEqual(['out', 'in']);
});

it('lets them hold it on purpose instead', () => {
  const { breath, breaths, run, tell } = diver();
  breath.stop(2.4);
  tell('player:breath-held', { held: true, lost: false, used: 0 });
  breaths.length = 0;
  run(10);
  expect(breaths).toEqual([]);
  tell('player:breath-held', { held: false, lost: false, used: 0.4 });
  expect(breaths).toEqual(['out']);
});

it('gets no air in before a scream is out', () => {
  const { breath, breaths, run } = diver();
  run(3);
  breaths.length = 0;
  breath.shout(1.5);
  run(1.45);
  expect(breaths).toEqual([]);
  run(1);
  expect(breaths).toEqual(['in']);
});

it('neither breathes nor lets anything go once there is no air left', () => {
  const { breath, breaths, run } = diver();
  breath.choke(true);
  breaths.length = 0;
  breath.stop(1);
  breath.shout(2);
  run(20);
  expect(breaths).toEqual([]);
  expect(breath.lungs.held).toBe(true);
  breath.choke(false);
  run(3);
  // The gasp was the breath in.
  expect(breaths[0]).toBe('out');
});
