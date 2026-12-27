import { describe, expect, it } from 'vitest';
import { Walls } from '../core/walls';
import { PETTING, stroking, type Vec3 } from '../contracts';
import { Burble, IN_REACH, type BurbleCall, type BurbleMood } from './burble';
import { nobody, type Presence } from './neighbours';
import type { Point } from './round';
import { apart, type Sea } from './sea';

const STEP = 1 / 30;
const BED = -14;
const GAZE: Vec3 = [0, 0, -1];

/** Quiet water over a level bed, with somebody in it. */
function meet({ index = 0, from = [0, BED + 3, 12] as Vec3, strokes = 0 } = {}) {
  const visitor = {
    ...{ position: [...from] as Point, velocity: [0, 0, 0] as Point, speed: 0 },
    ...{ near: true, under: true, craft: false, noise: 0, cover: 0, quiet: 1 },
  };
  const hunters: Presence[] = [];
  const sea = {
    ...{
      visitor,
      around: { ...nobody, hunters },
      lamps: [],
      dark: 0,
      night: 0,
      time: 0,
      still: false,
      walls: new Walls(),
    },
    ...{ floor: () => BED, stir: () => undefined, halo: () => undefined },
  } satisfies Sea;
  const one = new Burble({ at: [0, BED + 1.5, 0], radius: 6, count: 1 }, index);
  one.bond.strokes = strokes;
  const said: BurbleCall[] = [];
  const moods: BurbleMood[] = [];
  const run = (seconds: number, each?: () => boolean | undefined) => {
    for (let t = 0; t < seconds; t += STEP) {
      sea.time += STEP;
      one.update(sea, STEP, visitor.position, GAZE);
      if (one.act) said.push(one.act);
      if (moods.at(-1) !== one.mood) moods.push(one.mood);
      if (each?.()) return;
    }
  };
  const far = () => apart(one.rover.position, visitor.position);
  return { sea, visitor, hunters, one, said, moods, run, far };
}
/** Somebody that it meets for the first time, and is bold or shy with. */
function find(shy: boolean) {
  for (let index = 0; index < 20; index++) {
    const it = meet({ index });
    it.run(6, () => it.one.mood === 'coming' || it.one.mood === 'peeking');
    if (it.one.shy === shy && it.one.mood !== 'home') return it;
  }
  throw new Error('It is always the same');
}

