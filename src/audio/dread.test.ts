import { expect, it, vi } from 'vitest';
import type { GameServices, Looming, Vec3 } from '../contracts';
import { joined } from './chase';
import { worldEdge, worldLevel } from './desk';
import { comfortOf, Dread, fearOf, gloomOf, hushOf, lullOf, type Surrounds } from './dread';
import { facing, quietToward, type Lull } from './lull';

const STEP = 1 / 20;
const open: Surrounds = { depth: 10, dark: 0, closed: false, walls: 'none' };
const beast = (far: number, more: Partial<Looming> = {}): Looming => ({
  ...{ at: [far, 0, 0], far, hush: [60, 20], mood: 'calm', minds: false, ...more },
});

/** The sea, with somebody in it, and everything that is said out loud there. */
function sea(place: Surrounds = open, fresh = 0) {
  const heard: { cue: string; position: Vec3 | null }[] = [];
  const said: string[] = [];
  const levels: number[] = [];
  const sides: (readonly Lull[])[] = [];
  const listeners = new Map<string, (event: never) => void>();
  const state = {
    all: [] as Looming[],
    place,
    dens: [] as Vec3[],
    spoken: false,
    awed: 0,
    remembered: 0,
  };
  const dread = new Dread(
    {
      hush: (quiet: number) => levels.push(quiet),
      lull: (lulls: readonly Lull[]) => sides.push(lulls),
      remark: (text: string) => said.push(text),
    },
    {
      looming: () => state.all,
      surrounds: () => state.place,
      dens: () => state.dens,
      spoken: () => state.spoken,
      awed: () => state.awed,
      remembered: () => state.remembered,
    },
    () => 0.5,
  );
  const cue = (name: string) => {
    listeners.get('audio:cue')?.({ cue: name, position: null } as never);
  };
  dread.init({
    bus: {
      on: (name: string, listener: (event: never) => void) => {
        listeners.set(name, listener);
        return vi.fn();
      },
      emit: (_: string, event: { cue: string; position: Vec3 | null }) => {
        heard.push(event);
      },
    },
    clock: { paused: false },
    survival: { fresh },
    render: { camera: { position: { toArray: () => [0, -10, 0] } } },
    world: { regionAt: () => 'drowned_expanse' },
  } as unknown as GameServices);
  const run = (seconds: number, each: (t: number) => void = () => undefined) => {
    for (let t = 0; t < seconds; t += STEP) {
      each(t);
      dread.update(STEP);
    }
  };
  return { dread, state, heard, said, levels, sides, cue, run };
}

it('finds deep, dark and closed places frightening, and a home never', () => {
  expect(gloomOf({ ...open, depth: 5 })).toBe(0);
  expect(gloomOf({ ...open, depth: 130 })).toBeGreaterThan(0.5);
  expect(gloomOf({ ...open, dark: 1, closed: true })).toBeGreaterThan(0.5);
  expect(gloomOf({ depth: 300, dark: 1, closed: true, walls: 'none' })).toBeLessThanOrEqual(1);
  expect(gloomOf({ depth: 300, dark: 1, closed: true, walls: 'hull' })).toBeLessThan(0.7);
  expect(gloomOf({ depth: 300, dark: 1, closed: true, walls: 'home' })).toBe(0);
});

it('is quieter the closer it is, and quietest before one that has seen them', () => {
  let before = 0;
  for (let far = 70; far > 5; far -= 1) {
    const now = hushOf(beast(far));
    expect(now).toBeGreaterThanOrEqual(before);
    before = now;
  }
  expect(before).toBe(1);
  const minds = (mood: Looming['mood']) => hushOf(beast(30, { minds: true, mood }));
  expect(minds('calm')).toBeLessThan(minds('wary'));
  expect(minds('wary')).toBeLessThan(minds('warning'));
  expect(minds('striking')).toBe(0);
  expect(hushOf(beast(10, { mood: 'spent' }))).toBe(0);
});

it('goes quiet slowly, says so once, and gives the sea back some time after the roar', () => {
  const { dread, state, said, cue, run, levels } = sea();
  run(5);
  expect(dread.quiet).toBe(0);
  state.all = [beast(18)];
  run(1);
  expect(dread.quiet).toBeGreaterThan(0.1);
  expect(dread.quiet).toBeLessThan(0.6);
  run(8);
  expect(dread.quiet).toBeGreaterThan(0.95);
  expect(said).toEqual(['The small sounds stop.', 'Everything goes quiet.']);
  cue('hoop_roar');
  state.all = [beast(12, { mood: 'spent' })];
  run(1.5);
  // Nothing else is to be heard under it.
  expect(dread.quiet).toBeGreaterThan(0.9);
  run(25);
  expect(dread.quiet).toBeLessThan(0.05);
  // It never jumps, or it would be heard as a click.
  levels.forEach((level, i) => {
    expect(Math.abs(level - (levels[i - 1] ?? 0))).toBeLessThan(0.08);
  });
});

