import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { keyName, PAD_BUTTONS } from '../core';
import { BrowserInput } from './browser-input';
import { shape, square } from './gamepad';

class Key extends Event {
  readonly code: string;
  constructor(type: string, { code, ...rest }: KeyboardEventInit) {
    super(type, rest);
    this.code = code ?? '';
  }
}
beforeEach(() => vi.stubGlobal('KeyboardEvent', Key));
afterEach(() => vi.unstubAllGlobals());

/** A page with one controller on it, which the test moves and then draws a frame. */
function setup() {
  const clock = { frame: 0 };
  const buttons = PAD_BUTTONS.map(() => ({ pressed: false, value: 0 }));
  const axes = [0, 0, 0, 0];
  const pads = [{ connected: true, mapping: 'standard', buttons, axes }];
  let next: ((now: number) => void) | undefined;
  let now = 0;
  const view = Object.assign(new EventTarget(), {
    navigator: { getGamepads: () => pads },
    requestAnimationFrame: (run: typeof next) => {
      next = run;
      return 1;
    },
    cancelAnimationFrame: vi.fn(),
  });
  const dialog = Object.assign(new EventTarget(), { walk: false, hasAttribute: () => dialog.walk });
  let open = false;
  const doc = Object.assign(new EventTarget(), {
    defaultView: view,
    pointerLockElement: null,
    activeElement: null,
    hasFocus: () => true,
    querySelector: () => (open ? dialog : null),
  });
  Object.assign(view, { document: doc });
  const canvas = Object.assign(new EventTarget(), { ownerDocument: doc });
  // What the page hears of the canvas, it hears by bubbling.
  for (const type of ['keydown', 'keyup'])
    canvas.addEventListener(type, (event) => {
      doc.dispatchEvent(
        new Key(type, { code: String(Reflect.get(event, 'code')), cancelable: true }),
      );
    });
  Object.assign(doc, { body: canvas });
  const menu = { wantsStick: false, press: vi.fn(() => open), scroll: vi.fn() };
  const changed = vi.fn();
  const input = new BrowserInput(canvas as unknown as HTMLCanvasElement, clock, { menu, changed });
  const draw = (ms = 16) => {
    clock.frame++;
    next?.((now += ms));
  };
  const hold = (code: string, value = 1) => {
    const at = PAD_BUTTONS.findIndex(([each]) => each === code);
    buttons[at] = { pressed: value > 0, value };
  };
  const show = (now: boolean, walk = false) => {
    open = now;
    dialog.walk = walk;
  };
  return { input, axes, pads, hold, draw, show, menu, changed };
}

it('leaves a resting stick alone, and gives a corner of it both ways in full', () => {
  expect(shape(0.1, -0.12)).toEqual([0, 0]);
  expect(Math.hypot(...shape(0.9, 0.9))).toBeCloseTo(1);
  const [x, y] = square(shape(0.71, 0.71));
  expect([x, y]).toEqual([expect.closeTo(1), expect.closeTo(1)]);
  // A thumb that is a little off is still going straight on.
  expect(square([0.1, 1])[0]).toBe(0);
});

it('presses, holds and lets go of whatever the buttons are bound to', () => {
  const { input, hold, draw, changed } = setup();
  draw();
  expect(input.device).toBe('keys');
  hold('PadA');
  draw();
  expect(changed).toHaveBeenCalledWith('pad');
  expect(input.wasPressed('jump')).toBe(true);
  expect(input.isDown('swim_up')).toBe(true);
  draw();
  expect(input.wasPressed('jump')).toBe(false);
  expect(input.isDown('jump')).toBe(true);
  hold('PadA', 0);
  draw();
  expect(input.isDown('jump')).toBe(false);
  // A trigger that is only touched is not pulled.
  hold('PadLT', 0.2);
  draw();
  expect(input.isDown('scan')).toBe(false);
  hold('PadLT', 0.9);
  draw();
  expect(input.isDown('scan')).toBe(true);
});

it('walks as far as the stick is pushed, and turns the view with time and not with frames', () => {
  const { input, axes, draw } = setup();
  draw();
  axes[1] = -0.55;
  draw();
  expect(input.amount('move_forward')).toBeCloseTo(0.49, 1);
  expect(input.amount('move_back')).toBe(0);
  axes[2] = 1;
  draw(10);
  const [slow] = input.stickDelta();
  draw(20);
  expect(input.stickDelta()[0]).toBeCloseTo(slow * 2);
  expect(slow).toBeCloseTo(14);
});

