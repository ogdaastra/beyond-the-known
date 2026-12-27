import { PerspectiveCamera } from 'three';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { SurveyGear } from './gear';

const clock = { paused: false };
const camera = new PerspectiveCamera();
let pressed = false;
let belt = 0;
let gear: SurveyGear;

/** One frame at this height, with the lamp key pressed or not. True while the lamp burns. */
const frame = (height: number, press = false) => {
  camera.position.y = height;
  pressed = press;
  gear.update(1 / 60);
  return !!gear.shining;
};

beforeEach(() => {
  vi.stubGlobal('document', { createElement: () => ({ toggleAttribute: () => false }) });
  clock.paused = false;
  belt = 0;
  gear = new SurveyGear({} as HTMLElement, () => belt);
  gear.light = true;
  Object.assign(gear, { camera, clock, input: { wasPressed: () => pressed } });
});
afterEach(() => {
  vi.unstubAllGlobals();
});

it('leaves the lamp as it was, however often they dive', () => {
  for (const metres of [0, 34]) {
    belt = metres;
    for (const height of [2, -1, -30, 2, -30]) expect(frame(height)).toBe(false);
    expect(frame(-30, true)).toBe(true);
    for (const height of [-30, 2, -30]) expect(frame(height)).toBe(true);
    expect(frame(-30, true)).toBe(false);
    for (const height of [-30, 2, -30]) expect(frame(height)).toBe(false);
  }
});

it('does not remember a press from before there was a lamp, or while the game is paused', () => {
  gear.light = false;
  expect(frame(-30, true)).toBe(false);
  gear.light = true;
  expect(frame(-30)).toBe(false);
  clock.paused = true;
  expect(frame(-30, true)).toBe(false);
});