describe('the one that asks to be stroked', () => {
  it('comes warbling when it is bold, stops within reach and asks', () => {
    const { one, said, run, far, visitor } = find(false);
    run(20, () => one.mood === 'asking');
    expect(one.mood).toBe('asking');
    run(3);
    expect(said[0]).toBe('warble');
    expect(said).toContain('ask');
    expect(far()).toBeLessThan(1.7);
    expect(far()).toBeGreaterThan(0.8);
    expect(one.offers(far())).toBe(true);
    // In front of them, with its head up and its hands together.
    expect(one.rover.position[2]).toBeLessThan(visitor.position[2] - 0.7);
    expect(one.rover.nose[1]).toBeGreaterThan(0.3);
    expect(one.mien[2]).toBeGreaterThan(0.8);
  });

  it('gives up after a while if nobody puts out a hand', () => {
    const { one, said, run } = find(false);
    run(70, () => one.mood === 'leaving');
    expect(one.mood).toBe('leaving');
    expect(said.filter((what) => what === 'ask').length).toBeLessThanOrEqual(3);
    said.length = 0;
    run(40);
    expect(said).toEqual([]);
  });

  it('keeps in front of somebody that a current carries along', () => {
    const { one, run, far, visitor } = find(false);
    const drift = () => {
      visitor.position[2] -= 0.16 * STEP;
      return undefined;
    };
    run(20, () => one.mood === 'asking');
    run(1.5, drift);
    expect(one.pet()).toBe(true);
    run(PETTING.over + 4.5, drift);
    expect(one.mood).toBe('asking');
    run(6, () => {
      drift();
      const [x, y, z] = one.rover.position;
      const [ex, ey, ez] = visitor.position;
      // Their look goes level along -z.
      expect((ez - z) / Math.hypot(x - ex, y - ey, z - ez)).toBeGreaterThan(0.85);
      expect(far()).toBeGreaterThan(0.65);
      return undefined;
    });
  });

  it('comes up under the palm, shuts its eyes and purrs', () => {
    const { one, said, run, visitor } = find(false);
    run(24, () => one.mood === 'asking' && said.includes('ask'));
    expect(one.pet()).toBe(true);
    expect(one.pet()).toBe(false);
    const palm: Point = [0, 0, 0];
    let pressed = 0;
    let least = 1;
    run(PETTING.over, () => {
      const t = pressed++ * STEP;
      if (t < PETTING.touch + 0.3 || t > PETTING.over - 0.6) return false;
      one.palm(palm);
      // Never further than an arm is long, and never in their face.
      const off = apart(palm, visitor.position);
      expect(off).toBeLessThan(0.98);
      expect(off).toBeGreaterThan(0.45);
      least = Math.min(least, one.mien[0]);
      return false;
    });
    expect(least).toBeGreaterThan(0.85);
    expect(said.filter((what) => what === 'purr')).toHaveLength(1);
    run(4);
    expect(said).toContain('glad');
    expect(one.strokes).toBe(1);
    run(6, () => one.mood === 'asking');
    expect(one.mood).toBe('asking');
  });

  it('stays under the hand of somebody who moves a little', () => {
    const { one, run, visitor } = find(false);
    run(24, () => one.mood === 'asking');
    one.pet();
    let t = 0;
    run(PETTING.over - 0.1, () => {
      visitor.velocity[2] = -4 * Math.abs(Math.sin(4 * (t += STEP)));
      expect(one.mood).toBe('petted');
      return false;
    });
  });

  it('is glad when the hand goes early, and asks again if it had not come yet', () => {
    for (const [after, then] of [
      [1.4, 'glad'],
      [0.3, 'asking'],
    ] as const) {
      const { one, run, said } = find(false);
      run(24, () => one.mood === 'asking');
      one.letGo();
      expect(one.mood).toBe('asking');
      one.pet();
      run(after);
      one.letGo();
      expect(one.mood).toBe(then);
      run(0.1);
      expect(said.at(-1) === 'glad').toBe(then === 'glad');
      expect(one.strokes).toBe(then === 'glad' ? 1 : 0);
    }
  });

  it('keeps away when it is shy, and hides its eyes from whoever comes closer', () => {
    const { one, run, far, visitor, said } = find(true);
    run(8);
    expect(one.mood).toBe('peeking');
    expect(far()).toBeGreaterThan(5);
    const p = one.rover.position;
    visitor.position[0] = p[0] + 2.6;
    visitor.position[1] = p[1] + 0.8;
    visitor.position[2] = p[2] + 1.6;
    visitor.speed = 1.5;
    let hidden = 0;
    run(4, () => {
      hidden = Math.max(hidden, Math.min(one.mien[0], one.mien[2] - 1));
      return false;
    });
    expect(hidden).toBeGreaterThan(0.8);
    expect(said).toContain('peep');
    expect(one.pet()).toBe(false);
  });

  it('is won over by somebody who keeps still', () => {
    const { one, run, moods } = find(true);
    run(50, () => one.mood === 'asking');
    expect(moods).toContain('coming');
    expect(one.mood).toBe('asking');
  });

  it.each(['hunter', 'haste', 'motor'] as const)('is gone at once for a %s', (what) => {
    const { one, run, far, hunters, visitor, said } = find(false);
    run(24, () => one.mood === 'asking');
    if (what === 'hunter') hunters.push({ position: [0, BED + 2, 8], reach: 9 });
    if (what === 'motor') visitor.noise = 0.8;
    if (what === 'haste') [visitor.velocity[2], visitor.speed] = [-4.5, 4.5];
    run(0.1);
    expect(one.mood).toBe('fled');
    expect(said.at(-1)).toBe('start');
    visitor.velocity[2] = visitor.speed = 0;
    run(2);
    expect(far()).toBeGreaterThan(5);
  });

  it('is not of the same mind every time, and never for long', () => {
    const { one, run, visitor } = meet({ index: 3 });
    const met: boolean[] = [];
    for (let day = 0; day < 14; day++) {
      visitor.position[2] = 90;
      run(45);
      visitor.position[2] = 11;
      run(8, () => one.mood === 'coming' || one.mood === 'peeking');
      met.push(one.shy);
    }
    expect(met.filter(Boolean).length).toBeGreaterThan(3);
    expect(met.filter((shy) => !shy).length).toBeGreaterThan(3);
    for (let i = 2; i < met.length; i++)
      expect(met[i] === met[i - 1] && met[i] === met[i - 2]).toBe(false);
  });

  it('turns its face without a jerk', () => {
    const { one, run } = find(false);
    let before: Point = [...one.face];
    let most = 0;
    run(30, () => {
      most = Math.max(most, ...one.face.map((v, k) => Math.abs(v - (before[k] ?? 0))));
      before = [...one.face];
      return false;
    });
    expect(most / STEP).toBeLessThan(9);
  });

  it('is offered to a hand only from close by', () => {
    const { one } = meet();
    one.mood = 'asking';
    expect(one.offers(IN_REACH + 0.1)).toBe(false);
  });
});