it('lets go of whoever has slept well sooner, and not before it is over', () => {
  const scare = (fresh: number) => {
    const { dread, state, run } = sea(open, fresh);
    state.all = [beast(12, { minds: true, mood: 'warning' })];
    run(6);
    const worst = dread.fear;
    // It loses interest for a moment, and is still there.
    state.all = [beast(55, { minds: true, mood: 'wary' })];
    run(4);
    const near = dread.fear;
    state.all = [];
    let seconds = 0;
    for (; dread.fear > 0.1; seconds += STEP) run(STEP);
    return { worst, near, seconds };
  };
  const [tired, fair, best] = [scare(0), scare(0.3), scare(1)];
  expect(best.worst).toBe(tired.worst);
  expect(best.near).toBe(tired.near);
  expect(fair.seconds).toBeLessThan(tired.seconds * 0.85);
  expect(best.seconds).toBeLessThan(tired.seconds * 0.55);
  expect(best.seconds).toBeGreaterThan(5);
});

it('has nothing to say of a hunt until the hunter has roared', () => {
  const { dread, state, cue, run } = sea();
  state.all = [beast(25, { minds: true, mood: 'warning' })];
  run(6);
  expect(dread.watched).toBe(true);
  expect(dread.hunted).toBe(0);
  expect(dread.quiet).toBeGreaterThan(0.9);
  cue('stoop_roar');
  run(4.5);
  expect(dread.hunted).toBeGreaterThan(0);
  state.all = [beast(12, { minds: true, mood: 'striking' })];
  run(1);
  expect(dread.hunted).toBe(1);
  state.all = [beast(30, { minds: true, mood: 'spent' })];
  run(4);
  expect(dread.hunted).toBe(0);
  expect(dread.roused).toBe(false);
});

it('hears something far off in the dark, after a silence, and never beside something real', () => {
  const deep = { ...open, depth: 160 };
  const { state, heard, run, dread } = sea(deep);
  state.dens = [[200, -10, 0]];
  const before: number[] = [];
  run(400, () => {
    if (!heard.length) before.push(dread.quiet);
  });
  expect(heard.length).toBeGreaterThan(2);
  expect(heard.length).toBeLessThan(12);
  expect(before.at(-1)).toBeGreaterThan(0.7);
  for (const { cue, position } of heard) {
    expect(cue).toMatch(/^dark_/);
    // From where something lives.
    expect(position?.[0]).toBeGreaterThan(60);
  }
  heard.length = 0;
  state.all = [beast(30)];
  run(200);
  expect(heard).toEqual([]);
  state.all = [];
  state.spoken = true;
  run(200);
  expect(heard).toEqual([]);
});

it('takes the edge off the world before the rest of it, and leaves a little', () => {
  expect(worldLevel(0)).toBe(1);
  expect(worldLevel(1)).toBeGreaterThan(0.01);
  expect(worldLevel(1)).toBeLessThan(0.05);
  expect(worldEdge(0)).toBe(20000);
  expect(worldEdge(0.5)).toBeLessThan(2500);
});

it('lays the end of a loop over its beginning', () => {
  expect([...joined(new Float32Array([1, 2, 3, 4, 5]), 3)]).toEqual([5, 7, 3]);
});

it('is more afraid with every metre that something comes closer, and lets go when it leaves', () => {
  const hunter = (far: number, mood: Looming['mood'] = 'calm') => beast(far, { minds: true, mood });
  let before = -1;
  for (let far = 60; far > 10; far -= 2) {
    const now = fearOf(hunter(far));
    expect(now).toBeGreaterThan(before);
    before = now;
  }
  expect(fearOf(hunter(30))).toBeLessThan(fearOf(hunter(30, 'wary')));
  expect(fearOf(hunter(30, 'wary'))).toBeLessThan(fearOf(hunter(30, 'warning')));
  expect(fearOf(hunter(10, 'warning'))).toBe(1);
  // Something harmless makes a heart heard, and never makes it race.
  expect(fearOf(beast(5))).toBeLessThan(0.35);

  const { dread, state, run } = sea();
  state.all = [hunter(40, 'wary')];
  run(6);
  const far = dread.fear;
  expect(far).toBeGreaterThan(0.4);
  state.all = [hunter(14, 'wary')];
  run(6);
  expect(dread.fear).toBeGreaterThan(far + 0.2);
  state.all = [];
  run(4);
  expect(dread.fear).toBeGreaterThan(0.4);
  run(40);
  expect(dread.fear).toBeLessThan(0.05);
});

it('races while it is hunted, and is not afraid at home or in the air', () => {
  const { dread, state, cue, run } = sea();
  state.all = [beast(25, { minds: true, mood: 'warning' })];
  run(6);
  cue('stoop_roar');
  state.all = [beast(12, { minds: true, mood: 'striking' })];
  run(4);
  expect(dread.fear).toBeGreaterThan(0.95);
  state.place = { ...open, walls: 'home' };
  run(12);
  expect(dread.fear).toBeLessThan(0.05);

  const ashore = sea({ ...open, depth: 0 });
  ashore.state.all = [beast(20, { minds: true, mood: 'wary' })];
  ashore.run(6);
  expect(ashore.dread.fear).toBe(0);
});

