import { describe, expect, it, vi } from 'vitest';
import { QUALITY_PRESETS, type QualityPreset } from '../contracts';
import { chunkIndex, chunkPlan, type Chunk } from './chunk-grid';
import { ChunkStream } from './chunk-stream';
import { createTestWorld } from './test-world';

describe('world grid', () => {
  it('owns grid lines on the positive side, including west of zero', () => {
    expect([-129, -128, -0.1, 0, 127.99, 128].map(chunkIndex)).toEqual([-2, -1, -1, 0, 0, 1]);
  });

  it('plans clipped, nearest-first square rings from preset distances', () => {
    const plan = [...chunkPlan(0, 0, QUALITY_PRESETS.low.viewDistance).values()];
    expect(plan).toHaveLength(121);
    expect(plan[0]?.key).toBe('0,0');
    let previous = 0;
    for (const chunk of plan) {
      const ring = Math.max(Math.abs(chunk.x), Math.abs(chunk.z));
      expect(ring).toBeGreaterThanOrEqual(previous);
      expect(chunk.lod).toBe(ring <= 3 ? 'full' : 'low');
      previous = ring;
    }
    expect(chunkPlan(-6, 5, 600).size).toBe(36);
    expect(chunkPlan(-6, -6, 3000).size).toBe(144);
    expect(chunkPlan(6, 0, 3000).size).toBe(0);
    expect(chunkPlan(0, -7, 600).size).toBe(0);
  });
});

function setup(prepare = (chunk: Chunk): Promise<string | null> => Promise.resolve(chunk.key)) {
  const emit = vi.fn();
  const release = vi.fn();
  const onError = vi.fn();
  let preset: QualityPreset = 'low';
  const install = vi.fn((chunk: Chunk, data: string) => () => {
    release(data, chunk.lod);
  });
  const stream = new ChunkStream({
    bus: { emit },
    quality: () => QUALITY_PRESETS[preset],
    prepare,
    install,
    onError,
  });
  return {
    world: createTestWorld(stream),
    stream,
    emit,
    release,
    install,
    onError,
    high: () => {
      preset = 'high';
    },
  };
}

describe('chunk residency through WorldService.setFocus', () => {
  it('does no extra work within a tile, replans on quality changes and releases once', async () => {
    const { world, stream, emit, install, release, high } = setup();
    world.setFocus([0, 0, 0]);
    await vi.waitFor(() => {
      expect(install).toHaveBeenCalledTimes(121);
    });
    expect(emit).toHaveBeenNthCalledWith(1, 'world:chunk-loaded', { chunk: '0,0', lod: 'full' });
    world.setFocus([127, -40, 12]);
    high();
    world.setFocus([127, 0, 12]);
    await vi.waitFor(() => {
      expect(install).toHaveBeenCalledTimes(144);
    });
    expect(release).not.toHaveBeenCalled();
    world.setFocus([768, 0, 12]);
    expect(emit).toHaveBeenCalledWith('world:chunk-unloaded', { chunk: '0,0' });
    stream.dispose();
    stream.dispose();
    world.setFocus([0, 0, 0]);
    expect(release).toHaveBeenCalledTimes(144);
    expect(emit).toHaveBeenCalledTimes(288);
  });

  it('keeps the old LOD until replacement and lets nothing go within a tile of its range', async () => {
    const { world, install, release, emit, stream } = setup();
    world.setFocus([0, 0, 0]);
    await vi.waitFor(() => {
      expect(install).toHaveBeenCalledTimes(121);
    });
    emit.mockClear();
    world.setFocus([-1, 0, 0]);
    expect(release).not.toHaveBeenCalled();
    await vi.waitFor(() => {
      expect(install).toHaveBeenCalledTimes(121 + 11 + 7);
    });
    // The seven that came into full detail replace their outlines. The rest only add.
    expect(release).toHaveBeenCalledTimes(7);
    expect(release).toHaveBeenCalledWith('-4,0', 'low');
    expect(emit).toHaveBeenCalledWith('world:chunk-loaded', { chunk: '-4,0', lod: 'full' });
    expect(emit).not.toHaveBeenCalledWith('world:chunk-unloaded', expect.anything());

    // Turning back and forth on the line does no work at all.
    install.mockClear();
    release.mockClear();
    for (const x of [1, -1, 1, -1]) world.setFocus([x, 0, 0]);
    await stream.settled();
    expect(install).not.toHaveBeenCalled();
    expect(release).not.toHaveBeenCalled();

    // Going on does. What is two tiles past its range goes, or thins out.
    world.setFocus([-129, 0, 0]);
    expect(release).toHaveBeenCalledTimes(11);
    expect(release).toHaveBeenCalledWith('5,0', 'low');
    await stream.settled();
    expect(release).toHaveBeenCalledWith('3,0', 'full');
    stream.dispose();
    expect(emit.mock.calls.filter(([name]) => name === 'world:chunk-unloaded')).toHaveLength(132);
  });

  it('drops obsolete detail on teleport, prioritises the new centre and ignores late data after disposal', async () => {
    const jobs: ((data: string) => void)[] = [];
    const prepare = vi.fn((_chunk: Chunk) => new Promise<string>((resolve) => jobs.push(resolve)));
    const { world, stream, emit, install } = setup(prepare);
    world.setFocus([0, 0, 0]);
    world.setFocus([10, 9, 120]);
    world.setFocus([640, 0, 0]);
    expect(prepare).toHaveBeenCalledTimes(1);
    jobs[0]?.('old');
    await Promise.resolve();
    expect(prepare.mock.calls[1]?.[0].key).toBe('5,0');
    stream.dispose();
    jobs[1]?.('late');
    await Promise.resolve();
    expect(install).not.toHaveBeenCalled();
    expect(emit).not.toHaveBeenCalled();
    expect(prepare).toHaveBeenCalledTimes(2);
  });

  it('continues after failed and absent tiles without announcing either', async () => {
    const { world, stream, emit, onError } = setup((chunk) => {
      if (chunk.key === '0,0') return Promise.reject(new Error('load failed'));
      return Promise.resolve(chunk.key === '-1,-1' ? null : chunk.key);
    });
    world.setFocus([0, 0, 0]);
    await vi.waitFor(() => {
      expect(emit).toHaveBeenCalledTimes(119);
    });
    expect(onError).toHaveBeenCalledTimes(1);
    expect(emit).toHaveBeenNthCalledWith(1, 'world:chunk-loaded', { chunk: '0,-1', lod: 'full' });
    stream.dispose();
  });
});
