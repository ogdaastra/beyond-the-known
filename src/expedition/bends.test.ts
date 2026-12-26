import { describe, expect, it } from 'vitest';
import type { SurvivalMode } from '../contracts';
import { Bends } from './bends';
import { Survival, type Surroundings } from './survival';

const DT = 1 / 60;
/** Seconds until something is true at one pace, or the limit. */
const until = (bends: Bends, climb: number, done: () => boolean, limit = 600) => {
  let seconds = 0;
  for (; seconds < limit && !done(); seconds += DT) bends.step(DT, climb, false);
  return seconds;
};
const [SWIM_DOWN, SWIM_UP, SPRINT_DOWN, SKIMMER] = [-2.2, 2.6, -4.4, 5.6];

describe('going up or down too fast', () => {
  it('never harms, darkens or dazes anybody who only swims', () => {
    const [up, down] = [new Bends(), new Bends()];
    until(up, SWIM_UP, () => false);
    until(down, SWIM_DOWN, () => false);
    for (const { level, harm } of [up, down]) {
      expect(level).toBeLessThanOrEqual(0.42);
      expect(harm).toBe(0);
    }
    expect(up.dark(0.1)).toBe(0);
    // The first suit reaches 28 m, and nothing at all comes of swimming up from there.
    const early = new Bends();
    until(early, SWIM_UP, () => false, 28 / SWIM_UP);
    expect(early.level).toBeLessThan(0.18);
    expect(early.warnings).toBe(0);
  });

  it('warns first, then takes their sight, and harms them last', () => {
    for (const climb of [SPRINT_DOWN, SKIMMER]) {
      const bends = new Bends();
      const warned = until(bends, climb, () => bends.warnings === 1);
      expect(bends.rush).toBe(climb > 0 ? 'up' : 'down');
      expect(bends.dark(1)).toBe(0);
      const dark = warned + until(bends, climb, () => bends.dark(1) > 0.05);
      expect(bends.warnings).toBe(2);
      expect(bends.harm).toBe(0);
      const harmed = dark + until(bends, climb, () => bends.harm > 0);
      expect(warned).toBeGreaterThan(3);
      expect(harmed - warned).toBeGreaterThan(5);
      expect(harmed).toBeLessThan(25);
    }
  });

  it('passes in a few seconds once they stop, and sooner in a room', () => {
    const make = () => {
      const bends = new Bends();
      until(bends, SPRINT_DOWN, () => bends.level > 0.8);
      return bends;
    };
    const [open, room] = [make(), make()];
    const seconds = until(open, 0, () => open.level === 0);
    expect(open.rush).toBeNull();
    expect(seconds).toBeGreaterThan(6);
    expect(seconds).toBeLessThan(16);
    for (let t = 0; t < seconds / 1.8; t += DT) room.step(DT, SPRINT_DOWN, true);
    expect(room.level).toBe(0);
    // Slowing down to a swim is enough to be out of danger.
    const swims = make();
    until(swims, SWIM_UP, () => false, 20);
    expect(swims.level).toBeLessThan(0.43);
  });

  it('kills whoever goes on, in every mode, and is gone when they come round', () => {
    const water: Surroundings = {
      ...{ depth: 20, height: -20, inside: null, roof: false, vent: Infinity, ventReach: 1 },
      ...{ airless: false, wet: 1, sky: { daylight: 1, rain: 0, wind: 0 }, climb: SPRINT_DOWN },
    };
    const lasts = (mode: SurvivalMode) => {
      const survival = new Survival(() => ({ insulation: 1, ratedMetres: 0, shielding: 0 }));
      survival.choose(mode);
      let seconds = 0;
      for (; seconds < 60 && survival.condition > 0; seconds += DT) survival.step(DT, water);
      expect(survival.strain).toBe('bends');
      expect(survival.bends.dark(survival.condition)).toBe(1);
      survival.wake();
      expect(survival.bends.level).toBe(0);
      return seconds;
    };
    const [explorer, expedition, hard] = [
      lasts('explorer'),
      lasts('expedition'),
      lasts('survival'),
    ];
    expect(explorer).toBeGreaterThan(expedition);
    expect(expedition).toBeGreaterThan(hard);
    expect(hard).toBeGreaterThan(15);
    expect(explorer).toBeLessThan(32);
  });
});
