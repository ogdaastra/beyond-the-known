import { PerspectiveCamera } from 'three';
import { expect, it, vi } from 'vitest';
import { FIXED_TIMESTEP_SECONDS as dt, type InputAction, type Vec3 } from '../contracts';
import { TypedEventBus } from '../core';
import { FirstPersonController } from './first-person-controller';

function pool(x = 210, y = 0, current: Vec3 | null = null) {
  const feet: [number, number, number] = [x, y, 0];
  const held = new Set<InputAction>();
  const pressed = new Set<InputAction>();
  const camera = new PerspectiveCamera();
  const clock = { frame: 0, paused: false };
  const bus = new TypedEventBus();
  const emit = vi.spyOn(bus, 'emit');
  const heightAt = (x: number) => (x >= 200 ? -10 : 0);
  const move = vi.fn(([dx, dy, dz]: Vec3) => {
    const old = feet[1];
    feet[0] += dx;
    const floor = heightAt(feet[0]);
    feet[1] = Math.max(floor, old + dy);
    feet[2] += dz;
    return {
      position: feet,
      grounded: feet[1] === floor,
      applied: [dx, feet[1] - old, dz] as Vec3,
    };
  });
  const player = new FirstPersonController({ toggleCrouch: true });
  player.init({
    clock,
    bus,
    render: { camera },
    world: {
      heightAt,
      spawnPoint: () => feet,
      setFocus: vi.fn(),
      sampleWater: ([x, y]) => ({
        surfaceY: x >= 200 ? 0 : null,
        submerged: x >= 200 && y < 0,
        depth: x >= 200 ? Math.max(0, -y) : 0,
        current,
      }),
    },
    physics: {
      createCharacter: () => ({
        position: feet,
        get grounded() {
          return feet[1] === heightAt(feet[0]);
        },
        move,
        teleport: ([x, y, z]) => {
          feet.splice(0, 3, x, y, z);
        },
        dispose: vi.fn(),
      }),
    },
    input: {
      isDown: (a) => held.has(a),
      wasPressed: (a) => pressed.has(a),
      lookDelta: () => [0, 0],
    },
  });
  function advance(steps: number, perFrame = 1) {
    for (let n = 0; n < steps; n += perFrame) {
      for (let i = 0; i < perFrame; i++) player.fixedUpdate(dt);
      player.update(dt * perFrame, 1);
      pressed.clear();
      clock.frame++;
    }
  }
  const media = () =>
    emit.mock.calls
      .filter(([event]) => event === 'player:medium-changed')
      .map(([, value]) => value as { medium: string; depth: number });
  return { feet, held, pressed, clock, camera, emit, move, advance, media, player, bus };
}

it.each([1, 2])('falls into buoyant surface travel at %i steps per frame', (steps) => {
  const { feet, held, camera, advance, emit, media } = pool();
  advance(180, steps);
  expect(camera.position.y).toBeCloseTo(0.22, 3);
  expect(media()).toEqual([]);
  expect(emit).toHaveBeenCalledWith('player:movement-mode-changed', {
    previous: 'airborne',
    mode: 'swimming',
  });
  held.add('move_forward');
  held.add('move_right');
  held.add('sprint');
  advance(60, steps);
  expect(Math.hypot(feet[0] - 210, feet[2])).toBeCloseTo(2.4);
});

it('dives to the floor, respects pause, resurfaces and leaves without buffered land actions', () => {
  const { feet, pressed, held, advance, media, emit, camera, clock } = pool(201, -1.4);
  held.add('swim_down');
  pressed.add('crouch');
  advance(300);
  expect(feet[1]).toBe(-10);
  expect(media().map((e) => e.medium)).toEqual(['water']);
  expect(media()[0]?.depth).toBeGreaterThan(0);
  expect(emit).toHaveBeenCalledWith('player:movement-mode-changed', {
    previous: 'swimming',
    mode: 'diving',
  });
  held.clear();
  clock.paused = true;
  advance(60);
  expect(feet[1]).toBe(-10);
  clock.paused = false;
  held.add('swim_up');
  pressed.add('jump');
  advance(300);
  expect(camera.position.y).toBeCloseTo(0.22, 2);
  expect(media()).toHaveLength(2);
  expect(media()[1]).toEqual({ medium: 'air', depth: 0 });
  held.add('move_left');
  advance(60);
  expect(feet[0]).toBeLessThan(200);
  expect(feet[1]).toBe(0);
  expect(camera.position.y).toBeCloseTo(1.62);
  expect(emit).toHaveBeenLastCalledWith('player:movement-mode-changed', {
    previous: 'swimming',
    mode: 'walking',
  });
});

it('changes medium at the interpolated eye, including submerged spawn', () => {
  const { media, player, feet } = pool(210, -2);
  expect(media()[0]?.depth).toBeCloseTo(0.38);
  player.fixedUpdate(dt);
  feet[1] = -1;
  player.update(dt, 0);
  expect(media()).toHaveLength(1);
  player.update(dt, 1);
  expect(media()[1]?.medium).toBe('air');
});

it('uses physical currents and floats back up without input', () => {
  const { feet, advance } = pool(210, -4, [1, 0, -0.5]);
  advance(60);
  expect(feet[0]).toBeCloseTo(211);
  expect(feet[2]).toBeCloseTo(-0.5);
  expect(feet[1]).toBeGreaterThan(-4);
  advance(240);
  expect(feet[1]).toBeCloseTo(-1.4);
});

it('updates mode and eye medium immediately on a paused teleport into and out of water', () => {
  const { player, bus, camera, clock, media } = pool(0);
  clock.paused = true;
  for (const [position, mode] of [
    [[205, -4, 0], 'diving'],
    [[205, -1.4, 0], 'swimming'],
    [[0, 2, 0], 'airborne'],
  ] as const) {
    bus.emit('debug:teleport-requested', { position });
    player.update(0, 0);
    expect(camera.position.y).toBeCloseTo(position[1] + 1.62);
    expect(player.saveProvider().capture()).toMatchObject({ mode, position });
  }
  expect(media().map((e) => e.medium)).toEqual(['water', 'air']);
});
