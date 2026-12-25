import { expect, it, vi } from 'vitest';
import type { Library } from './library';
import { Strand } from './strand';

const param = () => {
  const one = { value: 1, setTargetAtTime: (value: number) => (one.value = value) };
  return one;
};

function stage() {
  const sources: { playbackRate: { value: number }; start: unknown; stop: unknown }[] = [];
  const node = () => ({ connect: vi.fn((to: unknown) => to), disconnect: vi.fn() });
  const context = {
    currentTime: 0,
    createGain: () => ({ ...node(), gain: param() }),
    createStereoPanner: () => ({ ...node(), pan: param() }),
    createBufferSource: () => {
      const source = { ...node(), playbackRate: param(), start: vi.fn(), stop: vi.fn() };
      sources.push(source);
      return source;
    },
  };
  let here: { duration: number } | null = null;
  const library = { get: vi.fn(() => here), release: vi.fn() };
  const strand = (name = 'world/sea') =>
    new Strand(
      context as unknown as BaseAudioContext,
      library as unknown as Library,
      name,
      node() as unknown as AudioNode,
    );
  return { context, library, sources, strand, arrive: () => (here = { duration: 20 }) };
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
