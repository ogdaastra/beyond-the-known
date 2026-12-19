import { PerspectiveCamera } from 'three';
import { expect, it, vi } from 'vitest';
import {
  FIXED_TIMESTEP_SECONDS as dt,
  SYSTEM_ORDER,
  type CharacterBody,
  type InputAction,
  type Vec3,
} from '../contracts';
import { FirstPersonController, type ControllerOptions } from './first-person-controller';

function setup(options?: ControllerOptions, resize?: NonNullable<CharacterBody['trySetHeight']>) {
  const camera = new PerspectiveCamera();
  const clock = { frame: 0, paused: false };
  const emit = vi.fn();
  const setFocus = vi.fn();
  const held = new Set<InputAction>();
  const pressed = new Set<InputAction>();
  const look: [number, number] = [0, 0];
  const feet: [number, number, number] = [1, 0, 10];
  let grounded = true;
  const body = {
    ...(resize ? { trySetHeight: resize } : {}),
    position: feet,
    get grounded() {
      return grounded;
    },
    move: vi.fn(([x, y, z]: Vec3) => {
      const old = feet[1];
      feet[0] += x;
      feet[1] = Math.min(0.8, Math.max(0, old + y));
      feet[2] += z;
      grounded = feet[1] === 0;
      return { position: feet, grounded, applied: [x, feet[1] - old, z] as Vec3 };
    }),
    teleport: vi.fn(([x, y, z]: Vec3) => {
      feet.splice(0, 3, x, y, z);
    }),
    dispose: vi.fn(),
  } satisfies CharacterBody;
  const heightAt = vi.fn<() => number | null>(() => 0);
  const controller = new FirstPersonController(options);
  controller.init({
    clock,
    render: { camera },
    world: {
      spawnPoint: () => feet,
      setFocus,
      heightAt,
      sampleWater: () => ({ submerged: false, depth: 0, surfaceY: null, current: null }),
    },
    bus: { emit },
    physics: { createCharacter: () => body },
    input: { isDown: (a) => held.has(a), wasPressed: (a) => pressed.has(a), lookDelta: () => look },
  });
  function frame(steps = 1, alpha = 1) {
    for (let i = 0; i < steps; i++) controller.fixedUpdate(dt);
    controller.update(steps * dt, alpha);
    clock.frame++;
    pressed.clear();
    look.fill(0);
  }
  return {
    heightAt,
    camera,
    clock,
    emit,
    setFocus,
    held,
    pressed,
    look,
    feet,
    body,
    controller,
    frame,
  };
}

it('spawns at feet plus eye height, follows physics, interpolates reused positions and disposes once', () => {
  const { controller, body, held, frame, camera, emit, setFocus } = setup();
  expect(controller.order).toBe(SYSTEM_ORDER.player);
  expect(camera.position.toArray()).toEqual([1, 1.62, 10]);
  held.add('move_forward');
  frame(2, 0.5);
  expect(body.move).toHaveBeenCalledTimes(2);
  expect(camera.position.z).toBeCloseTo(10 - 1.5 * 3.4 * dt);
  expect(setFocus).toHaveBeenLastCalledWith([1, 0, 10 - 2 * 3.4 * dt]);
  expect(emit).toHaveBeenCalledWith('player:spawned', { position: [1, 0, 10] });
  controller.dispose();
  controller.dispose();
  frame();
  expect(body.dispose).toHaveBeenCalledOnce();
  expect(body.move).toHaveBeenCalledTimes(2);
});

it('moves equal distances at 30 and 60 fps and normalizes diagonal input', () => {
  for (const steps of [1, 2]) {
    const { feet, held, frame } = setup();
    held.add('move_forward');
    held.add('move_right');
    for (let i = 0; i < 60 / steps; i++) frame(steps);
    expect(Math.hypot(feet[0] - 1, feet[2] - 10)).toBeCloseTo(3.4);
    held.add('move_back');
    held.add('move_left');
    const previous = [...feet];
    frame();
    expect(feet).toEqual(previous);
  }
});

