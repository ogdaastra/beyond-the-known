import { expect, it, vi } from 'vitest';
import { lays, stands, type Lay } from './field';
import type { Library } from './library';
import { Strand } from './strand';

const param = () => {
  const one = { value: 1, setTargetAtTime: (value: number) => (one.value = value) };
  return one;
};

function stage() {
  const gains: { value: number }[] = [];
  const sources: { playbackRate: { value: number }; start: unknown; stop: unknown }[] = [];
  const node = () => ({ connect: vi.fn((to: unknown) => to), disconnect: vi.fn() });
  const context = {
    currentTime: 0,
    createGain: () => {
      const gain = { ...node(), gain: param() };
      gains.push(gain.gain);
      return gain;
    },
    createChannelMerger: node,
    createBufferSource: () => {
      const source = { ...node(), playbackRate: param(), start: vi.fn(), stop: vi.fn() };
      sources.push(source);
      return source;
    },
  };
  let here: { duration: number } | null = null;
  const library = { get: vi.fn(() => here), release: vi.fn() };
  const strand = (name = 'world/sea', lay?: Lay) =>
    new Strand(
      context as unknown as BaseAudioContext,
      library as unknown as Library,
      name,
      node() as unknown as AudioNode,
      lay && { lay },
    );
  return { context, library, sources, gains, strand, arrive: () => (here = { duration: 20 }) };
}

it('waits for its recording, and then plays it twice at two speeds', () => {
  const { library, sources, strand, arrive } = stage();
  const sea = strand();
  sea.set(0);
  expect(library.get).not.toHaveBeenCalled();
  sea.set(0.4);
  expect(sources).toHaveLength(0);
  arrive();
  sea.set(0.4);
  sea.set(0.5);
  expect(sources).toHaveLength(2);
  const [one, two] = sources;
  expect(one?.playbackRate.value).not.toBe(two?.playbackRate.value);
  sea.set(0.5, 1, 2);
  expect(one?.playbackRate.value).toBeGreaterThan(1.9);
});

it('ends when nobody hears it, and puts the recording away once no other needs it', () => {
  const { context, library, sources, strand, arrive } = stage();
  arrive();
  const [here, there] = [strand(), strand()];
  here.set(0.4);
  there.set(0.4);
  here.set(0);
  expect(sources[0]?.stop).not.toHaveBeenCalled();
  context.currentTime = 10;
  here.set(0);
  expect(sources[0]?.stop).toHaveBeenCalled();
  context.currentTime = 100;
  here.set(0);
  expect(library.release).not.toHaveBeenCalled();
  there.stop();
  expect(library.release).toHaveBeenCalledExactlyOnceWith('world/sea');
});

it('lies on every side, and leans to one of them without getting louder', () => {
  const { sources, gains, strand, arrive } = stage();
  arrive();
  const wind = strand('world/wind', lays.horizon);
  wind.set(0.4);
  expect(sources).toHaveLength(6);
  const shares = () => gains.slice(1).map(({ value }) => value);
  const power = () => shares().reduce((sum, share) => sum + share ** 2, 0);
  expect(new Set(shares()).size).toBe(1);
  expect(power()).toBeCloseTo(2);
  // The second and the fifth are in the east and in the west.
  wind.lean([1, 0, 0], 0.9);
  const [, east = 0, , , west = 0] = shares();
  expect(east).toBeGreaterThan(5 * west);
  expect(power()).toBeCloseTo(2);
});

it('lays the rain as thickly on every side, so that nobody can turn towards it', () => {
  const ways = lays.falling.channels.map((channel) => stands[channel] ?? [NaN, NaN, NaN]);
  for (const turn of [0, 25, 50, 75, 100, 125, 150, 175]) {
    const [x, z] = [Math.sin((turn * Math.PI) / 180), Math.cos((turn * Math.PI) / 180)];
    const aside = ways.map((way) => way[0] * x + way[2] * z);
    const side = (sign: number) =>
      aside.reduce((sum, value) => sum + Math.max(0, sign * value) ** 2, 0);
    expect(side(1) / side(-1)).toBeCloseTo(1, 3);
  }
});