describe('one that knows somebody', () => {
  const friend = (index = 0, from?: Vec3) => meet({ index, strokes: 12, ...(from && { from }) });
  /** Up to where it asks. */
  const greeted = (index = 0) => {
    const it = friend(index);
    it.run(40, () => it.one.mood === 'asking');
    expect(it.one.mood).toBe('asking');
    return it;
  };

  it('sees who it is from further off, and is with them sooner', () => {
    const from: Vec3 = [0, BED + 3, 15];
    const time = (strokes: number) => {
      const ways = Array.from({ length: 12 }, (_, index) => meet({ index, from, strokes }))
        .map((it) => {
          let t = 0;
          let left = 0;
          it.run(40, () => {
            t += STEP;
            if (it.one.mood === 'home') left = t;
            return it.one.mood === 'asking';
          });
          return it.moods.includes('peeking') ? null : { way: t - left, moods: it.moods };
        })
        .filter((one) => one !== null);
      return { ways, mean: ways.reduce((sum, { way }) => sum + way, 0) / ways.length };
    };
    const [stranger, known] = [time(0), time(12)];
    // It stops first to see who that is, and still wins.
    for (const { moods } of known.ways) expect(moods).toContain('knowing');
    for (const { moods } of stranger.ways) expect(moods).not.toContain('knowing');
    expect(known.mean).toBeLessThan(stranger.mean);
    expect(known.ways.length).toBeGreaterThan(stranger.ways.length);
    const far = friend(0, [0, BED + 3, 22]);
    far.run(20, () => far.one.mood === 'coming');
    expect(far.one.mood).toBe('coming');
  });

  it('lies down beside somebody who stays, and sleeps until they move', () => {
    const { one, run, far, visitor, said } = greeted();
    run(120, () => one.mood === 'dozing' && one.mien[0] > 0.95);
    expect(one.mood).toBe('dozing');
    run(14);
    expect(said).toContain('doze');
    expect(far()).toBeLessThan(2);
    // In front of them, and not under their feet.
    expect(one.rover.position[2]).toBeLessThan(visitor.position[2] - 0.3);
    visitor.position[2] += 4;
    run(1);
    expect(one.mood).not.toBe('dozing');
    expect(one.mien[0]).toBeLessThan(0.3);
  });

  it('goes home from anybody when a storm is near, and leaves what it was bringing', () => {
    for (const mood of ['asking', 'dozing', 'rooting'] as const) {
      const { sea, one, run } = greeted();
      if (mood === 'rooting') one.fetch(sea, [0, BED + 3, 12]);
      run(120, () => one.mood === mood);
      expect(one.mood).toBe(mood);
      one.present = 'anything';
      sea.around = { ...sea.around, omen: 1 };
      run(STEP);
      expect(one.mood).toBe('leaving');
      expect(one.present).toBeNull();
    }
  });

  it('looks after somebody who leaves, and then goes home', () => {
    const { one, run, visitor, moods } = greeted();
    run(40, () => {
      visitor.position[2] += 3 * STEP;
      return one.mood === 'parting';
    });
    expect(one.mood).toBe('parting');
    run(2);
    const [x, , z] = one.rover.nose;
    const [px, , pz] = one.rover.position;
    const off = Math.hypot(visitor.position[0] - px, visitor.position[2] - pz);
    expect((x * (visitor.position[0] - px) + z * (visitor.position[2] - pz)) / off).toBeGreaterThan(
      0.6,
    );
    visitor.position[2] = 200;
    run(6);
    expect(moods.at(-1)).toBe('leaving');
  });

  it('gets something out of the bed, and holds it out', () => {
    const { one, sea, run, visitor, moods, far } = greeted();
    expect(one.fetch(sea, visitor.position)).toBe(true);
    let lowest = 0;
    run(20, () => {
      if (one.mood === 'rooting') lowest = Math.min(lowest, one.rover.position[1]);
      if (one.mood === 'coming') one.present ??= 'shell';
      return one.mood === 'asking';
    });
    expect(moods).toContain('rooting');
    expect(lowest).toBeLessThan(BED + 0.9);
    run(2);
    expect([one.gives(far()), one.offers(far()), one.pet()]).toEqual([true, false, false]);
    expect(one.mien[2]).toBeGreaterThan(0.8);
    one.taken();
    run(0.1);
    expect([one.mood, one.present]).toEqual(['glad', null]);
  });

  it('puts it down for somebody who does not take it, and starts at a rush all the same', () => {
    const it = greeted();
    it.one.present = 'shell';
    let dropped = 0;
    it.run(70, () => {
      dropped += Number(it.one.drops);
      if (it.one.drops) it.one.present = null;
      return false;
    });
    expect(dropped).toBe(1);
    const other = greeted(1);
    [other.visitor.velocity[2], other.visitor.speed] = [-6, 6];
    other.run(0.1);
    expect(other.one.mood).toBe('fled');
  });
});

it('strokes from the brow to the back, and goes back through the water', () => {
  let was = stroking(0);
  let lands = 0;
  for (let t = 0; t < PETTING.over; t += 0.01) {
    const now = stroking(t);
    if (now.press > 0 && was.press <= 0) lands++;
    expect(Math.abs(now.along - was.along)).toBeLessThan(0.08);
    was = now;
  }
  expect(lands).toBe(PETTING.strokes);
});
