import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FIXED_TIMESTEP_SECONDS, SYSTEM_ORDER, type Vec3 } from '../contracts';
import { createPhysicsSystem, createRapierPhysics, type RapierPhysics } from './rapier-physics';

let physics: RapierPhysics;
const desc = {
  position: [0, 0, 0] as const,
  height: 1.8,
  radius: 0.35,
  stepHeight: 0.32,
  maxSlope: Math.PI / 4,
};
const down: Vec3 = [0, -1, 0];
function box(position: Vec3, halfExtents: Vec3) {
  return physics.addCollider({ shape: { kind: 'box', halfExtents }, position, group: 'static' });
}
beforeEach(async () => {
  physics = await createRapierPhysics();
});
afterEach(() => {
  physics.dispose();
});

describe('Rapier fixed world', () => {
  it('steps, teleports and releases a capsule positioned by its feet', () => {
    const system = createPhysicsSystem(physics);
    expect(system.order).toBe(SYSTEM_ORDER.physics);
    box([0, -1, 0], [5, 1, 5]);
    const body = physics.createCharacter({ ...desc, position: [0, 2, 0] });
    const hit = body.move([0, -4, 0]);
    expect(hit.position[1]).toBeCloseTo(0.01, 2);
    expect(hit.applied[1]).toBeCloseTo(-1.99, 2);
    expect(body.grounded).toBe(true);
    system.fixedUpdate?.(FIXED_TIMESTEP_SECONDS);
    body.teleport([2, 3, 0]);
    expect(body.grounded).toBe(false);
    expect(physics.raycast([2, 6, 0], down, 3, ['player'])?.distance).toBeCloseTo(1.2);
    body.dispose();
    body.dispose();
    expect(physics.raycast([2, 6, 0], down, 3)).toBeNull();
    system.dispose?.();
    expect(() => {
      physics.step(1 / 60);
    }).toThrow(/disposed/);
  });
  it('turns a box about its own middle', () => {
    physics.addCollider({
      group: 'static',
      shape: { kind: 'box', halfExtents: [2, 1, 0.1] },
      position: [4, 1, 0],
      turn: Math.PI / 2,
    });
    physics.step(FIXED_TIMESTEP_SECONDS);
    const along: Vec3 = [1, 0, 0];
    // Its long side now runs down Z, so a ray along X meets its thin edge late and near the end.
    expect(physics.raycast([0, 1, 1.8], along, 9)?.distance).toBeCloseTo(3.9);
    expect(physics.raycast([0, 1, 2.2], along, 9)).toBeNull();
  });
  it('leans a turned box up towards its own far end', () => {
    // It points along -Z and rises one in one.
    physics.addCollider({
      group: 'static',
      shape: { kind: 'box', halfExtents: [4, 0.1, 1] },
      position: [0, 0, 0],
      turn: Math.PI / 2,
      lean: Math.PI / 4,
    });
    const face = 0.1 * Math.SQRT2;
    for (const z of [-2, 0, 2]) {
      const hit = physics.raycast([0, 6, z], down, 12);
      expect(hit?.point[1]).toBeCloseTo(-z + face, 3);
      expect(hit?.normal[1]).toBeCloseTo(Math.SQRT1_2, 3);
    }
    expect(physics.raycast([1.1, 6, 0], down, 12)).toBeNull();
  });
  it('filters sensors, normalizes rays and removes stale handles', () => {
    const handle = physics.addCollider({
      group: 'trigger',
      sensor: true,
      userData: 'test',
      shape: { kind: 'sphere', radius: 1 },
      position: [0, 3, 0],
    });
    box([0, -1, 0], [4, 1, 4]);
    const from: Vec3 = [0, 6, 0];
    expect(physics.raycast(from, [0, -2, 0], 3)).toMatchObject({
      point: [0, 4, 0],
      normal: [0, 1, 0],
      distance: 2,
      group: 'trigger',
      userData: 'test',
    });
    expect(physics.raycast(from, down, 5, ['static'])).toBeNull();
    expect(physics.raycast(from, down, 7, ['terrain', 'static'])?.distance).toBeCloseTo(6);
    expect(physics.raycast(from, down, 7, [])).toBeNull();
    expect(physics.raycast(from, [0, 0, 0], 7)).toBeNull();
    const body = physics.createCharacter({ ...desc, position: [0, 5, 0] });
    expect(body.move([0, -7, 0]).position[1]).toBeCloseTo(0.01, 2);
    physics.removeCollider(handle);
    physics.addCollider({
      group: 'creature',
      shape: { kind: 'capsule', radius: 0.5, halfHeight: 1 },
      position: [0, 3, 0],
    });
    physics.removeCollider(handle);
    expect(physics.raycast(from, down, 7)?.group).toBe('creature');
  });
  it('finds a character where it is now, whether or not a step has passed', () => {
    const body = physics.createCharacter({ ...desc, position: [0, 5, 0] });
    const across = (y: number) => physics.raycast([-6, y, 0], [1, 0, 0], 12)?.distance;
    const start = across(6);
    expect(start).toBeDefined();
    body.teleport([3, 5, 0]);
    expect(across(6)).toBeCloseTo((start ?? 0) + 3, 3);
    body.teleport([3, 20, 0]);
    physics.step(1 / 60);
    expect(across(6)).toBeUndefined();
    // Whoever only asks for the ground is told the same as ever.
    box([0, -1, 0], [4, 1, 4]);
    body.teleport([0, 5, 0]);
    expect(physics.raycast([0, 9, 0], down, 20, ['static'])?.point[1]).toBeCloseTo(0);
    expect(physics.raycast([0, 9, 0], down, 20)?.group).not.toBe('static');
  });
  it('uses column-major terrain cells and rejects malformed samples before WASM', () => {
    const shape = {
      kind: 'heightfield' as const,
      rows: 1,
      cols: 2,
      heights: new Float32Array([0, 0, 1, 1, 2, 2]),
      scale: [4, 2, 2] as const,
    };
    physics.addCollider({ shape, position: [5, 1, 0], group: 'terrain' });
    expect(physics.raycast([6, 10, 0], down, 10)?.point[1]).toBeCloseTo(4);
    expect(() =>
      physics.addCollider({ shape: { ...shape, rows: 2 }, position: [0, 0, 0], group: 'terrain' }),
    ).toThrow(RangeError);
  });
  it('places upward-facing terrain triangles relative to the northwest corner', () => {
    physics.addCollider({
      group: 'terrain',
      position: [-64, 3, 128],
      shape: {
        kind: 'trimesh',
        vertices: new Float32Array([0, 0, 0, 0, 0, 32, 32, 0, 0, 32, 0, 32]),
        indices: new Uint32Array([0, 1, 2, 2, 1, 3]),
      },
    });
    const hit = physics.raycast([-60, 8, 140], down, 10, ['terrain']);
    expect(hit?.point).toEqual([-60, 3, 140]);
    expect(hit?.normal[1]).toBeCloseTo(1);
    expect(physics.raycast([-65, 8, 140], down, 10)).toBeNull();
  });
  it.each([0.2, 0.65])('respects step height on a %sm block', (height) => {
    box([0, -1, 0], [6, 1, 3]);
    box([3, height / 2, 0], [2, height / 2, 2]);
    const body = physics.createCharacter(desc);
    for (let i = 0; i < 50; i++) {
      body.move([0.05, -0.03, 0]);
      physics.step(1 / 60);
    }
    if (height < desc.stepHeight) {
      expect(body.position[0]).toBeGreaterThan(2);
      expect(body.position[1]).toBeCloseTo(height + 0.01, 1);
    } else expect(body.position[0]).toBeLessThan(1);
  });
  it.each([0.4, 1.6])('respects the climb angle on a ramp with rise/run %s', (rise) => {
    box([-2, -1, 0], [3, 1, 3]);
    const top = 4 * rise;
    physics.addCollider({
      group: 'static',
      position: [1, 0, 0],
      shape: {
        kind: 'trimesh',
        vertices: new Float32Array([0, 0, -2, 0, 0, 2, 4, top, -2, 4, top, 2]),
        indices: new Uint32Array([0, 1, 2, 2, 1, 3]),
      },
    });
    const body = physics.createCharacter(desc);
    for (let i = 0; i < 60; i++) {
      body.move([0.06, -0.025, 0]);
      physics.step(1 / 60);
    }
    if (Math.atan(rise) < desc.maxSlope) expect(body.position[1]).toBeGreaterThan(0.5);
    else expect(body.position[0]).toBeLessThan(1.2);
  });
  it('never stops a runner on the seams of flat land, and still stops them at a bank', () => {
    let seed = 7;
    const off = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 2.4;
    const [vertices, indices]: [number[], number[]] = [[], []];
    const row = 25;
    for (let i = 0; i < row * row; i++) {
      const [x, z] = [((i % row) - 12) * 4, (Math.floor(i / row) - 12) * 4];
      vertices.push(x + off(), 24, z + off());
      if (i % row === row - 1 || i >= row * (row - 1)) continue;
      indices.push(i, i + row, i + 1, i + 1, i + row, i + row + 1);
    }
    physics.addCollider({
      group: 'terrain',
      position: [0, 0, 0],
      shape: {
        kind: 'trimesh',
        vertices: new Float32Array(vertices),
        indices: new Uint32Array(indices),
      },
    });
    let stops = 0;
    for (let way = 0; way < 30; way++) {
      const body = physics.createCharacter({ ...desc, position: [0, 24.05, 0] });
      const step: Vec3 = [Math.sin(way) * 0.1, -0.005, Math.cos(way) * 0.1];
      for (let i = 0; i < 300; i++) {
        const { applied } = body.move(step);
        if (Math.hypot(applied[0], applied[2]) < 0.05) stops++;
      }
      body.dispose();
    }
    expect(stops).toBe(0);

    // One in one is the steepest that they walk up, and this is a little more.
    const lean = (50 * Math.PI) / 180;
    physics.addCollider({
      group: 'static',
      position: [0, 24, 5],
      shape: { kind: 'box', halfExtents: [3, 0.1, 5] },
      rotation: [-Math.sin(lean / 2), 0, 0, Math.cos(lean / 2)],
    });
    for (const pace of [0.02, 0.056, 0.1]) {
      const body = physics.createCharacter({ ...desc, position: [0, 24.05, 0] });
      for (let i = 0; i < 600; i++) body.move([0, -0.005, pace]);
      expect(body.position[1]).toBeLessThan(24.4);
      body.dispose();
    }
  });
  it('snaps down a short drop but goes airborne over a ledge', () => {
    box([0, -1, 0], [1, 1, 3]);
    box([2, -1.16, 0], [1, 1, 3]);
    const body = physics.createCharacter(desc);
    for (let i = 0; i < 42; i++) body.move([0.05, -0.01, 0]);
    expect(body.grounded).toBe(true);
    expect(body.position[1]).toBeCloseTo(-0.15, 1);
    for (let i = 0; i < 40; i++) body.move([0.05, -0.04, 0]);
    expect(body.grounded).toBe(false);
    expect(body.position[1]).toBeLessThan(-0.5);
  });
});
