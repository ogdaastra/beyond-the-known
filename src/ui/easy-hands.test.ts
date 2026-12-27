import { beforeEach, expect, it } from 'vitest';
import { audioCueId, type GameEventMap, type GameServices, type InputAction } from '../contracts';
import { TypedEventBus } from '../core';
import { EasyHands } from './easy-hands';

let bus: TypedEventBus;
let hands: EasyHands;
let ease = { toggleRun: true, toggleCrouch: true, toggleHold: true };
const clock = { frame: 0, paused: false };
const down = new Set<InputAction>();
const pressed = new Set<InputAction>();

/** A frame, in which these keys are pressed and let go of again. */
const tap = (...actions: InputAction[]) => {
  clock.frame++;
  for (const action of actions) pressed.add(action);
  hands.update(1 / 60);
  pressed.clear();
};
const wait = (seconds: number) => {
  for (let i = 0; i < seconds * 60; i++) tap();
};
const face = (verb: string, more: { blocked?: boolean; scan?: string; target?: string } = {}) => {
  bus.emit('interaction:focus-changed', {
    target: 'thing',
    verb,
    ...more,
  } as GameEventMap['interaction:focus-changed']);
};

beforeEach(() => {
  bus = new TypedEventBus<GameEventMap>();
  ease = { toggleRun: true, toggleCrouch: true, toggleHold: true };
  down.clear();
  clock.paused = false;
  hands = new EasyHands(
    {
      isDown: (action) => down.has(action),
      amount: (action) => (down.has(action) ? 1 : 0),
      wasPressed: (action) => pressed.has(action),
      device: 'keys',
    },
    () => ease,
  );
  hands.init({ bus, clock } as unknown as GameServices);
});

it('leaves every key alone until somebody asks for it', () => {
  ease = { toggleRun: false, toggleCrouch: false, toggleHold: false };
  face('scan');
  tap('sprint', 'crouch', 'scan', 'glance', 'use_equipment');
  for (const action of ['sprint', 'crouch', 'scan', 'glance', 'use_equipment'] as const)
    expect(hands.keeps(action)).toBe(false);
});

it('runs from one press until they stand still', () => {
  down.add('move_forward');
  tap('sprint');
  wait(1);
  expect(hands.keeps('sprint')).toBe(true);
  down.clear();
  tap();
  expect(hands.keeps('sprint')).toBe(false);
});

it('stays low until the next press, through a pause, and gets up for the water', () => {
  tap('crouch');
  clock.paused = true;
  bus.emit('engine:paused', { paused: true });
  tap();
  clock.paused = false;
  tap();
  expect(hands.keeps('crouch')).toBe(true);
  tap('crouch');
  expect(hands.keeps('crouch')).toBe(false);
  tap('crouch');
  bus.emit('player:movement-mode-changed', {
    mode: 'swimming',
  } as GameEventMap['player:movement-mode-changed']);
  expect(hands.keeps('crouch')).toBe(false);
});

it('holds a key only where there is something to do with it, and until that is done', () => {
  tap('scan');
  expect(hands.keeps('scan')).toBe(false);
  face('scan');
  tap('scan');
  wait(1);
  expect(hands.keeps('scan')).toBe(true);
  // To look at something else is to let go of it.
  face('take', { target: 'other' });
  expect(hands.keeps('scan')).toBe(false);
  tap('interact');
  expect(hands.keeps('interact')).toBe(true);
  bus.emit('audio:cue', { cue: audioCueId('denied'), position: null });
  expect(hands.keeps('interact')).toBe(false);
  tap('interact');
  bus.emit('audio:cue', { cue: audioCueId('held_metal'), position: null });
  expect(hands.keeps('interact')).toBe(false);
  // A room that comes apart tells nobody. The builder is asked.
  face('open', { target: 'door' });
  tap('interact');
  expect(hands.keeps('interact')).toBe(false);
  let loose = true;
  hands.loosens = () => loose;
  tap('interact');
  expect(hands.keeps('interact')).toBe(true);
  loose = false;
  tap();
  expect(hands.keeps('interact')).toBe(false);
});

it('turns the view by the same amount however the frames fall', () => {
  const turn = (fps: number) => {
    let sum = 0;
    down.add('look_right');
    for (let i = 0; i < fps; i++) {
      clock.frame++;
      hands.update(1 / fps);
      // The game asks more than once in a frame, and gets the same answer.
      expect(hands.turn[0]).toBe(hands.turn[0]);
      sum += hands.turn[0];
    }
    down.clear();
    tap();
    return sum;
  };
  const [slow, fast] = [turn(30), turn(120)];
  expect(slow).toBeGreaterThan(400);
  expect(Math.abs(slow - fast)).toBeLessThan(slow * 0.05);
  tap();
  expect(hands.turn[0]).toBe(0);
});

it('holds their breath from one press to the next, or until they gasp', () => {
  const held = () => hands.keeps('hold_breath');
  tap('hold_breath');
  wait(2);
  expect(held()).toBe(true);
  tap('hold_breath');
  expect(held()).toBe(false);
  tap('hold_breath');
  bus.emit('player:breath-held', { held: false, lost: true, used: 1 });
  expect(held()).toBe(false);
  // Something has opened their eyes, and they do not shut again by themselves.
  tap('close_eyes');
  wait(2);
  expect(hands.keeps('close_eyes')).toBe(true);
  bus.emit('player:eyes-changed', { shut: false });
  expect(hands.keeps('close_eyes')).toBe(false);
  // At the controls the same key is for the motors.
  bus.emit('player:movement-mode-changed', { mode: 'piloting', previous: 'diving' });
  tap('hold_breath', 'quiet');
  expect(held()).toBe(false);
  expect(hands.keeps('quiet')).toBe(true);
});
