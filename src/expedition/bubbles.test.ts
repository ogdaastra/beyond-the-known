import { PerspectiveCamera, Vector3, type Points } from 'three';
import { beforeEach, expect, it, vi } from 'vitest';
import { TypedEventBus } from '../core/event-bus';
import type { GameServices } from '../contracts';
import { Breath } from './breath';
import { Bubbles } from './bubbles';
import { Seeps } from './seeps';

const drawn = new Map<string, Points>();
const render = {
  add: (object: Points) => drawn.set(object.name, object),
  remove: (object: Points) => drawn.delete(object.name),
  camera: new PerspectiveCamera(),
};
const count = (name: string) => {
  const points = drawn.get(name);
  return points?.visible ? points.geometry.drawRange.count : 0;
};
beforeEach(() => {
  drawn.clear();
  render.camera.position.set(0, -6, 0);
});

const world = (bed: number, surface = 0) => ({
  heightAt: () => bed,
  sampleWater: ([, y]: readonly [number, number, number]) => ({
    submerged: y < surface,
    surfaceY: bed < surface ? surface : null,
  }),
});
const services = (more: object) =>
  ({
    render,
    bus: new TypedEventBus(),
    clock: { paused: false },
    ...more,
  }) as unknown as GameServices;

it('climbs, and is gone at the surface or when its time is up', () => {
  const air = new Bubbles(render, 3, 'air');
  expect(count('air')).toBe(0);
  air.add(new Vector3(0, -1, 0), new Vector3(), 0.03, 30);
  air.add(new Vector3(0, -20, 0), new Vector3(), 0.03, 30);
  air.add(new Vector3(0, -20, 0), new Vector3(), 0.03, 0.2);
  air.update(0.05, 0);
  expect(count('air')).toBe(3);
  for (let i = 0; i < 80; i++) air.update(0.05, 0);
  expect(count('air')).toBe(1);
  expect(drawn.get('air')?.geometry.getAttribute('position').getY(0)).toBeGreaterThan(-20);
  // The oldest makes room.
  for (let i = 0; i < 5; i++) air.add(new Vector3(0, -9, 0), new Vector3(), 0.01, 9);
  air.update(0.05, 0);
  expect(count('air')).toBe(3);
  air.dispose();
  expect(drawn.size).toBe(0);
});

it('breathes out under water, and not aboard a vehicle or in a dry room', () => {
  let aboard = false;
  const game = services({ world: world(-20) });
  const breath = new Breath(
    () => aboard,
    () => false,
  );
  breath.init(game);
  const wait = (seconds: number) => {
    let most = 0;
    for (let t = 0; t < seconds; t += 0.05) {
      breath.update(0.05);
      most = Math.max(most, count('breath'));
    }
    return most;
  };
  expect(wait(6)).toBe(0);
  game.bus.emit('player:medium-changed', { medium: 'water', depth: 6 });
  expect(wait(6)).toBeGreaterThan(8);
  aboard = true;
  wait(6);
  expect(wait(6)).toBe(0);
  aboard = false;
  game.bus.emit('player:medium-changed', { medium: 'air', depth: 0, around: 6 });
  expect(wait(6)).toBe(0);
  breath.dispose();
  expect(drawn.size).toBe(0);
});

it('takes more air under the harder it lands', () => {
  const land = (fall: number) => {
    render.camera.position.set(0, 5, 0);
    const game = services({ world: world(-20) });
    const breath = new Breath(
      () => false,
      () => false,
    );
    breath.init(game);
    for (let i = 0; i < 4; i++) {
      render.camera.position.y -= fall * 0.05;
      breath.update(0.05);
    }
    render.camera.position.y = -0.4;
    game.bus.emit('player:medium-changed', { medium: 'water', depth: 0.4 });
    breath.update(0.01);
    const seen = count('breath');
    breath.dispose();
    return seen;
  };
  const step = land(0.2);
  expect(step).toBeGreaterThan(10);
  expect(land(9)).toBeGreaterThan(step * 2);
});

it('lets gas out of the same places every time, up to whatever is overhead', () => {
  const raycast = vi.fn<() => { distance: number } | null>(() => null);
  const start = (bed: number) => {
    const seeps = new Seeps(() => false);
    seeps.init(services({ world: world(bed), physics: { raycast } }));
    seeps.update(0.1);
    const feet = drawn.get('seeps')?.geometry.getAttribute('foot').array.slice();
    const seen = count('seeps');
    seeps.dispose();
    return { feet, seen };
  };
  const first = start(-12);
  expect(first.seen).toBeGreaterThan(100);
  expect(first.feet?.[1]).toBe(-12);
  expect(first.feet?.[3]).toBeCloseTo(12, 1);
  expect(start(-12).feet).toEqual(first.feet);
  raycast.mockReturnValue({ distance: 3 });
  expect(start(-12).feet?.[3]).toBeCloseTo(3.2);
  // Too shallow, and dry land.
  expect(start(-1).seen).toBe(0);
  expect(start(4).seen).toBe(0);
});
