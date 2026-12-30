import { expect, it } from 'vitest';
import { BETWEEN, ELSEWHERE, PerfMonitor } from './perf-monitor';

it('says who was to blame for the frames that came late', () => {
  const perf = new PerfMonitor();
  const frame = (ms: number, world: number, render = 5, lag = 0) => {
    perf.recordSystem('world', world);
    perf.recordSystem('render', render);
    perf.recordFrame(ms, world + render, lag);
  };
  for (let i = 0; i < 60; i++) frame(16, 1);
  const tape = perf.record();
  // A frame is late because of what was done in the one before it.
  frame(16, 40);
  frame(50, 1);
  frame(16, 1);
  frame(60, 1);
  frame(16, 1);
  frame(55, 1, 5, 40);
  const { late } = perf.snapshot();
  expect(late.causes).toEqual({ world: 1, [ELSEWHERE]: 1, [BETWEEN]: 1 });
  expect(tape.late.map(({ frame }) => frame)).toEqual([1, 3, 5]);
  expect(late.worst).toBe(60);
  perf.watch();
  expect(perf.snapshot().late.causes).toEqual({});
});
