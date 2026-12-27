import { expect, it, vi } from 'vitest';
import type { Library } from './library';
import { RainVoice, type Cover } from './rain-voice';

/** What each group of the mix gets of the rain, once every slide has come to its end. */
function heard(amount: number, cover: Cover, above?: number) {
  const joined: { to: unknown; level: { value: number } }[] = [];
  const param = () => {
    const one = { value: 0, setTargetAtTime: (value: number) => (one.value = value) };
    return one;
  };
  const node = () => ({ connect: vi.fn(), disconnect: vi.fn() });
  const context = {
    currentTime: 0,
    createGain: () => {
      const gain = param();
      return {
        ...node(),
        gain,
        connect: (to: unknown) => joined.push({ to, level: gain }),
      };
    },
    createChannelMerger: () => {
      const merger = { ...node(), connect: (to: unknown) => mergers.set(merger, to) };
      return merger;
    },
    createBufferSource: () => ({ ...node(), playbackRate: param(), start: vi.fn(), stop: vi.fn() }),
  };
  const mergers = new Map<unknown, unknown>();
  const [outside, inside] = [node(), node()];
  const rain = new RainVoice(
    context as unknown as AudioContext,
    outside as unknown as AudioNode,
    inside as unknown as AudioNode,
    { get: () => ({ duration: 20 }) } as unknown as Library,
  );
  // Long enough that luck with the drops evens out.
  for (; context.currentTime < 60; context.currentTime += 0.25) rain.set(amount, cover, above);
  const sum = (to: unknown) =>
    joined
      .filter((each) => each.to === to || mergers.get(each.to) === to)
      .reduce((all, { level }) => all + level.value, 0);
  return { outside: sum(outside), inside: sum(inside) };
}

it('has nothing on a roof in the open, and brings it inside the wall under one', () => {
  const open = heard(1, 'none');
  expect(open.inside).toBe(0);
  for (const cover of ['roof', 'rock'] as const) {
    const under = heard(1, cover);
    expect(under.inside).toBeGreaterThan(10);
    expect(under.outside).toBeLessThan(open.outside);
  }
});

it('falls silent when it is dry, and quieter far down in a cave', () => {
  expect(heard(0, 'roof')).toEqual({ outside: 0, inside: 0 });
  expect(heard(1, 'rock', 0.4).inside).toBeLessThan(heard(1, 'rock').inside);
});
