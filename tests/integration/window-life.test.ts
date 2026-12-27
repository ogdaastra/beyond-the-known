import { describe, expect, it } from 'vitest';
import type { Vec3 } from '../../src/contracts';
import type { CallerHabit } from '../../src/wildlife/caller';
import { atHome } from './window-stage';

const FRAME = 0.05;
const NIGHT = 1100;
const DAY = 300;
/** One home for each of them, near where its kind lives. */
const homes = [
  ['keeps_step', [172, 0, 228], ['hab_room'], false],
  ['asks_for_touch', [320, 0, -190], ['hab_room', 'hab_window'], true],
  ['asks_for_touch', [100, 0, 540], ['hab_dome'], true],
  ['turns_out', [-12, 0, -404], ['hab_room'], true],
] as const satisfies readonly (readonly [CallerHabit, Vec3, readonly string[], boolean])[];

type House = Awaited<ReturnType<typeof atHome>>;
const eyeOf = ({ camera }: House): Vec3 => camera.position.toArray();

/** Until something is so, or for that many seconds. */
function wait(house: House, seconds: number, until: () => boolean, each?: () => void): boolean {
  for (let t = 0; t < seconds; t += FRAME) {
    if (until()) return true;
    house.step(FRAME);
    each?.();
  }
  return until();
}

describe.each(homes)('%s at %j, a window of %j', (habit, at, rooms, dim) => {
  it('peeks, darts off when it is looked at, and comes back to somebody who keeps still', async () => {
    const house = await atHome(at, NIGHT, { rooms: [...rooms], seed: 5 });
    const { windows, panes, sea, state } = house;
    state.dim = dim;
    house.step(FRAME);
    expect(windows.send(habit, panes)).toBe(true);
    const one = windows.caller;
    if (!one) throw new Error('Nobody came');
    const { girth } = one.ways.build;
    let least = Infinity;
    const check = () => (least = Math.min(least, sea.walls.gap(one.rover.position)));
    const seen = () => one.shown({ panes, eye: eyeOf(house) });
    const go = (seconds: number, until: () => boolean) => wait(house, seconds, until, check);

    // Nobody looks up, and it takes its time.
    house.look(one.post.pane.at.map((v, k) => 2 * (eyeOf(house)[k] ?? 0) - v) as unknown as Vec3);
    expect(go(60, () => one.mood === 'peeking' && seen())).toBe(true);
    expect(go(1.5, () => one.mood !== 'peeking')).toBe(false);

    house.look(one.rover.position);
    expect(go(1, () => one.act === 'dart')).toBe(true);
    expect(go(1.2, () => !seen())).toBe(true);
    // It is not back at once.
    expect(go(3, seen)).toBe(false);

    // They look right at the window, and don't move.
    expect(go(12, () => one.mood === 'peeking' && seen())).toBe(true);
    expect(go(8, () => !seen())).toBe(false);

    // Then they jump up.
    let stride = 0;
    const jumps = () => {
      house.eye((stride += 0.15), 0);
      check();
    };
    expect(wait(house, 0.5, () => one.act === 'dart', jumps)).toBe(true);

    // Out of the door, and there is nobody left to look at.
    state.home = false;
    expect(go(30, () => !windows.caller)).toBe(true);
    expect(least).toBeGreaterThan(girth * 0.9);
  });
});

it('sends a shy one away when the lights go up, or a torch comes on', async () => {
  const [, [habit, at, rooms]] = homes;
  for (const what of ['dim', 'torch'] as const) {
    const house = await atHome(at, DAY, { rooms: [...rooms], seed: 5 });
    const { windows, state, panes } = house;
    state.dim = true;
    house.step(FRAME);
    windows.send(habit, panes);
    const one = windows.caller;
    expect(wait(house, 60, () => one?.mood === 'peeking')).toBe(true);
    state[what] = what === 'torch';
    house.step(FRAME);
    expect(one?.mood).toBe('leaving');
  }
});

it('lets the large one pass along the wall, and never through it', async () => {
  for (const [, at, rooms] of homes) {
    const house = await atHome(at, NIGHT, { rooms: [...rooms], seed: 5 });
    const { windows, panes, sea } = house;
    house.step(FRAME);
    expect(windows.bring(panes)).toBe(true);
    const one = windows.passer;
    if (!one) throw new Error('It did not come');
    // It starts and ends further off than anybody can see at night.
    expect(Math.hypot(...one.eye.map((v, k) => v - (eyeOf(house)[k] ?? 0)))).toBeGreaterThan(22);
    let [near, gap] = [Infinity, Infinity];
    let stops = 0;
    const over = wait(
      house,
      90,
      () => !windows.passer,
      () => {
        const far = Math.min(
          ...panes.map(({ at: glass }) =>
            Math.hypot(...one.eye.map((v, k) => v - (glass[k] ?? 0))),
          ),
        );
        near = Math.min(near, far);
        if (far < 2.2) stops += FRAME;
        for (const joint of one.spine) {
          gap = Math.min(gap, sea.walls.gap(joint, 9));
          const bed = sea.floor(joint[0], joint[2]) ?? -Infinity;
          expect(joint[1] - bed).toBeGreaterThan(1.2);
        }
      },
    );
    expect(over).toBe(true);
    expect(near).toBeLessThan(2.1);
    expect(stops).toBeGreaterThan(2);
    expect(gap).toBeGreaterThan(1.3);
  }
});

describe('left to luck', () => {
  /** Who came in so many seconds at home, and what the light was like. */
  async function sitting(at: Vec3, hour: number, dim: boolean, seconds: number, seed: number) {
    const house = await atHome(at, hour, { seed });
    const { windows, state } = house;
    state.dim = dim;
    house.step(FRAME);
    const came: { who: CallerHabit | 'large'; at: number; dark: number }[] = [];
    for (let t = 0; t < seconds;) {
      // The sea can wait while there is nobody at the window.
      if (windows.caller ?? windows.passer) {
        const who = windows.caller?.habit ?? 'large';
        came.push({ who, at: t, dark: house.sea.dark });
        while (windows.caller ?? windows.passer) {
          house.step(0.1);
          t += 0.1;
        }
      }
      windows.update(0.1);
      t += 0.1;
    }
    return came;
  }

  it('keeps the shy ones away while the lights are on, and the large one for the night', async () => {
    const [[, at]] = homes;
    const [lit, low, night] = await Promise.all([
      sitting(at, DAY, false, 2400, 3),
      sitting(at, DAY, true, 2400, 3),
      sitting(at, NIGHT, true, 3000, 9),
    ]);
    const lamps = new Set(lit.map(({ who }) => who).filter((who) => who !== 'large'));
    expect(lamps).toEqual(new Set(['keeps_step']));
    expect(low.map(({ who }) => who)).toContain('asks_for_touch');
    // Seldom, and never the first of them.
    const large = night.filter(({ who }) => who === 'large').length;
    expect(large).toBeGreaterThan(0);
    expect(large).toBeLessThan(4);
    expect(night[0]?.who).not.toBe('large');
    for (const came of [lit, low, night]) {
      for (const { who, dark } of came) if (who === 'large') expect(dark).toBeGreaterThan(0.7);
      expect(came[0]?.at).toBeGreaterThan(30);
      expect(came[0]?.at).toBeLessThan(200);
      came.slice(1).forEach(({ at: then }, i) => {
        expect(then - (came[i]?.at ?? 0)).toBeGreaterThan(120);
      });
    }
  }, 20_000);
});
