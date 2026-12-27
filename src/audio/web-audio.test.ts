import { afterEach, expect, it, vi } from 'vitest';
import { audioCueId, regionId, type RegionId, regionDefinitionSchema } from '../contracts';
import regions from '../../content/_mock/regions/mock_regions.json';
import { computed, takes } from './computed';
import type { Led } from './corners';
import { recorded } from './recorded';
import { WebAudio, regionAmbience, diveCue } from './web-audio';

afterEach(() => {
  vi.unstubAllGlobals();
});

/** What the mixing desk is made of, besides gains. */
const desk = () => {
  const param = () => ({ value: 0, setTargetAtTime: vi.fn() });
  const node = () => ({ connect: vi.fn(), disconnect: vi.fn() });
  return {
    createDynamicsCompressor: () => ({
      ...node(),
      ...{ threshold: param(), knee: param(), ratio: param(), attack: param(), release: param() },
    }),
    createWaveShaper: () => ({ ...node(), curve: null }),
    createChannelSplitter: node,
    createChannelMerger: node,
    createDelay: () => ({ ...node(), delayTime: param() }),
    createPanner: () => ({
      ...node(),
      ...{ positionX: param(), positionY: param(), positionZ: param() },
    }),
  };
};

it('defers ambience, routes it separately and fades it only once', async () => {
  const node = () => ({ connect: vi.fn(), disconnect: vi.fn() });
  const gainNode = () => ({
    ...node(),
    gain: {
      value: 1,
      setTargetAtTime: vi.fn(),
      setValueAtTime: vi.fn(),
      linearRampToValueAtTime: vi.fn(),
      cancelScheduledValues: vi.fn(),
    },
  });
  const gains: ReturnType<typeof gainNode>[] = [];
  const param = () => ({ value: 0, setTargetAtTime: vi.fn() });
  const biquad = () => ({ ...node(), frequency: param(), Q: param(), gain: param() });
  const filters: ReturnType<typeof biquad>[] = [];
  const source = { ...node(), playbackRate: { value: 1 }, start: vi.fn(), stop: vi.fn() };
  const close = vi.fn(() => Promise.resolve());
  vi.stubGlobal('fetch', () => Promise.resolve(new Response(new ArrayBuffer(8))));
  vi.stubGlobal(
    'AudioContext',
    class {
      state = 'running';
      currentTime = 1;
      destination = node();
      createDynamicsCompressor = desk().createDynamicsCompressor;
      createWaveShaper = desk().createWaveShaper;
      createChannelSplitter = desk().createChannelSplitter;
      createChannelMerger = desk().createChannelMerger;
      createDelay = desk().createDelay;
      createPanner = desk().createPanner;
      createBiquadFilter = () => {
        const filter = biquad();
        filters.push(filter);
        return filter;
      };
      createGain = () => {
        const gain = gainNode();
        gains.push(gain);
        return gain;
      };
      sampleRate = 8000;
      createBuffer = () => ({ copyToChannel: vi.fn() });
      decodeAudioData = () => Promise.resolve({ duration: 10 });
      createBufferSource = () => source;
      resume = () => Promise.resolve();
      close = close;
    },
  );
  const audio = new WebAudio();
  const cue = audioCueId('range_hum');
  audio.setMasterVolume(0.25);
  audio.setAmbience(cue);
  expect(audio.play(cue)).toBeNull();
  expect(source.start).not.toHaveBeenCalled();
  await audio.resume();
  // The hum is a recording, and begins as soon as it has been downloaded.
  await vi.waitFor(() => {
    expect(source.start).toHaveBeenCalledTimes(6);
  });
  const master = gains.find(({ gain }) => gain.value === 0.25);
  // The last filter is the one that the weather goes through, on its way to the rest of the world.
  const filter = filters.at(-1);
  const [ambience, envelope] = gains.slice(-2);
  if (!master || !filter || !ambience || !envelope) throw new Error('Nothing was connected');
  expect(master.gain.value).toBe(0.25);
  expect(ambience.connect).toHaveBeenCalledWith(filter);
  // From there to every side of the head.
  const round = gains.find(({ gain }) => gain.value === 1.35);
  expect(filter.connect).toHaveBeenCalledWith(round);
  expect(filter.frequency.value).toBe(20000);
  expect(envelope.connect).toHaveBeenCalledWith(ambience);
  audio.setAmbience(cue);
  expect(source.start).toHaveBeenCalledTimes(6);
  expect(audio.play(audioCueId('missing'))).toBeNull();
  audio.setMasterVolume(2);
  expect(master.gain.setTargetAtTime).toHaveBeenCalledWith(1, 1, 0.015);
  audio.setAmbience(null);
  expect(source.stop).toHaveBeenCalledWith(1.3);
  audio.dispose();
  audio.dispose();
  expect(source.stop).toHaveBeenCalledTimes(6);
  expect(close).toHaveBeenCalledTimes(1);
  expect(audio.unlocked).toBe(false);
});

