import { Quaternion, Euler, Vector3 } from 'three';
import { beforeAll, beforeEach, expect, it } from 'vitest';
import type { PhysicsService, Stride } from '../../src/contracts';
import { MovingRoom, type Fixture } from '../../src/expedition/moving-room';
import { createRapierPhysics } from '../../src/physics';

const idle: Stride = { forward: 0, right: 0, jump: false, crouch: false };
const DT = 1 / 60;

/** Two metres wide and six long, with a lever on the wall to the right. */
const walls: readonly Fixture[] = [
  { at: [0, -0.1, 0], half: [1.2, 0.1, 3.2] },
  { at: [0, 2.4, 0], half: [1.2, 0.1, 3.2] },
  { at: [-1.1, 1.1, 0], half: [0.1, 1.3, 3.2] },
  { at: [1.1, 1.1, 0], half: [0.1, 1.3, 3.2] },
  { at: [0, 1.1, -3.1], half: [1.2, 1.3, 0.1] },
  { at: [0, 1.1, 3.1], half: [1.2, 1.3, 0.1] },
  { at: [0.97, 1.2, 0], half: [0.03, 0.3, 0.3], name: 'lever' },
];

let physics: PhysicsService;
let room: MovingRoom;
let view: { yaw: number; pitch: number };
beforeAll(async () => {
  physics = await createRapierPhysics();
});
beforeEach(() => {
  room = new MovingRoom(physics, walls);
  room.stand([0, 0, 0], 0);
  view = { yaw: 0, pitch: 0 };
  return () => {
    room.dispose();
  };
});

/** A hull that rushes, turns and leans, as a rover does over rocks. */
const lurch = (t: number) => ({
  position: new Vector3(Math.sin(t) * 40, Math.sin(3 * t), -9 * t),
  turn: new Quaternion().setFromEuler(
    new Euler(0.3 * Math.sin(5 * t), 1.3 * t, 0.35 * Math.cos(4 * t), 'YXZ'),
  ),
});
const still = { position: new Vector3(), turn: new Quaternion() };

function live(seconds: number, stride: Partial<Stride>, hull = lurch, from = 0) {
  let seat = room.step(0, view.yaw, view.pitch, idle, hull(from), false);
  for (let t = from; t < from + seconds; t += DT) {
    seat = room.step(DT, view.yaw, view.pitch, { ...idle, ...stride }, hull(t), false);
    view = { yaw: seat.yaw, pitch: seat.pitch };
  }
  return seat;
}

it('walks the length of the room and stops at its walls, however the hull lurches', () => {
  live(3, { forward: 1 });
  expect(room.feet[2]).toBeCloseTo(-2.74, 1);
  expect(room.feet[0]).toBeCloseTo(0, 1);
  expect(room.facing).toBeCloseTo(0, 5);
  live(3, { right: 1 }, lurch, 3);
  expect(room.feet[0]).toBeCloseTo(0.74, 1);
  expect(room.feet[1]).toBeCloseTo(0, 1);
});

it('carries whoever stands still along with it, and turns them with it', () => {
  const seat = live(2, {});
  expect(room.feet.map((v) => Math.abs(Math.round(v * 100)))).toEqual([0, 0, 0]);
  const hull = lurch(2);
  const eye = new Vector3(0, 1.62, 0).applyQuaternion(hull.turn).add(hull.position);
  expect(new Vector3(...seat.eye).distanceTo(eye)).toBeLessThan(0.4);
  expect(Math.cos(seat.yaw - 2 * 1.3)).toBeGreaterThan(0.95);
});

it('jumps, lands on the same floor and stoops', () => {
  live(0.1, { jump: true });
  expect(room.feet[1]).toBeGreaterThan(0.2);
  live(1, {}, lurch, 0.1);
  expect(room.feet[1]).toBeCloseTo(0, 1);
  const seat = live(0.6, { crouch: true }, () => still);
  expect(seat.eye[1]).toBeCloseTo(1.05, 1);
  expect(seat.mode).toBe('crouching');
});

it('turns only as far as the mouse does, against the room', () => {
  live(0.5, {});
  view.yaw += 0.8;
  live(0.5, {}, lurch, 0.5);
  expect(room.facing).toBeCloseTo(0.8, 1);
});

it('finds what somebody looks at, though the room is somewhere else by then', () => {
  const hull = lurch(4);
  live(4, {});
  const way = new Vector3(1, -0.4, 0).normalize().applyQuaternion(hull.turn);
  const origin: [number, number, number] = [0, 0, 0];
  const direction = way.toArray();
  room.aim(hull, origin, direction);
  expect(physics.raycast(origin, direction, 3, ['static'])?.userData).toBe('lever');
});

it('sits down facing forward and gets up again', () => {
  view.yaw = 0;
  room.sit([0, 1.2, -2]);
  expect(room.seated).toBe(true);
  const seat = live(1.5, { forward: 1 }, () => still);
  expect(seat.eye).toEqual([0, 1.2, -2]);
  expect(seat.mode).toBeUndefined();
  room.rise([0, 0, -1]);
  const up = live(1, {}, () => still);
  expect(up.eye[2]).toBeCloseTo(-1, 1);
  expect(up.eye[1]).toBeCloseTo(1.62, 1);
});

it('goes right over with a hull that does', () => {
  const over = { position: new Vector3(), turn: new Quaternion().setFromEuler(new Euler(0, 0, 3)) };
  const seat = live(3, {}, () => over);
  expect(Math.abs(seat.roll)).toBeCloseTo(3, 1);
});
