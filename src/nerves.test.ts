import { expect, it, vi } from 'vitest';
import type { GameServices } from './contracts';
import { Feeling } from './feeling';
import { Nerves } from './nerves';
import { Body } from './player/body';

function explorer() {
  const listeners = new Map<string, ((event: never) => void)[]>();
  const shake = vi.fn<(low: number, high: number, pull: number) => void>();
  const clock = { paused: false, elapsed: 0 };
  const survival = { condition: 1, warmth: 1 };
  const services = {
    bus: {
      on: (name: string, listener: (event: never) => void) => {
        listeners.set(name, [...(listeners.get(name) ?? []), listener]);
        return vi.fn();
      },
    },
    clock,
    survival,
    input: { shake },
    render: { camera: { position: { x: 0, y: 0, z: 0 } } },
  } as unknown as GameServices;
  const state = {
    ...{ fear: 0, far: Infinity, x: 0 },
    carrier: null as { voices: string[]; beat: number } | null,
  };
  const nerves = new Nerves(
    () => state.fear,
    () => false,
  );
  const { motion } = new Body();
  const feeling = new Feeling({
    motion: () => motion,
    cutting: () => false,
    scan: () => 0,
    strokes: () => false,
    carrier: () => state.carrier,
    looming: () => [
      { at: [state.x, 0, 0], far: state.far, hush: [60, 20], mood: 'calm', minds: false },
    ],
    indoors: () => false,
  });
  nerves.init(services);
  feeling.init(services);
  const shocks = vi.fn();
  nerves.onShock(shocks);
  const run = (seconds: number, each: () => void = () => undefined) => {
    shake.mockClear();
    for (let t = 0; t < seconds; t += 1 / 60) {
      clock.elapsed += 1 / 60;
      each();
      nerves.update(1 / 60);
      feeling.update(1 / 60);
    }
    return Math.max(0, ...shake.mock.calls.map(([low, high]) => Math.max(low, high)));
  };
  const say = (name: string, event: object) => {
    for (const listener of listeners.get(name) ?? []) listener(event as never);
  };
  run(0.1);
  return { nerves, feeling, motion, state, survival, clock, shocks, run, say };
}

it('takes a blow for a blow, and cold or a loaded save for neither', () => {
  const { survival, shocks, run, say } = explorer();
  run(1, () => (survival.condition -= 0.004));
  expect(shocks).not.toHaveBeenCalled();
  survival.condition -= 0.16;
  run(0.1);
  expect(shocks).toHaveBeenCalledTimes(1);
  expect(shocks.mock.calls[0]?.[0]).toBe('blow');
  say('save:loaded', {});
  survival.condition = 0.2;
  run(0.1);
  expect(shocks).toHaveBeenCalledTimes(1);
});

it('feels a roar less from further away', () => {
  const { shocks, say } = explorer();
  for (const x of [5, 60, 300]) say('audio:cue', { cue: 'giant_roar', position: [x, 0, 0] });
  const [near, mid, far] = shocks.mock.calls.map(([, strength]) => strength as number);
  expect(near).toBe(1);
  expect(mid).toBeLessThan(0.9);
  expect(far).toBeCloseTo(0.25);
});

it('has steady hands until they are cold, afraid or hurt', () => {
  const { nerves, survival, state, run } = explorer();
  expect(nerves.tremble).toBe(0);
  survival.warmth = 0.1;
  run(3);
  expect(nerves.tremble).toBeGreaterThan(0.8);
  survival.warmth = 1;
  state.fear = 0.5;
  run(6);
  expect(nerves.tremble).toBeLessThan(0.05);
  expect(nerves.clench).toBeGreaterThan(0.3);
});

it('feels steps faintly, a hard landing well, and nothing while the game is paused', () => {
  const { motion, clock, run } = explorer();
  expect(run(1)).toBe(0);
  motion.steps++;
  const step = run(0.3);
  expect(step).toBeGreaterThan(0.05);
  expect(step).toBeLessThan(0.2);
  motion.landed = 9;
  run(1 / 60);
  motion.landed = 0;
  expect(run(0.2)).toBeGreaterThan(0.4);
  clock.paused = true;
  motion.steps++;
  expect(run(0.5)).toBe(0);
});

it('feels the water that something large pushes past them, and not one that stays where it is', () => {
  const { state, run, say } = explorer();
  say('player:medium-changed', { medium: 'water', depth: 5 });
  state.far = 6;
  run(1);
  expect(run(1)).toBe(0);
  expect(run(3, () => (state.x += 8 / 60))).toBeGreaterThan(0.12);
});

it('feels in both hands what the one that carries them says, and nobody else', () => {
  const { state, run, say } = explorer();
  const call = (cue: string, x: number) => {
    say('audio:cue', { cue, position: [x, 0, 0] });
    return run(1);
  };
  expect(call('giant_call', 6)).toBe(0);
  state.carrier = { voices: ['giant_'], beat: 0 };
  expect(call('giant_call', 6)).toBeGreaterThan(0.2);
  run(3);
  expect(call('giant_call', 90)).toBeLessThan(0.05);
  expect(call('reef_call', 6)).toBeLessThan(0.05);
});
