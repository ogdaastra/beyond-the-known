import { Box3 } from 'three';
import { describe, expect, it } from 'vitest';
import { Walls } from '../core/walls';
import type { Vec3 } from '../contracts';
import { Cinderback } from './cinderback';
import { Comber } from './comber';
import type { Deep } from './deep';
import { deepLooks } from './deep-bodies';
import { Drove } from './drove';
import { CHAMBERS, greatOne, LENGTH } from './great-body';
import { GreatOne } from './great-one';
import { flat, type Footing, type Ground } from './land';
import { Latelight } from './latelight';
import { Listener, type Call } from './listener';
import { nobody } from './neighbours';
import { Saltskate } from './saltskate';
import { apart } from './sea';
import { Skein } from './skein';

const STEP = 1 / 30;
const FAR: Vec3 = [500, 2, 0];
const BEAT = 12;

/** A level bed at 0, with somebody a long way off. */
const water = () => ({
  visitor: {
    position: [...FAR] as [number, number, number],
    velocity: [0, 0, 0] as [number, number, number],
    speed: 0,
    near: true,
    under: true,
    craft: false,
    noise: 0,
    cover: 0,
    quiet: 1,
  },
  around: nobody,
  lamps: [],
  dark: 1,
  night: 1,
  time: 0,
  still: false,
  walls: new Walls(),
  floor: () => 0,
  stir: () => undefined,
  halo: () => undefined,
});
const land: Footing = { floor: () => 0, clear: () => true };
const ground: Ground = { at: [0, 1.5, 0], radius: 7, count: 1 };
/** The pull is on for the first half of every beat. */
const draught = (seconds: number) => (((seconds % BEAT) + BEAT) % BEAT < 6 ? 1 : 0);
/** Boils from 7 s to 13 s of each minute, and works up to it before that. */
const boiling = (seconds: number) => {
  const t = seconds % 60;
  return t < 7 ? t / 7 - 1 : t < 13 ? (t - 7) / 6 : null;
};
const vents: Deep['vents'] = [{ at: [20, 0, 0], boiling }];

/** Runs it for so many seconds, and gives every sign, rush and blow with when it came. */
function watch(
  one: Latelight | Cinderback,
  sea: ReturnType<typeof water>,
  seconds: number,
  each: (t: number) => void = () => undefined,
): { readonly act: string; readonly t: number }[] {
  const acts: { act: string; t: number }[] = [];
  for (let t = 0; t < seconds; t += STEP) {
    each(t);
    // No chimney is anywhere near.
    if (one instanceof Latelight) one.update(sea, STEP, t);
    else one.update(sea, land, { vents: [] }, STEP, t);
    if (one.temper.act) acts.push({ act: one.temper.act, t });
  }
  return acts;
}

