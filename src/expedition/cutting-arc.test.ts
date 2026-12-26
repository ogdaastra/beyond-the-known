import { Vector3 } from 'three';
import { expect, it, vi } from 'vitest';
import type { GameServices } from '../contracts';
import { TypedEventBus } from '../core';
import { recorded } from '../audio/recorded';
import { CuttingArc } from './cutting-arc';

function workshop(submerged: boolean) {
  const bus = new TypedEventBus();
  const stop = vi.fn();
  const play = vi.fn((_cue: string, _options?: object) => ({ stop }));
  const services = {
    bus,
    render: { add: vi.fn(), remove: vi.fn() },
    world: { sampleWater: () => ({ submerged }) },
    audio: { play },
  } as unknown as GameServices;
  const arc = new CuttingArc(services);
  const frame = (burns: boolean) => {
    arc.hide();
    if (burns) arc.burn(new Vector3(1, 2, 3), true);
    arc.update(1 / 60);
  };
  return { arc, bus, stop, play, frame, cues: () => play.mock.calls.map(([cue]) => cue) };
}

it('lights once, burns for as long as somebody cuts, and goes out with them', () => {
  const { arc, stop, play, frame, cues } = workshop(false);
  frame(false);
  expect(play).not.toHaveBeenCalled();
  for (let i = 0; i < 5; i++) frame(true);
  expect(cues().slice(1)).toEqual(['cut_flame', 'cut_arc']);
  expect(cues().every((cue) => recorded.has(cue as never))).toBe(true);
  expect(stop).not.toHaveBeenCalled();
  frame(false);
  expect(stop).toHaveBeenCalledTimes(2);
  frame(true);
  expect(cues()[3]).toBe('cut_strike_on');
  arc.dispose();
  expect(stop).toHaveBeenCalledTimes(4);
});

it('boils and is duller in the sea, and is quiet behind a menu', () => {
  const { bus, stop, play, frame, cues } = workshop(true);
  frame(true);
  expect(cues()).toContain('cut_boil');
  for (const [, options] of play.mock.calls) expect(options).toHaveProperty('dull');
  bus.emit('engine:paused', { paused: true });
  expect(stop).toHaveBeenCalledTimes(3);
});
