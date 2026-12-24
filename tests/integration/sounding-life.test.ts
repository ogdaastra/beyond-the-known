import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { CreatureDefinition, Vec3 } from '../../src/contracts';
import { deep } from '../../src/sounding-life';
import {
  chimneys,
  eruptions,
  lakes,
  levelAt,
  post,
  round,
  within,
  type LevelId,
} from '../../src/world/sounding/plan';

const creature = (name: string) =>
  JSON.parse(readFileSync(`content/creatures/sounding_${name}.json`, 'utf8')) as CreatureDefinition;
const grounds = (name: string) => creature(name).grounds ?? [];
const { hypot, max, min } = Math;
const apart = (a: Vec3, b: Vec3) => hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

describe('where the animals under the trench live', () => {
  const homes: readonly (readonly [string, LevelId])[] = [
    ['skein', 'fall'],
    ['comber', 'fall'],
    ['hangback', 'wood'],
    ['latelight', 'wood'],
    ['cinderback', 'kilns'],
    ['saltskate', 'kilns'],
    ['listener', 'still'],
  ];

  it.each(homes)('keeps every %s in its own room', (name, id) => {
    expect(grounds(name).length).toBeGreaterThan(0);
    for (const { at } of grounds(name)) {
      expect(within(at)).toBe(true);
      expect(levelAt(at[1])?.id).toBe(id);
    }
  });

  it('has the armoured ones by chimneys that boil over, and not under them', () => {
    for (const { at, radius } of grounds('cinderback')) {
      const far = eruptions.map(({ chimney }) => {
        const [x, z, r] = chimneys[chimney] ?? [0, 0, 0];
        return hypot(x - at[0], z - at[2]) - r;
      });
      expect(min(...far)).toBeLessThan(30);
      expect(min(...far)).toBeGreaterThan(radius);
    }
  });

  it('gives every lake its own, and keeps them inside of it', () => {
    const at = grounds('saltskate');
    expect(at).toHaveLength(lakes.length);
    for (const [x, z, r] of lakes) {
      const here = at.filter((one) => hypot(one.at[0] - x, one.at[2] - z) + one.radius < r);
      expect(here).toHaveLength(1);
    }
  });

  it('sends the great one round by the way that was cut for it', () => {
    expect(creature('caller').round).toEqual(round);
    expect(deep.round).toEqual(round);
  });

  it('brings it to the shelf by a way that begins and ends as the other does', () => {
    const { way, stop } = deep.visit;
    expect(apart(stop, post.at)).toBeLessThan(18);
    expect(apart(stop, post.at)).toBeGreaterThan(9);
    // Level with somebody who stands there.
    expect(Math.abs(stop[1] - post.at[1] - 8)).toBeLessThan(3);
    const aside = way.filter((mark) => !round.includes(mark));
    expect(aside.length).toBeGreaterThan(2);
    expect(aside.length).toBeLessThan(7);
    expect(max(...aside.map((mark) => apart(mark, stop)))).toBeLessThan(60);
  });

  it('leaves room round the great one for the herds', () => {
    for (const { at, radius } of [...grounds('hangback'), ...grounds('skein')])
      for (const mark of round) expect(apart(at, mark)).toBeGreaterThan(radius + 3);
  });
});
