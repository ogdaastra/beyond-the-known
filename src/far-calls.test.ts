import { PerspectiveCamera } from 'three';
import { expect, it, vi } from 'vitest';
import type { GameServices, PlayOptions, Vec3 } from './contracts';
import { audioCueId } from './contracts';
import { choose, FarCalls, type Caller } from './far-calls';

let kinds = 0;
const who = (at: Vec3, still = true, known = false): Caller => ({
  ...{ cue: audioCueId(`far_${String(kinds++)}`), words: 'One low bell.' },
  ...{ at: () => at, still, known: () => known },
});

it('hears a few of them, each from a side of its own, and new ones first', () => {
  const near = who([0, -60, 200]);
  const beside = who([20, -60, 260]);
  const seen = who([0, -60, -200], true, true);
  const unseen = who([0, -60, -500]);
  const swims = [0, 1, 2, 3].map((n) => who([300 * Math.sin(n), 0, 300 * Math.cos(n)], false));
  expect(choose([near, beside, seen, unseen], [0, -60, 0])).toEqual([near, unseen]);
  expect(choose([near, { ...unseen, cue: near.cue }], [0, -60, 0])).toEqual([near]);
  expect(choose(swims, [0, -60, 0])).toHaveLength(2);
  // It is right there, and they can hear that for themselves.
  expect(choose([near], [0, -60, 150])).toEqual([]);
});

/** Open between 58 and 62 metres. */
function drift() {
  const camera = new PerspectiveCamera();
  const stop = vi.fn();
  const played: PlayOptions[] = [];
  const said: string[] = [];
  let busy = false;
  const bell = [0, -60, 400] as Vec3;
  const calls = new FarCalls(
    {
      play: (_, options) => {
        if (options) played.push(options);
        return { stop };
      },
      remark: (text) => said.push(text),
    },
    { channel: ([, y]) => (Math.abs(y + 60) < 2 ? 1 : 0) },
    { moving: () => [], out: () => true, busy: () => busy },
    () => 0.5,
  );
  calls.init({
    render: { camera },
    clock: { paused: false },
    world: { sampleWater: () => ({ submerged: true }) },
    discovery: { isRecorded: () => false },
    content: {
      discovery: (id: string) =>
        id === 'ruins_slung_block' ? { location: { position: bell } } : undefined,
    },
    bus: { on: () => () => undefined },
  } as unknown as GameServices);
  return {
    ...{ calls, played, said, stop, bell },
    chased: () => (busy = true),
    go: (at: Vec3, seconds: number) => {
      camera.position.set(...at);
      played.length = 0;
      for (let t = 0; t < seconds; t += 0.25) calls.update(0.25);
      return [...played];
    },
  };
}
const toBell = ({ position = [0, 0, 0] }: PlayOptions, [x, , z]: Vec3) =>
  Math.abs(position[0] - x) < 1 && position[2] > z;

it('opens at its depth, from where things really are, and ends a few metres off it', () => {
  const { go, stop, said } = drift();
  expect(go([0, -50, 0], 30)).toEqual([]);
  const heard = go([0, -60, 0], 40);
  const bells = heard.filter((one) => toBell(one, [0, -60, 0]));
  expect(bells.length).toBeGreaterThan(1);
  for (const { position, volume = 1, direct } of heard) {
    expect(direct).toBe(true);
    expect(volume).toBeLessThan(1);
    expect(
      Math.hypot(position?.[0] ?? 0, (position?.[1] ?? 0) + 60, position?.[2] ?? 0),
    ).toBeCloseTo(45);
  }
  expect(said).toContain('One low bell.');
  expect(go([0, -50, 0], 30)).toEqual([]);
  expect(stop).toHaveBeenCalled();
});

it('goes on calling once they are close, until they are there', () => {
  const { go, bell } = drift();
  // Nobody is led to what they have not heard.
  expect(go([0, -40, 340], 30)).toEqual([]);
  go([0, -60, 0], 40);
  const [near] = go([0, -40, 340], 30);
  expect(near?.position).toEqual(bell);
  expect(near?.direct).toBeUndefined();
  go([0, -52, 396], 5);
  expect(go([0, -40, 340], 30)).toEqual([]);
});

it('is silent while something is after them', () => {
  const { go, calls, chased } = drift();
  chased();
  expect(go([0, -60, 0], 40)).toEqual([]);
  expect(calls.open).toBe(0);
});
