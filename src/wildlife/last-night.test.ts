import { expect, it } from 'vitest';
import type { Vec3 } from '../contracts';
import { girthAt, LENGTH, LINKS, SPACING } from './elder-pose';
import { DAY, LastNight, type Said } from './last-night';
import type { Resting } from './resting';
import { apart, type Sea } from './sea';

const PLACE: Resting = { at: [0, -40, 0], heading: 0.7 };
const FAR: Resting = { at: [900, -40, 0], heading: 0 };
/** A level bed, a night that can be put off, and somebody in the water. */
function water(places: readonly Resting[] = [PLACE, FAR], at: Vec3 = [30, -14, 0]) {
  const one = new LastNight(places, () => 0.5);
  const visitor = { position: at, under: true };
  const sea = {
    ...{ visitor, night: 1, floor: () => -40 },
    walls: { gap: (_: Vec3, reach: number) => reach },
  };
  const who = { hour: 5 * DAY, rated: 60, busy: false };
  const heard: Said[] = [];
  const run = (seconds: number, until: () => boolean = () => false, each = 0.1) => {
    for (let t = 0; t < seconds && !until(); t += each) {
      who.hour += each;
      one.update(sea as unknown as Sea, each, who);
      heard.push(...one.heard.splice(0).map(({ what }) => what));
    }
  };
  /** Nights with a day after each of them, in which nobody waits for real. */
  const nights = (many: number) => {
    for (let i = 0; i < many; i++) {
      sea.night = 1;
      run(30);
      sea.night = 0;
      run(8);
    }
    sea.night = 1;
  };
  return { one, sea, who, heard, visitor, run, nights };
}
const fallen = (one: LastNight) => one.mood === 'down';

it('sings once more for whoever comes to it, and goes down past them', () => {
  const { one, heard, run, visitor } = water();
  run(60, () => one.mood === 'last');
  expect(one.mood).toBe('last');
  expect(heard[0]).toBe('phrase');
  run(40, () => one.mood === 'falling');
  expect(one.fell?.at).toEqual(PLACE.at);
  visitor.position = [6, -27, 4];
  let near = Infinity;
  let least = Infinity;
  let was = one.heart;
  let jump = 0;
  was = [...was];
  run(160, () => {
    near = Math.min(near, apart(one.heart, visitor.position));
    least = Math.min(least, one.far);
    jump = Math.max(jump, apart(one.heart, was));
    was = [...one.heart];
    return fallen(one);
  });
  expect(one.mood).toBe('down');
  // Close enough to be frightening, and never right through them.
  expect(near).toBeLessThan(13);
  expect(least).toBeGreaterThan(2.5);
  expect(jump).toBeLessThan(0.25);
  expect([one.lit, one.life]).toEqual([0, 0]);
  expect(heard.filter((what) => what !== 'phrase').slice(0, 3)).toEqual(['last', 'falls', 'lands']);
  expect(one.found).toBe(true);
});

it('happens once, and only to somebody who could go down there after it', () => {
  const { one, sea, who, nights, run, heard } = water();
  who.rated = 30;
  nights(12);
  expect(one.fell).toBeNull();
  who.rated = 60;
  who.hour = DAY;
  nights(1);
  expect(one.mood).toBe('abroad');
  who.hour = 6 * DAY;
  run(400, () => fallen(one));
  const { fell } = one;
  expect(fell).not.toBeNull();
  heard.length = 0;
  nights(6);
  sea.night = 1;
  expect(one.fell).toBe(fell);
  expect(heard).not.toContain('last');
  expect(one.age(who.hour)).toBeGreaterThan(0);
});

it('does not wait for ever for them to come, and calls them to it afterwards', () => {
  const { one, sea, heard, visitor, run } = water([PLACE], [250, -14, 0]);
  for (let night = 0; night < 3; night++) {
    sea.night = 1;
    run(60);
    expect(one.mood).toBe('singing');
    sea.night = 0.42;
    run(20, () => one.mood !== 'singing');
    if (night < 2) {
      sea.night = 0;
      run(5);
      expect(one.mood).toBe('abroad');
    }
  }
  run(300, () => fallen(one));
  expect([one.mood, one.found]).toEqual(['down', false]);
  sea.night = 1;
  run(0.3 * DAY);
  expect(heard).toContain('calls');
  visitor.position = [6, -36, 4];
  run(3);
  expect(one.found).toBe(true);
});

it('goes without them after nine nights on which they were nowhere near', () => {
  const { one, nights, heard } = water([FAR]);
  nights(8);
  expect(one.fell).toBeNull();
  nights(1);
  expect(one.fell?.at).toEqual(FAR.at);
  expect(heard).toEqual([]);
});

it('keeps off whatever they have built', () => {
  const { one, sea, nights } = water([PLACE]);
  sea.walls.gap = () => 12;
  nights(12);
  expect(one.fell).toBeNull();
});

it('is where it was after a save, also in one made while it sinks', () => {
  const { one, run, who } = water();
  const provider = one.saveProvider();
  run(90, () => one.mood === 'falling');
  run(10);
  const saved = provider.parse(JSON.parse(JSON.stringify(provider.capture())));
  const again = water();
  again.one.saveProvider().restore(saved);
  again.who.hour = who.hour + DAY;
  again.run(1);
  expect(again.one.mood).toBe('down');
  expect(again.one.fell?.at).toEqual(PLACE.at);
  expect(again.one.age(again.who.hour)).toBeCloseTo(1, 1);
  // One from before there was any of this has it all still to come.
  again.one.saveProvider().reset?.();
  expect([again.one.mood, again.one.fell]).toEqual(['abroad', null]);
  expect(provider.parse({})).toMatchObject({ nights: 0, fell: null });
});

it('lies on the bed and not in it', () => {
  const { one } = water();
  one.pose.lies(PLACE, () => -40);
  const { spine } = one.pose;
  for (const [i, joint] of spine.entries()) {
    if (i * SPACING > LENGTH - 3) continue;
    const [, low] = girthAt(i * SPACING);
    expect(joint[1] + low, String(i)).toBeGreaterThan(-41);
    expect(joint[1] + low, String(i)).toBeLessThan(-39.2);
  }
  expect(spine).toHaveLength(LINKS);
});
