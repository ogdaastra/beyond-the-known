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
  };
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
    },
    { set: () => undefined } as unknown as FlowVoice,
  );
  own.init({
    content: { bundle: {} },
    bus: { on: () => () => undefined },
    clock: { paused: false },
    audio: { play: (cue: string) => (heard.push(cue), null) },
    render: {},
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
  return { state, frame, hups };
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