it('never plays the same recording twice running', async () => {
  const param = { value: 0, setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() };
  const node = () => ({ connect: vi.fn(), disconnect: vi.fn(), start: vi.fn(), gain: param });
  const players: { buffer?: unknown }[] = [];
  vi.stubGlobal('fetch', (url: string) =>
    Promise.resolve({ ok: true, arrayBuffer: () => Promise.resolve(url) }),
  );
  vi.stubGlobal(
    'AudioContext',
    class {
      state = 'running';
      currentTime = 0;
      sampleRate = 8000;
      destination = node();
      createDynamicsCompressor = desk().createDynamicsCompressor;
      createWaveShaper = desk().createWaveShaper;
      createChannelSplitter = desk().createChannelSplitter;
      createChannelMerger = desk().createChannelMerger;
      createDelay = desk().createDelay;
      createPanner = desk().createPanner;
      createBiquadFilter = () => ({ ...node(), frequency: param, Q: param, gain: param });
      createGain = node;
      createBuffer = () => ({ copyToChannel: vi.fn() });
      decodeAudioData = (data: unknown) => Promise.resolve(data);
      createBufferSource = () => {
        const player = { ...node(), buffer: undefined, playbackRate: { value: 1 } };
        players.push(player);
        return player;
      };
      resume = () => Promise.resolve();
      close = () => Promise.resolve();
    },
  );
  const audio = new WebAudio();
  await audio.resume();
  const cue = audioCueId('step_sand');
  const ways = recorded.get(cue)?.takes.length ?? 0;
  expect(ways).toBeGreaterThan(5);
  // The first are asked for before all of them have come.
  await vi.waitFor(() => {
    for (let i = 0; i < 60; i++) audio.play(cue);
    expect(new Set(players.map(({ buffer }) => buffer)).size).toBe(ways);
  });
  const heard = players.map(({ buffer }) => buffer);
  for (const [i, buffer] of heard.entries()) if (i) expect(buffer).not.toBe(heard[i - 1]);
});

it('plays the very take that it waited for', async () => {
  const param = { value: 0, setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() };
  const node = () => ({ connect: vi.fn(), disconnect: vi.fn(), start: vi.fn(), gain: param });
  const players: unknown[] = [];
  const asked: string[] = [];
  vi.stubGlobal('fetch', (url: string) => {
    asked.push(url);
    return Promise.resolve({ ok: true, arrayBuffer: () => Promise.resolve(url) });
  });
  vi.stubGlobal(
    'AudioContext',
    class {
      state = 'running';
      currentTime = 0;
      sampleRate = 8000;
      destination = node();
      createDynamicsCompressor = desk().createDynamicsCompressor;
      createWaveShaper = desk().createWaveShaper;
      createChannelSplitter = desk().createChannelSplitter;
      createChannelMerger = desk().createChannelMerger;
      createDelay = desk().createDelay;
      createPanner = desk().createPanner;
      createBiquadFilter = () => ({ ...node(), frequency: param, Q: param, gain: param });
      createGain = node;
      createBuffer = () => ({ copyToChannel: vi.fn() });
      decodeAudioData = (data: unknown) => Promise.resolve(data);
      createBufferSource = () => {
        const player = { ...node(), buffer: undefined, playbackRate: { value: 1 } };
        players.push(player);
        return player;
      };
      resume = () => Promise.resolve();
      close = () => Promise.resolve();
    },
  );
  const audio = new WebAudio();
  await audio.resume();
  audio.play(audioCueId('giant_far'));
  expect(players).toHaveLength(0);
  await vi.waitFor(() => {
    expect(players).toHaveLength(1);
  });
  expect(asked.filter((url) => url.includes('giant-far'))).toHaveLength(1);
});