describe('the two that keep their ground', () => {
  const kinds = [
    ['the one that lies in wait', () => new Latelight(ground, 0), [2, 1.4, 1]],
    ['the armoured one', () => new Cinderback(ground, 0), [4, 1.2, 1]],
  ] as const;

  it.each(kinds)('%s warns for seconds, strikes once, and lets go', (_name, hatch, spot) => {
    const sea = water();
    const one = hatch();
    watch(one, sea, 1);
    sea.visitor.position = [...spot];
    const acts = watch(one, sea, 25);
    expect(acts[0]?.act).toBe('sign');
    expect(acts.filter(({ act }) => act === 'sign').length).toBeGreaterThanOrEqual(4);
    const rush = acts.find(({ act }) => act === 'rush');
    expect((rush?.t ?? 0) - (acts[0]?.t ?? 0)).toBeGreaterThan(4.5);
    // One blow, and then nothing at all, though nobody has moved.
    expect(acts.filter(({ act }) => act === 'strike')).toHaveLength(1);
    expect(acts.at(-1)?.act).toBe('strike');
    expect(one.temper.mood).toBe('spent');
  });

  it.each(kinds)('%s does nothing to somebody who backs away', (_name, hatch, spot) => {
    const sea = water();
    const one = hatch();
    watch(one, sea, 1);
    sea.visitor.position = [...spot];
    let warned = -1;
    const acts = watch(one, sea, 30, (t) => {
      if (warned < 0 && one.temper.mood === 'warning') warned = t;
      if (warned < 0 || t < warned + 3) return;
      // Slowly, and straight back.
      sea.visitor.velocity = [0.9, 0, 0.3];
      sea.visitor.speed = 0.95;
      sea.visitor.position[0] += 0.9 * STEP;
      sea.visitor.position[2] += 0.3 * STEP;
    });
    expect(warned).toBeGreaterThan(0);
    expect(acts.some(({ act }) => act !== 'sign')).toBe(false);
  });

  it.each(kinds)('%s takes no notice of somebody who goes by', (_name, hatch) => {
    const sea = water();
    const one = hatch();
    sea.visitor.velocity = [1.2, 0, 0];
    sea.visitor.speed = 1.2;
    const acts = watch(one, sea, 30, (t) => {
      sea.visitor.position = [-18 + 1.2 * t, 2, 12];
    });
    expect(acts).toEqual([]);
  });

  it('starts over when a save is loaded', () => {
    const sea = water();
    const one = new Latelight(ground, 0);
    sea.visitor.position = [2, 1.4, 1];
    watch(one, sea, 4);
    expect(one.temper.mood).toBe('warning');
    one.reset();
    expect(one.temper.mood).toBe('calm');
    expect(one.temper.stage).toBe('none');
  });

  it('shuts itself before a chimney boils, and then minds nobody', () => {
    const sea = water();
    const one = new Cinderback(ground, 0);
    sea.visitor.position = [4, 1.2, 1];
    let shut = -1;
    for (let t = 55; t < 72; t += STEP) {
      one.update(sea, land, { vents }, STEP, t);
      if (one.shuts) shut = t;
      // It may be in the middle of a warning, but it does not strike while the ground works.
      if (t > 60.1 && t < 73) expect(one.temper.act).toBeNull();
    }
    expect(shut).toBeGreaterThanOrEqual(60);
    expect(shut).toBeLessThan(61);
    expect(one.sunk).toBeGreaterThan(0.9);
    expect(one.plates).toBeLessThan(0.05);
  });
});

describe('the ribbons at the mouth', () => {
  it('tie themselves up before the water pulls, and come loose after it', () => {
    const skein = new Skein({ at: [0, 0, 0], radius: 8, count: 24 }, 1);
    const wide = () => {
      let most = 0;
      for (let i = 0; i < 24; i++)
        most = Math.max(most, Math.hypot(...skein.body.subarray(i * 6, i * 6 + 3)));
      return most;
    };
    const at = (until: number, from: number) => {
      for (let t = from; t < until; t += STEP) skein.update({ draught }, STEP, t, []);
    };
    at(10, 6);
    expect(skein.tie).toBeLessThan(0.25);
    const loose = wide();
    at(11.9, 10);
    // The pull begins at 12.
    expect(skein.tie).toBeGreaterThan(0.6);
    at(15, 11.9);
    expect(wide()).toBeLessThan(0.65 * loose);
    at(22, 15);
    expect(skein.tie).toBeLessThan(0.2);
  });

  it('get out of the way, and close up again', () => {
    const skein = new Skein({ at: [0, 0, 0], radius: 8, count: 24 }, 1);
    const still = { draught: () => 0 };
    for (let t = 0; t < 3; t += STEP) skein.update(still, STEP, t, []);
    const me = { position: [...skein.body.subarray(0, 3)] as unknown as Vec3, reach: 2.5 };
    for (let t = 3; t < 5; t += STEP) skein.update(still, STEP, t, [me]);
    expect(skein.fear).toBeGreaterThan(0.1);
    for (let i = 0; i < 24; i++)
      expect(
        apart([...skein.body.subarray(i * 6, i * 6 + 3)] as unknown as Vec3, me.position),
      ).toBeGreaterThan(0.8);
    for (let t = 5; t < 20; t += STEP) skein.update(still, STEP, t, []);
    expect(skein.fear).toBeLessThan(0.05);
  });
});