it('applies yaw once before movement, clamps pitch and ignores paused input', () => {
  const { held, look, feet, camera, clock, frame } = setup({
    sensitivity: Math.PI / 2,
    invertY: true,
  });
  held.add('move_forward');
  look[0] = 1;
  look[1] = 10;
  frame(2);
  expect(feet[0]).toBeCloseTo(1 + 2 * dt * 3.4);
  expect(feet[2]).toBeCloseTo(10);
  expect(camera.rotation.x).toBeGreaterThan(1.5);
  expect(camera.rotation.x).toBeLessThan(Math.PI / 2);
  clock.paused = true;
  look[0] = 1;
  frame(0);
  expect(camera.rotation.y).toBeCloseTo(-Math.PI / 2);
});

it('prioritises crouch over sprint and emits transitions once with smooth eye travel', () => {
  const { held, emit, frame, camera, feet } = setup();
  held.add('move_forward');
  held.add('sprint');
  frame();
  expect(feet[2]).toBeCloseTo(10 - 6 * dt);
  held.add('crouch');
  frame();
  expect(camera.position.y).toBeGreaterThan(1.05);
  expect(camera.position.y).toBeLessThan(1.62);
  for (let i = 0; i < 10; i++) frame();
  expect(camera.position.y).toBeCloseTo(1.05);
  expect(feet[2]).toBeCloseTo(10 - (6 + 11 * 1.65) * dt);
  expect(emit).toHaveBeenCalledTimes(3);
  expect(emit).toHaveBeenLastCalledWith('player:movement-mode-changed', {
    previous: 'running',
    mode: 'crouching',
  });
});

it('buffers a tap across zero steps, respects the ceiling, rejects midair jumps and lands', () => {
  const { pressed, held, frame, feet, emit } = setup();
  pressed.add('jump');
  frame(0);
  frame(2);
  expect(feet[1]).toBeGreaterThan(0);
  for (let i = 0; i < 10; i++) frame();
  expect(feet[1]).toBeCloseTo(0.8);
  pressed.add('jump');
  held.add('jump');
  frame();
  expect(feet[1]).toBeLessThan(0.8);
  for (let i = 0; i < 60; i++) frame();
  expect(feet[1]).toBe(0);
  expect(emit).toHaveBeenCalledTimes(3);
  expect(emit).toHaveBeenLastCalledWith('player:movement-mode-changed', {
    previous: 'airborne',
    mode: 'walking',
  });
});

it('toggles crouch and sprint once even on multi-step frames', () => {
  const { frame, held, pressed, emit } = setup({ toggleCrouch: true, toggleSprint: true });
  held.add('move_right');
  pressed.add('sprint');
  frame(2);
  frame(2);
  pressed.add('crouch');
  frame(2);
  frame(2);
  pressed.add('crouch');
  frame(2);
  expect(emit).toHaveBeenLastCalledWith('player:movement-mode-changed', {
    previous: 'crouching',
    mode: 'running',
  });
});

it.each([true, false])(
  'keeps the low stance until standing is safe (toggle %s)',
  (toggleCrouch) => {
    let blocked = true;
    const resize = vi.fn((height: number) => height <= 1.2 || !blocked);
    const { frame, held, pressed, emit, camera, feet } = setup({ toggleCrouch }, resize);
    held.add('sprint');
    held.add('move_forward');
    held.add('crouch');
    pressed.add('crouch');
    for (let i = 0; i < 12; i++) frame();
    expect(resize).toHaveBeenCalledExactlyOnceWith(1.2);
    held.delete('crouch');
    if (toggleCrouch) pressed.add('crouch');
    const start = feet[2];
    frame(2);
    expect(resize.mock.calls).toEqual([[1.2], [1.8], [1.8]]);
    expect(camera.position.y).toBeCloseTo(1.05);
    expect(start - feet[2]).toBeCloseTo(2 * 1.65 * dt);
    expect(emit).toHaveBeenLastCalledWith('player:movement-mode-changed', {
      previous: 'walking',
      mode: 'crouching',
    });
    blocked = false;
    for (let i = 0; i < 12; i++) frame();
    expect(resize).toHaveBeenCalledTimes(4);
    expect(camera.position.y).toBeCloseTo(1.62);
    expect(emit).toHaveBeenLastCalledWith('player:movement-mode-changed', {
      previous: 'crouching',
      mode: 'running',
    });
  },
);