it('gives one animal the same voice each time, and another one its own', async () => {
  const param = () => ({
    ...{ value: 0, setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() },
    cancelScheduledValues: vi.fn(),
  });
  const node = () => ({ connect: vi.fn((to: unknown) => to), disconnect: vi.fn(), gain: param() });
  const played: { url: unknown; pace: number }[] = [];
  const filter = vi.fn(() => ({ ...node(), frequency: param(), Q: param(), type: '' }));
  vi.stubGlobal('fetch', (url: string) =>
    Promise.resolve({ ok: true, arrayBuffer: () => Promise.resolve(url) }),
  );
  vi.stubGlobal(
    'AudioContext',
    class {
      state = 'running';
      currentTime = 0;
      sampleRate = 8000;
      destination = node();
      createDynamicsCompressor = desk().createDynamicsCompressor;
      createWaveShaper = desk().createWaveShaper;
      createChannelSplitter = desk().createChannelSplitter;
      createChannelMerger = desk().createChannelMerger;
      createDelay = desk().createDelay;
      createPanner = desk().createPanner;
      createBiquadFilter = filter;
      createGain = node;
      createBuffer = () => ({ copyToChannel: vi.fn() });
      decodeAudioData = (url: unknown) =>
        Promise.resolve({
          ...{ url, duration: 1, sampleRate: 8000 },
          getChannelData: () => new Float32Array(8000).fill(0.5),
        });
      createBufferSource = () => {
        const player = {
          ...node(),
          buffer: null as { url: unknown } | null,
          playbackRate: param(),
          start: () => played.push({ url: player.buffer?.url, pace: player.playbackRate.value }),
          stop: vi.fn(),
        };
        return player;
      };
      resume = () => Promise.resolve();
      close = () => Promise.resolve();
    },
  );
  const audio = new WebAudio();
  await audio.resume();
  const say = (who?: number) => {
    played.length = 0;
    audio.play(audioCueId('burble_warble'), who === undefined ? {} : { voice: { who } });
    return played.at(-1);
  };
  await vi.waitFor(() => {
    for (const who of [0, 1, 2]) expect(say(who)).toBeDefined();
  });
  const [first, again, other] = [say(6), say(6), say(7)];
  if (!first || !again || !other) throw new Error('Nobody said anything');
  expect(again.url).toBe(first.url);
  expect(Math.abs(again.pace / first.pace - 1)).toBeLessThan(0.025);
  expect(Math.abs(other.pace / first.pace - 1)).toBeGreaterThan(0.05);
  // Whoever has no name has no mouth of their own either.
  filter.mockClear();
  expect(say()).toBeDefined();
  expect(filter).not.toHaveBeenCalled();
  audio.dispose();
});

it('has every sound made by a worker, and carries on by itself if that fails', async () => {
  const voices = [...computed.values()].map(({ voice }) => voice);
  expect(new Set(takes.map(({ voice }) => voice))).toEqual(new Set(voices));
  expect(takes.length).toBe(new Set(voices).size);

  const node = () => ({ connect: vi.fn(), disconnect: vi.fn(), gain: { value: 1 } });
  const buffers: { length: number }[] = [];
  vi.stubGlobal(
    'AudioContext',
    class {
      state = 'running';
      sampleRate = 8000;
      destination = node();
      createDynamicsCompressor = desk().createDynamicsCompressor;
      createWaveShaper = desk().createWaveShaper;
      createChannelSplitter = desk().createChannelSplitter;
      createChannelMerger = desk().createChannelMerger;
      createDelay = desk().createDelay;
      createPanner = desk().createPanner;
      createBiquadFilter = () => ({
        ...node(),
        frequency: { value: 0 },
        Q: { value: 0 },
        gain: { value: 0 },
      });
      createGain = node;
      createBuffer = (_channels: number, length: number) => {
        const buffer = { length, copyToChannel: vi.fn() };
        buffers.push(buffer);
        return buffer;
      };
      resume = () => Promise.resolve();
      close = () => Promise.resolve();
    },
  );
  const makers: {
    onmessage?: (event: { data: unknown }) => void;
    onerror?: () => void;
    postMessage: unknown;
    terminate: ReturnType<typeof vi.fn>;
  }[] = [];
  vi.stubGlobal(
    'Worker',
    class {
      postMessage = vi.fn();
      terminate = vi.fn();
      constructor() {
        makers.push(this);
      }
    },
  );
  const audio = new WebAudio();
  await audio.resume();
  const [maker] = makers;
  expect(maker?.postMessage).toHaveBeenCalledWith({ rate: 8000 });
  maker?.onmessage?.({ data: { take: 0, samples: new Float32Array(5) } });
  expect(buffers.map(({ length }) => length)).toEqual([5]);
  // Nothing is made between frames while the worker is at it.
  audio.update(0.016);
  expect(buffers).toHaveLength(1);
  maker?.onerror?.();
  expect(maker?.terminate).toHaveBeenCalled();
  for (let i = 0; i < 2000 && buffers.length < 2; i++) audio.update(0.016);
  expect(buffers).toHaveLength(2);
  audio.dispose();
});

