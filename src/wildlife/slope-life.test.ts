import { describe, expect, it } from 'vitest';
import { Walls } from '../core/walls';
import type { Vec3 } from '../contracts';
import { Hangfire } from './hangfire';
import { Lampline } from './lampline';
import type { Footing } from './land';
import { nobody, type Presence } from './neighbours';
import { Round } from './round';
import { apart, type Sea } from './sea';
import type { Look } from './herd';
import { slopeLooks } from './slope-bodies';
import { FILE, Trudge } from './trudge';
import { Turncoat } from './turncoat';

const STEP = 1 / 30;
const BED = -40;
const land: Footing = { floor: () => BED, clear: () => true };

const water = () => ({
  visitor: {
    position: [500, -8, 0] as [number, number, number],
    velocity: [0, 0, 0] as [number, number, number],
    speed: 0,
    near: true,
    under: true,
    craft: false,
    noise: 0,
    cover: 0,
    quiet: 1,
  },
  around: { ...nobody, hunters: [] as Presence[] },
  lamps: [] as Sea['lamps'],
  dark: 0,
  night: 0,
  time: 0,
  still: false,
  walls: new Walls(),
  floor: () => BED,
  stir: () => undefined,
  halo: () => undefined,
});
type Water = ReturnType<typeof water>;

const ring = (y: number, radius = 40): Round =>
  new Round(
    Array.from({ length: 12 }, (_, i): Vec3 => {
      const a = (i * Math.PI) / 6;
      return [radius * Math.sin(a), y, radius * Math.cos(a)];
    }),
  );
const stand = (sea: Water, at: Vec3, speed = 0) => {
  for (const k of [0, 1, 2] as const) sea.visitor.position[k] = at[k];
  sea.visitor.velocity[0] = speed;
};
/** Runs something for so many seconds, and says how much later it is. */
function run(sea: Water, seconds: number, each: (hour: number) => void): void {
  for (let t = 0; t < seconds; t += STEP) {
    sea.time += STEP;
    each(sea.time);
  }
}

describe('the line on the plain', () => {
  const file = () => new Trudge(ring(BED), 0);

  it('walks in single file, and nobody treads on anybody', () => {
    const [sea, one] = [water(), file()];
    let least = Infinity;
    run(sea, 30, (hour) => {
      one.update(sea, land, STEP, hour, [0, BED, 0]);
      for (let i = 1; i < FILE; i++)
        least = Math.min(
          least,
          apart(one.walkers[i - 1]?.position ?? [0, 0, 0], one.walkers[i]?.position ?? [0, 0, 0]),
        );
    });
    expect(least).toBeGreaterThan(1.2);
    expect(one.halted).toBe(false);
    for (const { position } of one.walkers) expect(Math.abs(position[1] - BED)).toBeLessThan(0.2);
  });

  it('stops for haste, lights every lamp, and goes on once nothing moves', () => {
    const [sea, one] = [water(), file()];
    const tick = (hour: number) => {
      one.update(sea, land, STEP, hour, sea.visitor.position);
      if (one.act) acts.push(one.act);
    };
    const acts: string[] = [];
    stand(sea, [0, BED + 3, 0]);
    run(sea, 1, tick);
    const [x, y, z] = one.walkers[4]?.position ?? [0, 0, 0];
    stand(sea, [x, y + 2, z + 5], 2);
    run(sea, 5, tick);
    expect(one.halted).toBe(true);
    expect(Math.min(...one.lamps)).toBeGreaterThan(0.8);
    // Those behind close up before they stop.
    expect(one.walkers[0]?.speed).toBeLessThan(0.1);
    sea.visitor.velocity[0] = 0;
    run(sea, 12, tick);
    expect(one.halted).toBe(false);
    expect(Math.max(...one.lamps)).toBeLessThan(0.2);
    expect(acts).toEqual(['halt', 'go']);
  });
});

