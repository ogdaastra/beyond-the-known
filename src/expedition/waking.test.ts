import { PerspectiveCamera } from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { GameServices, Vec3 } from '../contracts';
import { lieOf, postureAt, slowly, startled, Waking, type Bed } from './waking';

const bed: Bed = {
  lying: [0, 0.8, -0.5],
  sitting: [0, 1.3, -0.3],
  foot: [0, 0, 1],
  room: [1, 0, 0],
};
const at = (place: Vec3): Vec3 => [place[0] + 10, place[1] + 5, place[2] - 3];

function night({ still = false, share = 1 } = {}) {
  const camera = new PerspectiveCamera();
  camera.position.set(11, 6.62, -3);
  const keys = new Set<string>();
  const play = vi.fn();
  const services = {
    audio: { play },
    bus: { on: () => () => undefined },
    clock: { paused: false },
    input: {
      amount: (key: string) => Number(keys.has(key)),
      isDown: (key: string) => keys.has(key),
    },
    render: { camera },
  } as unknown as GameServices;
  const setDown = vi.fn();
  const rouse = vi.fn();
  const waking = new Waking(
    { feet: [11, 5, -3], setDown },
    { still: () => still, share: () => share, rouse },
  );
  waking.init(services);
  let up = false;
  const begin = (bad = false) =>
    waking.begin({ lie: () => lieOf(at, bed) }, bad).then(() => {
      up = true;
    });
  const run = (seconds: number) => {
    for (let t = 0; t < seconds; t += 0.05) {
      waking.update(0.05);
      if (t + 0.05 < seconds) waking.home.update?.(0.05, 0);
    }
  };
  return { waking, camera, keys, play, setDown, rouse, begin, run, up: () => up };
}

describe('coming round', () => {
  it('finds a bed in the world from one in a room', () => {
    const lie = lieOf(at, bed);
    expect(lie.lying).toEqual([10, 5.8, -3.5]);
    // Along the bed is towards +Z, which is half a turn from straight ahead.
    expect(Math.abs(lie.foot)).toBeCloseTo(Math.PI);
    expect(lie.room).toBeCloseTo(-Math.PI / 2);
  });
  it('lies on its back, sits up and stands, with the eyes back where they stand after each frame', async () => {
    const { camera, waking, run, begin, rouse, play, up } = night();
    void begin();
    run(1);
    expect(camera.position.y).toBeCloseTo(5.8, 1);
    expect(waking.down).toBe(true);
    waking.home.update?.(0, 0);
    expect(camera.position.y).toBeCloseTo(6.62);
    run(4.6);
    expect(rouse).toHaveBeenCalledOnce();
    expect(camera.position.y).toBeGreaterThan(6.2);
    run(2);
    await Promise.resolve();
    expect(up()).toBe(true);
    expect(waking.away).toBe(false);
    expect(camera.position.y).toBeCloseTo(6.62);
    expect(play.mock.calls.map(([cue]) => cue as string)).toEqual([
      ...['bunk_turns', 'blanket', 'bunk_creaks', 'bunk_creaks'],
    ]);
  });
  it('gets up at once for somebody who wants to walk, but not for a key that was held all night', () => {
    const { waking, keys, run, begin } = night();
    keys.add('interact');
    void begin();
    run(0.5);
    expect(waking.down).toBe(true);
    keys.clear();
    run(0.1);
    keys.add('move_forward');
    run(0.1);
    expect(waking.down).toBe(false);
    run(0.6);
    expect(waking.away).toBe(false);
  });
  it('leaves somebody alone who wants no motion that is not their own', async () => {
    for (const how of [{ still: true }, { share: 0 }]) {
      const { waking, begin, setDown } = night(how);
      await begin();
      expect(waking.away).toBe(false);
      expect(setDown).not.toHaveBeenCalled();
    }
  });
  it('is upright a second after a bad dream, and then takes longer to stand', () => {
    expect(postureAt(1, startled)[0]).toBe(1);
    expect(postureAt(1, slowly)[0]).toBe(0);
    expect(postureAt(4, startled)[1]).toBe(0);
  });
});
