import { PerspectiveCamera } from 'three';
import { expect, it, vi } from 'vitest';
import type { GameServices } from '../contracts';
import { Arrival, shots } from './arrival';

it('films the landing while the game stands still, and gives the eyes back', () => {
  const camera = new PerspectiveCamera(75, 1.6);
  camera.position.set(16, 9.7, 80);
  const outside = vi.fn();
  const flow = vi.fn();
  const pen = vi.fn();
  const arrival = new Arrival({
    landing: [16, 8, 80],
    beat: 12,
    still: () => false,
    taken: () => false,
    flow,
    pen,
  });
  arrival.init({
    render: { camera, setOutside: outside },
    clock: { paused: true },
  } as unknown as GameServices);
  expect(arrival.ready).toBe(true);
  arrival.update(0.1);
  expect(flow).not.toHaveBeenCalled();

  for (const page of shots.keys()) {
    arrival.show(page);
    arrival.update(0.1);
    expect(camera.position.toArray()).not.toEqual([16, 9.7, 80]);
    expect(camera.fov).not.toBe(75);
    arrival.home.update?.(0.1, 0);
    expect(camera.position.toArray()).toEqual([16, 9.7, 80]);
    expect(camera.fov).toBe(75);
  }
  expect(flow).toHaveBeenCalledTimes(shots.length);

  arrival.update(0.1);
  arrival.leave();
  expect(arrival.on).toBe(false);
  expect(camera.position.toArray()).toEqual([16, 9.7, 80]);
  expect(outside).toHaveBeenLastCalledWith(null);
  expect(pen).toHaveBeenLastCalledWith(null);

  camera.position.set(400, -80, 0);
  expect(arrival.ready).toBe(false);
});
