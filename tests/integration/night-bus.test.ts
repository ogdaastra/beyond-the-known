import { expect, it } from 'vitest';
import { Round, type Point } from '../../src/wildlife/round';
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
