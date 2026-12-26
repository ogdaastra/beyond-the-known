import RAPIER from '@dimforge/rapier3d-compat';
import { Matrix4, PerspectiveCamera, type BufferGeometry } from 'three';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { FIXED_TIMESTEP_SECONDS as dt, type InputAction, type Vec3 } from '../../src/contracts';
import { TypedEventBus } from '../../src/core';
import { shellOf, stood, type Shell } from '../../src/core/shell';
import { createRapierPhysics, type RapierPhysics } from '../../src/physics';
import { FirstPersonController } from '../../src/player';
import { kinds } from '../../src/scenery/kinds';

const hard = kinds.flatMap((kind) => (kind.shell ? [{ ...kind, shell: kind.shell }] : []));
beforeAll(() => RAPIER.init());

/** How far the drawn corners of a form are from what is solid of it, sorted. Inside it is 0. */
function gaps(form: BufferGeometry, shell: Shell): number[] {
  const world = new RAPIER.World({ x: 0, y: 0, z: 0 });
  for (const part of shellOf(form, shell)) {
    const hull = RAPIER.ColliderDesc.convexHull(part);
    if (hull) world.createCollider(hull);
  }
  world.step();
  const at = form.getAttribute('position');
  const found: number[] = [];
  for (let i = 0; i < at.count; i++) {
    const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
    if (y < 0) continue;
    const near = world.projectPoint({ x, y, z }, true);
    if (near) found.push(Math.hypot(near.point.x - x, near.point.y - y, near.point.z - z));
  }
  world.free();
  return found.sort((a, b) => a - b);
}

describe('what is hard of a plant or a stone', () => {
  it('is made of parts that physics takes, for every kind that has any', () => {
    expect(hard.length).toBeGreaterThan(20);
    for (const { name, form, shell } of hard) {
      const parts = shellOf(form(false), shell);
      expect(parts.length, name).toBeGreaterThan(0);
      for (const part of parts) expect(RAPIER.ColliderDesc.convexHull(part), name).not.toBeNull();
    }
  });

  it('has the shape of the drawn stone', () => {
    const stones = hard.filter(({ name }) => /boulder/.test(name));
    expect(stones.length).toBeGreaterThan(2);
    for (const { name, form, shell } of stones) {
      const off = gaps(form(false), shell);
      expect(off.at(-1), name).toBeLessThan(0.08);
    }
  });
});

const open: RapierPhysics[] = [];
afterEach(() => {
  for (const physics of open.splice(0)) physics.dispose();
});

/** Somebody on flat ground, looking and walking towards +X, with a boulder two metres tall at 0. */
async function beside(start: Vec3) {
  const physics = await createRapierPhysics();
  open.push(physics);
  physics.addCollider({
    group: 'terrain',
    position: [0, -1, 0],
    shape: { kind: 'box', halfExtents: [30, 1, 30] },
  });
  const boulder = hard.find(({ name }) => /^boulder/.test(name));
  if (!boulder) throw new Error('no boulder');
  const pose = new Matrix4().makeScale(2, 2, 2);
  for (const part of shellOf(boulder.form(false), boulder.shell))
    physics.addCollider({
      group: 'growth',
      position: [0, 0, 0],
      shape: { kind: 'hull', points: stood(part, pose) },
    });
  physics.step(dt);
  const held = new Set<InputAction>();
  const player = new FirstPersonController();
  const clock = { frame: 0, paused: false };
  player.init({
    clock,
    bus: new TypedEventBus(),
    physics,
    render: { camera: new PerspectiveCamera() },
    world: {
      heightAt: () => 0,
      spawnPoint: () => start,
      setFocus: () => undefined,
      sampleWater: () => ({ submerged: false, depth: 0, surfaceY: null, current: null }),
    },
    input: {
      isDown: (action) => held.has(action),
      amount: (action) => Number(held.has(action)),
      wasPressed: () => false,
      lookDelta: () => [0, 0],
    },
  });
  const provider = player.saveProvider();
  const { pitch, land } = provider.capture();
  const yaw = -Math.PI / 2;
  provider.restore({ position: [...start], mode: 'walking', yaw, pitch, land, crouched: false });
  return (seconds: number, ...keys: InputAction[]): Vec3 => {
    held.clear();
    for (const key of keys) held.add(key);
    for (let i = 0; i < seconds / dt; i++) {
      player.fixedUpdate(dt);
      player.update(dt, 1);
      physics.step(dt);
      clock.frame++;
    }
    return player.feet ?? [NaN, NaN, NaN];
  };
}

describe('a boulder', () => {
  it('sends somebody who walks into it round it', async () => {
    const go = await beside([-5, 0, 0]);
    const before = go(1, 'move_forward');
    expect(Math.abs(before[2])).toBeLessThan(0.01);
    const [x, y, z] = go(2, 'move_forward');
    expect(x).toBeGreaterThan(0);
    expect(y).toBeLessThan(0.1);
    expect(Math.abs(z)).toBeGreaterThan(0.8);
  });

  it('lets go of somebody whom an old save left inside it', async () => {
    const go = await beside([0.2, 0, 0]);
    const [x] = go(4, 'move_forward');
    expect(x).toBeGreaterThan(2);
  });
});
