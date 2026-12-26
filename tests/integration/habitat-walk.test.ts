import { PerspectiveCamera } from 'three';
import { afterEach, beforeEach, expect, it } from 'vitest';
import {
  FIXED_TIMESTEP_SECONDS as dt,
  entityId,
  type InputAction,
  type Vec3,
} from '../../src/contracts';
import { TypedEventBus } from '../../src/core';
import { createRapierPhysics, type RapierPhysics } from '../../src/physics/rapier-physics';
import { FirstPersonController } from '../../src/player/first-person-controller';
import {
  floorAt,
  HATCH,
  LADDER,
  shapeNames,
  shapeOf,
  SLOPE,
  STAIRS,
  STOREY,
} from '../../src/expedition/habitat-shapes';
import { rampSolid, solidsOf, type Solid } from '../../src/expedition/habitat-solids';

let physics: RapierPhysics;
beforeEach(async () => {
  physics = await createRapierPhysics();
});
afterEach(() => {
  physics.dispose();
});

/** Puts a module down at the origin, less anything that would shut its doorways. */
const stand = (solids: readonly Solid[]) => {
  for (const { at, half, turn, lean, climb } of solids)
    physics.addCollider({
      group: 'static',
      position: at,
      turn,
      ...(lean && { lean }),
      shape: { kind: 'box', halfExtents: half },
      ...(climb && { userData: entityId(LADDER) }),
    });
};
const slab = (at: Vec3, half: Vec3) => ({ at, half, turn: 0 });

/** A real player among real colliders, with nothing but keys to steer by. */
function player(start: Vec3, onLadder?: (feet: Vec3) => boolean) {
  const held = new Set<InputAction>();
  const tapped = new Set<InputAction>();
  const camera = new PerspectiveCamera();
  const clock = { frame: 0, paused: false };
  const look: [number, number] = [0, 0];
  const controller = new FirstPersonController(onLadder ? { onLadder } : {});
  controller.init({
    clock,
    render: { camera },
    world: {
      spawnPoint: () => start,
      setFocus: () => undefined,
      heightAt: () => -50,
      sampleWater: () => ({ submerged: false, depth: 0, surfaceY: null, current: null }),
    },
    bus: new TypedEventBus(),
    physics,
    input: {
      isDown: (key) => held.has(key),
      amount: (key) => Number(held.has(key)),
      wasPressed: (key) => tapped.delete(key),
      lookDelta: () => look,
    },
  });
  const run = (seconds: number, each?: (feet: Vec3) => void) => {
    for (let t = 0; t < seconds; t += dt) {
      controller.fixedUpdate(dt);
      controller.update(dt, 1);
      look.fill(0);
      clock.frame++;
      each?.(feet());
    }
  };
  const feet = (): Vec3 => controller.saveProvider().capture().position;
  /** Turns to walk along a heading, where 0 is +X and a quarter turn is -Z. */
  const face = (angle: number) => {
    look[0] = (camera.rotation.y - (angle - Math.PI / 2)) / 0.002;
    run(dt);
  };
  return { held, tapped, run, feet, face, camera, mode: () => controller.movementMode };
}

it.each([
  ['slope', SLOPE, 2.25],
  ['stairs', STAIRS, 2.5],
] as const)('walks up and down a %s without a jump', (shape, rise, reach) => {
  stand([
    ...solidsOf(shape),
    slab([-reach - 2, -0.1, 0], [2, 0.1, 1.2]),
    slab([reach + 2, rise - 0.1, 0], [2, 0.1, 1.2]),
  ]);
  const { held, run, feet, face } = player([-reach - 1, 0.02, 0.3]);
  face(0);
  held.add('move_forward');
  let highest = 0;
  run(2.6, ([, y]) => {
    // Never a hop: the feet only ever go up.
    expect(y).toBeGreaterThan(highest - 0.03);
    highest = Math.max(highest, y);
  });
  expect(feet()[0]).toBeGreaterThan(reach);
  expect(feet()[1]).toBeCloseTo(rise, 1);
  face(Math.PI);
  run(2.6);
  expect(feet()[0]).toBeLessThan(-reach);
  expect(feet()[1]).toBeCloseTo(0, 1);
});

