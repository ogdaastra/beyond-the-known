import { expect, it, vi } from 'vitest';
import type { GameServices } from '../contracts';
import { Ears } from './ears';

function diver() {
  const state = { depth: 0, dry: false, shut: 0 };
  const listeners = new Map<string, (event: never) => void>();
  const play = vi.fn();
  const ears = new Ears(
    {
      ears: (shut: number) => {
        state.shut = shut;
      },
      play,
      remark: vi.fn(),
    },
    () => state.dry,
  );
  ears.init({
    bus: {
      on: (name: string, listener: (event: never) => void) => {
        listeners.set(name, listener);
        return vi.fn();
      },
    },
    clock: { paused: false },
    render: { camera: { position: { x: 0, y: 0, z: 0 } } },
    world: { sampleWater: () => ({ depth: state.depth }) },
  } as unknown as GameServices);
  const run = (seconds: number, each: (t: number) => void = () => undefined) => {
    for (let t = 0; t < seconds; t += 1 / 60) {
      each(t);
      ears.update(1 / 60);
    }
  };
  const head = (medium: 'air' | 'water', around?: number) => {
    listeners.get('player:medium-changed')?.({ medium, depth: 0, around } as never);
  };
  run(0.2);
  return { ears, state, play, run, head };
}

it('shuts both ears on the way under and on the way out, for about a second', () => {
  const { state, run, head } = diver();
  expect(state.shut).toBe(0);
  head('water');
  run(0.05);
  expect(state.shut).toBeGreaterThan(0.7);
  run(2.5);
  expect(state.shut).toBe(0);
  head('air');
  run(0.4);
  expect(state.shut).toBeGreaterThan(0.8);
  run(2.5);
  expect(state.shut).toBe(0);
});

it('keeps the water in them until a lock has drained past them, and not only shut', () => {
  const { state, run, head } = diver();
  head('water');
  run(3);
  state.dry = true;
  head('water', 12);
  run(0.3);
  expect(state.shut).toBe(0);
  head('air', 12);
  run(0.3);
  expect(state.shut).toBeGreaterThan(0.8);
  run(2.5);
  expect(state.shut).toBe(0);
});

it('presses on them on the way down until they swallow, less and less often', () => {
  const { state, play, run } = diver();
  let most = 0;
  const swallows: number[] = [];
  run(90, (t) => {
    state.depth = t;
    most = Math.max(most, state.shut);
    if (play.mock.calls.length > swallows.length) swallows.push(t);
  });
  expect(most).toBeGreaterThan(0.35);
  expect(most).toBeLessThan(0.6);
  expect(swallows).toHaveLength(4);
  const [a = 0, b = 0, c = 0, d = 0] = swallows;
  expect(b - a).toBeLessThan(c - b);
  expect(c - b).toBeLessThan(d - c);
  // Nothing on the way up, and nothing once they stay where they are.
  run(60, (t) => (state.depth = Math.max(5, 90 - 2 * t)));
  expect(play).toHaveBeenCalledTimes(4);
  run(4);
  expect(state.shut).toBe(0);
});

it('leaves somebody in a hull alone, and somebody who is put down far below', () => {
  const { state, play, run } = diver();
  state.dry = true;
  run(20, (t) => (state.depth = 4 * t));
  expect(state.shut).toBe(0);
  state.dry = false;
  run(2);
  expect(state.shut).toBe(0);
  expect(play).not.toHaveBeenCalled();
});

it('is dull for a few seconds after a blow', () => {
  const { ears, state, run } = diver();
  ears.struck(1);
  run(0.5);
  expect(state.shut).toBeGreaterThan(0.75);
  run(7);
  expect(state.shut).toBeLessThan(0.02);
});
