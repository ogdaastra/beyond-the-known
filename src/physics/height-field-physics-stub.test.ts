import { describe, expect, it } from 'vitest';
import { createHeightFieldPhysicsStub } from './height-field-physics-stub';

const desc = {
  position: [0, 5, 0] as const,
  radius: 0.4,
  height: 1.8,
  stepHeight: 0.4,
  maxSlope: 0.8,
};

describe('height-field physics stub', () => {
  it('keeps characters on top of the surface', () => {
    const physics = createHeightFieldPhysicsStub(() => 2);
    const body = physics.createCharacter(desc);
    const result = body.move([1, -10, 0]);
    expect(result.position).toEqual([1, 2, 0]);
    expect(result.grounded).toBe(true);
    expect(result.applied[1]).toBe(-3);
  });

  it('raycasts down onto the surface', () => {
    const physics = createHeightFieldPhysicsStub(() => 0);
    const hit = physics.raycast([0, 10, 0], [0, -1, 0], 50);
    expect(hit?.distance).toBeCloseTo(10, 1);
    expect(physics.raycast([0, 10, 0], [0, 1, 0], 50)).toBeNull();
    expect(physics.raycast([0, 10, 0], [0, -1, 0], 50, ['static'])).toBeNull();
  });
});
