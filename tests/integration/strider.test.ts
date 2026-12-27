import { beforeAll, describe, expect, it } from 'vitest';
import type { PhysicsService, Vec3 } from '../../src/contracts';
import { createRapierPhysics } from '../../src/physics';
import {
  RADIUS,
  BUMPER,
  Strider,
  type RoverTraits,
  type Terrain,
  type Wheel,
} from '../../src/expedition/strider';
import { Course } from '../../src/expedition/strider-course';

const traits: RoverTraits = { depth: 1.3, speed: 9, drain: 0.32, noise: 1, grip: 1 };
const on = { powered: true, sound: true };
const wheel = (forward: number, right = 0, rest: Partial<Wheel> = {}): Wheel => ({
  ...{ forward, right, brake: false, fast: false, quiet: false },
  ...rest,
});

/**
 * A long level field at 0. A wall stands across the way at z = -60 with a gap at its east end, a
 * ramp goes up to the south, a cliff edge lies at x = 60 and the sea shelves away west of x = -30.
 */
let physics: PhysicsService;
const shelf = (x: number) => (x > -30 ? 0 : (x + 30) / 8);
let land: Terrain;
beforeAll(async () => {
  physics = await createRapierPhysics();
  const box = (at: Vec3, half: Vec3, rotation?: readonly [number, number, number, number]) =>
    physics.addCollider({
      group: 'terrain',
      position: at,
      shape: { kind: 'box', halfExtents: half },
      ...(rotation && { rotation }),
    });
  box([15, -2, 0], [45, 2, 100]);
  box([-8, 3, -60], [22, 3, 1]);
  // Down into the sea, one metre in eight.
  const fall = Math.atan(1 / 8);
  box([-70 + 2 * Math.sin(fall), -5 - 2 * Math.cos(fall), 0], [40.4, 2, 100], [
    ...[0, 0, Math.sin(fall / 2)],
    Math.cos(fall / 2),
  ] as unknown as readonly [number, number, number, number]);
  // A ramp of 24 degrees.
  const steep = (24 * Math.PI) / 180;
  box([20, 0, 80], [6, 0.4, 14], [Math.sin(-steep / 2), 0, 0, Math.cos(-steep / 2)]);
  land = {
    ray: (from, way, metres) => physics.raycast(from, way, metres, ['terrain']),
    footing: () => ({ kind: 'rock', damp: 0 }),
    water: (x, y) => (x < -30 ? Math.max(0, -y) : 0),
    charted: (x, z) => Math.hypot(x, z) < 190,
  };
});

function parked(x: number, z: number, heading: number): Strider {
  const rover = new Strider(land);
  const pose = rover.rest(x, 3, z, heading);
  if (!pose) throw new Error('Nowhere to stand');
  rover.place(pose);
  return rover;
}
/** Returns the charge it used. */
function run(rover: Strider, seconds: number, how: Wheel | null, given = traits, state = on) {
  let used = 0;
  for (let i = 0; i < seconds * 60; i++) used += rover.step(1 / 60, how, given, state);
  return used;
}