it('does nothing for a worn stick on a pad that nobody has picked up', () => {
  const { input, axes, draw, changed } = setup();
  axes[0] = 0.24;
  axes[2] = 0.22;
  draw();
  draw();
  expect(changed).not.toHaveBeenCalled();
  expect(input.amount('move_right')).toBe(0);
  expect(input.stickDelta()).toEqual([0, 0]);
});

it('keeps running after one click until they stand still or click again', () => {
  const { input, axes, hold, draw } = setup();
  const click = () => {
    hold('PadLS');
    draw();
    hold('PadLS', 0);
    draw();
  };
  axes[1] = -1;
  draw();
  click();
  expect(input.isDown('sprint')).toBe(true);
  click();
  expect(input.isDown('sprint')).toBe(false);
  click();
  axes[1] = 0;
  draw();
  expect(input.isDown('sprint')).toBe(false);
});

it('leaves an open menu the buttons, and the wrist leaves the player the stick', () => {
  const { input, axes, hold, draw, show, menu } = setup();
  axes[1] = -1;
  draw();
  show(true);
  hold('PadA');
  hold('PadDown');
  draw();
  expect(menu.press).toHaveBeenCalledWith('PadA', false);
  expect(input.isDown('jump')).toBe(false);
  expect(input.amount('move_forward')).toBe(0);
  for (let i = 0; i < 30; i++) draw();
  expect(menu.press).toHaveBeenCalledWith('PadDown', true);
  expect(menu.press).not.toHaveBeenCalledWith('PadA', true);
  show(true, true);
  expect(input.amount('move_forward')).toBe(1);
  // The button that shut it does not also jump.
  show(false);
  draw();
  expect(input.isDown('jump')).toBe(false);
});

it('stops the game when the only controller goes', () => {
  const { input, pads, hold, draw } = setup();
  hold('PadLT');
  draw();
  pads.length = 0;
  draw();
  expect(input.isDown('scan')).toBe(false);
  expect(input.wasPressed('pause')).toBe(true);
  expect(input.device).toBe('keys');
});

it('turns the motors of the pad in their hands, and of nothing on the table', async () => {
  const { input, pads, hold, draw } = setup();
  const playEffect = vi.fn(() => Promise.resolve('complete'));
  const reset = vi.fn(() => Promise.reject(new Error('gone')));
  Object.assign(pads[0] ?? {}, {
    vibrationActuator: { effects: ['trigger-rumble'], playEffect, reset },
  });
  draw();
  input.shake(0.5, 0.2, 0.1);
  expect(playEffect).not.toHaveBeenCalled();
  hold('PadA');
  draw();
  input.shake(0.5, 0.2, 0.1);
  expect(playEffect).toHaveBeenCalledWith(
    'trigger-rumble',
    expect.objectContaining({ strongMagnitude: 0.5, weakMagnitude: 0.2, rightTrigger: 0.1 }),
  );
  Object.assign(pads[0] ?? {}, { vibrationActuator: { playEffect, reset } });
  input.shake(2, 0);
  expect(playEffect).toHaveBeenLastCalledWith(
    'dual-rumble',
    expect.objectContaining({ strongMagnitude: 1 }),
  );
  // A pad that is taken away meanwhile is nobody's trouble.
  input.shake(0, 0);
  expect(reset).toHaveBeenCalledOnce();
  await Promise.resolve();
});

it('gives the bumpers, triggers and the left stick to whoever flies, and takes them back', () => {
  const { input, axes, hold, draw } = setup();
  draw();
  input.arrange(true);
  for (const code of ['PadRB', 'PadLB', 'PadLT', 'PadRT']) hold(code);
  axes[0] = 1;
  axes[1] = 1;
  draw();
  for (const action of ['throttle_up', 'throttle_down', 'yaw_left', 'yaw_right'] as const)
    expect(input.amount(action)).toBe(1);
  expect([input.amount('roll_right'), input.amount('pitch_up')]).toEqual([1, 1]);
  for (const action of ['quiet', 'glance', 'scan', 'use_equipment', 'move_back'] as const)
    expect(input.isDown(action)).toBe(false);
  // A trigger counts for as much as it is squeezed.
  hold('PadLT', 0.3);
  draw();
  expect(input.amount('yaw_left')).toBeGreaterThan(0.15);
  expect(input.amount('yaw_left')).toBeLessThan(0.35);
  // Out of the seat, a trigger that is still held is not a tool.
  input.arrange(false);
  draw();
  for (const action of ['use_equipment', 'quiet', 'glance'] as const)
    expect(input.isDown(action)).toBe(false);
  expect(input.amount('move_back')).toBe(1);
  expect(input.amount('roll_right')).toBe(0);
});

