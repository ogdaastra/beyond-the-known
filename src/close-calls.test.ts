import { expect, it, vi } from 'vitest';
import { CloseCalls } from './close-calls';
import type { GameServices, Looming, Vec3 } from './contracts';

const STEP = 0.1;

function dive() {
  const listeners = new Map<string, (event: never) => void>();
  const state = { at: [0, -20, 0] as Vec3, all: [] as Looming[] };
  const calls = new CloseCalls(() => state.all);
  calls.init({
    bus: {
      on: (name: string, listener: (event: never) => void) => {
        listeners.set(name, listener);
        return vi.fn();
      },
    },
    clock: { paused: false },
    render: { camera: { position: { toArray: () => state.at } } },
  } as unknown as GameServices);
  const run = (seconds: number) => {
    for (let t = 0; t < seconds; t += STEP) calls.update(STEP);
  };
  const go = (at: Vec3, seconds = 1) => {
    state.at = at;
    run(seconds);
    return calls.fear(at);
  };
  const strike = (far: number, mood: Looming['mood'] = 'striking') => {
    state.all = [{ at: [far, -20, 0], far, hush: [60, 20], mood, minds: true }];
    run(1);
  };
  const fall = (strain: string, position: Vec3) => {
    listeners.get('survival:collapsed')?.({ strain, position } as never);
  };
  return { calls, state, go, strike, fall, run };
}
const there: Vec3 = [0, -20, 0];
const away: Vec3 = [300, -20, 0];

it('remembers where something nearly had them, once they come back', () => {
  const { state, go, strike } = dive();
  strike(4);
  state.all = [];
  // They are still there. What they feel now is what really happened.
  expect(go(there, 5)).toBe(0);
  expect(go(away)).toBe(0);
  expect(go([60, -20, 0])).toBe(0);
  const near = go([30, -20, 0]);
  expect(near).toBeGreaterThan(0.05);
  expect(go(there)).toBeGreaterThan(near);
  expect(go(there)).toBeLessThanOrEqual(0.4);
});

it('makes nothing of an animal that never came close, or only passed by', () => {
  const { state, go, strike } = dive();
  strike(45);
  strike(8, 'calm');
  strike(8, 'warning');
  state.all = [];
  go(there, 5);
  go(away);
  expect(go(there)).toBe(0);
});

it('remembers a blow better than a miss', () => {
  const miss = dive();
  miss.strike(15);
  const blow = dive();
  blow.strike(15);
  blow.calls.shock('blow');
  for (const { state, go } of [miss, blow]) {
    state.all = [];
    go(there, 5);
    go(away);
  }
  expect(blow.go(there)).toBeGreaterThan(miss.go(there));
  // Rock hits nobody on purpose.
  const bump = dive();
  bump.calls.shock('hull');
  bump.go(there, 5);
  bump.go(away);
  expect(bump.go(there)).toBe(0);
});

it('calms down there, and after some visits lets go of it', () => {
  const { fall, go } = dive();
  fall('air', there);
  const first = go(there);
  expect(first).toBeGreaterThan(0.35);
  expect(go(there, 70)).toBe(0);
  let visits = 1;
  while (visits < 20) {
    go(away);
    if (!go(there, 10)) break;
    visits++;
  }
  expect(visits).toBeGreaterThan(2);
  expect(visits).toBeLessThan(7);
});

it('is not afraid of where they were hungry', () => {
  const { fall, go } = dive();
  fall('hunger', there);
  go(away);
  expect(go(there)).toBe(0);
});

it('goes with the save, changes nothing by saving, and a rewind takes it back', () => {
  const { calls, fall, go } = dive();
  const provider = calls.saveProvider();
  const before = provider.capture();
  fall('pressure', [10.4, -80.2, 3]);
  go(away);
  const saved = provider.capture();
  expect(provider.capture()).toEqual(saved);
  const again = dive();
  again.calls.saveProvider().restore(provider.parse(JSON.parse(JSON.stringify(saved))));
  expect(again.go([10, -80, 3])).toBeGreaterThan(0.35);
  provider.restore(before);
  expect(go([10, -80, 3])).toBe(0);
  // However much befalls somebody, it stays a short list.
  for (let i = 0; i < 60; i++) fall('air', [i * 100, -20, 0]);
  expect(provider.parse(provider.capture()).places).toHaveLength(24);
  provider.reset?.();
  expect(provider.capture()).toEqual(before);
});
