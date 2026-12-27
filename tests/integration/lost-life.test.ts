import { describe, expect, it } from 'vitest';
import type { Vec3 } from '../../src/contracts';
import { HOARD } from '../../src/core/hoard';
import type { Structure } from '../../src/core/walls';
import { LostLife, type Goods } from '../../src/wildlife';
import { lay, stage } from './sea-stage';

const DAY = 28 * 60;
const bed = [-120, -160] as const;
const home: Vec3 = [HOARD.at[0], HOARD.y, HOARD.at[1]];

/** Somebody beside a thing that they have just let go of, on the real bed. */
async function dropped(half = 0.1, structures: () => readonly Structure[] = () => []) {
  const [x, z] = bed;
  await lay([x, 0, z], 90);
  const here = await stage([x + 3, -20, z + 3], 2 * DAY + 500, 90, structures);
  const { services, camera, living } = here;
  const taken: { readonly item: string; readonly count: number }[] = [];
  let shown: Parameters<Goods['show']>[0] = [];
  let room = 99;
  const goods: Goods = {
    ...{ knows: (item) => item !== 'gone', tint: () => 0xe0a030, wedge: () => null },
    ...{ name: (item) => item, size: () => ({ half }), expect: () => null },
    ...{ hoard: () => undefined, dispose: () => undefined },
    show: (laid) => {
      shown = laid.map((one) => ({ ...one, at: [...one.at], up: [...one.up] }));
    },
    take: (item, _, count) => {
      const fits = Math.min(room, count);
      room -= fits;
      if (fits) taken.push({ item, count: fits });
      return fits;
    },
  };
  let prompt = () => '';
  const life = new LostLife(
    {
      watch: () => () => undefined,
      goods,
      accept: (_, __, name) => {
        prompt = name;
        return () => undefined;
      },
    },
    living,
  );
  life.init(services);
  const y = living.sea.floor(x, z, 0);
  if (y === null) throw new Error('No bed there');
  const at: Vec3 = [x, y, z];
  life.lose({ item: 'plate', count: 3 }, [x, y + 1.4, z], at);
  const [one] = life.things.strays;
  if (!one) throw new Error('Nothing was lost');
  const look = (from: Vec3, to: Vec3) => {
    camera.position.set(...from);
    camera.lookAt(...to);
    camera.updateMatrixWorld();
  };
  look([x + 3, y + 2, z + 3], at);
  const step = (dt = 1 / 20) => {
    here.step(dt);
    life.update(dt);
  };
  const { bus } = services as unknown as { bus: { emit: (name: string, news: unknown) => void } };
  return {
    ...{ here, life, one, at, look, step, taken, bus },
    get shown() {
      return shown;
    },
    get porter() {
      return life.porters.get(one);
    },
    prompt: () => prompt(),
    /** Until something is so, or for as many seconds as there are. */
    go: (seconds: number, until: () => boolean): boolean => {
      for (let t = 0; t < seconds; t += 1 / 20) {
        step();
        if (until()) return true;
      }
      return false;
    },
    fill: (places: number) => {
      room = places;
    },
  };
}