const below = ([, y]: Vec3) => y < STOREY;

it('climbs the ladder of a shaft, steps off at the top and comes down in one piece', () => {
  // The doorways ahead lead nowhere yet, so they are shut.
  stand([
    ...solidsOf('shaft'),
    slab([1.66, STOREY + 1.1, 0], [0.09, 1.1, 0.8]),
    slab([-1.66, 1.1, 0], [0.09, 1.1, 0.8]),
  ]);
  const { held, run, feet, face, mode } = player([-1.1, 0.02, 0.1], below);
  face(0);
  held.add('move_forward');
  run(0.8);
  // Walking alone stops at the rungs.
  expect(feet()[1]).toBeCloseTo(0, 1);
  held.add('jump');
  run(0.5);
  expect(mode()).toBe('climbing');
  run(3);
  held.clear();
  run(0.5);
  expect(feet()[1]).toBeCloseTo(STOREY, 1);
  expect(feet()[0]).toBeGreaterThan(HATCH.x1);

  // Back over the edge. Nobody falls faster than they could have climbed down.
  face(Math.PI);
  held.add('move_forward');
  let last = feet()[1];
  let fastest = 0;
  run(2.6, ([, y]) => {
    // It begins with a step over the edge and ends with a step to the floor.
    if (last < STOREY - 0.4 && y > 0.4) fastest = Math.max(fastest, (last - y) / dt);
    last = y;
  });
  expect(feet()[1]).toBeCloseTo(0, 1);
  expect(fastest).toBeGreaterThan(2);
  // A little more than the rungs allow, where the head slips out from under the landing.
  expect(fastest).toBeLessThan(3.6);
});

it('keeps anybody on the landing from walking into the hatch from the side', () => {
  stand(solidsOf('shaft'));
  for (const [start, angle] of [
    [[-1.15, STOREY + 0.02, 0], 0],
    [[-0.2, STOREY + 0.02, 1.15], Math.PI / 2],
    [[-0.2, STOREY + 0.02, -1.15], -Math.PI / 2],
  ] as const) {
    const { held, run, feet, face } = player(start);
    face(angle);
    held.add('move_forward');
    run(1.5);
    expect(feet()[1]).toBeCloseTo(STOREY, 1);
  }
});

it('walks up a ramp that is steeper than one step', () => {
  const [run0, drop] = [4, 2.3];
  stand([rampSolid(1.5, { run: run0, drop }), slab([0.5, -0.1, 0], [1, 0.1, 1.2])]);
  stand([slab([8, -drop - 0.1, 0], [4, 0.1, 3])]);
  const { held, run, feet, face } = player([7, -drop + 0.02, 0]);
  face(Math.PI);
  held.add('move_forward');
  run(2.2);
  expect(feet()[1]).toBeCloseTo(0, 1);
});

// Where the head leaves the room, the sea begins: they would put on their mask and hold their breath.
it.each(shapeNames.filter((name) => shapeOf(name).inside))(
  'keeps the head of whoever jumps in a %s out of the sea',
  (name) => {
    const shape = shapeOf(name);
    const { inside, ceiling = 0, storey } = shape;
    if (!inside) return;
    stand(solidsOf(name));
    let highest = 0;
    for (const x of [(inside.x0 + inside.x1) / 2, inside.x0 + 0.6, inside.x1 - 0.6])
      for (const base of storey ? [0, storey] : [0]) {
        const { tapped, run, camera } = player([x, base + floorAt(shape, x) + 0.02, 0.62]);
        run(0.2);
        tapped.add('jump');
        run(1.4, () => {
          const up = camera.position.y - floorAt(shape, camera.position.x);
          highest = Math.max(highest, up - base);
          expect(up).toBeLessThan(ceiling);
        });
      }
    // They did leave the floor, or this shows nothing.
    expect(highest).toBeGreaterThan(1.9);
  },
);