describe('the ones on the falling sand', () => {
  it('climb, hold on while it is pulled from under them, and never come to the top', () => {
    const heap: Ground = { at: [0, 30, 0], radius: 40, count: 1 };
    const slope: Footing = { floor: (x, z) => 26 - 0.5 * Math.hypot(x, z), clear: () => true };
    const one = new Comber(heap, 0);
    const moods = new Set<string>();
    let least = Infinity;
    let held = 0;
    for (let t = 0; t < 180; t += 1 / 15) {
      const before = [...one.walker.position] as Vec3;
      const pull = draught(t);
      one.update(slope, 1 / 15, pull, FAR, 0);
      moods.add(one.mood);
      if (one.seated) least = Math.min(least, flat(one.walker.position, heap.at));
      if (one.mood === 'holding') held = Math.max(held, apart(before, one.walker.position));
    }
    // The sand carries it off again some metres short of the middle.
    expect(least).toBeGreaterThan(6);
    expect(held).toBeLessThan(0.12);
    expect(moods).toContain('climbing');
    expect(moods).toContain('holding');
    expect(moods).toContain('sliding');
  });

  it('hide from haste, and not from people', () => {
    const hides = (haste: number) => {
      const one = new Comber({ at: [0, 1, 0], radius: 40, count: 1 }, 0);
      for (let i = 0; i < 30; i++) {
        const [x, , z] = one.walker.position;
        one.update(land, STEP, 0, [x + 2, 1, z], haste);
      }
      return one.mood === 'hiding';
    };
    expect(hides(0.6)).toBe(false);
    expect(hides(3)).toBe(true);
  });
});

describe('the herd under the forest', () => {
  const run = (speed: number, close: number) => {
    const sea = water();
    const drove = new Drove({ at: [0, 40, 0], radius: 12, count: 8 }, 0.9);
    for (let t = 0; t < 4; t += STEP) drove.update(sea, STEP, []);
    const from = drove.each[4]?.rover.position ?? [0, 0, 0];
    let bunched = false;
    sea.visitor.speed = speed;
    for (let t = 0; t < 5; t += STEP) {
      sea.visitor.position = [from[0] + close, from[1], from[2]];
      drove.update(sea, STEP, []);
      bunched ||= drove.mood === 'bunching';
    }
    return bunched;
  };

  it('lets somebody quiet come close, and nobody in a hurry', () => {
    expect(run(0.5, 4)).toBe(false);
    expect(run(3.5, 4)).toBe(true);
  });

  it('keeps apart from each other', () => {
    const drove = new Drove({ at: [0, 40, 0], radius: 16, count: 12 }, 0.9);
    const sea = water();
    for (let t = 0; t < 20; t += STEP) drove.update(sea, STEP, []);
    const grown = drove.each.filter(({ size }) => size > 0.6);
    for (const [i, a] of grown.entries())
      for (const b of grown.slice(i + 1))
        expect(apart(a.rover.position, b.rover.position)).toBeGreaterThan(1.9);
  });
});

describe('the ones on the brine', () => {
  it('push off together, stay on their lake, and are gone from the side that boils', () => {
    const lake = [0, 0, 18] as const;
    const all = Array.from({ length: 6 }, (_, i) => new Saltskate(lake, -3, i));
    const near: Deep['vents'] = [{ at: [30, 0, 0], boiling }];
    let quick = 0;
    for (let t = 0; t < 72; t += STEP)
      for (const one of all) {
        one.update({ vents: near, beat: BEAT }, STEP, t, FAR);
        const [x, y, z] = one.position;
        expect(Math.hypot(x, z)).toBeLessThan(18);
        expect(y).toBeCloseTo(-3, 1);
        if (t > 24 && t < 24.6) quick = Math.max(quick, one.stroke);
        // By the time that it boils they are on the far side.
        if (t > 68) expect(x).toBeLessThan(2);
      }
    expect(quick).toBeGreaterThan(0.5);
  });
});

