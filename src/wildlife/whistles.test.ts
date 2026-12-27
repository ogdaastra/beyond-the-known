import { describe, expect, it } from 'vitest';
import { Walls } from '../core/walls';
import type { Call, Vec3 } from '../contracts';
import { Burble, type BurbleCall } from './burble';
import { Chorus, type Great } from './chorus';
import { Ear, IN_WATER } from './ear';
import { Flock } from './kite';
import type { Land } from './land';
import { nobody, type Whistled } from './neighbours';
import { Pack } from './pack';
import { Pasture } from './pasture';
import { PATIENCE, Pod } from './pod';
import type { Point } from './round';
import { Hearing } from './schools';
import { apart, type Sea } from './sea';
import { Colony } from './skirl';
import { Tagalong } from './tagalong';
import { Temper } from './temper';
import { Warden } from './warden';
import { Wick } from './wick';

const STEP = 1 / 30;
const BED = -30;
const GAZE: Vec3 = [0, 0, -1];

/** Quiet water over a level bed, with somebody in it who can whistle. */
function water(from: Vec3, dark = 0, under = true) {
  const whistles: Whistled[] = [];
  const sea = {
    visitor: {
      ...{ position: [...from] as Point, velocity: [0, 0, 0] as Point, speed: 0 },
      ...{ near: true, under, craft: false, noise: 0, cover: 0, quiet: 1, whistle: 0 },
    },
    around: { ...nobody, whistles },
    ...{ lamps: [], dark, night: dark, time: 0, still: false, walls: new Walls() },
    floor: () => BED,
    stir: () => undefined,
    halo: () => undefined,
  } satisfies Sea;
  /** `call` is let out in the first frame of these seconds. */
  const run = (seconds: number, each: () => unknown, call?: Call) => {
    if (call) {
      whistles.push({ call, position: [...sea.visitor.position] });
      sea.visitor.whistle = call === 'rising' ? 1 : 0.35;
    }
    for (let t = 0; t < seconds; t += STEP) {
      sea.time += STEP;
      each();
      whistles.length = 0;
      sea.visitor.whistle = Math.max(0, sea.visitor.whistle - STEP / 2.2);
    }
  };
  return { sea, run, visitor: sea.visitor };
}

describe('an ear', () => {
  it('hears a call as late as it is far off, once', () => {
    const lag = (far: number) => {
      const ear = new Ear(0);
      const list: Whistled[] = [{ call: 'rising', position: [far, 0, 0] }];
      const at: number[] = [];
      for (let i = 0; i < 400; i++) {
        if (ear.hear(list, 0.01, [0, 0, 0], 2000)) at.push(i * 0.01);
        list.length = 0;
      }
      expect(at).toHaveLength(1);
      return at[0] ?? 0;
    };
    expect(lag(IN_WATER)).toBeCloseTo(1, 1);
    expect(lag(IN_WATER / 2)).toBeCloseTo(0.5, 1);
  });

  it('hears nothing from too far off', () => {
    const ear = new Ear(0);
    ear.hear([{ call: 'rising', position: [50, 0, 0] }], STEP, [0, 0, 0], 40);
    expect(ear.busy).toBe(false);
  });
});

