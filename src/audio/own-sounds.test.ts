import type { Vector3 } from 'three';
import { expect, it } from 'vitest';
import type { GameServices, MovementMode, Vec3 } from '../contracts';
import type { FlowVoice } from './flow-voice';
import { OwnSounds } from './own-sounds';

const STEP = 1 / 30;

function explorer() {
  const heard: string[] = [];
  const state = {
    mode: 'walking' as MovementMode,
    masked: false,
    pressed: false,
    y: 2,
    yaw: 0,
    fear: 0,
    struck: Infinity,
  };
  const listeners = new Map<string, (event: never) => void>();
  const position = { x: 0, y: state.y, z: 0 };
  const own = new OwnSounds(
    {
      mode: () => state.mode,
      floor: () => 'deck',
      onLadder: () => false,
      aboard: () => false,
      masked: () => state.masked,
      moves: () => null,
      lamp: () => false,
      scan: () => 0,
      within: (): Vec3 => [position.x, state.y, position.z],
      nerves: () => state,
    },
    { set: () => undefined } as unknown as FlowVoice,
  );
  own.init({
    content: { bundle: {} },
    bus: {
      on: (name: string, listener: (event: never) => void) => {
        listeners.set(name, listener);
        return () => undefined;
      },
    },
    clock: { paused: false },
    audio: { play: (cue: string) => (heard.push(cue), null) },
    render: {
      camera: {
        getWorldDirection: (to: Vector3) => to.set(Math.sin(state.yaw), 0, Math.cos(state.yaw)),
      },
    },
    world: { sampleWater: () => ({ depth: 0 }) },
    input: { wasPressed: (action: string) => action === 'jump' && state.pressed },
  } as unknown as GameServices);
  /** One frame, having risen at so many metres a second. */
  const frame = (rise = 0, pressed = false) => {
    state.y += rise * STEP;
    state.pressed = pressed;
    own.update(STEP);
  };
  frame();
  frame();
  const hups = () => heard.filter((cue) => cue.startsWith('jump_hup'));
  const run = (seconds: number) => {
    for (let t = 0; t < seconds; t += STEP) frame();
  };
  const shelter = (inside: boolean) => {
    listeners.get('shelter:changed')?.({ inside, powered: true } as never);
  };
  return { state, frame, hups, heard, run, shelter };
}

it('says hup once for a jump, and into the mask when that is on', () => {
  const { state, frame, hups } = explorer();
  frame(0, true);
  state.mode = 'airborne';
  frame(5);
  frame(4.5, true);
  frame(4);
  expect(hups()).toEqual(['jump_hup']);

  state.mode = 'walking';
  state.masked = true;
  frame();
  frame(5, true);
  expect(hups()).toEqual(['jump_hup', 'jump_hup_mask']);
});

it('says nothing without a jump, or with a key that lifts nobody', () => {
  const { state, frame, hups } = explorer();
  state.mode = 'airborne';
  frame(5);
  state.mode = 'walking';
  frame(0, true);
  for (let i = 0; i < 20; i++) frame();
  state.mode = 'swimming';
  frame(3, true);
  state.mode = 'climbing';
  frame(3, true);
  expect(hups()).toEqual([]);
});

it('swallows now and then while they are afraid, and never while they are chased', () => {
  const { state, heard, run } = explorer();
  const swallows = () => heard.filter((cue) => cue.startsWith('swallow')).length;
  run(60);
  expect(swallows()).toBe(0);
  state.fear = 0.8;
  run(10);
  expect(swallows()).toBe(1);
  run(90);
  expect(swallows()).toBeGreaterThan(2);
  expect(swallows()).toBeLessThan(8);
  const before = swallows();
  state.struck = 3;
  run(60);
  expect(swallows()).toBe(before);
  // It is put into words again only after a long while.
  expect(heard.filter((cue) => cue === 'swallow')).toHaveLength(1);
});

it('breathes out at home after a fright or a long time away, and not after a step outside', () => {
  const { state, heard, run, shelter } = explorer();
  const sighs = () => heard.filter((cue) => cue === 'sigh_out').length;
  run(20);
  shelter(true);
  run(5);
  expect(sighs()).toBe(0);
  shelter(false);
  state.fear = 0.9;
  run(5);
  state.fear = 0;
  run(5);
  shelter(true);
  run(1);
  expect(sighs()).toBe(0);
  run(4);
  expect(sighs()).toBe(1);
  shelter(false);
  run(150);
  shelter(true);
  run(5);
  expect(sighs()).toBe(2);
});

it('is heard in its suit when it whips round, and not when it looks about', () => {
  const { state, frame, heard } = explorer();
  const cloth = () => heard.filter((cue) => cue === 'suit_shift').length;
  const turn = (radians: number, seconds: number) => {
    const frames = Math.round(seconds / STEP);
    for (let i = 0; i < frames; i++) {
      state.yaw += radians / frames;
      frame();
    }
  };
  turn(2 * Math.PI, 6);
  expect(cloth()).toBe(0);
  turn(Math.PI, 0.3);
  expect(cloth()).toBe(1);
  // Not each time, however restless they are.
  for (let i = 0; i < 6; i++) turn(i % 2 ? Math.PI : -Math.PI, 0.5);
  expect(cloth()).toBe(1);
  turn(0, 25);
  state.mode = 'swimming';
  turn(Math.PI, 0.3);
  expect(cloth()).toBe(1);
});
