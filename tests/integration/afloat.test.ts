import { afterEach, describe, expect, it } from 'vitest';
import type { Vec3 } from '../../src/contracts';
import { CHART, Waves } from '../../src/core';
import { lieOn, Moored } from '../../src/expedition/afloat';
import { createRapierPhysics, type RapierPhysics } from '../../src/physics';

const dt = 1 / 60;
let physics: RapierPhysics | null = null;
afterEach(() => {
  physics?.dispose();
  physics = null;
});

/** A hull that nobody steers, out in the worst of a storm, and somebody whose feet are there. */
async function hull(feet: Vec3) {
  const world = (physics = await createRapierPhysics());
  const waves = new Waves();
  const points = Uint8Array.from({ length: 2 * CHART.size ** 2 }, (_, i) => (i % 2 ? 0 : 255));
  waves.chart = { points, size: CHART.size };
  waves.set(1, 0);
  const position: Vec3 = [0, -0.25, 0];
  const heading = 0.7;
  const moored = new Moored();
  const half: Vec3 = [1, 0.7, 2.2];
  const handle = world.addCollider({
    group: 'static',
    position,
    turn: heading,
    shape: { kind: 'box', halfExtents: half },
    userData: 'hull',
  });
  moored.parts.push({ handle, at: [0, 0, 0], half });
  moored.place(position, heading);
  const settle = () => {
    moored.settle(world, waves, position, heading, false);
    world.step(dt);
  };
  settle();
  const start = lieOn(waves, position, heading, false, { rise: 0, nod: 0, list: 0 }).rise;
  const body = world.createCharacter({
    position: [feet[0], feet[1] + start, feet[2]],
    height: 1.8,
    radius: 0.32,
    stepHeight: 0.4,
    maxSlope: 0.8,
  });
  const out: [number, number, number] = [0, 0, 0];
  /** `falls` for somebody on their feet. A swimmer goes up and down with the water. */
  const go = (seconds: number, falls: boolean, each: (rise: number) => void) => {
    for (let t = dt; t < seconds; t += dt) {
      waves.set(1, t);
      const [x, y, z] = body.position;
      const delta: [number, number, number] = [0, falls ? -0.15 * dt : 0, 0];
      if (!falls) {
        // They swim against it, right up to the hull.
        waves.flow([x, y + 1.6, z], 0, out);
        delta[1] = out[1] * dt;
      }
      if (moored.carry(dt, waves, position, heading, false, [x, y, z], out))
        for (const i of [0, 1, 2] as const) delta[i] += out[i];
      body.move(delta);
      settle();
      each(lieOn(waves, position, heading, false, { rise: 0, nod: 0, list: 0 }).rise);
    }
  };
  return { world, body, go, moored };
}

describe('a hull that lies in a storm', () => {
  it('is solid where it is drawn, and takes whoever stands on it up and down with it', async () => {
    const { world, body, go } = await hull([0, 0.5, 0]);
    let [off, high, low] = [0, -9, 9];
    go(40, true, (rise) => {
      const [x, y, z] = body.position;
      const deck = world.raycast([x, y + 1, z], [0, -1, 0], 4, ['static']);
      off = Math.max(off, Math.abs((deck?.point[1] ?? NaN) - y));
      high = Math.max(high, rise);
      low = Math.min(low, rise);
    });
    expect(high - low).toBeGreaterThan(2);
    expect(off).toBeLessThan(0.2);
    // Still on it, half a minute and seven waves later.
    expect(Math.hypot(body.position[0], body.position[2])).toBeLessThan(1);
  });

  it('washes off a swimmer whom it rolls against, and never holds them under it', async () => {
    const { world, body, go } = await hull([0.3, -1.4, 0.4]);
    let inside = 0;
    go(12, false, () => {
      const [x, y, z] = body.position;
      const held = world.raycast([x, y + 0.9, z], [0, 1, 0], 0.1, ['static']);
      if (held && held.distance < 1e-3) inside += dt;
    });
    expect(inside).toBeLessThan(1.5);
    expect(Math.hypot(body.position[0], body.position[2])).toBeGreaterThan(1.2);
  });
});
