import { PerspectiveCamera } from 'three';
import { expect, it, vi } from 'vitest';
import {
  FIXED_TIMESTEP_SECONDS as dt,
  SYSTEM_ORDER,
  type CharacterBody,
  type PhysicsService,
  type InputAction,
  type Vec3,
} from '../contracts';
import { TypedEventBus } from '../core';
import { FirstPersonController, type ControllerOptions } from './first-person-controller';
import { LAND } from './player-save';

function setup(options?: ControllerOptions, resize?: NonNullable<CharacterBody['trySetHeight']>) {
  const camera = new PerspectiveCamera();
  const clock = { frame: 0, paused: false };
  const bus = new TypedEventBus();
  const emit = vi.spyOn(bus, 'emit');
  const teleport = (position: Vec3) => {
    bus.emit('debug:teleport-requested', { position });
  };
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
  const raycast = vi.fn<PhysicsService['raycast']>(() => null);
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
    bus,
    physics: { createCharacter: () => body, raycast },
    input: {
      isDown: (a) => held.has(a),
      amount: (a) => Number(held.has(a)),
      wasPressed: (a) => pressed.has(a),
      lookDelta: () => look,
    },
  });
  function frame(steps = 1, alpha = 1) {
    for (let i = 0; i < steps; i++) controller.fixedUpdate(dt);
    controller.update(steps * dt, alpha);
    clock.frame++;
    pressed.clear();
    look.fill(0);
  }
  return {
    raycast,
    heightAt,
    bus,
    teleport,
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
  const { controller, body, held, frame, camera, emit, setFocus, feet } = setup();
  expect(controller.order).toBe(SYSTEM_ORDER.player);
  expect(camera.position.toArray()).toEqual([1, 1.62, 10]);
  held.add('move_forward');
  frame(2, 0.5);
  expect(body.move).toHaveBeenCalledTimes(2);
  const gone = 10 - feet[2];
  // Nobody is at full pace at once.
  expect(gone).toBeGreaterThan(0);
  expect(gone).toBeLessThan(3.4 * dt);
  expect(camera.position.z).toBeGreaterThan(feet[2]);
  expect(camera.position.z).toBeLessThan(10);
  expect(setFocus).toHaveBeenLastCalledWith([1, 0, feet[2]]);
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
    for (let i = 0; i < 30 / steps; i++) frame(steps);
    const from = [...feet] as const;
    for (let i = 0; i < 60 / steps; i++) frame(steps);
    expect(Math.hypot(feet[0] - from[0], feet[2] - from[2])).toBeCloseTo(3.4);
    held.add('move_back');
    held.add('move_left');
    const [x, , z] = feet;
    for (let i = 0; i < 30 / steps; i++) frame(steps);
    const previous = [...feet];
    // They stop within a foot, and then stand still.
    expect(Math.hypot(feet[0] - x, feet[2] - z)).toBeLessThan(0.3);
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
  expect(feet[0]).toBeGreaterThan(1.02);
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
  for (let i = 0; i < 40; i++) frame();
  const start = feet[2];
  frame();
  expect(start - feet[2]).toBeCloseTo(6 * dt);
  held.add('crouch');
  frame();
  expect(camera.position.y).toBeGreaterThan(1.05);
  expect(camera.position.y).toBeLessThan(1.62);
  for (let i = 0; i < 40; i++) frame();
  expect(camera.position.y).toBeCloseTo(1.05);
  const low = feet[2];
  frame();
  expect(low - feet[2]).toBeCloseTo(1.65 * dt);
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
    for (let i = 0; i < 40; i++) frame();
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
    for (let i = 0; i < 40; i++) frame();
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
  for (let i = 0; i < 40; i++) frame();
  expect(resize.mock.calls).toEqual([[1.2], [1.8]]);
  expect(camera.position.y).toBeCloseTo(1.05);
});

it('round-trips feet, stance and aim without interpolation, old input or duplicate spawn', () => {
  const resize = vi.fn(() => true);
  const { controller, frame, held, look, camera, feet, setFocus, emit } = setup({}, resize);
  const provider = controller.saveProvider();
  expect(provider).toMatchObject({ key: 'player', version: 2 });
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
    land: LAND,
  });
  // A save from before there was more than one says that it is of the first.
  const earlier = Object.fromEntries(Object.entries(saved).filter(([key]) => key !== 'land'));
  expect(provider.migrations[0]?.migrate(earlier)).toEqual({ ...saved, land: 1 });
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

