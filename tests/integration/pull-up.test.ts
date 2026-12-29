import { PerspectiveCamera } from 'three';
import { afterEach, expect, it } from 'vitest';
import { FIXED_TIMESTEP_SECONDS as dt, type InputAction, type Vec3 } from '../../src/contracts';
import { TypedEventBus } from '../../src/core';
import { createRapierPhysics, type RapierPhysics } from '../../src/physics';
import { FirstPersonController } from '../../src/player';

let physics: RapierPhysics | undefined;
afterEach(() => {
  physics?.dispose();
  physics = undefined;
});

/** Flat ground with one block of rock across the way north. The sea, if there is any, is level. */
async function stand(height: number, { sea, roof }: { sea?: number; roof?: number } = {}) {
  physics = await createRapierPhysics();
  const block = (position: Vec3, halfExtents: Vec3) =>
    physics?.addCollider({
      group: 'terrain',
      position,
      shape: { kind: 'box', halfExtents },
    });
  block([0, -1, 0], [20, 1, 20]);
  block([0, height / 2, -6], [20, height / 2, 4]);
  if (roof) block([0, height + roof + 1, -6], [20, 1, 4]);
  const held = new Set<InputAction>();
  const clock = { frame: 0, paused: false };
  const player = new FirstPersonController();
  player.init({
    clock,
    render: { camera: new PerspectiveCamera() },
    world: {
      spawnPoint: () => [0, sea === undefined ? 0 : sea - 1.4, 0],
      setFocus: () => undefined,
      heightAt: () => 0,
      sampleWater: ([, y]) => {
        const depth = sea === undefined ? 0 : Math.max(0, sea - y);
        return { submerged: depth > 0, depth, surfaceY: sea ?? null, current: null };
      },
    },
    bus: new TypedEventBus(),
    physics,
    input: {
      isDown: (a) => held.has(a),
      amount: (a) => Number(held.has(a)),
      wasPressed: () => false,
      lookDelta: () => [0, 0],
    },
  });
  return {
    held,
    walk: (seconds: number): Vec3 => {
      for (let i = 0; i < seconds / dt; i++) {
        player.fixedUpdate(dt);
        physics?.step(dt);
        player.update(dt, 1);
        clock.frame++;
      }
      return [...(player.feet ?? [0, NaN, 0])];
    },
    player,
  };
}

it('pulls up over rock that is no higher than a raised hand, while jump is held', async () => {
  const { held, walk } = await stand(2.1);
  held.add('move_forward');
  expect(walk(1)[1]).toBeLessThan(0.1);
  held.add('jump');
  const [, y, z] = walk(2.5);
  expect(y).toBeCloseTo(2.1, 1);
  expect(z).toBeLessThan(-2.3);
});

it('leaves higher rock, and rock with no room on top of it, alone', async () => {
  for (const [height, roof] of [
    [2.6, undefined],
    [1.6, 1.2],
  ] as const) {
    const { held, walk } = await stand(height, roof ? { roof } : {});
    held.add('move_forward');
    held.add('jump');
    const [, y, z] = walk(3);
    expect(y).toBeLessThan(0.4);
    expect(z).toBeGreaterThan(-1.8);
    physics?.dispose();
    physics = undefined;
  }
});

it('climbs out of the sea onto a low rock, but not onto a high one', async () => {
  for (const [height, out] of [
    [4, true],
    [5, false],
  ] as const) {
    const { held, walk } = await stand(height, { sea: 3.2 });
    held.add('move_forward');
    held.add('jump');
    // Much longer than that, and they walk off the far side.
    const [, y] = walk(3);
    if (out) expect(y).toBeCloseTo(height, 1);
    else expect(y).toBeLessThan(3.2);
    physics?.dispose();
    physics = undefined;
  }
});

it('climbs a ladder that stands in the sea, all the way up from there', async () => {
  for (const name of ['climb_float', null]) {
    // The rock is one that nobody gets up by themselves, out of water that nobody can stand in.
    const { held, walk } = await stand(12.2, { sea: 10 });
    physics?.addCollider({
      group: 'static',
      position: [0, 10.4, -1.9],
      shape: { kind: 'box', halfExtents: [0.3, 1.9, 0.05] },
      ...(name && { userData: name }),
    });
    held.add('move_forward');
    held.add('jump');
    const [, y, z] = walk(4);
    if (name) {
      expect(y).toBeGreaterThan(12.1);
      expect(z).toBeLessThan(-2);
    } else expect(y).toBeLessThan(10);
    physics?.dispose();
    physics = undefined;
  }
});