describe('the string of bells', () => {
  it('shows its light first, stings once, and then draws in', () => {
    const [sea, one] = [water(), new Lampline(ring(-70), 0)];
    const acts: string[] = [];
    const tick = (hour: number) => {
      one.update(sea, STEP, hour, sea.visitor.position);
      if (one.temper.act) acts.push(one.temper.act);
    };
    stand(sea, [0, -70, 0]);
    run(sea, 1, tick);
    expect(one.temper.mood).toBe('calm');
    const long = () => apart(one.links[0] ?? [0, 0, 0], one.links.at(-1) ?? [0, 0, 0]);
    const before = long();
    for (let i = 0; i < 400 && !acts.includes('strike'); i++) {
      const [x, y, z] = one.links[one.nearest] ?? [0, 0, 0];
      stand(sea, [x, y, z + 0.9]);
      run(sea, STEP, tick);
    }
    expect(acts.indexOf('sign')).toBeGreaterThan(-1);
    expect(acts.indexOf('sign')).toBeLessThan(acts.indexOf('strike'));
    run(sea, 5, tick);
    expect(acts.filter((act) => act === 'strike')).toHaveLength(1);
    expect(long()).toBeLessThan(0.8 * before);
    expect(Math.max(...one.lights)).toBeLessThan(0.4);
  });

  it('lets somebody go who backs away in time', () => {
    const [sea, one] = [water(), new Lampline(ring(-70), 0)];
    let struck = false;
    const tick = (hour: number) => {
      one.update(sea, STEP, hour, sea.visitor.position);
      struck ||= one.temper.act === 'strike';
    };
    stand(sea, [0, -70, 0]);
    run(sea, 1, tick);
    const [x, y, z] = one.links[one.nearest] ?? [0, 0, 0];
    stand(sea, [x, y, z + 4]);
    run(sea, 3.5, tick);
    expect(one.temper.mood).toBe('warning');
    stand(sea, [0, -70, 0]);
    run(sea, 20, tick);
    expect(one.temper.mood).toBe('calm');
    expect(struck).toBe(false);
  });
});

it('turns its cloak out for somebody who stays, never touches them, and is gone', () => {
  const [sea, one] = [water(), new Turncoat([0, -20, 0], 10, 1)];
  let [most, bursts, touched] = [0, 0, false];
  stand(sea, [0, -20, 5]);
  run(sea, 14, () => {
    one.update(sea, STEP);
    most = Math.max(most, one.turned);
    bursts += one.bursts ? 1 : 0;
    touched ||= one.temper.act === 'strike';
  });
  expect(most).toBeGreaterThan(0.8);
  expect(bursts).toBe(1);
  expect(touched).toBe(false);
  expect(apart(one.rover.position, sea.visitor.position)).toBeGreaterThan(12);
});

describe('the lights of the roof', () => {
  const sky = () => {
    const one = new Hangfire([0, -200, 0], 12, 40, 2);
    one.settle(() => -185);
    return one;
  };
  const settle = (one: Hangfire, sea: Water, seconds: number) => {
    const acts: string[] = [];
    run(sea, seconds, () => {
      one.update(sea, STEP, sea.visitor.position);
      if (one.act) acts.push(one.act);
    });
    return acts;
  };

  it('waits for the rock to be there', () => {
    const one = new Hangfire([0, -200, 0], 12, 40, 2);
    one.settle(() => null);
    expect(one.seated).toBe(false);
    one.settle(() => -185);
    expect(one.clumps.length).toBeGreaterThan(30);
  });

  it('goes out over a swimmer, and comes back for one who keeps still', () => {
    const [one, sea] = [sky(), water()];
    stand(sea, [0, -187, 0], 2.4);
    expect(settle(one, sea, 3)).toEqual(['out']);
    expect(one.lit).toBeLessThan(0.3);
    sea.visitor.velocity[0] = 0;
    expect(settle(one, sea, 14)).toEqual(['back']);
    expect(one.lit).toBeGreaterThan(0.95);
  });
});

it('keeps their bodies light enough to be many', () => {
  const most = { walks_in_line: 9500, strings_lights: 3000, turns_out: 15000, hangs_lit: 5200 };
  for (const [habit, look] of Object.entries(slopeLooks)) {
    const { body, far }: Look = look;
    const shape = body();
    const corners = shape.index?.count ?? shape.getAttribute('position').count;
    expect(corners / 3, habit).toBeLessThan(most[habit as keyof typeof most]);
    // Nearly fifty hang under one roof, so most of them have to be a good deal plainer.
    const rest = far?.body().index?.count ?? 0;
    expect(rest / 3, habit).toBeLessThan(1500);
    expect(rest > 0, habit).toBe(habit === 'hangs_lit');
  }
});
