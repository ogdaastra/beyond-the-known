import { describe, expect, it } from 'vitest';
import { FIXED_TIMESTEP_SECONDS, type GameSystem } from '../contracts';
import { SimulationClock } from './clock';
import { GameLoop, type FrameScheduler } from './game-loop';
import { PerfMonitor } from './perf-monitor';

const manualScheduler: FrameScheduler = {
  request: () => 1,
  cancel: () => undefined,
  now: () => 0,
};

function recorder(id: string, order: number, log: string[]): GameSystem {
  return {
    id,
    order,
    fixedUpdate: () => log.push(`${id}:fixed`),
    update: () => log.push(`${id}:update`),
  };
}

describe('GameLoop', () => {
  it('runs fixed steps at 60 Hz regardless of display frame rate', () => {
    const clock = new SimulationClock();
    let fixedSteps = 0;
    const loop = new GameLoop({
      clock,
      scheduler: manualScheduler,
      systems: [{ id: 'counter', order: 0, fixedUpdate: () => (fixedSteps += 1) }],
    });
    loop.tick(0);
    // Ten 30 Hz frames = 1/3 s = 20 fixed steps.
    for (let i = 1; i <= 10; i += 1) loop.tick((i * 1000) / 30);
    expect(fixedSteps).toBe(20);
    expect(clock.elapsed).toBeCloseTo(20 * FIXED_TIMESTEP_SECONDS, 6);
    expect(clock.frame).toBe(11);
  });

  it('runs systems in ascending order', () => {
    const log: string[] = [];
    const loop = new GameLoop({
      clock: new SimulationClock(),
      scheduler: manualScheduler,
      systems: [recorder('b', 200, log), recorder('a', 100, log)],
    });
    loop.tick(0);
    loop.tick(1000 / 60 + 0.01);
    expect(log).toEqual(['a:update', 'b:update', 'a:fixed', 'b:fixed', 'a:update', 'b:update']);
  });

  it('does not advance simulation while paused but keeps updating', () => {
    const clock = new SimulationClock();
    let fixed = 0;
    let updates = 0;
    const loop = new GameLoop({
      clock,
      scheduler: manualScheduler,
      systems: [
        { id: 's', order: 0, fixedUpdate: () => (fixed += 1), update: () => (updates += 1) },
      ],
    });
    clock.setPaused(true);
    loop.tick(0);
    loop.tick(100);
    expect(fixed).toBe(0);
    expect(updates).toBe(2);
    expect(clock.elapsed).toBe(0);
  });

  it('keeps to real time at four frames a second', () => {
    const clock = new SimulationClock();
    const loop = new GameLoop({ clock, scheduler: manualScheduler, systems: [] });
    loop.tick(0);
    for (let i = 1; i <= 8; i += 1) loop.tick(i * 250);
    expect(clock.elapsed).toBeCloseTo(2, 6);
  });

  it('caps sub-steps after a long stall instead of spiralling', () => {
    let fixed = 0;
    const loop = new GameLoop({
      clock: new SimulationClock(),
      scheduler: manualScheduler,
      maxSubSteps: 5,
      systems: [{ id: 's', order: 0, fixedUpdate: () => (fixed += 1) }],
    });
    loop.tick(0);
    loop.tick(5000);
    expect(fixed).toBe(5);
  });

  it('records frame statistics', () => {
    const perf = new PerfMonitor(10);
    const loop = new GameLoop({
      clock: new SimulationClock(),
      scheduler: manualScheduler,
      perf,
      systems: [{ id: 's', order: 0, update: () => undefined }],
    });
    loop.tick(0);
    loop.tick(16);
    loop.tick(32);
    const snap = perf.snapshot();
    expect(snap.frames).toBe(3);
    expect(snap.systemsMs).toHaveProperty('s');
  });
});
