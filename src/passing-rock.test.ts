import { Quaternion, Vector3 } from 'three';
import { expect, it, vi } from 'vitest';
import { back, rush } from './audio/rock-voice';
import type { GameServices, Vec3 } from './contracts';
import { WebAudio } from './audio';
import { PassingRock, passingRock, REACH } from './passing-rock';

/** Upright pillars: where each stands, and how thick it is. */
const among =
  (pillars: readonly (readonly [x: number, z: number, radius: number])[]) =>
  (from: Vec3, [x, y, z]: Vec3, most: number) => {
    let near = most;
    for (const [px, pz, radius] of pillars) {
      const flat = x * x + z * z;
      const [dx, dz] = [px - from[0], pz - from[2]];
      const along = (dx * x + dz * z) / flat;
      const off = radius ** 2 - (dx * dx + dz * dz - along ** 2 * flat);
      const at = along - Math.sqrt(Math.max(0, off) / flat);
      if (off > 0 && at > 0 && at < near) near = at;
    }
    if (near >= most) return null;
    return { point: [from[0] + x * near, from[1] + y * near, from[2] + z * near] as const };
  };

const fly = (ray: ConstructorParameters<typeof PassingRock>[0], speed: number, roll = 0) => {
  const passing = new PassingRock(ray);
  const position = new Vector3(0, 0, 40);
  const turn = new Quaternion().setFromAxisAngle(new Vector3(0, 0, -1), roll);
  const dt = 1 / 60;
  return Array.from({ length: Math.round(80 / speed / dt) }, () => {
    position.z -= speed * dt;
    passing.look(dt, { position, turn });
    const near = passing.update(dt, { position, turn });
    return { z: position.z, near, speed: passing.speed };
  });
};

it('meets every pillar on its own side, ahead first and then behind', () => {
  const pillars = [
    [5, 20, 0.6],
    [-6, 8, 0.6],
    [5, -4, 0.6],
    [6, -18, 0.6],
  ] as const;
  for (const speed of [4, 9, 16]) {
    const flight = fly(among(pillars), speed);
    for (const [x, z] of pillars) {
      const beside = flight.filter((at) => Math.abs(at.z - z) < 1);
      const side = x > 0 ? 0 : 1;
      expect(beside.some(({ near }) => near[side] && near[side].clear < 3.8)).toBe(true);
      const first = flight.find(({ near }) => near[side] && Math.abs(near[side].at.z - z) < 1);
      expect((first?.z ?? 0) - z).toBeGreaterThan(3);
    }
    // It comes nearer, and then it goes.
    const [before, after] = [22, 17].map(
      (z) => flight.find((at) => at.z < z)?.near[0]?.closing ?? 0,
    );
    expect(before).toBeGreaterThan(0);
    expect(after).toBeLessThan(0);
  }
});

it('goes by which way the hull lies', () => {
  const flight = fly(among([[5, 10, 0.6]]), 9, Math.PI / 2);
  // The right wing is down, so what was on the right is over the canopy.
  const beside = flight.find(({ z }) => z < 10)?.near;
  expect(beside?.[2]?.clear).toBeLessThan(5);
  // Only far below them does it reach that side.
  expect(beside?.[0]?.clear ?? Infinity).toBeGreaterThan(8);
});

it('hears nothing in open water, and looks no more often than it has to', () => {
  let rays = 0;
  const flight = fly((_from, _way, most) => {
    expect(most).toBeLessThanOrEqual(REACH);
    rays++;
    return null;
  }, 12);
  expect(flight.every(({ near }) => near.every((rock) => !rock))).toBe(true);
  expect(rays).toBeLessThanOrEqual(6 * flight.length);
});

it('takes being put somewhere else for no speed at all', () => {
  const passing = new PassingRock(() => null);
  const turn = new Quaternion();
  passing.update(1 / 60, { position: new Vector3(), turn });
  passing.update(1 / 60, { position: new Vector3(300, 0, 0), turn });
  expect(passing.speed).toBe(0);
});

it('is loud close by and at speed, and still at rest', () => {
  expect(rush(1, 0)).toBe(0);
  expect(rush(1, 12)).toBeGreaterThan(4 * rush(8, 12));
  expect(rush(1, 12)).toBeGreaterThan(3 * rush(1, 4));
  expect(back(0)).toBe(1);
  expect(back(REACH)).toBeLessThan(0.05);
});

it('listens from a dry cabin in the sea, and not while the hull is in the air', () => {
  const raycast = vi.fn(() => null);
  let around: number | undefined = 12;
  const services = {
    render: { camera: { position: new Vector3() } },
    clock: { paused: false },
    physics: { raycast },
    world: { sampleWater: () => ({ submerged: false, ...(around && { around }) }) },
  } as unknown as GameServices;
  const hull = { position: new Vector3(), turn: new Quaternion() };
  const system = passingRock(new WebAudio(), services, { hull: () => hull, gentle: () => false });
  system.fixedUpdate?.(1 / 60);
  expect(raycast).toHaveBeenCalled();
  raycast.mockClear();
  around = undefined;
  for (let i = 0; i < 20; i++) system.fixedUpdate?.(1 / 60);
  expect(raycast).not.toHaveBeenCalled();
});
