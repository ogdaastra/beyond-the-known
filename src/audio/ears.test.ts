import { afterEach, expect, it, vi } from 'vitest';
import type { GameServices, Vec3 } from '../contracts';
import { Ears, type Bobbing } from './ears';
import type { Both } from './two-ears';

afterEach(() => vi.restoreAllMocks());

function diver() {
  const state = {
    depth: 0,
    dry: false,
    shut: 0,
    sides: [0, 0] as Both,
    lodged: [0, 0] as Both,
    head: null as Bobbing | null,
    waves: null as { height: number } | null,
    crest: null as ((at: Vec3) => number) | null,
  };
  const listeners = new Map<string, (event: never) => void>();
  const play = vi.fn();
  const ears = new Ears(
    {
      ears: (shut: Both, lodged: Both) => {
        state.shut = Math.max(...shut);
        state.sides = shut;
        state.lodged = lodged;
      },
      play,
      remark: vi.fn(),
    },
    () => state.dry,
    () => state.head,
  );
  ears.init({
    bus: {
      on: (name: string, listener: (event: never) => void) => {
        listeners.set(name, listener);
        return vi.fn();
      },
    },
    clock: { paused: false },
    render: { camera: { position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 } } },
    world: {
      get waves() {
        return state.waves;
      },
      sampleWater: (at: Vec3) => ({ depth: state.crest?.(at) ?? state.depth }),
    },
  } as unknown as GameServices);
  const run = (seconds: number, each: (t: number) => void = () => undefined) => {
    for (let t = 0; t < seconds; t += 1 / 60) {
      each(t);
      ears.update(1 / 60);
    }
  };
  const head = (medium: 'air' | 'water', around?: number) => {
    listeners.get('player:medium-changed')?.({ medium, depth: 0, around } as never);
  };
  run(0.2);
  return { ears, state, play, run, head };
}

it('shuts both ears on the way under and on the way out, for about a second', () => {
  const { state, run, head } = diver();
  expect(state.shut).toBe(0);
  head('water');
  run(0.05);
  expect(state.shut).toBeGreaterThan(0.7);
  run(2.5);
  expect(state.shut).toBe(0);
  head('air');
  run(0.4);
  expect(state.shut).toBeGreaterThan(0.8);
  run(2.5);
  expect(state.shut).toBe(0);
});

it('keeps the water in them until a lock has drained past them, and not only shut', () => {
  const { state, run, head } = diver();
  head('water');
  run(3);
  state.dry = true;
  head('water', 12);
  run(0.3);
  expect(state.shut).toBe(0);
  head('air', 12);
  run(0.3);
  expect(state.shut).toBeGreaterThan(0.8);
  run(2.5);
  expect(state.shut).toBe(0);
});

it('presses on them on the way down until they swallow, less and less often', () => {
  const { state, play, run } = diver();
  let most = 0;
  const swallows: number[] = [];
  run(90, (t) => {
    state.depth = t;
    most = Math.max(most, state.shut);
    if (play.mock.calls.length > swallows.length) swallows.push(t);
  });
  expect(most).toBeGreaterThan(0.35);
  expect(most).toBeLessThan(0.6);
  expect(swallows).toHaveLength(4);
  const [a = 0, b = 0, c = 0, d = 0] = swallows;
  expect(b - a).toBeLessThan(c - b);
  expect(c - b).toBeLessThan(d - c);
  // Nothing on the way up, and nothing once they stay where they are.
  run(60, (t) => (state.depth = Math.max(5, 90 - 2 * t)));
  expect(play).toHaveBeenCalledTimes(4);
  run(4);
  expect(state.shut).toBe(0);
});

it('leaves somebody in a hull alone, and somebody who is put down far below', () => {
  const { state, play, run } = diver();
  state.dry = true;
  run(20, (t) => (state.depth = 4 * t));
  expect(state.shut).toBe(0);
  state.dry = false;
  run(2);
  expect(state.shut).toBe(0);
  expect(play).not.toHaveBeenCalled();
});

it('is dull for a few seconds after a blow', () => {
  const { ears, state, run } = diver();
  ears.struck(1);
  run(0.5);
  expect(state.shut).toBeGreaterThan(0.75);
  run(7);
  expect(state.shut).toBeLessThan(0.02);
});

const floating: Bobbing = { mode: 'swimming', crawl: 0, lean: 0, spin: 0, nod: 0 };
const cues = (play: ReturnType<typeof diver>['play']) =>
  play.mock.calls.map(([cue, how]) => [cue, (how as { ear?: number }).ear] as const);

/** Seconds after a dive of so many until each ear is open again. */
function comeUp(seconds: number, turning = 0) {
  const { state, play, run, head } = diver();
  // Out on a rock, where no wave slaps over them.
  state.head = { ...floating, mode: 'walking', spin: turning };
  head('water');
  run(seconds);
  play.mockClear();
  head('air');
  const open: [number, number] = [0, 0];
  run(20, (t) => {
    for (const i of [0, 1] as const) if (state.lodged[i]) open[i] = t;
  });
  return { open: open.sort((a, b) => a - b), heard: cues(play) };
}

it('leaves no water in them after a moment under', () => {
  const { open, heard } = comeUp(3);
  expect(open[1]).toBeLessThan(1.6);
  expect(heard.filter(([cue]) => /drain|slosh|swallow/.test(cue as string))).toEqual([]);
});