/** A ring in the last room, a straight hole up out of it, and a shelf beside that. */
const round: Vec3[] = [
  [0, -60, 0],
  [0, 0, 0],
  [0, 60, 0],
  [60, 90, 0],
  [120, 90, 0],
  [160, 90, 60],
  [120, 60, 120],
  [60, -30, 120],
  [0, -60, 90],
  [-30, -60, 40],
];
const stop: Vec3 = [22, 55, 30];
const visit = {
  way: [...round.slice(0, 2), [10, 40, 16], stop, [50, 75, 20], ...round.slice(4)] as Vec3[],
  stop,
};
const rooms = { beat: BEAT, notes: [0.1, 1.2, 2.3, 3.4], round, visit };

describe('the great one', () => {
  const swim = (one: GreatOne, eye: Vec3, from: number, to: number, each?: (t: number) => void) => {
    for (let t = from; t < to; t += STEP) {
      one.update(water(), STEP, t, t, eye);
      each?.(t);
    }
  };

  it('is where the hour has it, whether or not anybody was there to see', () => {
    const [seen, unseen] = [new GreatOne(rooms), new GreatOne(rooms)];
    swim(seen, [0, 0, 5], 0, 40);
    unseen.update(water(), STEP, 39.99, 39.99, [0, 0, 5]);
    seen.update(water(), STEP, 39.99, 39.99, [0, 0, 5]);
    expect(unseen.spine).toEqual(seen.spine);
    // All of it lies along its way, one joint behind the other.
    for (const [i, joint] of seen.spine.entries()) {
      const next = seen.spine[i + 1];
      if (next) expect(apart(joint, next)).toBeGreaterThan(2);
      if (next) expect(apart(joint, next)).toBeLessThan(2.8);
      expect(Math.hypot(...(seen.sides[i] ?? [0, 0, 0]))).toBeCloseTo(1, 1);
    }
  });

  it('calls once in every beat, and lights its chambers one after another', () => {
    const one = new GreatOne(rooms);
    const calls: number[] = [];
    const lit: number[] = [];
    swim(one, [0, 0, 5], 6, 40, (t) => {
      if (one.call) calls.push(t);
      if (t < 12 || t > 17) return;
      const most = one.notes.indexOf(Math.max(...one.notes));
      if (one.notes[most as 0 | 1 | 2 | 3] > 0.8 && lit.at(-1) !== most) lit.push(most);
    });
    expect(calls).toHaveLength(3);
    for (const t of calls) expect(t % BEAT).toBeLessThan(0.1);
    expect(lit).toEqual([0, 1, 2, 3]);
  });

  it('comes to the shelf when something answers, answers it twice, and goes on', () => {
    const one = new GreatOne(rooms);
    const eye: Vec3 = [22, 55, 45];
    swim(one, eye, 0, 1);
    one.summon();
    const answers: { t: number; far: number }[] = [];
    let last: Vec3 = [...(one.spine[0] ?? stop)];
    let jump = 0;
    let gone = 0;
    swim(one, eye, 1, 300, (t) => {
      const nose = one.spine[0] ?? stop;
      // It never leaps while somebody can see it.
      if (one.far < 60) jump = Math.max(jump, apart(last, nose));
      last = [...nose];
      if (one.call === 'answer') answers.push({ t, far: apart(nose, stop) });
      if (!gone && answers.length && one.mood === 'round') gone = t;
    });
    expect(answers).toHaveLength(2);
    for (const { far } of answers) expect(far).toBeLessThan(2);
    expect(jump).toBeLessThan(1);
    expect(gone).toBeGreaterThan(answers[1]?.t ?? Infinity);
    expect(one.mood).toBe('round');
  });

  it('is back on its round after a load, and is not called twice', () => {
    const one = new GreatOne(rooms);
    const fresh = new GreatOne(rooms);
    swim(one, stop, 0, 1);
    one.summon();
    swim(one, stop, 1, 30);
    one.forget();
    one.update(water(), STEP, 31, 31, stop);
    fresh.update(water(), STEP, 31, 31, stop);
    expect(one.mood).toBe('round');
    expect(one.spine).toEqual(fresh.spine);
  });

  it('pushes away whoever would swim into it', () => {
    const one = new GreatOne(rooms);
    one.update(water(), STEP, 20, 20, [0, 0, 5]);
    const [mid, side] = [one.spine[6] ?? stop, one.sides[6] ?? stop];
    const out: [number, number, number] = [0, 0, 0];
    const beside = (far: number): Vec3 => [
      mid[0] + side[0] * far,
      mid[1] + side[1] * far,
      mid[2] + side[2] * far,
    ];
    expect(one.wash(beside(3), out)).toBe(true);
    expect(out[0] * side[0] + out[1] * side[1] + out[2] * side[2]).toBeGreaterThan(2);
    expect(one.wash(beside(30), out)).toBe(false);
  });
});

