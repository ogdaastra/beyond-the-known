import { expect, it } from 'vitest';
import type { Vec3 } from '../../src/contracts';
import { SearcherLife } from '../../src/wildlife';
import { open } from '../../src/wildlife/searcher';
import type { Sea } from '../../src/wildlife/sea';
import { bedAt, stage } from './sea-stage';

const DEEP: Vec3 = [160, -62, -580];
const ZERO: Vec3 = [0, 0, 0];

/** With somebody in the deep water of the north at night. */
async function night() {
  const sea = await stage(DEEP, 1300, 120);
  let shown = 0;
  const figure = {
    lamp: ZERO,
    show: () => {
      shown++;
    },
    hide: () => undefined,
    update: () => undefined,
    dispose: () => undefined,
  };
  const watch = () => () => undefined;
  const ways = { watch, struck: () => undefined, breathing: () => false, busy: () => false };
  const life = new SearcherLife({ ...ways, figure: () => figure }, sea.living);
  const audio = { ...sea.services.audio, expect: () => undefined };
  life.init({ ...sea.services, audio });
  const run = (seconds: number) => {
    for (let t = 0; t < seconds; t += 0.05) {
      sea.step(0.05);
      life.update(0.05);
    }
  };
  return { ...sea, life, run, shown: () => shown };
}

it('finds room for itself in the real sea, and costs nothing until then', async () => {
  const { life, run, shown, heard, drawn } = await night();
  const mine = () => [...drawn].filter(({ name }) => ['searcher', 'torches'].includes(name));
  run(2);
  expect(life.one.about).toBe(false);
  expect(mine().map(({ visible }) => visible)).toEqual([false, false]);
  expect(shown()).toBe(0);
  expect(life.looming).toEqual([]);
  const walls = { gap: (_: Vec3, reach: number) => reach };
  const sea = { floor: bedAt, walls } as unknown as Sea;
  expect(open(sea, DEEP, 24)).toBe(true);
  // From here on it is only a matter of time.
  const { lessons } = life;
  const save = lessons.saveProvider();
  // One that has just begun falls silent while nobody moves.
  save.restore({ ...save.capture(), waits: 0, level: 2 });
  run(8);
  expect(life.one.mood).toBe('calling');
  expect(heard.some(({ name }) => /^stranger_\d+_[ab]$/.test(name))).toBe(true);
  life.one.begin([DEEP[0], DEEP[1], DEEP[2] + 8], DEEP);
  run(10);
  expect(mine().map(({ visible }) => visible)).toEqual([true, true]);
  expect(life.looming.length).toBe(1);
  run(30);
  expect(life.one.about).toBe(false);
  expect(mine().map(({ visible }) => visible)).toEqual([false, false]);
  expect(lessons.times).toBe(1);
  life.dispose();
}, 20_000);