describe('a burble', () => {
  const meet = (index: number, far: number, strokes = 0) => {
    const it = water([0, BED + 3, far]);
    const one = new Burble({ at: [0, BED + 1.5, 0], radius: 5, count: 1 }, index);
    one.bond.strokes = strokes;
    const said: BurbleCall[] = [];
    const go = (seconds: number, call?: Call) => {
      it.run(
        seconds,
        () => {
          one.update(it.sea, STEP, it.visitor.position, GAZE);
          if (one.act) said.push(one.act);
        },
        call,
      );
    };
    return { ...it, one, said, go, off: () => apart(one.rover.position, it.visitor.position) };
  };
  const all = Array.from({ length: 14 }, (_, i) => i);

  it('answers from where it is, and then a bold one comes', () => {
    let bold = 0;
    for (const index of all) {
      const { one, said, go, off } = meet(index, 27);
      go(3);
      expect(said).toEqual([]);
      const before = off();
      go(1.2, 'rising');
      expect(said).toHaveLength(1);
      expect(off()).toBeGreaterThan(before - 4);
      go(13);
      if (one.shy) expect(off()).toBeGreaterThan(9);
      else {
        bold++;
        expect(off()).toBeLessThan(2);
      }
    }
    expect(bold).toBeGreaterThan(4);
    expect(bold).toBeLessThan(all.length);
  });

  it('knows a friend by it from right across the bay', () => {
    for (const [strokes, comes] of [
      [0, false],
      [12, true],
    ] as const) {
      const { go, off, one } = meet(3, 48, strokes);
      go(2);
      go(24, 'rising');
      expect(one.shy && comes).toBe(false);
      expect(off() < 3).toBe(comes);
    }
  });

  it('trusts somebody sooner who whistles low', () => {
    const waits = (sings: boolean) => {
      const index = all.find((i) => {
        const it = meet(i, 9);
        it.go(2);
        return it.one.shy;
      });
      const { one, go } = meet(index ?? 0, 9);
      let t = 0;
      for (; t < 60 && !['coming', 'asking'].includes(one.mood); t += 2)
        go(2, sings && t === 6 ? 'falling' : undefined);
      return t;
    };
    expect(waits(true)).toBeLessThanOrEqual(waits(false) - 4);
  });
});

it('brings along one tagalong, and never a crowd', () => {
  const { sea, run, visitor } = water([0, BED + 3, 38]);
  const each = [0, 1].map((i) => new Tagalong({ at: [i * 6, BED + 2, 0], radius: 4, count: 1 }, i));
  let hellos = 0;
  const go = (seconds: number, call?: Call) => {
    run(
      seconds,
      () => {
        const taken = each.some(({ mood }) => mood === 'coming' || mood === 'beside');
        for (const one of each) {
          const beside = one.mood === 'coming' || one.mood === 'beside';
          one.crowded = taken && !beside;
          one.update(sea, STEP, GAZE);
          if (one.act === 'call') hellos++;
        }
      },
      call,
    );
  };
  go(6);
  expect(hellos).toBe(0);
  go(16, 'rising');
  expect(hellos).toBe(2);
  const near = each.filter(({ rover }) => apart(rover.position, visitor.position) < 6);
  expect(near).toHaveLength(1);
});

it('has one of the pack come and look, and sends it home again', () => {
  const { sea, run, visitor } = water([0, -14, 44]);
  const pack = new Pack({ at: [0, -14, 0], radius: 8, count: 4 }, 0.7);
  const acts: string[] = [];
  const go = (seconds: number, call?: Call) => {
    run(
      seconds,
      () => {
        pack.update(sea, STEP, []);
        if (pack.act) acts.push(pack.act);
      },
      call,
    );
  };
  go(4);
  expect(acts).toEqual([]);
  let least = Infinity;
  go(2, 'rising');
  expect(acts).toContain('answer');
  for (let i = 0; i < 15; i++) {
    go(1);
    const { looker } = pack;
    if (looker) least = Math.min(least, apart(looker.at, visitor.position));
  }
  expect(least).toBeLessThan(8);
  go(2, 'falling');
  expect(pack.looker).toBeNull();
});

it('is a light in the dark to a wick', () => {
  const { sea, run, visitor } = water([0, -14, 0], 1);
  const one = new Wick(2);
  let trills = 0;
  const go = (seconds: number, call?: Call) => {
    run(
      seconds,
      () => {
        one.update(sea, STEP);
        if (one.cry === 'answer') trills++;
      },
      call,
    );
  };
  go(8);
  expect(trills).toBe(0);
  go(9, 'rising');
  expect(trills).toBe(1);
  expect(apart(one.rover.position, visitor.position)).toBeLessThan(5);
  go(20);
  expect(one.mood).toBe('roaming');
});