it('goes where a vehicle takes it, looks along with the hull, and steps out standing', () => {
  let aboard = true;
  const step = vi.fn((_dt: number, yaw: number, pitch: number) => ({
    eye: [40, -6, -20] as Vec3,
    yaw: yaw + 0.1,
    pitch,
    roll: 0.2,
    stale: false,
  }));
  const { controller, body, held, pressed, look, frame, camera, emit, feet } = setup({
    ride: () => (aboard ? { step } : null),
  });
  held.add('move_forward');
  pressed.add('jump');
  look[1] = 100;
  frame(1);
  // What the legs are asked to do goes along, for a vehicle with room to walk about in.
  const stride = { forward: 1, right: 0, jump: true, crouch: false };
  expect(step).toHaveBeenCalledWith(dt, 0, expect.closeTo(-0.2, 5), stride);
  // Legs do nothing in a seat, and nothing done there is saved up for later.
  expect(body.move).not.toHaveBeenCalled();
  expect(camera.position.x).toBeCloseTo(40);
  expect(camera.position.y).toBeCloseTo(-6);
  expect(camera.rotation.y).toBeCloseTo(0.1);
  expect(camera.rotation.z).toBeCloseTo(0.2);
  const modes = () =>
    emit.mock.calls
      .filter(([type]) => type === 'player:movement-mode-changed')
      .map(([, detail]) => (detail as { mode: string }).mode);
  expect(modes()).toEqual(['piloting']);

  aboard = false;
  held.clear();
  controller.setDown([4, 0, 6], 1.5, -0.1);
  frame(1);
  expect(feet).toEqual([4, 0, 6]);
  expect(camera.rotation.y).toBeCloseTo(1.5);
  expect(camera.rotation.z).toBe(0);
  expect(modes()).toEqual(['piloting', 'walking']);
});