it('looks from outside on a click of the right stick, and scans while it is held in', () => {
  const { input, hold, draw } = setup();
  draw();
  input.arrange(true);
  hold('PadRS');
  for (let i = 0; i < 4; i++) draw();
  expect(input.isDown('outside_view')).toBe(false);
  hold('PadRS', 0);
  draw();
  expect(input.wasPressed('outside_view')).toBe(true);
  expect(input.isDown('scan')).toBe(false);
  draw();
  hold('PadRS');
  for (let i = 0; i < 20; i++) draw();
  expect(input.isDown('scan')).toBe(true);
  hold('PadRS', 0);
  draw();
  expect(input.isDown('scan')).toBe(false);
  expect(input.isDown('outside_view')).toBe(false);
  expect(input.wasPressed('outside_view')).toBe(false);
  // What it says on the screen follows, and what is kept in the settings does not.
  expect(keyName(input, 'scan')).toBe('RS');
  expect(keyName(input, 'glance')).toBe('D-pad →');
  expect(input.bindings().scan).toContain('PadLT');
  input.arrange(false);
  expect(keyName(input, 'scan')).toBe('LT');
});

const both = (hold: (code: string, value?: number) => void, value?: number) => {
  hold('PadLS', value);
  hold('PadRS', value);
};

it('takes both sticks pushed in for a button of its own, and for nothing that either of them does', () => {
  const { input, axes, hold, draw } = setup();
  const others = () =>
    (['sprint', 'whistle', 'outside_view', 'scan'] as const).some(
      (action) => input.isDown(action) || input.wasPressed(action),
    );
  const names = () => keyName(input, 'close_eyes');
  axes[1] = -1;
  draw();
  expect(names()).toBe('LS + RS');
  for (const flying of [false, true]) {
    input.arrange(flying);
    // Two thumbs are never quite together, and either of them may be the first one.
    for (const [first, second] of [
      ['PadLS', 'PadRS'],
      ['PadRS', 'PadLS'],
    ] as const) {
      hold(first);
      for (let n = 0; n < 4; n++) {
        draw();
        expect(others()).toBe(false);
      }
      hold(second);
      for (let n = 0; n < 40; n++) {
        draw();
        expect(input.isDown('close_eyes')).toBe(true);
        expect(others()).toBe(false);
      }
      hold(first, 0);
      draw();
      expect(input.isDown('close_eyes')).toBe(false);
      hold(second, 0);
      for (let n = 0; n < 20; n++) {
        draw();
        expect(others()).toBe(false);
      }
    }
  }
});

it('lets a slow second thumb join, but not a whistle on the run', () => {
  const { input, axes, hold, draw } = setup();
  const wait = (frames: number) => {
    for (let n = 0; n < frames; n++) draw();
  };
  draw();
  hold('PadRS');
  wait(12);
  expect(input.isDown('whistle')).toBe(true);
  hold('PadLS');
  draw();
  expect(input.isDown('whistle')).toBe(false);
  expect(input.isDown('close_eyes')).toBe(true);
  both(hold, 0);
  wait(12);
  axes[1] = -1;
  hold('PadLS');
  wait(50);
  expect(input.isDown('sprint')).toBe(true);
  hold('PadRS');
  wait(10);
  expect(input.isDown('close_eyes')).toBe(false);
  expect(input.isDown('whistle')).toBe(true);
  expect(input.isDown('sprint')).toBe(true);
});

it('still has the shortest click of one stick, for as long as it was', () => {
  const { input, hold, draw } = setup();
  draw();
  hold('PadRS');
  draw();
  hold('PadRS', 0);
  let seen = 0;
  for (let n = 0; n < 20; n++) {
    draw();
    if (input.isDown('whistle')) seen++;
  }
  expect(seen).toBeGreaterThan(0);
  expect(seen).toBeLessThan(4);
});
