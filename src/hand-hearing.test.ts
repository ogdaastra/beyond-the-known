import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { Underhand } from './audio/hand-voice';
import type { GameServices, Shaker, Vec3 } from './contracts';
import { EARLY, handHearing, left, palmHum, type Under } from './hand-hearing';
import { BEAT } from './world/city/pools';

const STEP = 1 / 30;

/** Somebody at a wall, with one hand that can be laid on it. */
function wall() {
  const camera = new PerspectiveCamera();
  const clock = { elapsed: 5, paused: false };
  const palm = {
    ...{ side: 1 as const, kind: 'lies' as 'lies' | 'trails' | 'stops', held: false },
    ...{ landed: false, down: { value: 0 }, at: new Vector3(0, 0, -0.5) },
    ...{ normal: new Vector3(0, 0, 1), time: 0 },
  };
  const about = {
    ...{ under: 'rock' as Under, shakers: [] as Shaker[], hum: 0 },
    source: null as Vec3 | null,
  };
  const heard: { what: string; at: number; loud: number }[] = [];
  const said: string[] = [];
  const stays: number[] = [];
  let expected = 0;
  let now: Underhand | null = null;
  const system = handHearing(
    {
      expect: () => expected++,
      set: (under) => (now = under),
      thud: (what, loud) => heard.push({ what, at: clock.elapsed, loud }),
    },
    { clock, render: { camera } } as unknown as GameServices,
    {
      palms: () => [palm] as never,
      under: () => about.under,
      beat: () => about.source,
      shakers: () => about.shakers,
      hum: () => about.hum,
      stay: (seconds) => stays.push(seconds),
      shakes: () => undefined,
      remark: (text) => said.push(text),
    },
  );
  const run = (to: number) => {
    for (; clock.elapsed < to; clock.elapsed += STEP) system.update?.(STEP, 1);
  };
  const lay = (down = true) => {
    palm.held = palm.landed = down;
    palm.down.value = Number(down);
  };
  return {
    ...{ about, clock, heard, lay, palm, run, said, stays },
    now: () => now,
    expected: () => expected,
  };
}
const shaker = (far: number, more: Partial<Shaker> = {}): Shaker => ({
  ...{ at: [far, 0, 0], far, carries: 200, moves: 1, ...more },
});

describe('a palm on rock', () => {
  it('has the beat a moment before the water does, and only while it lies there', () => {
    const game = wall();
    game.run(20);
    expect(game.heard).toEqual([]);
    game.palm.held = true;
    game.run(20.5);
    // What it is going to hear is sent for while it is still on its way.
    expect([game.expected(), game.now()?.contact]).toEqual([1, 0]);
    game.lay();
    game.run(2 * BEAT + 1);
    expect(game.heard.map(({ what }) => what)).toEqual(['beat']);
    expect(game.heard[0]?.at).toBeCloseTo(2 * BEAT - EARLY, 1);
    expect(game.said).toHaveLength(1);
    game.lay(false);
    game.run(3 * BEAT + 1);
    expect(game.heard).toHaveLength(1);
    expect(game.now()).toMatchObject({ contact: 0, rock: 0 });
  });

  it('stays for the next beat, which is louder near where it comes from', () => {
    const game = wall();
    game.lay();
    game.run(BEAT + 1);
    expect(game.stays[0]).toBeGreaterThan(BEAT - 5);
    game.about.source = [20, 0, 0];
    game.run(2 * BEAT + 1);
    const [far = 0, near = 0] = game.heard.map(({ loud }) => loud);
    expect(near).toBeGreaterThan(1.5 * far);
    // It is put into words once, and not with every beat.
    expect(game.said).toHaveLength(1);
  });

  it('waits for it as well with a hand that only went out to stop them', () => {
    const game = wall();
    game.palm.kind = 'stops';
    game.lay();
    game.run(6);
    expect(game.stays).toEqual([]);
    game.palm.kind = 'lies';
    game.run(7);
    expect(game.stays).toHaveLength(1);
    expect(game.stays[0]).toBeGreaterThan(BEAT - 6);
  });

  it('is silent in a pause, and makes up for no beat after a sleep', () => {
    const game = wall();
    game.lay();
    game.run(6);
    game.clock.paused = true;
    game.run(6.1);
    expect(game.now()?.contact).toBe(0);
    game.clock.paused = false;
    game.clock.elapsed = 5000;
    game.run(5000.5);
    expect(game.heard).toEqual([]);
  });

  it('feels feet come down that are too far off to be seen, and none while they stand', () => {
    const game = wall();
    game.lay();
    game.about.shakers = [shaker(150, { feet: null })];
    game.run(11);
    const steps = game.heard.length;
    expect(steps).toBeGreaterThan(5);
    expect(steps).toBeLessThan(14);
    // Whoever hears that does not take their hand away.
    expect(game.stays.length).toBeGreaterThan(10);
    game.about.shakers = [shaker(150, { feet: null, moves: 0 })];
    game.run(11.6);
    expect(game.heard).toHaveLength(steps);
    game.about.shakers = [shaker(40, { feet: [[40, 0, 0]] })];
    game.run(11.66);
    expect(game.heard.length).toBeGreaterThan(steps);
    expect(game.heard.at(-1)?.loud).toBeGreaterThan(game.heard[0]?.loud ?? 1);
  });

  it('shakes with something large that moves, and lets go of the hand in the end', () => {
    const game = wall();
    game.lay();
    game.about.shakers = [shaker(120), shaker(60, { moves: 0 })];
    game.run(6);
    expect(game.now()?.drag).toBeCloseTo(left(120, 200));
    game.run(60);
    const asked = game.stays.length;
    game.run(70);
    expect(game.stays).toHaveLength(asked);
    game.about.shakers = [shaker(250)];
    game.run(71);
    expect(game.now()?.drag).toBe(0);
  });
});

it('hears what runs behind the wall of a room, less of the ground, and nothing in a hull', () => {
  const game = wall();
  game.lay();
  Object.assign(game.about, { under: 'room', hum: 0.6 });
  game.run(BEAT + 1);
  expect(game.now()).toMatchObject({ rock: 0, wall: 0.6 });
  const [room = 1] = game.heard.map(({ loud }) => loud);
  Object.assign(game.about, { under: 'rock' });
  game.run(2 * BEAT + 1);
  expect(game.heard.at(-1)?.loud).toBeGreaterThan(room);
  Object.assign(game.about, { under: 'none' });
  game.run(3 * BEAT + 1);
  expect(game.heard).toHaveLength(2);
  expect(game.now()).toMatchObject({ rock: 0, wall: 0, drag: 0 });
});

it('hums more beside a machine than far from it', () => {
  const at: Vec3 = [0, 0, 0];
  const machine = (x: number, level = 1) => ({ position: [x, 0, 0] as Vec3, level });
  expect(palmHum(at, [machine(1)])).toBeGreaterThan(palmHum(at, [machine(9)]));
  expect(palmHum(at, [machine(1, 0)])).toBe(palmHum(at, []));
});

it('keeps a good part of something heavy nearly all the way, and then none', () => {
  expect(left(0, 200)).toBe(1);
  expect(left(150, 200)).toBeGreaterThan(0.4);
  expect(left(200, 200)).toBe(0);
});
