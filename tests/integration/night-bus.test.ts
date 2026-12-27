import { readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { Back } from '../../src/player/back';
import { breathing } from '../../src/riders-air';
import { Round, type Point } from '../../src/wildlife/round';
import { Temper } from '../../src/wildlife/temper';
import { Colossus } from '../../src/wildlife/colossus';
import { Itinerary } from '../../src/wildlife/itinerary';
import type { Sea } from '../../src/wildlife/sea';
import { bedAt, creatures, lay, stage } from './sea-stage';

const STEP = 0.2;
/** Metres over the ground to the nearest wreck, piece of gear or store of anything. */
const riches = ['fragments', 'salvage'].flatMap((dir) =>
  readdirSync(`content/${dir}`).flatMap((name) => {
    const all = JSON.parse(readFileSync(`content/${dir}/${name}`, 'utf8')) as {
      readonly at?: readonly [number, number];
      readonly pieces?: readonly { readonly at: Point }[];
    }[];
    return all.flatMap(({ at, pieces = [] }) => [
      ...(at ? [at] : []),
      ...pieces.map((piece) => [piece.at[0], piece.at[2]] as const),
    ]);
  }),
);
const rich = ([x, , z]: readonly [number, number, number]) =>
  Math.min(...riches.map(([a, b]) => Math.hypot(a - x, b - z)));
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

const kind = creatures.find(({ habit }) => habit === 'roams');
const deeper = kind?.deeper ?? [];

it('goes deeper for a deeper suit, and never deeper than that', async () => {
  expect(deeper.map(({ rated }) => rated)).toEqual([50, 140, 330]);
  for (const { rated, round, stops } of deeper) {
    const course = new Round(round);
    const at: Point = [0, 0, 0];
    let [low, least, steep, was] = [0, Infinity, 0, course.sample(-2, [0, 0, 0])[1]];
    for (let s = 0; s < course.length; s += 60) await lay([...course.sample(s, at)] as Point, 45);
    for (let s = 0; s < course.length; s += 2) {
      course.sample(s, at);
      low = Math.min(low, at[1]);
      steep = Math.max(steep, Math.abs(at[1] - was) / 2);
      was = at[1];
      // The bed under its body and its flippers. Where there is none, it is further down than that.
      for (let i = 0; i < 9; i++) {
        const far = i ? 6 : 0;
        const [x, z] = [at[0] + far * Math.sin(i * 0.785), at[2] + far * Math.cos(i * 0.785)];
        const bed = bedAt(x, z);
        if (bed !== null) least = Math.min(least, at[1] - bed);
      }
    }
    // Whoever lies on its back is above its middle, and their suit has nothing to say about it.
    expect(low, `${rated} m`).toBeGreaterThan(-(rated - 8));
    expect(low, `${rated} m`).toBeLessThan(-0.55 * rated);
    expect(least, `${rated} m`).toBeGreaterThan(1.8);
    expect(steep, `${rated} m`).toBeLessThan(0.75);
    // It comes by where they first met it, and where it takes its time there is something to be had.
    const near = (to: readonly number[]) =>
      Math.min(...round.map(([x, , z]) => Math.hypot(x - (to[0] ?? 0), z - (to[2] ?? 0))));
    expect(near(way.sample(40, at))).toBeLessThan(12);
    for (const stop of stops) expect(rich(stop), stop.join()).toBeLessThan(40);
  }
}, 20_000);

it('takes its time where there is something, and is where the hour says', () => {
  for (const { round, stops } of deeper) {
    const trip = new Itinerary(round, stops);
    let [fast, before] = [0, 0];
    for (let t = 0; t < trip.lasts; t += 5) {
      const s = trip.along(t);
      expect(s).toBeGreaterThanOrEqual(before);
      fast = Math.max(fast, trip.pace(t));
      before = s;
    }
    expect(fast).toBeGreaterThan(3);
    expect(fast).toBeLessThan(3.6);
    expect(trip.lasts / 60).toBeLessThan(25);
    expect(trip.along(trip.lasts + 100)).toBeCloseTo(trip.along(100), 3);
  }
});

it('changes over to another round only where nobody sees it', () => {
  const [short, long] = [
    new Itinerary(kind?.round ?? []),
    new Itinerary(deeper[2]?.round ?? [], []),
  ];
  const eye: Point = short.round.sample(short.along(400), [0, 0, 0]);
  const one = new Colossus(short, 0);
  const sea = {
    visitor: { position: eye },
    walls: { version: 0, unseen: 0, bend: () => null },
    floor: () => null,
    stir: () => undefined,
  } as unknown as Sea;
  one.update(sea, 1, 380);
  one.takes(long);
  let was = [...one.whereabouts] as Point;
  let changed = 0;
  for (let hour = 381; hour < 3000; hour++) {
    one.update(sea, 1, hour);
    const now = one.whereabouts;
    if (Math.hypot(now[0] - was[0], now[1] - was[1], now[2] - was[2]) > 8) {
      changed++;
      for (const at of [was, now])
        expect(Math.hypot(at[0] - eye[0], at[2] - eye[2])).toBeGreaterThan(165);
    }
    was = [...now] as Point;
  }
  expect(changed).toBe(1);
});
