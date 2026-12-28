import { expect, it } from 'vitest';
import type { Vec3 } from '../../src/contracts';
import { apart } from '../../src/wildlife/sea';
import { creatures, stage } from './sea-stage';

const homeOf = (habit: string, n = 0): Vec3 => {
  const at = creatures.find((one) => one.habit === habit)?.grounds?.[n]?.at;
  if (!at) throw new Error('Nobody lives there');
  return at;
};

it('lets the sea round one place get used to somebody who only sits there, and no other', async () => {
  const [x, y, z] = homeOf('shoals');
  const here = await stage([x, y, z], 200, 120);
  const { familiars, shoals } = here.living;
  for (let t = 0; t < 240; t += 0.1) here.step(0.1);
  const learned = familiars.of('shoals', [x, y, z]).learned;
  expect(learned).toBeGreaterThan(0.01);
  expect(learned).toBeLessThan(0.1);
  const strangers = shoals.filter(({ home }) => apart(home, [x, y, z]) > 200);
  expect(strangers.length).toBeGreaterThan(5);
  for (const { familiar } of strangers) expect(familiar.learned).toBe(0);
  const saved = JSON.stringify(familiars.saveProvider().capture());
  expect(saved.length).toBeLessThan(400);
});

it('has a school on the real bed come round somebody it knows, and not a stranger', async () => {
  const [x, y, z] = homeOf('shoals');
  const company = async (known: number) => {
    const here = await stage([x + 6, y, z], 200, 120);
    for (const { familiar } of here.living.shoals) familiar.learned = familiar.known = known;
    let most = 0;
    for (let t = 0; t < 60; t += 0.05) {
      here.step(0.05);
      most = Math.max(most, ...here.living.shoals.map((one) => one.company));
    }
    return most;
  };
  expect(await company(0)).toBe(0);
  expect(await company(0.9)).toBeGreaterThan(0.9);
}, 30_000);

it('never makes anything that hunts or keeps its ground any milder', async () => {
  const at = homeOf('keeps_ground');
  const post: Vec3 = [at[0] + 3, at[1] + 1, at[2]];
  const struck = async (known: number) => {
    const here = await stage(post, 200, 120);
    const { living } = here;
    // Everybody who can know somebody does.
    for (const { habit } of creatures) {
      if (!habit) continue;
      const one = living.familiars.of(habit, at);
      one.learned = one.known = known;
    }
    for (let t = 0; t < 60; t += 0.05) {
      here.step(0.05);
      if (living.wardens.some(({ mood }) => mood === 'charging')) return t;
    }
    return Infinity;
  };
  const usual = await struck(0);
  expect(usual).toBeLessThan(60);
  expect(await struck(1)).toBeCloseTo(usual, 1);
}, 30_000);
