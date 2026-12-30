import { PerspectiveCamera } from 'three';
import { expect, it, vi } from 'vitest';
import type { GameServices } from './contracts';
import { FirstBreath, type FirstTime } from './first-breath';

const said: (string | null)[] = [];
vi.mock('./ui/first-line', () => ({
  FirstLine: class {
    say(what: string | null) {
      if (what !== (said.at(-1) ?? null)) said.push(what);
    }
    offer() {}
    title() {
      said.push('title');
    }
    dispose() {}
  },
}));
vi.mock('./wildlife/passer-skin', () => ({
  PasserSkin: class {
    follow() {}
    dispose() {}
  },
}));
vi.stubGlobal('window', { addEventListener: vi.fn(), removeEventListener: vi.fn() });

function sea({ holds = () => false }: { holds?: (first: FirstBreath) => boolean } = {}) {
  said.length = 0;
  const camera = new PerspectiveCamera();
  camera.position.set(27, 10, 85);
  const me = { inside: true, swims: false, crowd: Infinity, noise: 0 };
  const [play, over, gasp, stepOut, gloom, fill] = Array.from({ length: 6 }, () => vi.fn());
  const root = { toggleAttribute: vi.fn(), removeAttribute: vi.fn() };
  const first: FirstBreath = new FirstBreath(
    root as unknown as HTMLElement,
    {
      ...{ stepOut, over, gasp, fill, cabin: vi.fn() },
      wake: () => Promise.resolve(),
      inside: () => me.inside,
      swims: () => me.swims,
      air: () => 0.9,
      holds: () => holds(first),
      noise: () => me.noise,
      pace: () => 0,
      shoal: () => undefined,
      frights: () => [],
      crowd: () => me.crowd,
      busy: () => false,
    } as FirstTime,
  );
  first.init({
    audio: { play },
    bus: { on: () => () => undefined, emit: vi.fn() },
    clock: { paused: false },
    render: { camera, setGloom: gloom },
    world: { heightAt: () => -12 },
    input: {},
  } as unknown as GameServices);
  const acts: string[] = [];
  const run = (seconds: number) => {
    for (let t = 0; t < seconds; t += 1 / 30) {
      first.update(1 / 30);
      if (acts.at(-1) !== first.act) acts.push(first.act);
    }
  };
  const swim = () => {
    me.inside = false;
    me.swims = true;
    camera.position.set(0, -4, -20);
  };
  const keeps = first.saveProvider();
  return { first, camera, me, run, swim, acts, keeps, play, over, gasp, stepOut, gloom, fill };
}

it('teaches one thing, and the game begins after the gasp', async () => {
  const { first, run, swim, acts, over, gasp, fill, gloom, keeps } = sea({
    holds: ({ act }) => act === 'listens' || act === 'passes',
  });
  first.arm();
  first.begin();
  await Promise.resolve();
  run(5);
  expect(keeps.capture()).toEqual({ due: true });
  swim();
  run(10);
  expect(first.airless).toBe(false);
  run(80);
  expect(acts).toEqual(['wakes', 'calm', 'comes', 'listens', 'passes', 'after', 'off']);
  expect(said.filter(Boolean)).toEqual(['hold', 'title']);
  expect(gasp).toHaveBeenCalledOnce();
  expect(fill).toHaveBeenCalledOnce();
  expect(over).toHaveBeenCalledOnce();
  expect(gloom).toHaveBeenLastCalledWith(0);
  // It was seen, and never comes again.
  expect(keeps.capture()).toEqual({ due: false });
});

it('goes on in the end for somebody who never holds their breath', () => {
  const { first, run, swim, over } = sea();
  first.arm();
  swim();
  run(150);
  expect(first.act).toBe('off');
  expect(over).toHaveBeenCalledOnce();
});

it('leaves somebody who comes up, and comes back a few times at the most', () => {
  const { first, run, swim, camera, me, over } = sea();
  first.arm();
  for (let go = 0; go < 3; go++) {
    swim();
    run(24);
    expect(first.airless).toBe(true);
    me.swims = false;
    camera.position.y = 1;
    run(4);
    expect(first.airless).toBe(false);
    run(48);
  }
  expect(first.act).toBe('off');
  expect(over).toHaveBeenCalled();
});

it('waits for as long as anything else so large is near', () => {
  const { first, run, swim, me } = sea();
  first.arm();
  swim();
  me.crowd = 30;
  run(40);
  expect(first.act).toBe('calm');
  me.crowd = 90;
  run(1);
  expect(first.act).toBe('comes');
});

it('can be skipped in the cabin, which leads outside, and in the sea, where they stay', () => {
  const cabin = sea();
  cabin.first.arm();
  cabin.first.skip();
  expect(cabin.stepOut).toHaveBeenCalledOnce();
  expect(cabin.over).toHaveBeenCalledOnce();
  expect(cabin.first.running).toBe(false);
  const wet = sea();
  wet.first.arm();
  wet.swim();
  wet.run(20);
  wet.first.skip();
  expect(wet.stepOut).not.toHaveBeenCalled();
  expect(wet.first.airless).toBe(false);
  expect(wet.over).toHaveBeenCalledOnce();
});

it('never happens in a save from before it, and goes on in one that was left halfway', () => {
  const old = sea();
  old.keeps.reset?.();
  old.swim();
  old.run(60);
  expect(old.acts).toEqual(['off']);
  expect(old.play).not.toHaveBeenCalled();
  expect(old.over).not.toHaveBeenCalled();
  const half = sea();
  half.keeps.restore({ due: true });
  half.swim();
  half.run(20);
  expect(half.first.act).toBe('comes');
});