describe('what somebody loses', () => {
  it('sinks, is fetched on foot, and is carried off over the bed', async () => {
    const lost = await dropped();
    const { life, one, at, go } = lost;
    lost.step();
    expect(lost.shown[0]?.at[1]).toBeGreaterThan(at[1] + 1);
    expect(go(5, () => lost.shown[0]?.at[1] === at[1])).toBe(true);
    // Nobody is there yet, and it stays where it is.
    expect(go(4, () => life.porters.size > 0)).toBe(false);
    one.wait = 20;
    const moods = new Set<string>();
    let far = 0;
    const [before, step]: [number[], { most: number }] = [[...at], { most: 0 }];
    for (let t = 0; t < 70; t += 1 / 20) {
      lost.step();
      const { porter } = lost;
      if (porter) moods.add(porter.mood);
      const [now] = lost.shown;
      if (!now) throw new Error('It vanished');
      // It never jumps, and it never goes down into the ground or up into the water.
      step.most = Math.max(step.most, Math.hypot(...now.at.map((v, k) => v - (before[k] ?? 0))));
      before.splice(0, 3, ...now.at);
      const under = lost.here.living.sea.floor(now.at[0], now.at[2], now.at[1] + 1) ?? NaN;
      expect(now.at[1] - under).toBeGreaterThan(-0.12);
      expect(now.at[1] - under).toBeLessThan(0.6);
      far = Math.hypot(now.at[0] - at[0], now.at[2] - at[2]);
      lost.look([now.at[0] + 5, now.at[1] + 3, now.at[2] + 5], now.at);
    }
    expect([...moods].slice(0, 3)).toEqual(['coming', 'lifting', 'carrying']);
    expect(far).toBeGreaterThan(8);
    expect(step.most).toBeLessThan(0.16);
  }, 20_000);

  it('can be taken off the back of whoever carries it', async () => {
    const lost = await dropped();
    const { life, one, go, bus } = lost;
    one.wait = 3;
    expect(go(60, () => lost.porter?.mood === 'carrying')).toBe(true);
    go(3, () => false);
    const now = lost.shown[0]?.at;
    if (!now) throw new Error('It vanished');
    const [porter] = [lost.porter];
    lost.look([now[0] + 0.6, now[1] + 1.2, now[2] + 0.6], now);
    lost.step();
    expect(lost.prompt()).toBe('plate');
    // There is room for two of the three, so the last one is carried on.
    lost.fill(2);
    bus.emit('interaction:performed', { target: 'lost_thing' });
    expect(lost.taken).toEqual([{ item: 'plate', count: 2 }]);
    expect(one.count).toBe(1);
    expect(life.porters.get(one)).toBe(porter);
    lost.fill(9);
    lost.step();
    bus.emit('interaction:performed', { target: 'lost_thing' });
    expect(life.things.strays).toHaveLength(0);
    expect(life.leaving).toHaveLength(1);
    expect(go(20, () => life.leaving.length === 0)).toBe(true);
    expect(lost.shown).toHaveLength(0);
  });

  it('is as much as several of them can carry if it is large', async () => {
    const lost = await dropped(0.26);
    lost.one.wait = 6;
    expect(lost.go(10, () => !!lost.porter)).toBe(true);
    expect(lost.porter?.walkers).toHaveLength(3);
  });

  it('gets home while nobody looks, and lies in the middle of its own colour', async () => {
    const lost = await dropped();
    const { one, look, step } = lost;
    step();
    look([300, -10, 300], [310, -10, 300]);
    const { sky } = lost.here.services as unknown as { sky: { seconds: number } };
    for (let i = 0; i < 20 && one.slot === null; i++) {
      sky.seconds += 60;
      lost.life.update(0.05);
    }
    expect(one.slot).not.toBeNull();
    expect(lost.shown).toHaveLength(0);
    await lay(home, 60);
    look([home[0] + 3, home[1] + 3, home[2] + 3], home);
    step();
    const [there] = lost.shown;
    expect(there?.item).toBe('plate');
    expect(Math.hypot((there?.at[0] ?? 0) - home[0], (there?.at[2] ?? 0) - home[2])).toBeLessThan(
      HOARD.radius,
    );
    // Those who live there walk round it, and not over it.
    for (let t = 0; t < 20; t += 0.05) {
      step();
      for (const { walker } of lost.life.keepers) {
        const [x, , z] = walker.position;
        expect(Math.hypot(x - home[0], z - home[2])).toBeGreaterThan(1);
      }
    }
  });

  it('is let go when an older save is loaded, with whatever is not known any more', async () => {
    const lost = await dropped();
    const { life, one, bus } = lost;
    one.wait = 5;
    expect(lost.go(8, () => !!lost.porter)).toBe(true);
    life.things.lay({ item: 'gone', count: 1 }, [0, -20, 0]);
    bus.emit('save:loaded', {});
    expect(life.porters.size).toBe(0);
    expect(life.things.strays.map(({ item }) => item)).toEqual(['plate']);
  });
});