it('can cancel a blocked toggle stand and stay low after leaving cover', () => {
  const resize = vi.fn((height: number) => height === 1.2);
  const { pressed, frame, camera } = setup({ toggleCrouch: true }, resize);
  for (let i = 0; i < 3; i++) {
    pressed.add('crouch');
    frame();
  }
  resize.mockReturnValue(true);
  for (let i = 0; i < 12; i++) frame();
  expect(resize.mock.calls).toEqual([[1.2], [1.8]]);
  expect(camera.position.y).toBeCloseTo(1.05);
});

it('round-trips feet, stance and aim without interpolation, old input or duplicate spawn', () => {
  const resize = vi.fn(() => true);
  const { controller, frame, held, look, camera, feet, setFocus, emit } = setup({}, resize);
  const provider = controller.saveProvider();
  expect(provider).toMatchObject({ key: 'player', version: 1, migrations: [] });
  held.add('crouch');
  look.splice(0, 2, 100, -50);
  frame();
  const saved = provider.capture();
  expect(saved).toEqual({
    position: [1, 0, 10],
    yaw: -0.2,
    pitch: 0.1,
    mode: 'crouching',
    crouched: true,
  });
  held.clear();
  held.add('move_forward');
  frame(3);
  expect(feet).not.toEqual(saved.position);
  emit.mockClear();
  look[0] = 300;
  provider.restore(provider.parse(JSON.parse(JSON.stringify(saved))));
  controller.update(0, 0);
  expect(provider.capture()).toEqual(saved);
  expect(camera.position.toArray()).toEqual([1, 1.05, 10]);
  expect([camera.rotation.y, camera.rotation.x]).toEqual([-0.2, 0.1]);
  expect(setFocus).toHaveBeenLastCalledWith(saved.position);
  expect(resize).toHaveBeenLastCalledWith(1.2);
  expect(emit).not.toHaveBeenCalled();
});

it('drops jump velocity and buffered taps on load and guards inactive providers', () => {
  const { controller, frame, pressed, feet } = setup();
  const provider = controller.saveProvider();
  const spawn = provider.capture();
  pressed.add('jump');
  frame();
  expect(provider.capture().mode).toBe('airborne');
  pressed.add('jump');
  frame(0);
  provider.restore(spawn);
  frame(2);
  expect(feet).toEqual(spawn.position);
  controller.dispose();
  expect(() => provider.capture()).toThrow(/not active/);
  expect(() => {
    provider.restore(spawn);
  }).toThrow(/not active/);
});

it('rejects invalid poses and unloaded terrain before touching the character', () => {
  const { controller, heightAt, body } = setup();
  const provider = controller.saveProvider();
  const spawn = provider.capture();
  for (const patch of [
    { position: [1, 2] },
    { position: [1e80, 0, 0] },
    { yaw: NaN },
    { pitch: 2 },
    { mode: 'unknown' },
    { mode: 'crouching' },
  ])
    expect(() => provider.parse({ ...spawn, ...patch })).toThrow();
  expect(() => {
    provider.restore({ ...spawn, pitch: Infinity });
  }).toThrow();
  heightAt.mockReturnValue(null);
  expect(() => {
    provider.restore(spawn);
  }).toThrow(/not loaded/);
  expect(body.teleport).not.toHaveBeenCalled();
});

it('holds motion and focus while ground loads, then resumes from restored feet', () => {
  const { controller, frame, held, body, setFocus, feet } = setup();
  const provider = controller.saveProvider();
  controller.setRelocating(true);
  held.add('move_forward');
  setFocus.mockClear();
  frame(3);
  expect(body.move).not.toHaveBeenCalled();
  expect(setFocus).not.toHaveBeenCalled();
  provider.restore({
    ...provider.capture(),
    position: [210, -2, 0],
    mode: 'diving',
    crouched: true,
  });
  expect(setFocus).toHaveBeenCalledExactlyOnceWith([210, -2, 0]);
  controller.setRelocating(false);
  frame();
  expect(feet[2]).toBeLessThan(0);
});

it('keeps the previous pose if a restored stand is blocked at the destination', () => {
  const { controller, held, frame } = setup({}, (height) => height <= 1.2);
  const provider = controller.saveProvider();
  const stand = provider.capture();
  held.add('crouch');
  frame();
  const before = provider.capture();
  expect(() => {
    provider.restore({ ...stand, position: [5, 0, 10] });
  }).toThrow(/Cannot stand/);
  expect(provider.capture()).toEqual(before);
});
