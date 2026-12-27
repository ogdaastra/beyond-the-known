import { expect, it } from 'vitest';
import { Back } from '../../src/player/back';
import { breathing } from '../../src/riders-air';
import { Round, type Point } from '../../src/wildlife/round';
import { Temper } from '../../src/wildlife/temper';
import { creatures, stage } from './sea-stage';

const STEP = 0.2;
const way = new Round(creatures.find(({ habit }) => habit === 'roams')?.round ?? []);

/** Somebody in the water on its way, `ahead` metres before it comes. */
async function waiting(ahead = 80) {
  const at: Point = [0, 0, 0];
  const here = await stage([...way.sample(40 + ahead, at)] as Point, 40 / 1.3, 60);
  const news: number[] = [];
  here.services.bus.on('wildlife:alarm', ({ metres }) => news.push(metres));
  const run = (seconds: number, each: () => void = () => undefined) => {
    for (let t = 0; t < seconds; t += STEP) {
      here.step(STEP);
      each();
    }
  };
  const said = (name: string) => here.heard.filter((one) => one.name.startsWith(name)).length;
  return { ...here, run, said, news };
}

it('comes to a stranger without its lights, and roars', async () => {
  const { living, run, said, news } = await waiting();
  const { giants } = living;
  let frightful = 0;
  run(60, () => {
    const [one] = living.looming;
    if ((giants[0]?.far ?? 99) < 30) frightful = Math.max(frightful, one?.strange ?? 0);
  });
  expect(frightful).toBe(1);
  expect(said('giant_roar')).toBe(1);
  expect(said('giant_hello')).toBe(0);
  expect(news).toContain(54);
});

it('says hello to an old friend, and nobody has to hide from it', async () => {
  const { living, run, said, news } = await waiting();
  living.regular.suppose(true, 90_000);
  run(60);
  expect(said('giant_roar')).toBe(0);
  expect(said('giant_hello')).toBe(1);
  expect(Math.max(0, ...news)).toBeLessThan(20);
  expect(living.meeting).toBe('friend');
});

it('lets nothing hurt whoever it carries', async () => {
  const { living, run, said, news } = await waiting();
  run(75);
  const before = news.length;
  const nature = {
    notices: 16,
    ground: 9,
    warns: 5,
    signs: [1, 2, 3],
    tries: 2,
    reach: 2,
    rests: 40,
  };
  const [mount] = living.mounts;
  if (!mount) throw new Error('Nobody can hold on to it');
  const { visitor } = living.sea;
  const at: Point = [visitor.position[0] + 4, visitor.position[1], visitor.position[2]];
  const meet = (guard: typeof visitor.guard) => {
    const temper = new Temper(nature);
    const acts = new Set<string>();
    visitor.guard = guard ?? null;
    for (let t = 0; t < 14; t += STEP) {
      temper.update(living.sea, STEP, at, at);
      if (temper.act) acts.add(temper.act);
    }
    return { acts, temper };
  };
  // Anybody else is warned, and then struck at.
  expect(meet(null).acts).toContain('rush');
  const { acts, temper } = meet(living.ward);
  expect(acts).toEqual(new Set(['sign']));
  expect(temper.mood).toBe('spent');
  expect(said('giant_ward')).toBe(1);
  expect(news.slice(before)).toContain(54);
});

it('has holes for air on the part of its back that somebody can hold on to', async () => {
  const { living } = await waiting();
  const [mount] = living.mounts;
  if (!mount) throw new Error('Nobody can hold on to it');
  const back = new Back(mount.skin(), mount.back);
  const { fore, aft, wide } = mount.back;
  expect(mount.air?.length).toBe(12);
  for (const [x, y, z] of mount.air ?? []) {
    expect(Math.abs(x)).toBeLessThan(wide);
    expect(z).toBeLessThan(fore);
    expect(z).toBeGreaterThan(aft);
    // Its rim stands up out of the skin, and the hole goes down in the middle.
    expect(y - (back.height(x, z) ?? 0)).toBeGreaterThan(0.05);
    const rim = Math.max(...[0.12, 0.16, 0.2, 0.24].map((far) => back.height(x + far, z) ?? 0));
    expect(Math.abs(y - rim)).toBeLessThan(0.08);
  }
  // Somebody can still pull themselves along the middle of it, all the way.
  for (let z = fore - 0.3; z > aft; z -= 0.2) expect(back.flat(0, z)).toBe(true);
  // All of them breathe out by turns.
  const hard = (mount.air ?? []).map(([, , z]) => breathing(2, z));
  expect(Math.max(...hard) - Math.min(...hard)).toBeGreaterThan(0.4);
});
