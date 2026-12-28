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
    driveInHand: true,
    name: () => 'Skimmer',
    bestCell: () => null,
    craft: { power: { draw: () => false } },
  };
  const state = { mode: 'diving' as MovementMode };
  const bus = new TypedEventBus();
  const heard: string[] = [];
  bus.on('audio:cue', ({ cue }) => heard.push(cue));
  const told: string[] = [];
  bus.on('ui:notification', ({ text }) => told.push(text));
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
  /**
   * Radians a second that a fan turns at the end of that time. `flow` is their speed through the
   * water, and `own` as much of it as they swim themselves.
   */
  const run = (seconds: number, load = 0, flow = 0, own = load ? 0 : flow) => {
    let speed = 0;
    for (let t = 0; t < seconds; t += 1 / 60) {
      const fans = () => skimmer.view?.model.children[0]?.children.at(-1)?.rotation.x ?? 0;
      const hand = skimmer.hand();
      hand?.run(hand.charge > 0 ? load : 0, 1 / 60);
      hand?.stream(flow, own, 1 / 60);
      const before = fans();
      skimmer.update(1 / 60);
      const turned = fans() - before;
      speed = (turned < 0 ? turned + Math.PI * 2 : turned) * 60;
    }
    return speed;
  };
  return { kit, state, heard, told, run, bus, skimmer };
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
  expect(run(3)).toBe(0);
  expect(heard).toEqual(['drive_wakes']);
  // What a save brings back is no news.
  kit.drive = 0.2;
  bus.emit('save:loaded', { version: 1 } as never);
  run(0.5);
  expect(heard).toEqual(['drive_wakes']);
});

it('turns its fans as fast as somebody swims with it, and rests them when they are still', () => {
  const { run } = held();
  expect(run(1)).toBe(0);
  const slow = run(2, 0, 1.2);
  const fast = run(2, 0, 2.4);
  expect(slow).toBeGreaterThan(3);
  expect(fast).toBeCloseTo(slow * 2, 1);
  // The motors are far quicker than the water, and do not wait for it.
  expect(run(0.1, 0.7)).toBeGreaterThan(fast * 2);
  expect(run(4)).toBe(0);
});

it('lets the fans rest when nobody holds it out any more', () => {
  const { run, skimmer } = held();
  expect(run(2, 0, 2.4)).toBeGreaterThan(5);
  for (let t = 0; t < 4; t += 1 / 60) skimmer.update(1 / 60);
  expect(run(1 / 60)).toBe(0);
});

it('shuts its motors down when something else takes their hands at full speed', () => {
  const { kit, run, bus, skimmer } = held();
  const loads: number[] = [];
  bus.on('engine:load', ({ load }) => loads.push(load));
  run(1, 1, 5);
  expect(loads).toEqual([1]);
  // Whoever holds on to an animal, or climbs out, says nothing more to the skimmer.
  for (let t = 0; t < 0.5; t += 1 / 60) skimmer.update(1 / 60);
  expect(loads).toEqual([1, 0]);
  expect(skimmer.view?.load).toBe(0);
  expect(kit.drive).toBeGreaterThan(0);
  run(0.5, 1, 5);
  expect(loads).toEqual([1, 0, 1]);
});

it('charges slowly from their own swimming, and never from its own motors', () => {
  const { kit, run } = held();
  kit.drive = 0.5;
  run(60, 0, 2.4);
  expect(kit.drive).toBeGreaterThan(0.55);
  // Slower than open air, which takes five minutes for all of it.
  expect(kit.drive).toBeLessThan(0.7);
  const before = kit.drive;
  run(10, 0, 5, 0);
  expect(kit.drive).toBe(before);
  kit.drive = 0.9999;
  run(5, 0, 2.4);
  expect(kit.drive).toBe(1);
});

it('is turned by the water when it is empty, and has power again after a while', () => {
  const { kit, heard, told, run, skimmer } = held();
  kit.drive = 0.01;
  run(3, 0.7);
  expect(kit.drive).toBe(0);
  expect(heard).toContain('drive_dies');
  heard.length = told.length = 0;
  expect(run(5, 0, 2.4)).toBeGreaterThan(5);
  // It has a little, and the motors do not stutter on that while sprint is held.
  expect(kit.drive).toBeGreaterThan(0);
  expect(skimmer.hand()?.charge).toBe(0);
  expect([heard, told]).toEqual([[], []]);
  run(60, 0, 2.4);
  expect(skimmer.hand()?.charge).toBeGreaterThan(0.05);
  expect(heard).toEqual(['drive_wakes']);
});

it('is not to be seen, and does not pull, once it has been put away', () => {
  const { kit, skimmer, run } = held();
  run(0.5, 1, 5);
  expect(skimmer.view?.load).toBe(1);
  kit.driveInHand = false;
  run(0.1);
  expect([skimmer.view, skimmer.hand()]).toEqual([null, null]);
});

it('runs at once on a new battery with very little in it', () => {
  const { kit, run, skimmer } = held();
  kit.drive = 0;
  run(0.1);
  kit.drive = 0.03;
  run(0.1);
  expect(skimmer.hand()?.charge).toBe(0.03);
});

it('tells its screen of swimming only while that charges it', () => {
  const { kit, run, skimmer } = held();
  run(1, 0, 2);
  // It started full, so there was nothing to charge.
  expect(skimmer.view?.legwork).toBe(0);
  kit.drive = 0.5;
  run(1, 0, 2);
  expect(skimmer.view?.legwork).toBe(2);
  run(1, 0, 2, 0);
  expect(skimmer.view?.legwork).toBe(0);
  run(0.5, 0.7, 5, 1);
  expect(skimmer.view?.legwork).toBe(0);
});
