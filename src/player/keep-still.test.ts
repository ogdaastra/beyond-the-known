import { describe, expect, it } from 'vitest';
import type { InputAction } from '../contracts';
import { TypedEventBus } from '../core';
import { KeepStill } from './keep-still';

const STEP = 1 / 60;

/** Somebody with a hand on an animal. */
function stroke() {
  const bus = new TypedEventBus();
  const now = { on: true, menu: false };
  const held = new Set<InputAction>();
  const pressed = new Set<InputAction>();
  const calm = new KeepStill(
    () => now.on,
    () => (now.on = false),
    () => now.menu,
  );
  calm.init({
    bus,
    clock: { paused: false },
    input: { amount: (way) => Number(held.has(way)), wasPressed: (key) => pressed.has(key) },
  });
  const run = (seconds: number) => {
    const all: number[] = [];
    for (let t = 0; t < seconds; t += STEP) {
      calm.update(STEP);
      all.push(calm.amount);
    }
    return all;
  };
  return { bus, now, held, pressed, calm, run };
}

describe('holding still for an animal', () => {
  it('comes to rest softly, and is free again softly once the animal has gone', () => {
    const { calm, now, run } = stroke();
    const all = run(1);
    expect(calm.amount).toBe(1);
    now.on = false;
    all.push(...run(1));
    expect(calm.amount).toBe(0);
    for (const [i, at] of all.entries())
      expect(Math.abs(at - (all[i - 1] ?? 0))).toBeLessThan(0.09);
  });

  it('takes no notice of a twitch, and goes with whoever means to leave', () => {
    const { now, held, run } = stroke();
    run(1);
    held.add('move_left');
    run(0.1);
    held.clear();
    run(0.1);
    expect(now.on).toBe(true);
    held.add('move_back');
    run(0.3);
    expect(now.on).toBe(false);
  });

  it('gives whoever comes in on a held key a moment to let go of it', () => {
    const { now, held, run } = stroke();
    held.add('move_forward');
    run(0.8);
    expect(now.on).toBe(true);
    run(0.4);
    expect(now.on).toBe(false);
  });

  it('ends with a second press, but not with the same one', () => {
    const { now, pressed, run } = stroke();
    pressed.add('interact');
    run(0.1);
    pressed.clear();
    run(0.5);
    expect(now.on).toBe(true);
    pressed.add('interact');
    run(STEP);
    expect(now.on).toBe(false);
  });

  it.each(['air', 'harm', 'pause', 'menu', 'load', 'time'] as const)(
    'always lets go: %s',
    (why) => {
      const { bus, now, calm, run } = stroke();
      run(1);
      if (why === 'air') bus.emit('player:dive-changed', { depth: 4, breath: 0.2, phase: 'low' });
      if (why === 'harm') calm.end();
      if (why === 'pause') bus.emit('engine:paused', { paused: true });
      if (why === 'menu') now.menu = true;
      if (why === 'load') bus.emit('save:loaded', { slot: 'auto' as never });
      run(why === 'time' ? 6 : 0.5);
      expect(now.on).toBe(false);
      expect(calm.amount).toBe(0);
    },
  );

  it('holds nobody down who is short of air', () => {
    const { bus, now, calm, run } = stroke();
    now.on = false;
    bus.emit('player:dive-changed', { depth: 4, breath: 0.2, phase: 'ascending' });
    now.on = true;
    run(1);
    expect(now.on).toBe(true);
    expect(calm.amount).toBe(0);
  });
});