describe('the tall ones', () => {
  it('stand where they can be stood, bow as the call goes by, and fold for somebody close', () => {
    const place: Ground = { at: [0, 1.5, 0], radius: 9, count: 7 };
    const all = Array.from({ length: 7 }, (_, i) => new Listener(place, i));
    for (const one of all) {
      expect(one.settle(() => 0)).toBe(true);
      expect(flat(one.position, place.at)).toBeLessThan(10.5);
    }
    for (const [i, a] of all.entries())
      for (const b of all.slice(i + 1)) expect(apart(a.position, b.position)).toBeGreaterThan(1.1);
    const [first] = all;
    if (!first) throw new Error('Nobody stands there');
    const call: Call = { from: [0, 30, 60], at: 10, answered: false };
    let most = 0;
    for (let t = 8; t < 22; t += STEP) {
      first.update(STEP, t, FAR, call.from, t >= 10 ? call : null);
      if (t < 10) expect(first.bow).toBeLessThan(0.05);
      most = Math.max(most, first.bow);
    }
    expect(most).toBeGreaterThan(0.6);
    expect(first.bow).toBeLessThan(0.1);
    const [x, y, z] = first.position;
    for (let t = 22; t < 26; t += STEP) first.update(STEP, t, [x + 1, y + 1.5, z], call.from, null);
    expect(first.fold).toBeGreaterThan(0.9);
  });
});

describe('the bodies of the deep', () => {
  const bodies = [
    ...Object.entries(deepLooks).map(([habit, look]) => [habit, look.body] as const),
    ['calls_round', greatOne] as const,
  ];

  it.each(bodies)('%s is whole, and points the right way', { timeout: 30_000 }, (habit, make) => {
    const body = make();
    for (const name of ['position', 'normal', 'color', 'glow', 'limb'] as const) {
      const { array } = body.getAttribute(name);
      expect(array.every((v) => Number.isFinite(v))).toBe(true);
    }
    const normal = body.getAttribute('normal');
    for (let i = 0; i < normal.count; i += 7)
      expect(Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i))).toBeGreaterThan(0.5);
    // Few enough corners for a whole room of them.
    const { index } = body;
    expect((index?.count ?? Infinity) / 3).toBeLessThan(habit === 'calls_round' ? 26_000 : 16_000);
    body.dispose();
  });

  it('has the great one no thicker than the way that was cut for it', { timeout: 30_000 }, () => {
    const body = greatOne();
    body.computeBoundingBox();
    const { min, max } = body.boundingBox ?? new Box3();
    expect(max.y - min.y).toBeLessThan(7);
    expect(Math.max(max.x, -min.x)).toBeLessThan(6);
    expect(max.z).toBeLessThan(0.2);
    expect(-min.z).toBeLessThan(LENGTH + 2);
    for (const [back, half] of CHAMBERS) expect(back + half).toBeLessThan(17);
    body.dispose();
  });
});