it('stays silent when Web Audio is unavailable', async () => {
  vi.stubGlobal('AudioContext', undefined);
  const audio = new WebAudio();
  await audio.resume();
  expect(audio.unlocked).toBe(false);
  expect(audio.play(audioCueId('range_pulse'))).toBeNull();
  audio.dispose();
});

it('selects a regional bed and clears missing or unsupported cues', () => {
  const definition = regionDefinitionSchema.parse(regions[0]);
  const basin = regionId('arrival_basin');
  const other = regionId('test_region');
  const region = (id: RegionId) => ({ ...definition, id });
  expect(regionAmbience({ region }, basin)).toBe('basin_air');
  expect(regionAmbience({ region }, regionId('submerged_ruins'))).toBe('shelf_water');
  expect(regionAmbience({ region }, other)).toBeNull();
  expect(regionAmbience({ region: () => undefined }, basin)).toBeNull();
  expect(regionAmbience({ region }, null)).toBeNull();
  const withCue = (ambience: string) => ({ region: () => ({ ...region(other), ambience }) });
  expect(regionAmbience(withCue('range_hum'), other)).toBe('range_hum');
  expect(regionAmbience(withCue('unknown'), basin)).toBeNull();
});

it('distinguishes breath transitions without repeating bands or camera cues', () => {
  expect(diveCue('ready', 'submerged')).toBeNull();
  expect(diveCue('submerged', 'low')).toBe('breath_low');
  expect(diveCue('low', 'low')).toBeNull();
  expect(diveCue('low', 'ascending')).toBe('breath_ascent');
  expect(diveCue('ascending', 'recovering')).toBe('breath_recovery');
  expect(diveCue('ascending', 'recovering', 0)).toBeNull();
  expect(diveCue('recovering', 'ready')).toBe('breath_full');
  expect(diveCue('ascending', 'ready')).toBeNull();
  expect(diveCue('ready', 'ready')).toBeNull();
});

it('lets a long call go along with the mouth that it comes out of, until it is over', async () => {
  const param = () => ({
    ...{ value: 0, setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() },
    ...{ setTargetAtTime: vi.fn(), cancelScheduledValues: vi.fn() },
  });
  const node = () => ({ connect: vi.fn((to: unknown) => to), disconnect: vi.fn(), gain: param() });
  const players: { onended: (() => void) | null }[] = [];
  vi.stubGlobal('fetch', () => Promise.resolve(new Response(new ArrayBuffer(8))));
  vi.stubGlobal(
    'AudioContext',
    class {
      state = 'running';
      currentTime = 0;
      sampleRate = 8000;
      destination = node();
      createDynamicsCompressor = desk().createDynamicsCompressor;
      createWaveShaper = desk().createWaveShaper;
      createChannelSplitter = desk().createChannelSplitter;
      createChannelMerger = desk().createChannelMerger;
      createDelay = desk().createDelay;
      createPanner = desk().createPanner;
      createBiquadFilter = () => ({ ...node(), frequency: param(), Q: param() });
      createGain = node;
      createBuffer = () => ({ copyToChannel: vi.fn() });
      decodeAudioData = () => Promise.resolve({ duration: 3 });
      createBufferSource = () => {
        const player = {
          ...{ ...node(), playbackRate: param(), start: vi.fn(), stop: vi.fn() },
          onended: null,
        };
        players.push(player);
        return player;
      };
      resume = () => Promise.resolve();
      close = () => Promise.resolve();
    },
  );
  const audio = new WebAudio();
  const move = vi.fn();
  const led = { plain: true, veil: 0, manner: { carry: 1 }, where: () => [0, 0, 0], move };
  audio.attach(
    { connect: () => undefined, placed: 3 },
    {
      pass: (source: AudioNode) => source,
      lead: () => led as unknown as Led,
    },
  );
  await audio.resume();
  expect(audio.spare).toBe(25);
  const mouth: [number, number, number] = [0, 0, 0];
  await vi.waitFor(() => {
    audio.play(audioCueId('giant_roar'), { position: [0, 0, 0], along: () => mouth });
    expect(players).toHaveLength(1);
  });
  expect(audio.spare).toBe(24);
  mouth[2] = 7;
  audio.update(0.02);
  expect(move).toHaveBeenLastCalledWith([0, 0, 7]);
  // It has gone from the world, and its voice stays where it was.
  mouth[0] = Infinity;
  audio.update(0.02);
  expect(move).toHaveBeenCalledTimes(1);
  mouth[0] = 0;
  players[0]?.onended?.();
  audio.update(0.02);
  expect(move).toHaveBeenCalledTimes(1);
  expect(audio.spare).toBe(25);
});