it('has one of the three hum back, and come without being waited for', () => {
  const { sea, run, visitor } = water([0, BED + 6, 24]);
  const pod = new Pod('test_pod', [0, BED + 5, 0], 8);
  let now = 1;
  let hums = 0;
  const go = (seconds: number, call?: Call) => {
    run(
      seconds,
      () => {
        pod.update(sea, (now += STEP), visitor.position);
        if (pod.answers) hums++;
      },
      call,
    );
  };
  go(0.5);
  go(2, 'rising');
  expect(2.5).toBeLessThan(PATIENCE);
  expect(hums).toBe(1);
  expect(pod.members.filter(({ mood }) => mood === 'visiting')).toHaveLength(1);
});

it('has a herd look up, and lets somebody closer who whistles low', () => {
  const closest = (low: boolean) => {
    const { sea, run, visitor } = water([0, BED + 1, 30]);
    const herd = new Pasture({ at: [0, BED + 1, 0], radius: 10, count: 6 }, 0.4);
    let answers = 0;
    let shut = Infinity;
    const update = () => {
      herd.update(sea, STEP, 10);
      if (herd.answers) answers++;
    };
    run(5, update);
    run(3, update, 'rising');
    expect(answers).toBe(1);
    expect(Math.max(...herd.each.map(({ raised }) => raised))).toBeGreaterThan(0.2);
    run(4, update, low ? 'falling' : undefined);
    visitor.speed = 1.9;
    run(20, () => {
      visitor.position[2] -= 1.9 * STEP;
      update();
      const near = Math.min(
        ...herd.each.map(({ rover: r }) => apart(r.position, visitor.position)),
      );
      if (herd.startled) shut = Math.min(shut, near);
    });
    return shut;
  };
  expect(closest(true)).toBeLessThan(closest(false) - 0.4);
});

it('puts out every light of those that only hear, or calls them in', () => {
  const { sea, run, visitor } = water([0, -14, 32]);
  const swarm = new Hearing({ at: [0, -14, 0], radius: 6, count: 20 }, 1, -2);
  const update = () => {
    swarm.update(sea, STEP, []);
  };
  run(5, update);
  expect(swarm.light).toBeGreaterThan(0.4);
  run(1.5, update, 'rising');
  expect(swarm.light).toBeLessThan(0.1);
  run(11, update);
  expect(swarm.gathered).toBe(0);
  run(12, update, 'falling');
  expect(swarm.gathered).toBeGreaterThan(0.6);
  expect(apart(swarm.shoal.middle, visitor.position)).toBeLessThan(26);
});

describe('something that keeps its ground', () => {
  const nature = {
    ...{ notices: 20, ground: 12, warns: 6, signs: [2, 4] },
    ...{ tries: 3, reach: 2, rests: 40 },
  };

  it('hears where somebody is, from further off than it could see them', () => {
    const { sea, run } = water([0, -14, 26]);
    const temper = new Temper(nature);
    const update = () => {
      temper.update(sea, STEP, [0, -14, 0], [0, -14, 0]);
    };
    run(5, update);
    expect(temper.mood).toBe('calm');
    run(1, update, 'rising');
    expect(temper.mood).toBe('wary');
    run(6, update);
    expect(temper.mood).toBe('calm');
  });

  it('can be talked round, but not for ever', () => {
    const strikes = (every: number) => {
      const { sea, run } = water([0, -14, 7]);
      const temper = new Temper(nature);
      let t = 0;
      while (t < 60 && temper.mood !== 'striking') {
        const sings = every && t && t % every === 0;
        run(
          1,
          () => {
            if (temper.mood !== 'striking') temper.update(sea, STEP, [0, -14, 0], [0, -14, 0]);
          },
          sings ? 'falling' : undefined,
        );
        t++;
      }
      return t;
    };
    const [silent, sung] = [strikes(0), strikes(4)];
    expect(sung).toBeGreaterThan(silent + 3);
    expect(sung).toBeLessThan(silent + 20);
  });

  it('is woken on its patch as well', () => {
    const { sea, run } = water([0, BED + 1, 17]);
    const one = new Warden([0, BED, 0], 1);
    const update = () => {
      one.update(sea, STEP);
    };
    run(4, update);
    expect(one.stage).toBe('none');
    run(1, update, 'rising');
    expect(one.stage).toBe('wary');
  });
});

