import { expect, it } from 'vitest';
import { Walls } from '../core/walls';
import { Hail } from './hail';
import { nobody } from './neighbours';
import { Shoal } from './shoal';
import { Temper } from './temper';
import { showing } from './vigil';

const STEP = 1 / 30;
const nature = {
  ...{ notices: 40, ground: 30, warns: 8, signs: [2, 4, 6], roars: 5 },
  ...{ tries: 2, reach: 2, rests: 30 },
};
const water = (far: number) => ({
  visitor: {
    position: [far, -20, 0] as [number, number, number],
    velocity: [0, 0, 0] as [number, number, number],
    ...{ speed: 1.5, near: true, under: true, craft: false, noise: 0, cover: 0, quiet: 1 },
  },
  ...{ around: nobody, lamps: [], dark: 0, night: 0, time: 0, still: false, walls: new Walls() },
  floor: () => -60,
  stir: () => undefined,
  halo: () => undefined,
});

it('sends the small ones off first, and roars once at whoever comes close', () => {
  const hail = new Hail(48, 15);
  const news: string[] = [];
  let now = 0;
  const go = (from: number, to: number) => {
    for (let i = 0; i <= 200; i++, now += 0.1) {
      const what = hail.meet(from + ((to - from) * i) / 200, now);
      if (what) news.push(what);
    }
  };
  go(90, 5);
  expect(news).toEqual(['comes', 'roars']);
  // Round and round it, and a short way off and back.
  go(5, 40);
  go(40, 5);
  go(5, 90);
  go(90, 5);
  expect(news).toEqual(['comes', 'roars']);
  // Gone for minutes, and back.
  go(5, 90);
  now += 200;
  go(90, 5);
  expect(news).toEqual(['comes', 'roars', 'comes', 'roars']);
});

it('does not hold its breath for one that only goes by', () => {
  const hail = new Hail(48, 15);
  hail.meet(60, 0);
  hail.meet(40, 1);
  expect(hail.over).toBe(false);
  for (let now = 2; now < 50; now++) hail.meet(36, now);
  expect(hail.over).toBe(true);
  // Unless one of them comes closer after all.
  hail.meet(28, 51);
  expect(hail.over).toBe(false);
  expect(hail.meet(12, 53)).toBe('roars');
});

it('waits for the moment to speak', () => {
  const hail = new Hail(48, 15);
  expect(hail.meet(10, 0, true)).toBe('comes');
  expect(hail.meet(10, 1, true)).toBeNull();
  expect(hail.meet(10, 2)).toBe('roars');
  expect(hail.spoken).toBe(true);
});

it('roars once in a warning, with seconds left in which to turn away', () => {
  const temper = new Temper(nature);
  const sea = water(12);
  let [warned, roared, rushed, roars] = [0, 0, 0, 0];
  for (let t = 0; t < 20; t += STEP) {
    temper.update(sea, STEP, [0, -20, 0], [0, -20, 0]);
    if (!warned && temper.mood === 'warning') warned = t;
    if (temper.roars) {
      roars++;
      roared = t;
    }
    if (temper.act === 'rush') rushed = t;
  }
  expect(roars).toBe(1);
  expect(roared - warned).toBeGreaterThan(4);
  expect(rushed - roared).toBeGreaterThan(2.5);
});

it('keeps its voice for the rush where nothing else is said', () => {
  const { roars: _, ...silent } = nature;
  const temper = new Temper(silent);
  const sea = water(12);
  const acts: string[] = [];
  for (let t = 0; t < 20; t += STEP) {
    temper.update(sea, STEP, [0, -20, 0], [0, -20, 0]);
    if (temper.roars) acts.push(temper.act ?? 'none');
  }
  expect(acts).toEqual(['rush']);
});

it('scatters a shoal within a moment of an alarm', () => {
  const shoal = new Shoal([0, -10, 0], 3, 30, 1);
  const sea = water(300);
  for (let t = 0; t < 4; t += STEP) shoal.update(sea, STEP, []);
  expect(shoal.fear).toBeLessThan(0.05);
  for (let t = 0; t < 1.1; t += STEP)
    shoal.update(sea, STEP, [{ position: [20, -10, 0], reach: 40 }]);
  expect(shoal.fear).toBeGreaterThan(0.8);
});

