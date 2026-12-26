import { PerspectiveCamera, type Object3D } from 'three';
import { expect, it } from 'vitest';
import type { GameServices, Vec3 } from '../contracts';
import { BEAT, Bellows, breathAt, fill, MOST, SHUT } from './bellows';
import type { Expedition } from './expedition';

/** Flat sand this many metres down, and somebody who floats two metres over it, looking ahead. */
function sea(depth: number) {
  const camera = new PerspectiveCamera();
  camera.position.set(0, 2 - depth, 0);
  camera.updateMatrixWorld();
  const clock = { elapsed: 1, paused: false };
  const heard: string[] = [];
  const shown = new Set<Object3D>();
  const services = {
    clock,
    bus: {
      on: () => () => undefined,
      emit: (name: string, { cue }: { cue?: string }) => {
        if (name === 'audio:cue' && cue) heard.push(cue);
      },
    },
    render: {
      camera,
      add: (one: Object3D) => shown.add(one),
      remove: (one: Object3D) => shown.delete(one),
    },
    physics: {
      raycast: ([, y]: Vec3, [, down]: Vec3) => (down ? { distance: y + depth } : null),
    },
    world: {
      heightAt: () => -depth,
      sampleWater: ([, y]: Vec3) => ({ submerged: y < 0, depth: Math.max(0, -y), surfaceY: 0 }),
    },
  } as unknown as GameServices;
  const breaths: number[] = [];
  const bellows = new Bellows(
    { reclaim: () => true } as unknown as Expedition,
    { register: () => () => undefined },
    () => null,
    (share) => breaths.push(share) > 0,
    () => false,
    () => undefined,
  );
  bellows.init(services);
  const pass = (seconds: number) => {
    for (let i = 0; i < Math.round(seconds * 10); i++) {
      clock.elapsed += 0.1;
      bellows.update(0.1);
    }
  };
  return { bellows, breaths, camera, clock, heard, pass, shown };
}

it('gives one breath on every beat to whoever is over it, and none to anybody else', () => {
  const { bellows, breaths, camera, heard, pass } = sea(6);
  expect(bellows.stand()).toBeNull();
  const [one] = bellows.out;
  pass(5);
  expect(one?.position[1]).toBeCloseTo(-6);
  expect(breaths).toEqual([]);
  camera.position.set(one?.position[0] ?? 0, -4.4, one?.position[2] ?? 0);
  pass(BEAT * 2);
  expect(breaths).toEqual([breathAt(6), breathAt(6)]);
  camera.position.x += 5;
  pass(BEAT);
  expect(breaths).toHaveLength(2);
  expect(heard.filter((cue) => cue.startsWith('squeezebox_blows'))).toHaveLength(3);
});

it('gives nothing for beats that went by while nobody played', () => {
  const { bellows, breaths, camera, clock, pass } = sea(6);
  bellows.stand();
  const [one] = bellows.out;
  pass(5);
  camera.position.set(one?.position[0] ?? 0, -4.4, one?.position[2] ?? 0);
  clock.elapsed += BEAT * 40;
  pass(0.2);
  expect(breaths).toEqual([]);
});

it('has to stand under water, and not too deep', () => {
  expect(sea(0.5).bellows.stand()).toContain('under water');
  expect(sea(SHUT + 2).bellows.stand()).toContain('Too deep');
  expect(breathAt(SHUT + 1)).toBe(0);
  expect(breathAt(SHUT)).toBeLessThan(breathAt(8) / 2);
  const { bellows } = sea(6);
  for (let i = 0; i < MOST; i++) expect(bellows.stand()).toBeNull();
  expect(bellows.stand()).toContain('Pick one up');
});

it('is saved where it will stand, and is not there in a game without it', () => {
  const { bellows, shown } = sea(6);
  const empty = shown.size;
  bellows.stand();
  const provider = bellows.saveProvider();
  const kept = provider.parse(JSON.parse(JSON.stringify(provider.capture())));
  expect(kept.at[0]?.[1]).toBeCloseTo(-6);
  provider.reset?.();
  expect(shown.size).toBe(empty);
  provider.restore(kept);
  expect(bellows.out).toHaveLength(1);
  expect(shown.size).toBe(empty + 1);
});

it('comes down at once and fills well before the next beat', () => {
  expect(fill(0)).toBe(1);
  expect(fill(0.32)).toBeCloseTo(0.3);
  expect(fill(BEAT - 2)).toBe(1);
});
