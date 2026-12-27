import { describe, expect, it } from 'vitest';
import type { Looming, Vec3 } from '../../contracts';
import { mantaParts } from '../manta-model';
import { lifeSchema, Life, WHOLE } from './life';
import { Manner, type Feels, type Voice } from './manner';
import { HullSkin } from './touch';

const DT = 0.05;
const flown = (seconds: number, depth = 10, life = new Life(0.4)) => {
  for (let t = 0; t < seconds; t += 5) life.pass(5, true, false, depth);
  return life;
};
const grown = (share: number) => {
  const life = new Life(0.4);
  life.company = share * WHOLE;
  life.deep = 20;
  return life;
};
const beside: Feels = {
  ...{ dt: DT, now: 0, still: false, flown: false, free: true, depth: 9, at: [0, 0, 0] },
  ...{ heading: 0, who: [6, 0, -3], swims: true, chest: 0.5, air: 1, lamp: false, hand: null },
  ...{ looming: [], sun: [0.4, 0.8, 0.2], day: 1, hull: 1, turning: 0, lifting: 0, effort: 0 },
};
const terror = (x: number): Looming => ({
  ...{ at: [x, 0, 0], mood: 'striking', far: 30, hush: [60, 20], minds: true },
});
/** One of them, and time that goes by for it. */
const one = (share: number) => {
  const said: Voice[] = [];
  const life = grown(share);
  const manner = new Manner(life, (voice) => said.push(voice));
  let now = 0;
  const live = (seconds: number, feels: Partial<Feels> = {}, each?: () => void) => {
    for (let t = 0; t < seconds; t += DT) {
      manner.update({ ...beside, ...feels, now: (now += DT) });
      each?.();
    }
  };
  return { life, manner, said, live };
};

describe('how it comes to life', () => {
  it('begins in the sea with somebody at the controls, and nowhere else', () => {
    const life = new Life(0.4);
    life.pass(600, false, true, 5);
    life.pass(600, true, false, null);
    life.pass(600, true, false, -1);
    life.rode();
    life.touched(3);
    expect(life.grown).toBe(0);
    expect(flown(60).grown).toBeGreaterThan(0);
  });

  it('takes many hours, and nothing about it is there in the first minutes', () => {
    expect(flown(400).sign('freckles')).toBe(0);
    const hour = flown(3600);
    expect(hour.sign('breathes')).toBeGreaterThan(0);
    for (const late of ['veins', 'answers', 'calls', 'dreams', 'joins'] as const)
      expect(hour.sign(late), late).toBe(0);
    expect(flown(3.5 * 3600).grown).toBeLessThan(0.6);
    expect(flown(8 * 3600).sign('joins')).toBe(1);
  });

  it('hardly grows while it lies alone, and a hand counts once in a while', () => {
    const [left, with_] = [grown(0.3), grown(0.3)];
    left.pass(3600, false, false, 8);
    with_.pass(3600, true, false, 8);
    expect(left.company - 0.3 * WHOLE).toBeLessThan(0.1 * (with_.company - 0.3 * WHOLE));
    const held = grown(0.3);
    for (let now = 0; now < 60; now++) held.touched(now);
    expect(held.company - 0.3 * WHOLE).toBeLessThan(60);
  });

  it('closes scrapes by itself later on, and leaves none that somebody mended', () => {
    const life = grown(1);
    life.scrape(1.2, 0, 1.5, 0.3);
    let hull = 0.6;
    for (let t = 0; t < 3000; t++) hull += life.heal(1, hull, false);
    expect(hull).toBeCloseTo(1, 2);
    expect(life.scrapes[0]?.raw).toBe(0);
    expect(life.scrapes[0]?.scar).toBeGreaterThan(0.8);
    const machine = new Life(0.2);
    machine.scrape(1.2, 0, 1.5, 0.3);
    expect(machine.heal(60, 0.6, false)).toBe(0);
    expect(machine.scrapes[0]?.raw).toBe(1);
    for (let t = 0; t < 200; t++) machine.heal(DT, 1, false);
    expect(machine.scrapes).toHaveLength(0);
  });

  it('gets away from a wreck in part, and goes on in the next one', () => {
    const life = grown(0.8);
    const rest = life.flee();
    expect(life.grown).toBe(0);
    if (!rest) throw new Error('Nothing got away');
    const next = new Life(0.9);
    next.take(rest);
    expect(next.grown).toBeCloseTo(0.4);
    expect(next.own).toBe(0.4);
    expect(new Life(0.1).flee()).toBeNull();
  });

  it('is saved whole', () => {
    const life = flown(4000, 60);
    life.scrape(1, 0.2, 1.4, 0.3);
    const again = new Life(0);
    again.restore(lifeSchema.parse(JSON.parse(JSON.stringify(life.capture()))));
    expect(again.capture()).toEqual(life.capture());
  });
});