describe('the largest of them', () => {
  const great = (z: number): Great => ({ whereabouts: [0, -40, z], flare: 0 });
  const listen = (...all: Great[]) => {
    const said: { who: number; at: number; far: number }[] = [];
    let now = 0;
    const chorus = new Chorus(
      () => all,
      (who, at) => said.push({ who: all.indexOf(who), at: now, far: apart(at, [0, -40, 0]) }),
    );
    const go = (seconds: number, call?: Call) => {
      const list: Whistled[] = call ? [{ call, position: [0, -40, 0] }] : [];
      for (let t = 0; t < seconds; t += STEP, now += STEP) {
        chorus.update(list, STEP, [0, -40, 0]);
        list.length = 0;
      }
    };
    return { said, go };
  };

  it('answer after the way there and back, one after the other', () => {
    const all = [great(-650), great(400), great(-300)];
    const { said, go } = listen(...all);
    go(30, 'rising');
    expect(said.map(({ who }) => who)).toEqual([2, 0, 1]);
    expect(said[0]?.at).toBeGreaterThan(600 / IN_WATER + 1);
    expect(said[1]?.at ?? 0).toBeGreaterThan((said[0]?.at ?? 0) + 1);
    // It comes from there, but from no further off than anything can be heard.
    expect(said.every(({ far }) => far < 141)).toBe(true);
    // They have nothing more to say to somebody so small.
    go(30, 'rising');
    expect(said).toHaveLength(3);
    go(200);
    go(10, 'rising');
    expect(said.length).toBeGreaterThan(3);
  });

  it('say nothing where there is nobody, and only shine for a low one', () => {
    const all = [great(-900), { whereabouts: [Infinity, 0, 0] as Vec3, flare: 0 }, great(60)];
    const { said, go } = listen(...all.slice(0, 2));
    go(20, 'rising');
    expect(said).toEqual([]);
    const near = listen(...all);
    near.go(1, 'falling');
    expect(all[2]?.flare).toBeGreaterThan(0.7);
    expect(near.said).toEqual([]);
  });
});

describe('on land', () => {
  const country = (from: Vec3) => {
    const it = water(from, 0, false);
    const land = {
      ...{ visitor: it.visitor, around: it.sea.around, lamps: [], dark: 0, wet: 0, mist: 0 },
      ...{ morning: 0, gale: 0, omen: 0, wind: [0.3, 0, 0.2] as Point, time: 0, pulse: 0 },
      ...{ still: false, overhead: [], floor: () => 1, clear: () => true, stir: () => undefined },
    };
    return { ...it, land: land satisfies Land };
  };

  it('has small ones stand up and ask', () => {
    const { land, run } = country([0, 2.6, 30]);
    const colony = new Colony({ at: [0, 1, 0], radius: 7, count: 8 }, 0.4, land);
    let asks = 0;
    const update = () => {
      land.time += STEP;
      colony.update(land, STEP);
      if (colony.cry === 'ask') asks++;
    };
    run(25, update);
    expect(asks).toBe(0);
    run(1.5, update, 'rising');
    expect(asks).toBe(1);
    expect(colony.each.filter(({ mood }) => mood === 'watching').length).toBeGreaterThan(3);
  });

  it('has one wing overhead cry back', () => {
    const { land, run } = country([0, 2.6, 0]);
    const flock = new Flock([{ at: [0, 40, 0], radius: 14, count: 3 }], []);
    let cries = 0;
    const update = () => {
      flock.update(land, STEP, []);
      cries += flock.each.filter(({ cry }) => cry).length;
    };
    run(3, update);
    expect(cries).toBe(0);
    run(2, update, 'rising');
    expect(cries).toBe(1);
  });
});