it('gets used to something that never looks at them', () => {
  const { dread, state, run } = sea();
  state.all = [beast(15, { minds: true })];
  run(8);
  const first = dread.fear;
  run(120);
  expect(dread.fear).toBeLessThan(0.6 * first);
  state.all = [beast(15, { minds: true, mood: 'wary' })];
  run(6);
  expect(dread.fear).toBeGreaterThan(first);
});

it('falls silent for something to look at, without being afraid of it', () => {
  const { dread, state, heard, said, run } = sea({ ...open, depth: 6, dark: 1 });
  state.awed = 0.86;
  run(60);
  expect(dread.quiet).toBeGreaterThan(0.8);
  // Whatever was frightening about the place before is all that there is to be afraid of.
  expect(dread.uneasy).toBeLessThan(0.3);
  expect(heard).toEqual([]);
  expect(said).toEqual([]);
  state.awed = 0;
  run(30);
  expect(dread.quiet).toBeCloseTo(dread.uneasy, 1);
});

it('goes quiet on the side of something large before it does on the other', () => {
  const { dread, state, sides, run } = sea();
  const left: Vec3 = [-1, 0, 0];
  const right: Vec3 = [1, 0, 0];
  const at = (way: Vec3) => quietToward(way, dread.quiet, sides.at(-1) ?? []);
  const from = (far: number, more: Partial<Looming> = {}) => [
    beast(far, { at: [-far, -10, 0], ...more }),
  ];
  state.all = from(48);
  run(1);
  expect(at(left)).toBeGreaterThan(0.9);
  expect(at(right)).toBeLessThan(0.15);
  expect(at([0, 0, -1])).toBeLessThan(0.15);
  // Then it is as quiet everywhere, and that side is no quieter than the rest.
  state.all = from(15);
  run(20);
  expect(at(right)).toBeGreaterThan(0.95);
  expect(at(left)).toBeLessThanOrEqual(1);
  state.all = from(12, { mood: 'spent' });
  run(1);
  expect(sides.at(-1)).toEqual([]);
});

it('never makes one side quieter than it was going to be', () => {
  for (const mood of ['calm', 'wary', 'warning'] as const)
    for (const minds of [true, false]) {
      const nearest = hushOf(beast(1, { minds, mood }));
      let before = 0;
      for (let far = 90; far > 0; far--) {
        const one = beast(far, { minds, mood });
        const now = lullOf(one);
        expect(now).toBeGreaterThanOrEqual(before);
        expect(now).toBeGreaterThanOrEqual(hushOf(one));
        expect(now).toBeLessThanOrEqual(nearest);
        before = now;
      }
    }
  expect(facing([0, 1, 0], [0, 1, 0])).toBe(1);
  expect(facing([0, -1, 0], [0, 1, 0])).toBe(0);
});

it('makes a heart faster where something was once, and leaves the sea as it is', () => {
  const { dread, state, levels, run } = sea({ ...open, depth: 6 });
  state.remembered = 0.4;
  run(6);
  expect(dread.fear).toBeGreaterThan(0.3);
  expect(Math.max(...levels)).toBe(0);
  state.place = { ...open, walls: 'home' };
  run(12);
  expect(dread.fear).toBeLessThan(0.05);
});

it('is most afraid of what it has never met, and at ease beside what it knows', () => {
  const at = (far: number, strange?: number) =>
    beast(far, strange === undefined ? {} : { strange });
  expect(fearOf(at(18, 1))).toBeGreaterThan(2 * fearOf(at(18)));
  expect(fearOf(at(18, 0.05))).toBeLessThan(0.06);
  expect(hushOf(at(18, 1))).toBe(1);
  expect(hushOf(at(18, 0.05))).toBeLessThan(0.3);
  for (const strange of [0, 0.3, 1])
    for (let far = 10; far < 80; far += 5)
      expect(lullOf(at(far, strange))).toBeGreaterThanOrEqual(hushOf(at(far, strange)));
  // An old friend makes a frightening place less so. Something they hardly know does not.
  expect(comfortOf(at(15, 0.05))).toBeGreaterThan(0.9);
  expect(comfortOf(at(15, 0.7))).toBe(0);
  expect(comfortOf(at(15))).toBe(0);
  const deep = { ...open, depth: 160 };
  const [alone, together] = [sea(deep), sea(deep)];
  together.state.all = [beast(15, { strange: 0.05, mood: 'spent' })];
  for (const one of [alone, together]) one.run(1);
  expect(together.dread.gloom).toBeLessThan(0.5 * alone.dread.gloom);
  // Nobody gets used to a stranger while they wait for it.
  const first = sea();
  first.state.all = [beast(18, { strange: 1 })];
  first.run(70);
  expect(first.dread.fear).toBeGreaterThan(0.7);
});
