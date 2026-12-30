import { describe, expect, it } from 'vitest';
import { CARRIES, Raising } from './raising';

const nest = { home: 1, piece: 4 };
const warm = { warm: true, together: true };
/** Lets an hour go by in small steps, as the game does. */
const live = (one: Raising, seconds: number, how = warm) => {
  const from = one.hour ?? 0;
  for (let t = 0; t <= seconds; t += 5) one.pass(from + t, how);
};

describe('an egg', () => {
  it('hatches after about a day in a warm bowl', () => {
    const one = new Raising();
    one.pass(0, warm);
    one.lay(nest, 0);
    live(one, 900);
    expect(one.ready).toBe(false);
    live(one, 1100);
    expect(one.ready).toBe(true);
  });
  it('comes on faster under a pair of hands', () => {
    const [left, held] = [new Raising(), new Raising()];
    for (const one of [left, held]) {
      one.pass(0, warm);
      one.lay(nest, 0);
    }
    for (let t = 0; t < 600; t += 5) {
      left.pass(t, warm);
      held.pass(t, warm);
      if (t % 60 === 0) held.warm(t);
    }
    expect(held.egg?.ripe).toBeGreaterThan((left.egg?.ripe ?? 0) * 1.3);
  });
  it('waits when it goes cold, and never gets worse', () => {
    const one = new Raising();
    one.pass(0, warm);
    one.lay(nest, 0);
    live(one, 600);
    live(one, 2000, { warm: false, together: false });
    const before = one.egg?.ripe ?? 0;
    expect(before).toBeGreaterThan(0.2);
    live(one, 5000, { warm: false, together: false });
    expect(one.egg?.ripe).toBeCloseTo(before, 3);
    expect(one.ready).toBe(false);
  });
  it('is as far after a night asleep as after the same time awake', () => {
    const [slept, stayed] = [new Raising(), new Raising()];
    for (const one of [slept, stayed]) {
      one.pass(0, warm);
      one.lay(nest, 0);
    }
    slept.pass(700, warm);
    live(stayed, 700);
    expect(slept.egg?.ripe).toBeCloseTo(stayed.egg?.ripe ?? 0, 2);
  });
  it('goes on from where it was in another bowl', () => {
    const one = new Raising();
    one.pass(0, warm);
    one.lay(nest, 0);
    live(one, 500);
    const { seed, ripe } = one.egg ?? {};
    one.lift();
    live(one, 500);
    one.lay({ home: 2, piece: 1 }, 1000);
    expect(one.egg).toMatchObject({ seed, ripe });
  });
});

describe('a young one', () => {
  const hatched = () => {
    const one = new Raising();
    one.pass(0, warm);
    one.lay(nest, 0);
    one.hatch(0);
    return one;
  };
  it('grows until it can carry somebody, and faster when it is fed and in company', () => {
    const [cared, alone] = [hatched(), hatched()];
    for (let t = 0; t < 4200; t += 10) {
      cared.pass(t, warm);
      if (cared.hungry) cared.feed();
      alone.pass(t, { warm: false, together: false });
    }
    expect(cared.young?.grown).toBeGreaterThan(CARRIES);
    expect(alone.young?.grown).toBeLessThan(0.6);
    expect(alone.young?.grown).toBeGreaterThan(0.3);
  });
  it('is only called for once it is grown, and again some days later', () => {
    const one = hatched();
    live(one, 2000);
    expect(one.wanted).toBe(false);
    live(one, 6000);
    expect(one.young?.grown).toBe(1);
    expect(one.wanted).toBe(false);
    live(one, 700);
    expect(one.wanted).toBe(true);
    one.heard();
    expect(one.wanted).toBe(false);
    live(one, 1700);
    expect(one.wanted).toBe(false);
    live(one, 3000);
    expect(one.wanted).toBe(true);
  });
  it('makes room for another egg some days after it was let go', () => {
    const one = hatched();
    expect(one.seeks(0)).toBe(false);
    live(one, 100);
    const friend = one.release();
    expect(friend).not.toBeNull();
    expect(one.young).toBeNull();
    expect(one.seeks(200)).toBe(false);
    expect(one.seeks(8000)).toBe(true);
    live(one, 8000);
    if (friend) expect(one.mother(friend)).toBe(true);
  });
});

it('keeps all of it in a save, at both ends of everything', () => {
  const one = new Raising();
  const save = one.saveProvider();
  const same = () => {
    const kept: unknown = JSON.parse(JSON.stringify(save.capture()));
    const other = new Raising();
    const provider = other.saveProvider();
    provider.restore(provider.parse(kept));
    expect(provider.capture()).toEqual(save.capture());
  };
  same();
  one.pass(5, warm);
  one.lay(nest, 5);
  for (let i = 0; i < 90; i++) one.warm(i * 30);
  same();
  one.hatch(6);
  live(one, 90000);
  same();
  for (let i = 0; i < 6; i++) {
    one.lay(nest, i);
    one.hatch(i);
    one.release();
  }
  same();
  expect(one.free).toHaveLength(4);
  save.reset?.();
  expect(save.capture()).toEqual(save.parse({}));
});