it('can be saved by somebody who ducks in a vehicle that they walk about in', () => {
  const { controller, frame } = setup({
    ride: () => ({
      step: (_dt, yaw, pitch) => ({
        eye: [40, 1, -20] as Vec3,
        yaw,
        pitch,
        roll: 0,
        stale: false,
        mode: 'crouching' as const,
      }),
    }),
  });
  frame(1);
  expect(controller.movementMode).toBe('crouching');
  const provider = controller.saveProvider();
  expect(() => provider.parse(provider.capture())).not.toThrow();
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

it('slides along the end of the charted ground instead of walking off it', () => {
  const { controller, heightAt, body, held, frame, emit } = setup();
  heightAt.mockImplementation((...at: number[]) => ((at[1] ?? 0) < -5 ? null : 0));
  held.add('move_forward');
  frame(400);
  expect(body.position[2]).toBeGreaterThan(-4);
  expect(body.position[2]).toBeLessThan(-3);
  const told = () =>
    emit.mock.calls.filter(
      ([name, payload]) => name === 'ui:notification' && /charted/.test(JSON.stringify(payload)),
    );
  expect(told()).toHaveLength(1);
  // Leaning on it sideways still gets somewhere.
  held.add('move_right');
  const [x] = body.position;
  frame(60);
  expect(body.position[0]).toBeGreaterThan(x + 1);
  expect(told()).toHaveLength(1);
  controller.dispose();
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

it('teleports feet once, preserving aim and clearing jump, sprint and interpolation', () => {
  const {
    frame,
    pressed,
    look,
    held,
    emit,
    body,
    feet,
    camera,
    setFocus,
    teleport,
    controller,
    bus,
  } = setup({ toggleSprint: true });
  pressed.add('sprint');
  held.add('move_forward');
  look[0] = 100;
  frame();
  pressed.add('jump');
  frame();
  pressed.add('jump');
  frame(0);
  look[0] = 50;
  emit.mockClear();
  teleport([8, 0, 4]);
  controller.update(0, 0);
  expect(camera.position.toArray()).toEqual([8, 1.62, 4]);
  expect(camera.rotation.y).toBeCloseTo(-0.2);
  expect(setFocus).toHaveBeenLastCalledWith([8, 0, 4]);
  expect(emit).toHaveBeenCalledWith('player:movement-mode-changed', {
    previous: 'airborne',
    mode: 'walking',
  });
  expect(emit).not.toHaveBeenCalledWith('player:spawned', expect.anything());
  frame(2);
  expect(feet[1]).toBe(0);
  expect(controller.saveProvider().capture().mode).toBe('walking');
  controller.dispose();
  expect(bus.listenerCount('debug:teleport-requested')).toBe(0);
  teleport([4, 1, 3]);
  expect(body.teleport).toHaveBeenCalledTimes(1);
});

it('copies the request and suspends motion and old focus until the collider is ready', async () => {
  let finish!: (height: number) => void;
  const ready = new Promise<number>((resolve) => {
    finish = resolve;
  });
  const prepareGround = vi.fn(() => ready);
  const { teleport, body, setFocus, frame, held, camera, feet, controller } = setup({
    prepareGround,
  });
  const target: [number, number, number] = [20, 0, 3];
  held.add('crouch');
  frame();
  held.clear();
  body.move.mockClear();
  setFocus.mockClear();
  teleport(target);
  target[0] = 99;
  teleport([4, 0, 6]);
  frame(3);
  expect(prepareGround).toHaveBeenCalledExactlyOnceWith([20, 0, 3]);
  expect(body.move).not.toHaveBeenCalled();
  expect(setFocus).not.toHaveBeenCalled();
  expect(body.teleport).not.toHaveBeenCalled();
  finish(0);
  await ready;
  expect(feet).toEqual([20, 0, 3]);
  expect(camera.position.toArray()).toEqual([20, 1.05, 3]);
  expect(controller.saveProvider().capture().mode).toBe('crouching');
  expect(setFocus).toHaveBeenCalledExactlyOnceWith([20, 0, 3]);
  frame();
  expect(body.move).toHaveBeenCalledOnce();
});

it('rejects bad coordinates, buried feet and missing terrain without moving the body', () => {
  const { teleport, body, heightAt, frame } = setup();
  for (const x of [Infinity, NaN, 1e80]) teleport([x, 0, 0]);
  teleport([8, -2, 1]);
  heightAt.mockReturnValue(null);
  teleport([1, 0, 4]);
  expect(body.teleport).not.toHaveBeenCalled();
  frame();
  expect(body.move).toHaveBeenCalledOnce();
});

it('prepares evicted origin ground on failure and resumes at the old pose', async () => {
  const prepareGround = vi
    .fn<NonNullable<ControllerOptions['prepareGround']>>()
    .mockRejectedValueOnce(new Error('missing tile'))
    .mockResolvedValueOnce(0);
  const { teleport, body, heightAt, setFocus, frame, emit } = setup({ prepareGround });
  heightAt.mockReturnValueOnce(null);
  setFocus.mockClear();
  teleport([50, 0, 0]);
  await Promise.resolve();
  frame();
  expect(body.move).not.toHaveBeenCalled();
  expect(prepareGround).toHaveBeenLastCalledWith([1, 0, 10]);
  await Promise.resolve();
  expect(setFocus).toHaveBeenCalledExactlyOnceWith([1, 0, 10]);
  expect(emit).toHaveBeenCalledWith('ui:notification', expect.objectContaining({ kind: 'system' }));
  expect(body.teleport).not.toHaveBeenCalled();
  frame();
  expect(body.move).toHaveBeenCalledOnce();
});

it.each(['load', 'dispose', 'restore'])(
  'ignores pending teleport completion after %s',
  async (action) => {
    const { controller, teleport, frame, body } = setup({
      prepareGround: () => Promise.resolve(0),
    });
    teleport([30, 0, 0]);
    if (action === 'dispose') controller.dispose();
    if (action === 'load') {
      controller.setRelocating(true);
      teleport([40, 0, 0]);
    }
    if (action === 'restore') {
      const provider = controller.saveProvider();
      provider.restore(provider.capture());
      body.teleport.mockClear();
    }
    await Promise.resolve();
    expect(body.teleport).not.toHaveBeenCalled();
    frame();
    expect(body.move).toHaveBeenCalledTimes(action === 'restore' ? 1 : 0);
  },
);

it('keeps physics off missing ground after a double failure and allows retry', async () => {
  const prepareGround = vi
    .fn<NonNullable<ControllerOptions['prepareGround']>>()
    .mockRejectedValueOnce(new Error('destination'))
    .mockRejectedValueOnce(new Error('origin'))
    .mockResolvedValueOnce(0);
  const { teleport, body, frame, heightAt } = setup({ prepareGround });
  heightAt.mockReturnValue(null);
  teleport([30, 0, 4]);
  await Promise.resolve();
  await Promise.resolve();
  frame(4);
  expect(body.move).not.toHaveBeenCalled();
  heightAt.mockReturnValue(0);
  teleport([10, 0, 3]);
  await Promise.resolve();
  frame();
  expect(body.teleport).toHaveBeenCalledExactlyOnceWith([10, 0, 3]);
  expect(body.move).toHaveBeenCalledOnce();
});

it('only probes on intent, ascends a marked face and drops on release', () => {
  const { held, frame, raycast, feet, controller } = setup();
  held.add('move_forward');
  frame();
  expect(raycast).not.toHaveBeenCalled();
  raycast.mockReturnValue({
    point: [1, 0, 9.6],
    normal: [0, 0, 1],
    group: 'static',
    distance: 0.34,
    userData: 'climb_test',
  });
  held.add('jump');
  frame(12);
  const top = feet[1];
  expect(top).toBeGreaterThan(1.4 * 12 * dt);
  expect(top).toBeLessThan(2.2 * 12 * dt);
  expect(controller.saveProvider().capture().mode).toBe('climbing');
  held.clear();
  frame(2);
  expect(controller.saveProvider().capture().mode).toBe('airborne');
  expect(feet[1]).toBeLessThan(top);
});

it('climbs a cleft with rock on both sides, and not a single wall', () => {
  const { held, frame, raycast, feet, controller } = setup();
  held.add('move_forward');
  held.add('jump');
  let behind: number | null = 1.6;
  raycast.mockImplementation(([x, y, z], [, up, way], far) => {
    const distance = way < 0 ? 0.4 : (behind ?? Infinity);
    if (up || distance > far) return null;
    return {
      point: [x, y, z + way * distance],
      normal: [0, 0.2, -way],
      group: 'terrain',
      distance,
      userData: null,
    };
  });
  frame(12);
  expect(controller.saveProvider().capture().mode).toBe('climbing');
  const top = feet[1];
  expect(top).toBeGreaterThan(1.4 * 12 * dt);
  // Too wide to brace against.
  behind = 3;
  frame(2);
  expect(controller.saveProvider().capture().mode).toBe('airborne');
  expect(feet[1]).toBeLessThan(top);
});

it('rejects unmarked and glancing surfaces and respects blocked overhead motion', () => {
  const { held, frame, raycast, feet, controller } = setup();
  held.add('move_forward');
  held.add('jump');
  const hit = {
    point: [1, 0, 9.6],
    normal: [0, 0, 1],
    group: 'static',
    distance: 0.34,
    userData: 'climb_test',
  } as const;
  raycast.mockReturnValue({ ...hit, userData: null });
  frame();
  raycast.mockReturnValue({ ...hit, normal: [1, 0, 0] });
  frame();
  expect(feet[1]).toBe(0);
  raycast.mockReturnValue(hit);
  frame(50);
  expect(feet[1]).toBe(0.8);
  expect(controller.saveProvider().capture().mode).not.toBe('climbing');
});

it('goes where something that they hold on to takes them, looks round freely, and pays for no climb', () => {
  let to: Vec3 | null = null;
  const { controller, frame, feet, look, camera } = setup({
    clings: (now) => (to ? { ...now, eye: to } : null),
  });
  frame();
  const before = camera.rotation.y;
  let x = camera.position.x;
  for (let i = 0; i < 60; i++) {
    x += 0.1;
    to = [x, 0.8, 10];
    if (i === 30) look[0] = 40;
    frame();
    expect(controller.climb).toBe(0);
  }
  expect(feet[0]).toBeCloseTo(x);
  expect(camera.rotation.y).not.toBe(before);
  expect(controller.movementMode).toBe('swimming');
  // They let go of it, and are their own again.
  to = null;
  frame(30);
  expect(controller.movementMode).toBe('walking');
});

it('is slower on foot under something heavy, and jumps as far as ever', () => {
  let burden = 1;
  const { held, feet, frame } = setup({ burden: () => burden });
  held.add('move_forward');
  frame(60);
  const far = () => {
    const from = feet[2];
    frame(60);
    return Math.abs(feet[2] - from);
  };
  const free = far();
  burden = 0.8;
  frame(30);
  const loaded = far();
  expect(loaded / free).toBeCloseTo(0.8, 1);
});
