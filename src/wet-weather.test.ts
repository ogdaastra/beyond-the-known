import { expect, it, vi } from 'vitest';
import type { GameServices, Vec3 } from './contracts';
import type { Pane } from './core/panes';
import { pause, wetPane, wetter, wetWeather, type Wets } from './wet-weather';

/** Drops that fall one at a time, and the rain by what it lands on. */
const heard = vi.hoisted(() => ({
  drips: [] as { lands: string; way: readonly number[] }[],
  rain: [] as { hood: number; leaves: number; glass: number; panes: readonly unknown[] }[],
  words: [] as string[],
}));
vi.mock('./audio', () => ({
  WetVoice: class {
    drip(lands: string, way: readonly number[]) {
      heard.drips.push({ lands, way });
    }
    set(wetting: (typeof heard.rain)[number]) {
      heard.rain.push(wetting);
    }
    say(text: string) {
      heard.words.push(text);
    }
  },
}));

function stage({ kind = 'moss', ...wets }: Partial<Wets> & { kind?: string } = {}) {
  for (const list of Object.values(heard)) list.length = 0;
  const sky = { rain: 1, seconds: 0, drift: [0, 1], wind: 0.8 };
  const eye: { at: Vec3; wet: boolean } = { at: [0, 6.7, 0], wet: false };
  const services = {
    render: { camera: { position: { toArray: () => [...eye.at] } } },
    clock: { paused: false },
    world: {
      groundAt: () => ({ y: 5, open: 1, kind }),
      sampleWater: ([, y]: Vec3) => ({ submerged: eye.wet && y > 6 }),
    },
    physics: { raycast: () => null },
    sky,
  } as unknown as GameServices;
  const system = wetWeather({ attach: vi.fn() }, services, {
    ...{ walls: () => 'none', underRock: () => false, panes: () => [], roofs: () => [] },
    ...wets,
  });
  const run = (seconds: number) => {
    const before = heard.drips.length;
    for (let t = 0; t < seconds; t += 0.1) {
      sky.seconds += 0.1;
      system.update?.(0.1, 1);
    }
    return heard.drips.length - before;
  };
  return { sky, eye, run };
}

it('dries in some minutes, and faster to somebody who sleeps', () => {
  const soaked = wetter(0, 1, 60);
  expect(soaked).toBeGreaterThan(0.95);
  expect(wetter(soaked, 0, 120)).toBeGreaterThan(0.15);
  expect(wetter(soaked, 0, 300)).toBeLessThan(0.05);
  expect(pause(1, 1)).toBeLessThan(pause(1, 0.4));
  expect(pause(2, 0)).toBeLessThanOrEqual(16);
});

it('goes on dripping after the rain, slower and slower, until it is dry', () => {
  const { sky, run } = stage();
  run(60);
  sky.rain = 0;
  const [first, second, third] = [run(60), run(60), run(60)];
  expect(first).toBeGreaterThan(60);
  expect(second).toBeLessThan(first * 0.75);
  expect(third).toBeLessThan(second);
  expect(third).toBeGreaterThan(5);
  run(100);
  expect(run(60)).toBe(0);
  expect(heard.words).toEqual(['Drops fall on wet leaves.']);
});

it('is heard on the hood and on leaves outside, and only on glass inside', () => {
  const outside = stage();
  outside.run(10);
  const wet = heard.rain.at(-1);
  expect(wet?.hood).toBe(1);
  expect(wet?.leaves).toBeGreaterThan(0.7);
  expect(wet?.glass).toBe(0);

  stage({ kind: 'rock' }).run(10);
  expect(heard.rain.at(-1)?.leaves).toBe(0);

  const pane: Pane = { at: [2, 6.5, 0], out: [1, 0], half: [0.6, 0.9] };
  stage({ walls: () => 'home', panes: () => [pane] }).run(10);
  expect(heard.rain.at(-1)).toMatchObject({ hood: 0, leaves: 0, glass: 1 });
  expect(heard.rain.at(-1)?.panes).toHaveLength(1);
});

it('leaves a hull and the sea as they were', () => {
  stage({ walls: () => 'hull' }).run(20);
  expect(heard.rain).toHaveLength(0);
  expect(heard.drips).toHaveLength(0);

  const { eye, run } = stage();
  eye.wet = true;
  run(20);
  expect(heard.rain).toHaveLength(0);
  expect(heard.drips).toHaveLength(0);
});

it('drives more rain against the windows that face the wind', () => {
  const pane = (z: number): Pane => ({ at: [0, 6, 2 * z], out: [0, z], half: [0.6, 0.9] });
  // It blows towards +z, so what faces -z gets it.
  const [windward, lee] = [-1, 1].map((z) => wetPane(pane(z), [0, 6, 0], [0, 1], 0.8).share);
  expect(windward).toBe(1);
  expect(lee).toBeLessThan(0.4);
});
