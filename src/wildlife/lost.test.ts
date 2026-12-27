import { describe, expect, it } from 'vitest';
import type { Vec3 } from '../contracts';
import { binOf, BINS, HOARD, placeOf, PLACES } from '../core/hoard';
import { cellOf, GOAL, readWays, SIDE, STEPS, wayHome, writeWays } from './homeward';
import { LostThings } from './lost';
import type { Point } from './round';

const away: Vec3 = [900, 0, 900];
const bed: Vec3 = [-120, -26, -160];
const things = () => new LostThings((item) => (item === 'red' ? 0 : 5));
/** So many seconds, a minute at a time. */
function pass(lost: LostThings, from: number, seconds: number, eye = away): number {
  for (let t = 0; t <= seconds; t += 60) lost.update(from + t, eye);
  return from + seconds;
}

describe('the way home', () => {
  it('is written down and read again', () => {
    const steps = Uint8Array.from({ length: SIDE * SIDE }, (_, i) => (i * i * 7) % 9);
    expect(readWays(writeWays(steps))).toEqual(steps);
  });

  it('leads there from the bay, one step after another', () => {
    const way = wayHome(bed);
    if (!way) throw new Error('No way');
    const [from, to]: [Point, Point] = [
      [0, 0, 0],
      [0, 0, 0],
    ];
    expect(way.length).toBeGreaterThan(55);
    expect(way.length).toBeLessThan(140);
    for (let s = 0; s < way.length; s++) {
      way.at(s, from);
      way.at(s + 1, to);
      expect(Math.hypot(to[0] - from[0], to[2] - from[2])).toBeLessThan(1.01);
    }
    way.at(way.length, to);
    expect(cellOf(to[0], to[2])).toBe(GOAL);
    expect(STEPS).toHaveLength(8);
  });
});

describe('the hoard', () => {
  it('has a wedge for every colour', () => {
    const tints = [0xc43a2c, 0xe08a3a, 0xf0d050, 0x5fae4a, 0x3fc0a8, 0x4a7fd0, 0x8a5fd0, 0xf07ab0];
    expect(tints.map(binOf)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect([0xf4f0e8, 0x2a2c30, 0x808488].map(binOf)).toEqual([8, 9, 9]);
  });

  it('keeps every place apart from the others and inside the rim', () => {
    const places = Array.from({ length: BINS * PLACES }, (_, i) => placeOf(i));
    places.forEach(({ x, z }, i) => {
      expect(Math.hypot(x, z)).toBeLessThan(HOARD.radius);
      for (const other of places.slice(i + 1))
        expect(Math.hypot(other.x - x, other.z - z)).toBeGreaterThan(0.26);
    });
  });
});

describe('what is lost', () => {
  it('lies for a while, is carried all the way, and ends up in its own colour', () => {
    const lost = things();
    const one = lost.lay({ item: 'red', count: 3 }, bed);
    const spot: Point = [0, 0, 0];
    let hour = pass(lost, 1000, 240);
    expect(one.gone).toBe(0);
    while (one.gone === 0) hour = pass(lost, hour, 60);
    lost.place(one, spot);
    const start = Math.hypot(spot[0] - bed[0], spot[2] - bed[2]);
    expect(start).toBeGreaterThan(0);
    expect(one.slot).toBeNull();
    pass(lost, hour, 400);
    expect(one.slot).toBe(0);
    lost.place(one, spot);
    expect(Math.hypot(spot[0] - HOARD.at[0], spot[2] - HOARD.at[1])).toBeLessThan(1.1);
  });

  it('waits on dry land for as long as it takes', () => {
    const lost = things();
    const one = lost.lay({ item: 'red', count: 1 }, [16, 8, 80]);
    pass(lost, 0, 20000);
    expect(one).toMatchObject({ slot: null, gone: 0, at: [16, 8, 80] });
  });

  it('is never seen to vanish from a place that nobody walks out of', () => {
    const lost = things();
    const one = lost.lay({ item: 'red', count: 1 }, bed);
    lost.shut(one);
    pass(lost, 0, 4000, [bed[0] + 10, bed[1], bed[2]]);
    expect(one.slot).toBeNull();
    pass(lost, 4000, 120);
    expect(one.slot).toBe(0);
  });

  it('is all there, however much of it there is', () => {
    const lost = things();
    for (let i = 0; i < 400; i++) lost.lay({ item: i % 3 ? 'red' : 'blue', count: 2 }, bed);
    pass(lost, 0, 3000);
    const total = lost.strays.reduce((sum, { count }) => sum + count, 0);
    expect(total).toBe(800);
    const slots = lost.strays.map(({ slot }) => slot);
    expect(new Set(slots).size).toBe(slots.length);
    expect(lost.strays.length).toBeLessThanOrEqual(BINS * PLACES);
  });

  it('does not grow in a hurry when the hour jumps back with an older save', () => {
    const lost = things();
    const one = lost.lay({ item: 'red', count: 1 }, bed);
    const { wait } = one;
    lost.update(9000, away);
    lost.update(100, away);
    expect(one.wait).toBe(wait);
    lost.update(110, away);
    expect(one.wait).toBeCloseTo(wait - 10);
  });

  it('is kept with the save, wherever it is by then', () => {
    const lost = things();
    lost.lay({ item: 'red', count: 3, charge: 0.4 }, bed);
    lost.lay({ item: 'blue', count: 1, spent: true }, [-60, -16, -200]);
    pass(lost, 0, 720);
    const provider = lost.saveProvider();
    const saved: unknown = JSON.parse(JSON.stringify(provider.capture()));
    const again = things();
    const other = again.saveProvider();
    other.restore(other.parse(saved));
    expect(other.capture()).toEqual(provider.capture());
    pass(again, 5000, 900);
    expect(again.strays.every(({ slot }) => slot !== null)).toBe(true);
    other.reset?.();
    expect(again.strays).toHaveLength(0);
  });

  it('can be taken back a few at a time', () => {
    const lost = things();
    const one = lost.lay({ item: 'red', count: 5 }, bed);
    lost.take(one, 2);
    expect(one.count).toBe(3);
    lost.take(one, 3);
    expect(lost.strays).toHaveLength(0);
  });
});
