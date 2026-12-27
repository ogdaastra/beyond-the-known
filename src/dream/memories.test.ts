import { PerspectiveCamera } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { GameServices } from '../contracts';
import { TypedEventBus } from '../core';
import { Memories, type Mind } from './memories';

vi.mock('./keep', () => ({
  pack: () =>
    Promise.resolve({
      ...{
        look: 'data:image/jpeg;base64,AA',
        far: 'data:image/png;base64,AA',
        fov: 70,
        wide: 1.78,
      },
    }),
}));

const sight = { width: 1, height: 1, fov: 70, pixels: new Uint8Array([120, 120, 120, 160]) };
function mind(more: Partial<Mind> = {}) {
  const bus = new TypedEventBus();
  const takeGlimpse = vi.fn(() => Promise.resolve(sight));
  const clock = { paused: false, elapsed: 0 };
  const services = {
    ...{ bus, clock },
    content: {
      bundle: { creatures: [{ name: 'Lancer', habit: 'hunts', scanDiscovery: 'scan_lancer' }] },
    },
    render: { camera: new PerspectiveCamera(), takeGlimpse },
    world: { regionAt: () => 'arrival_basin' },
  } as unknown as GameServices;
  const memories = new Memories({
    ...{ free: () => true, housed: () => false, looming: () => [], strokes: () => false },
    voices: (cue) => cue.startsWith('voice_'),
    ...{ drawable: () => true, ...more },
  });
  memories.init(services);
  const live = async (seconds: number) => {
    for (let t = 0; t < seconds; t += 0.25) {
      clock.elapsed += 0.25;
      memories.update(0.25);
      if (t % 5 === 0) for (let i = 0; i < 4; i++) await Promise.resolve();
    }
    for (let i = 0; i < 4; i++) await Promise.resolve();
  };
  return { bus, clock, memories, takeGlimpse, live };
}
const charge = (bus: TypedEventBus) => {
  bus.emit('wildlife:attention', {
    ...{ where: 'sea', stage: 'charging', name: 'Lancer', notice: 1, eased: false, hidden: false },
  });
};
afterEach(() => {
  vi.restoreAllMocks();
});

describe('what they remember', () => {
  it('is what they saw as something came for them, with how it lives', async () => {
    const { bus, memories, live } = mind();
    await live(10);
    charge(bus);
    await live(1);
    const save = memories.saveProvider().capture();
    expect(save.memories).toMatchObject([{ of: 'Lancer', feeling: 'fear', habit: 'hunts' }]);
  });
  it('is nothing at all while they look at something else than the world', async () => {
    const { bus, takeGlimpse, live } = mind({ free: () => false });
    await live(10);
    charge(bus);
    await live(200);
    expect(takeGlimpse).not.toHaveBeenCalled();
  });
  it('is only where they were when nothing happens, and that seldom', async () => {
    const { memories, takeGlimpse, live } = mind();
    await live(600);
    expect(takeGlimpse.mock.calls.length).toBeLessThan(6);
    expect(memories.size).toBe(1);
  });
  it('goes into a save and comes back out, and a night is counted once', async () => {
    const { bus, memories, live } = mind();
    await live(250);
    charge(bus);
    await live(1);
    const provider = memories.saveProvider();
    const kept = provider.parse(JSON.parse(JSON.stringify(provider.capture())));
    const other = mind().memories;
    other.saveProvider().restore(kept);
    expect(other.size).toBe(2);
    const dream = other.sleep([], () => 0.5);
    expect(dream?.bad).toBe(true);
    expect(other.saveProvider().capture()).toMatchObject({ nights: 1, awake: 0 });
    // Lying down again right away is only a way to let time go by.
    expect(other.sleep([], () => 0)).toBeNull();
    expect(other.saveProvider().capture().nights).toBe(1);
    provider.reset?.();
    expect(memories.size).toBe(0);
  });
});