describe('the Strider', () => {
  it('drives off, steers, brakes and falls asleep where it stands', () => {
    const rover = parked(20, 40, 0);
    expect(rover.position.y).toBeCloseTo(RADIUS, 0);
    const used = run(rover, 4, wheel(1));
    expect(rover.pace).toBeGreaterThan(7);
    expect(rover.pace).toBeLessThan(9.6);
    expect(rover.position.z).toBeLessThan(20);
    expect(used).toBeGreaterThan(0.4);
    expect(rover.knock).toBeLessThan(BUMPER);

    run(rover, 1.5, wheel(1, 1));
    // Right is towards +X, and a heading grows to the left.
    expect(rover.heading).toBeLessThan(-0.5);
    run(rover, 4, null);
    expect(rover.speed).toBeLessThan(0.05);
    expect(rover.asleep).toBe(true);
    const at = rover.position.clone();
    expect(run(rover, 5, null)).toBe(0);
    expect(rover.position.distanceTo(at)).toBe(0);
  });

  it('holds on a steep ramp with nobody in it, and climbs it', () => {
    const rover = parked(20, 76, Math.PI);
    run(rover, 6, null);
    const { y, z } = rover.position;
    expect(rover.asleep).toBe(true);
    run(rover, 10, null);
    expect(rover.position.y).toBeCloseTo(y, 2);
    expect(rover.position.z).toBeCloseTo(z, 2);
    run(rover, 2, wheel(1));
    expect(rover.position.y).toBeGreaterThan(y + 1);
  });

  it('stops by itself where the water is too deep, and backs out again', () => {
    const rover = parked(-20, 0, Math.PI / 2);
    run(rover, 12, wheel(1));
    expect(rover.halt).toBe('water');
    const deepest = -shelf(rover.position.x - 1.85);
    expect(deepest).toBeGreaterThan(0.5);
    expect(deepest).toBeLessThan(1.5);
    // A longer pipe takes it further in.
    run(rover, 8, wheel(1), { ...traits, depth: 2.6 });
    expect(-shelf(rover.position.x)).toBeGreaterThan(1.4);
    run(rover, 9, wheel(-1));
    expect(rover.halt).toBeNull();
    expect(rover.position.x).toBeGreaterThan(-34);
  });

  it('gets itself back on its wheels, from its side and from its roof', () => {
    for (const over of [Math.PI / 2, Math.PI, -2]) {
      const rover = parked(20, 0, 0.7);
      const { position, turn } = rover.capture();
      const roll = new Strider(land);
      roll.place({ position: [position[0], 3.2, position[2]], turn });
      roll.turn.multiply(roll.turn.clone().set(0, 0, Math.sin(over / 2), Math.cos(over / 2)));
      run(roll, 14, null);
      expect(roll.upright).toBeGreaterThan(0.98);
      expect(roll.asleep).toBe(true);
      expect(roll.position.y).toBeLessThan(0.8);
    }
  });

  it('is knocked by a wall at speed, and not by a gentle push', () => {
    const rush = (pace: number) => {
      const rover = parked(-5, -20, 0);
      let harm = 0;
      for (let i = 0; i < 60 * 9; i++) {
        rover.step(1 / 60, wheel(1), { ...traits, speed: pace }, on);
        harm = Math.max(harm, rover.knock);
      }
      expect(rover.position.z).toBeGreaterThan(-59);
      return harm;
    };
    expect(rush(4)).toBeLessThan(BUMPER);
    expect(rush(9)).toBeGreaterThan(BUMPER);
  });

  it('still creeps along with a flat cell or a broken frame', () => {
    for (const state of [
      { powered: false, sound: true },
      { powered: true, sound: false },
    ]) {
      const rover = parked(20, 40, 0);
      run(rover, 6, wheel(1), traits, state);
      expect(rover.pace).toBeGreaterThan(0.7);
      expect(rover.pace).toBeLessThan(5);
    }
  });

  it('finds no place to stand over a cliff edge or inside a wall', () => {
    const rover = new Strider(land);
    expect(rover.rest(60, 3, 0, 0)).toBeNull();
    expect(rover.rest(-5, 8, -60, 0)).toBeNull();
    expect(rover.rest(20, 3, 0, 1)).not.toBeNull();
  });
});

describe('a kept course', () => {
  const follow = (rover: Strider, seconds: number) => {
    const course = new Course(rover.heading, land);
    for (let i = 0; i < seconds * 60 && !course.ending; i++)
      rover.step(1 / 60, course.drive(rover, traits.depth, 0.4, 1 / 60), traits, on);
    return course;
  };

  it('goes round what stands in the way and takes up its heading again', () => {
    const rover = parked(12, -30, 0);
    const course = follow(rover, 16);
    expect(course.ending).toBeNull();
    expect(rover.position.z).toBeLessThan(-75);
    expect(Math.abs(rover.heading)).toBeLessThan(0.35);
  });

  it('stops short of a drop and of deep water', () => {
    const edge = parked(30, 0, -Math.PI / 2);
    expect(follow(edge, 40).ending).toBe('drop');
    expect(edge.position.x).toBeLessThan(59);
    expect(edge.upright).toBeGreaterThan(0.98);
    expect(follow(parked(-10, 0, Math.PI / 2), 60).ending).toBe('water');
  });
});