/** Seconds in front of something that minds them, and how it went. */
const meet = (far: number, breath: (mood: Temper['mood']) => { held?: number; gasp?: number }) => {
  const temper = new Temper(nature);
  const sea = water(far);
  const moods = new Set<Temper['mood']>();
  for (let t = 0; t < 26; t += STEP) {
    Object.assign(sea.visitor, { speed: 0.3, held: 0, gasp: 0 }, breath(temper.mood));
    temper.update(sea, STEP, [0, -20, 0], [0, -20, 0]);
    moods.add(temper.mood);
  }
  return { moods, temper };
};

it('loses somebody who holds their breath, and finds whoever gasps', () => {
  // Twelve metres off, in the dark and quite still, it is their bubbles that give them away.
  expect(meet(12, () => ({})).moods).toContain('striking');
  let warned = false;
  const hid = meet(12, (mood) => {
    warned ||= mood === 'warning';
    return { held: warned ? 1 : 0 };
  });
  expect(warned).toBe(true);
  expect(hid.moods).not.toContain('striking');
  expect(hid.temper.mood).toBe('calm');
  // Too close for that to help.
  expect(meet(5, () => ({ held: 1 })).moods).toContain('striking');
  // Further away than it notices anybody who only breathes.
  expect(meet(26, () => ({})).moods).toEqual(new Set(['calm']));
  expect(meet(26, () => ({ gasp: 1 })).moods).toContain('warning');
});

it('sees a lamp and a hurry whether or not they breathe', () => {
  const sea = water(20);
  const { visitor } = sea;
  const still = { ...visitor, speed: 0 };
  const less = (one: typeof still, bright: boolean) =>
    showing({ ...one, held: 1 }, bright) / showing(one, bright);
  expect(less(still, false)).toBeCloseTo(0.4);
  expect(less(still, true)).toBeGreaterThan(0.6);
  expect(less({ ...still, speed: 4 }, false)).toBeGreaterThan(0.65);
});

it('loses somebody on the other side of a cold layer', () => {
  let warned = false;
  const sea = water(12);
  const cold = { ...sea, around: { ...nobody, veil: () => Number(warned) } };
  const temper = new Temper(nature);
  const [at, moods] = [[0, -20, 0] as const, new Set<string>()];
  for (let t = 0; t < 30; t += STEP) {
    temper.update(cold, STEP, at, at);
    warned ||= temper.mood === 'warning';
    moods.add(temper.mood);
  }
  expect(warned).toBe(true);
  expect(moods).not.toContain('striking');
  expect(temper.mood).toBe('calm');
  // A lamp still gives them away from close by, and nothing they do can be heard.
  const loud = { ...sea.visitor, noise: 1, speed: 4 };
  expect(showing(loud, false, 1)).toBeLessThan(0.1);
  expect(showing(loud, true, 1)).toBeGreaterThan(showing(loud, false, 1));
  expect(showing(loud, true, 1)).toBeLessThan(0.25);
});

it('hears somebody behind a rock and deep in the weed who makes a noise, and forgets it again', () => {
  const hides = (noise: (t: number) => number) => {
    const temper = new Temper(nature);
    const sea = water(12);
    const visitor = { ...sea.visitor, speed: 0, held: 1, cover: 1, voice: 0 };
    // As in surroundings.ts: no rock keeps a voice in.
    const around = { ...nobody, sees: () => visitor.voice > 0.3 };
    const moods = new Set<Temper['mood']>();
    for (let t = 0; t < 30; t += STEP) {
      visitor.voice = noise(t);
      temper.update({ ...sea, visitor, around }, STEP, [0, -20, 0], [0, -20, 0]);
      moods.add(temper.mood);
    }
    return { moods, last: temper.mood };
  };
  expect(hides(() => 0).moods).toEqual(new Set(['calm']));
  // One word makes it look up, and no more than that.
  const word = hides((t) => Math.max(0, 0.6 - t / 5));
  expect(word.moods).toContain('wary');
  expect(word.moods).not.toContain('striking');
  expect(word.last).toBe('calm');
  expect(hides(() => 0.9).moods).toContain('striking');
});
