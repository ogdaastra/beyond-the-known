import { PerspectiveCamera, Scene } from 'three';
import { expect, it } from 'vitest';
import type { GameServices, MovementMode } from '../contracts';
import { TypedEventBus } from '../core';
import type { Expedition } from './expedition';
import { Skimmer } from './skimmer';

function held() {
  const kit = {
    drive: 1,
    worn: new Map([['drive', 'sled']]),
    items: new Map([['sled', { id: 'sled', equipment: { effects: { driveSpeed: 5 } } }]]),
    loadout: { driveSpeed: 5, driveSeconds: 100, driveHandling: 1 },
    name: () => 'Skimmer',
    pack: { count: () => 0 },
    craft: { power: { draw: () => false } },
  };
  const state = { mode: 'diving' as MovementMode };
  const bus = new TypedEventBus();
  const heard: string[] = [];
  bus.on('audio:cue', ({ cue }) => heard.push(cue));
  const camera = new PerspectiveCamera();
  camera.position.set(500, 0, 500);
  const scene = new Scene();
  const skimmer = new Skimmer(kit as unknown as Expedition, () => state.mode);
  skimmer.init({
    bus,
    clock: { paused: false },
    render: { camera, scene, add: () => undefined, remove: () => undefined },
    input: { bindings: () => ({ recharge: ['KeyG'] }) },
  } as unknown as GameServices);
  /** Radians a second that a fan turns at the end of that time. */
  const run = (seconds: number, load = 0) => {
    let speed = 0;
    for (let t = 0; t < seconds; t += 1 / 60) {
      const fans = () => skimmer.view?.model.children[0]?.children.at(-1)?.rotation.x ?? 0;
      skimmer.hand()?.run(load, 1 / 60);
      const before = fans();
      skimmer.update(1 / 60);
      const turned = fans() - before;
      speed = (turned < 0 ? turned + Math.PI * 2 : turned) * 60;
    }
    return speed;
  };
  return { kit, state, heard, run, bus };
}

it('lets its fans run down when the charge is gone, and says so once', () => {
  const { kit, heard, run } = held();
  expect(run(0.5, 0.7)).toBeGreaterThan(30);
  kit.drive = 0;
  const slowing = run(0.4);
  expect(slowing).toBeGreaterThan(5);
  expect(slowing).toBeLessThan(30);
  expect(run(3)).toBe(0);
  expect(heard).toEqual(['drive_dies']);
});

it('winds up again with a new battery, and not from what trickles into it on land', () => {
  const { kit, state, heard, run, bus } = held();
  kit.drive = 0;
  run(0.5);
  expect(heard).toEqual([]);
  state.mode = 'walking';
  run(5);
  expect(kit.drive).toBeGreaterThan(0);
  expect(heard).toEqual([]);
  state.mode = 'diving';
  kit.drive = 0.8;
  expect(run(0.1)).toBeGreaterThan(10);
  expect(run(3)).toBeCloseTo(2);
  expect(heard).toEqual(['drive_wakes']);
  // What a save brings back is no news.
  kit.drive = 0.2;
  bus.emit('save:loaded', { version: 1 } as never);
  run(0.5);
  expect(heard).toEqual(['drive_wakes']);
});