it('holds water in both after a long dive, and drains one well before the other', () => {
  vi.spyOn(Math, 'random').mockReturnValue(0.5);
  const { open, heard } = comeUp(70);
  expect(open[0]).toBeGreaterThan(3.5);
  expect(open[0]).toBeLessThan(5.5);
  expect(open[1] - open[0]).toBeGreaterThan(4.5);
  expect(open[1]).toBeLessThan(11);
  const drains = heard.filter(([cue]) => (cue as string).startsWith('ear_drain'));
  // Each is heard in the ear that it runs out of, and nowhere else.
  expect(drains.map(([, side]) => side).sort()).toEqual([-1, 1]);
  expect(heard.some(([cue]) => cue === 'ear_swallow')).toBe(true);
});

it('opens both nearly together after a short dive, so that a late one is no riddle', () => {
  vi.spyOn(Math, 'random').mockReturnValue(0.5);
  const { open } = comeUp(10);
  expect(open[0]).toBeLessThan(3.8);
  expect(open[1] - open[0]).toBeLessThan(0.8);
});

it('sloshes when they shake their head, which helps it out', () => {
  vi.spyOn(Math, 'random').mockReturnValue(0.5);
  const calm = comeUp(70);
  const shaken = comeUp(70, 3);
  expect(shaken.heard.filter(([cue]) => /slosh/.test(cue as string)).length).toBeGreaterThan(2);
  expect(shaken.open[1]).toBeLessThan(calm.open[1] - 1.2);
});

it('has nothing but sea in them once they dive again', () => {
  const { state, play, run, head } = diver();
  head('water');
  run(30);
  head('air');
  run(0.5);
  expect(state.lodged).toEqual([1, 1]);
  play.mockClear();
  head('water');
  run(0.1);
  // They are as deaf as before, but not for good, and nothing runs out of either ear.
  expect(Math.min(...state.lodged)).toBeGreaterThan(0.95);
  run(12);
  expect(state.lodged).toEqual([0, 0]);
  expect(cues(play).filter(([cue]) => /drain|slosh/.test(cue as string))).toEqual([]);
});

it('is deaf on the way under, and gets used to it', () => {
  const { ears, state, run, head } = diver();
  head('water');
  // It holds them for more than half of that time.
  run(2.8);
  expect(Math.min(...state.lodged)).toBeGreaterThan(0.95);
  expect(ears.alone).toBeGreaterThan(0.95);
  run(1.1);
  expect(state.lodged[0]).toBeGreaterThan(0.2);
  expect(state.lodged[0]).toBeLessThan(0.8);
  // Five seconds in all, and no longer.
  run(1.15);
  expect(state.lodged).toEqual([0, 0]);
  expect(ears.alone).toBe(0);
});

it('is over at once for somebody who comes up again right away', () => {
  const { state, run, head } = diver();
  head('water');
  run(2);
  head('air');
  run(1.5);
  expect(state.lodged).toEqual([0, 0]);
});

it('takes only a little from somebody whom the swell washes over', () => {
  const { state, run, head } = diver();
  run(5);
  head('water');
  run(0.3);
  head('air');
  run(0.3);
  head('water');
  run(0.1);
  expect(state.lodged[0]).toBeLessThan(0.5);
});

it('dips one ear and then the other in a front crawl, and leaves the upper one open', () => {
  const { ears, state, play, run } = diver();
  const turns = 4;
  let both = 0;
  let most = 0;
  run(6, (t) => {
    const lean = Math.cos((2 * Math.PI * turns * t) / 6);
    state.head = { ...floating, crawl: 1, lean };
    both = Math.max(both, Math.min(...state.sides), Math.min(...state.lodged));
    most = Math.max(most, state.lodged[0]);
  });
  const dips = cues(play).filter(([cue]) => cue === 'ear_dip');
  expect(dips.length).toBeGreaterThanOrEqual(2 * turns - 1);
  dips.forEach(([, side], i) => {
    expect(side).toBe(i % 2 ? 1 : -1);
  });
  // The ear that is down is as deaf as after a dive, and they hear themselves in it.
  expect(most).toBeGreaterThan(0.9);
  expect(ears.alone).toBeGreaterThan(0.9);
  expect(both).toBeLessThan(0.35);
});

it('never shuts an ear of somebody who floats on a flat sea', () => {
  const { state, play, run } = diver();
  state.head = floating;
  let most = 0;
  run(90, () => (most = Math.max(most, ...state.sides, ...state.lodged)));
  expect(most).toBe(0);
  expect(play).not.toHaveBeenCalled();
});

it('shuts an ear in the waves only while one really stands over it', () => {
  const { state, play, run } = diver();
  state.head = floating;
  state.waves = { height: 0.8 };
  run(20);
  expect(play).not.toHaveBeenCalled();
  // It comes up on the right.
  state.crest = ([x]) => (x > 0 ? 0.1 : 0);
  run(0.3);
  expect(state.lodged[1]).toBeGreaterThan(0.9);
  expect(state.lodged[0]).toBe(0);
  expect(cues(play)).toEqual([['ear_slap', 1]]);
  state.crest = null;
  run(1.2);
  expect(state.lodged).toEqual([0, 0]);
});

it('lets the world back into an ear little by little, and never all at once', () => {
  const { state, run, head } = diver();
  head('water');
  run(70);
  head('air');
  run(0.1);
  let before = state.lodged;
  let most = 0;
  run(18, () => {
    for (const i of [0, 1] as const) most = Math.max(most, before[i] - state.lodged[i]);
    before = state.lodged;
  });
  expect(state.lodged).toEqual([0, 0]);
  expect(most).toBeLessThan(0.02);
});
