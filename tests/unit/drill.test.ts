import { describe, expect, it } from 'vitest';
import { Drill, type Drilled } from '../../src/expedition/drill';
import { hardness, haul, LOADS, lodes } from '../../src/expedition/lode-plan';
import ofLand from '../../content/items/materials-land.json';
import ofSea from '../../content/items/materials.json';

const DT = 1 / 60;

/** Somebody at the drill, who leans on it as `push` says. */
function work(push: (drill: Drill, time: number) => number, loads: number, limit = 400) {
  const drill = new Drill();
  drill.wanted = true;
  const seen: Record<Drilled, number> = { down: 0, up: 0, load: 0, bound: 0, jammed: 0 };
  let time = 0;
  while (seen.load < loads && !drill.jammed && time < limit) {
    time += DT;
    const hard = hardness('a', seen.load, drill.done);
    const now = drill.step(DT, { push: push(drill, time), turns: true, hard });
    if (now) seen[now]++;
  }
  return { drill, seen, time };
}
/** Lets go when the needle is high and now and then for a second, as the jotter says. */
const careful = () => {
  let ease = 0;
  let since = 0;
  return ({ strain }: Drill) => {
    since += DT;
    if (ease > 0) ease -= DT;
    else if (strain > 0.8 || since > 6) {
      ease = 1.2;
      since = 0;
    }
    return ease > 0 ? 0 : 1;
  };
};

describe('the drill of a Strider', () => {
  it('stands on its feet before it does anything', () => {
    const { seen, time } = work(() => 1, 1);
    expect(seen.down).toBe(1);
    expect(time).toBeGreaterThan(6);
    expect(time).toBeLessThan(16);
  });

  it('jams within a minute or so for somebody who never lets go', () => {
    const { drill, seen, time } = work(() => 1, LOADS);
    expect(drill.jammed).toBe(true);
    expect(seen.bound).toBeGreaterThan(1);
    expect(seen.load).toBeGreaterThan(2);
    expect(time).toBeGreaterThan(25);
    expect(time).toBeLessThan(75);
  });

  it('gets through a whole lode for somebody who eases off, and is dirty by the end', () => {
    const { drill, seen, time } = work(careful(), LOADS);
    expect(seen.load).toBe(LOADS);
    expect(seen.bound).toBeLessThan(2);
    expect(time).toBeLessThan(260);
    expect(drill.caked).toBeGreaterThan(0.3);
    expect(drill.caked).toBeLessThan(0.95);
  });

  it('turns again after a few handfuls, and is clean after some more', () => {
    const { drill } = work(() => 1, LOADS);
    drill.step(DT, { push: 1, turns: true, hard: 0 });
    expect(drill.done).toBeLessThan(1);
    let handfuls = 0;
    while (drill.jammed && drill.clean()) handfuls++;
    expect(handfuls).toBeGreaterThan(2);
    while (drill.clean()) handfuls++;
    expect(handfuls).toBeLessThan(8);
    expect(drill.gunk).toBe(0);
  });

  it('folds away again, jammed or not, and remembers what sits on it', () => {
    const { drill } = work(() => 1, LOADS);
    drill.wanted = false;
    let now: Drilled | null = null;
    for (let i = 0; i < 600 && now !== 'up'; i++)
      now = drill.step(DT, { push: 0, turns: false, hard: 0 });
    expect(now).toBe('up');
    expect(drill.stowed).toBe(true);
    const next = new Drill();
    next.restore(drill.gunk);
    expect(next.jammed).toBe(true);
  });
});

describe('the lodes it is for', () => {
  it('fill most of a hold of sixteen spaces with materials that exist, and never all of it', () => {
    const stacks = new Map([...ofLand, ...ofSea].map(({ id, stack }) => [id, stack]));
    for (const lode of lodes) {
      const got = new Map<string, number>();
      for (let load = 0; load < LOADS; load++)
        for (const { item, count } of haul(lode, load)) got.set(item, (got.get(item) ?? 0) + count);
      let spaces = 0;
      for (const [item, count] of got) spaces += Math.ceil(count / (stacks.get(item) ?? 0));
      expect(spaces).toBeGreaterThan(8);
      expect(spaces).toBeLessThan(16);
    }
  });
});