describe('what it does', () => {
  it('does nothing at all as long as it is a machine', () => {
    const { manner, said, live } = one(0);
    manner.greet(0);
    const looming = [terror(8)];
    live(30, { looming, hand: [1.2, 0.1, 0], hull: 0.1, air: 0.1 }, () => {
      const { stroke, lean, rise, nod, list, tips, glow, pressed, wants } = manner;
      expect([stroke, lean, rise, nod, list, tips, glow, pressed, wants]).toEqual([
        ...[0, 0, 0, 0, 0, 1, 0, 0],
        null,
      ]);
      expect([...manner.flaps, ...manner.shiver]).toEqual([0, 0, 0, 0]);
    });
    expect(said).toEqual([]);
  });

  it('never lies any other way while somebody flies it', () => {
    const { manner, live } = one(1);
    const looming = [terror(8)];
    live(60, { flown: true, who: [0, 0, 0], looming, hull: 0.2 }, () => {
      expect([manner.rise, manner.nod, manner.list, manner.turnBy(DT, 0)]).toEqual([0, 0, 0, 0]);
    });
    // But whoever knows it can see that it does not like what is out there.
    expect(manner.uneasy).toBeGreaterThan(0.5);
    expect(manner.shiver[1]).toBeGreaterThan(manner.shiver[0]);
  });

  it('starts at something large once, and not again for a while', () => {
    const { said, live } = one(0.8);
    live(30, { looming: [terror(12)] });
    expect(said.filter((voice) => voice === 'starts')).toHaveLength(1);
  });

  it('leans into a hand, on the side where that is', () => {
    for (const side of [-1, 1]) {
      const { manner, said, live } = one(0.6);
      live(5, { who: [2 * side, 0.5, 0], hand: [1.3 * side, 0.1, 0] });
      expect(Math.sign(manner.list)).toBe(side);
      expect(Math.sign(manner.lean)).toBe(side);
      expect(said).toContain('hums');
      live(12);
      expect(manner.pressed).toBeLessThan(0.01);
    }
  });

  it('turns to whoever swims round it, slowly, and not while they are right beside it', () => {
    const { manner, live } = one(0.6);
    let heading = 0;
    let most = 0;
    const turn = () => {
      const by = manner.turnBy(DT, heading);
      most = Math.max(most, Math.abs(by) / DT);
      heading += by;
    };
    live(8, { who: [2.5, 0, 0] }, turn);
    expect(heading).toBe(0);
    for (let n = 0; n < 60; n++) live(1, { who: [9, 0, 0], heading }, turn);
    expect(heading).toBeCloseTo(-Math.PI / 2, 0);
    expect(most).toBeLessThan(0.12);
    manner.gives();
    expect(manner.turnBy(DT, 0)).toBe(0);
  });

  it('answers a lamp with what it was told, and lets one that is only lit be', () => {
    const { manner, live } = one(0.8);
    live(3, { lamp: true });
    live(4, { lamp: false }, () => {
      expect(manner.tips).toBeLessThan(2);
    });
    for (const lamp of [true, false, true, false]) live(0.4, { lamp });
    let flashes = 0;
    let lit = false;
    live(6, {}, () => {
      if (manner.tips > 2 && !lit) flashes++;
      lit = manner.tips > 2;
    });
    expect(flashes).toBe(2);
  });

  it('sleeps at night when nobody is near, dreams of its last flight, and wakes for them', () => {
    const { manner, said, live } = one(1);
    for (let n = 0; n < 40; n++)
      live(1, { flown: true, who: [0, 0, 0], turning: Math.sin(n / 3), effort: 1 });
    let leant = 0;
    live(150, { who: [40, 0, 0], day: 0 }, () => {
      if (manner.asleep > 0.85) leant = Math.max(leant, Math.abs(manner.lean));
    });
    expect(manner.asleep).toBeGreaterThan(0.9);
    expect(leant).toBeGreaterThan(0.02);
    live(3, { who: [4, 0, 0], day: 0 });
    expect(manner.asleep).toBeLessThan(0.2);
    expect(said).toContain('sighs');
  });

  it('breathes along with somebody who stays beside it', () => {
    const { manner, live } = one(1);
    const near = { who: [2, 0.4, 0] as Vec3 };
    live(40, near);
    live(12, { ...near, chest: 1 });
    const full = manner.stroke;
    live(12, { ...near, chest: 0 });
    expect(full - manner.stroke).toBeGreaterThan(0.03);
  });

  it('shows somebody who runs out of air where it is', () => {
    const { manner, live } = one(0.8);
    let most = 0;
    live(4, { who: [60, 0, 0], air: 0.15 }, () => (most = Math.max(most, manner.tips)));
    expect(most).toBeGreaterThan(2.5);
  });

  it('keeps still for whoever asked for less motion', () => {
    const { manner, live } = one(1);
    live(5, { still: true });
    const { stroke } = manner;
    live(20, { still: true }, () => {
      expect(manner.stroke).toBeCloseTo(stroke, 3);
      expect(manner.shiver).toEqual([0, 0]);
    });
  });
});

it('is felt where it is drawn, from outside', () => {
  const skin = new HullSkin(mantaParts().body);
  const wing = skin.ray([1.3, 2, 0.3], [0, -1, 0], 3);
  expect(wing?.point[1]).toBeGreaterThan(-0.3);
  expect(wing?.normal[1]).toBeGreaterThan(0.7);
  expect(skin.ray([1.3, 2, 0.3], [0, 1, 0], 3)).toBeNull();
  expect(skin.ray([1.3, 2, 0.3], [0, -1, 0], 0.5)).toBeNull();
});