describe('a row of whistles', () => {
  it('has a tagalong answer in place, come and stay, go home, or flee', () => {
    const after = (call: Call, first?: Call) => {
      const { sea, run, visitor } = water([0, BED + 3, 24]);
      const one = new Tagalong({ at: [0, BED + 2, 0], radius: 4, count: 1 }, 0);
      const acts: string[] = [];
      const update = () => {
        one.update(sea, STEP, GAZE);
        if (one.act) acts.push(one.act);
      };
      run(4, update);
      if (first) run(14, update, first);
      acts.length = 0;
      run(1.5, update, call);
      return {
        acts,
        mood: one.mood,
        arms: one.arms,
        off: apart(one.rover.position, visitor.position),
      };
    };
    expect(after('twice')).toMatchObject({ acts: ['call'], mood: 'hovering' });
    expect(after('twice').arms).toBeGreaterThan(0.5);
    expect(after('short-long')).toMatchObject({ acts: ['call'], mood: 'coming' });
    expect(after('long-short', 'rising')).toMatchObject({ acts: [], mood: 'leaving' });
    expect(after('thrice', 'rising')).toMatchObject({ acts: ['ink'], mood: 'fled' });
  });

  it('has a burble do the same, and it blames nobody for a warning', () => {
    const { sea, run, visitor } = water([0, BED + 3, 6]);
    const one = new Burble({ at: [0, BED + 2, 0], radius: 4, count: 1 }, 1);
    one.bond.strokes = 40;
    const update = () => {
      one.update(sea, STEP, visitor.position, GAZE);
    };
    run(12, update, 'short-long');
    expect(['asking', 'coming', 'knowing']).toContain(one.mood);
    const { shy } = one;
    run(1.5, update, 'long-short');
    expect(['parting', 'leaving']).toContain(one.mood);
    run(1.5, update, 'thrice');
    expect(one.mood).toBe('fled');
    run(5, update);
    expect(one.shy).toBe(shy);
  });

  it('closes up a herd, moves it on, or brings one of the young', () => {
    const after = (call: Call) => {
      const { sea, run } = water([0, BED + 1, 26]);
      const herd = new Pasture({ at: [0, BED + 1, 0], radius: 10, count: 6 }, 0.4);
      const update = () => {
        herd.update(sea, STEP, 10);
      };
      run(4, update);
      run(3, update, call);
      return herd;
    };
    expect(after('thrice').mood).toBe('closing');
    expect(after('long-short').mood).toBe('leaving');
    expect(after('short-long').scout).toBeGreaterThanOrEqual(0);
    expect(after('twice')).toMatchObject({ mood: 'grazing', scout: -1 });
  });

  it('has all of a pod come, or go again', () => {
    const { sea, run, visitor } = water([0, BED + 6, 14]);
    const pod = new Pod('test_pod', [0, BED + 5, 0], 8);
    let now = 1;
    const update = () => {
      pod.update(sea, (now += STEP), visitor.position);
    };
    const visiting = () => pod.members.filter(({ mood }) => mood === 'visiting').length;
    run(0.5, update);
    run(2, update, 'twice');
    expect(visiting()).toBe(0);
    expect(pod.members.every(({ light }) => light > 1.3)).toBe(true);
    run(2, update, 'short-long');
    expect(visiting()).toBe(3);
    run(2, update, 'long-short');
    expect(visiting()).toBe(0);
    run(2, update, 'thrice');
    expect(pod.members.every(({ mood }) => mood === 'hushed')).toBe(true);
  });

  it('draws wicks in for longer, or sends them away from any light', () => {
    const { sea, run, visitor } = water([0, -14, 0], 1);
    const one = new Wick(2);
    const update = () => {
      one.update(sea, STEP);
    };
    run(8, update);
    run(28, update, 'short-long');
    expect(one.mood).toBe('drawn');
    run(9, update, 'long-short');
    expect(one.mood).toBe('roaming');
    expect(apart(one.rover.position, visitor.position)).toBeGreaterThan(6);
    run(1.5, update, 'thrice');
    expect(one.mood).toBe('hushed');
  });
});
