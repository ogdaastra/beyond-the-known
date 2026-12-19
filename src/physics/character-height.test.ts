import { describe, expect, it } from 'vitest';
import { createHeightFieldPhysicsStub } from './height-field-physics-stub';
import { createRapierPhysics } from './rapier-physics';

describe.each(['Rapier', 'stub'])('%s character height', (backend) => {
  it('keeps the grounded stance on a blocked retry and expands in place once clear', async () => {
    const rapier = backend === 'Rapier' ? await createRapierPhysics() : null;
    const physics = rapier ?? createHeightFieldPhysicsStub();
    try {
      physics.addCollider({
        group: 'terrain',
        position: [0, -1, 0],
        shape: { kind: 'box', halfExtents: [4, 1, 4] },
      });
      const body = physics.createCharacter({
        position: [0, 1, 0],
        height: 1.8,
        radius: 0.35,
        stepHeight: 0.32,
        maxSlope: Math.PI / 4,
      });
      body.move([0, -2, 0]);
      const feet = [...body.position];
      const check = (height: number) => {
        expect(body.position).toEqual(feet);
        expect(body.grounded).toBe(true);
        if (rapier)
          expect(rapier.raycast([0, 3, 0], [0, -1, 0], 4, ['player'])?.point[1]).toBeCloseTo(
            body.position[1] + height,
            4,
          );
      };
      expect(body.trySetHeight?.(1.2)).toBe(true);
      const ledge = physics.addCollider({
        group: 'static',
        position: [0.32, 1.34, 0],
        shape: { kind: 'box', halfExtents: [0.05, 0.05, 0.5] },
      });
      for (const height of [NaN, Infinity, 0.69, 1.8, 1.8]) {
        expect(body.trySetHeight?.(height)).toBe(false);
        check(1.2);
      }
      expect(body.trySetHeight?.(1.2)).toBe(true);
      expect(body.trySetHeight?.(0.7)).toBe(true);
      check(0.7);
      expect(body.trySetHeight?.(1.8)).toBe(false);
      physics.removeCollider(ledge);
      physics.addCollider({
        group: 'trigger',
        sensor: true,
        position: [0, 1.5, 0],
        shape: { kind: 'sphere', radius: 0.3 },
      });
      expect(body.trySetHeight?.(1.8)).toBe(true);
      check(1.8);
      body.dispose();
    } finally {
      rapier?.dispose();
    }
  });
});

it('can grow from the minimum diameter while touching the floor at spawn', async () => {
  const physics = await createRapierPhysics();
  try {
    physics.addCollider({
      group: 'terrain',
      position: [0, -1, 0],
      shape: { kind: 'box', halfExtents: [4, 1, 4] },
    });
    const body = physics.createCharacter({
      position: [0, 0, 0],
      height: 0.7,
      radius: 0.35,
      stepHeight: 0.32,
      maxSlope: Math.PI / 4,
    });
    expect(body.trySetHeight?.(1.8)).toBe(true);
    expect(body.position).toEqual([0, 0, 0]);
  } finally {
    physics.dispose();
  }
});
