import { Matrix4, PerspectiveCamera, Vector3 } from 'three';
import { expect, it } from 'vitest';
import {
  FIXED_TIMESTEP_SECONDS as STEP,
  GROUNDWORK,
  type BodyWork,
  type Groundwork,
  type InputAction,
} from '../contracts';
import { TypedEventBus } from '../core';
import type { Held } from './first-person-controller';
import { atEase, blank } from './pose';
import { Stoop } from './stoop';
import { bentOver, Toil } from './toil';

const jobs = Object.keys(GROUNDWORK) as BodyWork[];
const MIDDLE = new Vector3(3, 0.12, -4);

function job(by: BodyWork): Groundwork & { share: number } {
  return {
    ...{ by, site: new Matrix4().setPosition(MIDDLE), levels: [0, 0, 0], level: () => 0 },
    ...{ deep: 0.12, share: 0, wet: false, waits: false },
  };
}
/** Somebody who is where the job wants them. */
function eyes(by: BodyWork): PerspectiveCamera {
  const { eye, at } = bentOver(by, new Matrix4().setPosition(MIDDLE));
  const camera = new PerspectiveCamera(75, 1.6);
  camera.position.fromArray(eye);
  camera.lookAt(...at);
  camera.updateMatrixWorld();
  return camera;
}

it.each(jobs)('does a %s from beginning to end, with a blow on every beat', (by) => {
  const work = job(by);
  const toil = new Toil(work);
  const camera = eyes(by);
  const sides: number[] = [];
  let [tipped, longest] = [0, 0];
  const out = blank();
  const boot = new Vector3();
  for (let t = 0; t < 4 && !toil.over; t += 1 / 60) {
    work.share = Math.min(1, t / 1.6);
    toil.update(1 / 60, work.share < 1, camera);
    if (toil.blow) sides.push(toil.with);
    if (toil.tips) tipped++;
    for (const i of [0, 1] as const) {
      toil.read(i, atEase, out);
      expect(out.every(Number.isFinite)).toBe(true);
      longest = Math.max(longest, Math.hypot(out[0] ?? 0, out[1] ?? 0, out[2] ?? 0));
      toil.boot(i, new Vector3(3, 0.1, -3.8), boot);
      expect(boot.toArray().every(Number.isFinite)).toBe(true);
    }
  }
  expect(toil.over).toBe(true);
  expect(sides).toEqual(GROUNDWORK[by].beats.map(({ side }) => side));
  expect(tipped).toBe(by === 'scoop' ? 1 : 0);
  // No arm gets any longer for it.
  expect(longest).toBeLessThan(0.9);
});

it('lets go at once when they stop before the end', () => {
  const work = job('scoop');
  const toil = new Toil(work);
  const camera = eyes('scoop');
  for (work.share = 0; work.share < 0.5; work.share += 0.01) toil.update(1 / 60, true, camera);
  expect(toil.busy).toBe(true);
  toil.update(1 / 60, false, camera);
  expect(toil.busy).toBe(false);
  for (let i = 0; i < 16; i++) toil.update(1 / 60, false, camera);
  expect(toil.over).toBe(true);
  expect(toil.heap).toBe(0);
});

function stoop(by: BodyWork, still = false) {
  const work: Groundwork = job(by);
  const pushed = new Map<InputAction, number>();
  const now: { work: Groundwork | null } = { work };
  const system = new Stoop({ work: () => now.work, still: () => still, share: () => 1 });
  const bus = new TypedEventBus();
  system.init({
    bus,
    input: { amount: (way: InputAction) => pushed.get(way) ?? 0 },
  } as unknown as Parameters<Stoop['init']>[0]);
  return { system, work, now, pushed };
}

it.each(jobs)('walks up to a %s, and looks back up when it is done', (by) => {
  const { system, work, now } = stoop(by);
  const feet: [number, number, number] = [3, 0, -2.4];
  let held: Held = { eye: [3, 1.62, -2.4], yaw: 0.4, pitch: -0.7, roll: 0 };
  let seconds = 0;
  for (; seconds < 2; seconds += STEP) {
    system.fixedUpdate(STEP);
    const lean = system.leans(held, feet);
    if (!lean?.way) throw new Error('They stay where they are');
    feet[0] += lean.way[0] * STEP;
    feet[2] += lean.way[1] * STEP;
    held = {
      eye: [feet[0], feet[1] + (lean.eye ?? 1.62), feet[2]],
      ...{ yaw: lean.yaw, pitch: lean.pitch, roll: 0 },
    };
    if (seconds > STEP && !work.waits) break;
  }
  expect(seconds).toBeLessThan(1);
  const { eye } = bentOver(by, work.site);
  expect(Math.hypot(feet[0] - eye[0], feet[2] - eye[2])).toBeLessThan(0.1);
  // Down on a knee for what hands do, and on their feet for what boots do.
  expect(held.eye[1] < 1).toBe(by !== 'stomp');
  now.work = null;
  for (let t = 0; t < 0.7; t += STEP) {
    system.fixedUpdate(STEP);
    const lean = system.leans(held, feet);
    expect(lean?.way ?? null).toBeNull();
    held = { ...held, pitch: lean?.pitch ?? held.pitch };
  }
  expect(held.pitch).toBeCloseTo(-0.7, 1);
});

it.each(jobs)('swims up to a %s', (by) => {
  const { system, work } = stoop(by);
  let held: Held = { eye: [2, 1.4, -2.6], yaw: 0, pitch: -0.4, roll: 0.2 };
  let seconds = 0;
  for (; seconds < 2; seconds += STEP) {
    system.fixedUpdate(STEP);
    held = system.drawn(held) ?? held;
    if (seconds > STEP && !work.waits) break;
  }
  expect(seconds).toBeLessThan(1.2);
  const { eye } = bentOver(by, work.site);
  expect(new Vector3(...held.eye).distanceTo(new Vector3(...eye))).toBeLessThan(0.1);
});

it('makes do with where they are when something is in the way', () => {
  const { system, work } = stoop('smash');
  const held: Held = { eye: [3, 1.62, -2.2], yaw: 0, pitch: -0.5, roll: 0 };
  let seconds = 0;
  for (; seconds < 2; seconds += STEP) {
    system.fixedUpdate(STEP);
    system.leans(held, [3, 0, -2.2]);
    if (seconds > STEP && !work.waits) break;
  }
  expect(seconds).toBeLessThan(0.5);
});

it('moves nobody who wants no movement', () => {
  const { system, work } = stoop('scoop', true);
  const held: Held = { eye: [3, 1.62, -2.2], yaw: 0, pitch: -0.5, roll: 0 };
  system.fixedUpdate(STEP);
  expect(system.leans(held, [3, 0, -2.2])).toBeNull();
  expect(system.drawn(held)).toBeNull();
  expect(work.waits).toBe(false);
});
