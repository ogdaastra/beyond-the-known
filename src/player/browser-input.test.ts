import { expect, it, vi } from 'vitest';
import { BrowserInput } from './browser-input';

function setup() {
  const clock = { frame: 0 };
  const view = new EventTarget();
  const doc = Object.assign(new EventTarget(), {
    defaultView: view,
    pointerLockElement: null as EventTarget | null,
    exitPointerLock: vi.fn(),
    /** Whether a dialog is open that leaves the player their legs. */
    querySelector: vi.fn((): object | null => null),
  });
  const canvas = Object.assign(new EventTarget(), {
    ownerDocument: doc,
    requestPointerLock: vi.fn(),
    focus: vi.fn(),
  });
  const input = new BrowserInput(canvas as unknown as HTMLCanvasElement, clock);
  const send = (type: string, fields: object) =>
    doc.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), fields));
  const down = (code: string, repeat = false) => send('keydown', { code, repeat });
  const up = (code: string) => send('keyup', { code });
  return { clock, doc, canvas, view, input, send, down, up };
}

it('preserves short taps for all readers for one frame and supports shared bindings', () => {
  const { input, clock, down, up } = setup();
  down('Space');
  up('Space');
  expect(input.isDown('jump')).toBe(false);
  expect(input.wasPressed('jump')).toBe(true);
  expect(input.wasPressed('swim_up')).toBe(true);
  expect(input.wasPressed('jump')).toBe(true);
  clock.frame++;
  expect(input.wasPressed('jump')).toBe(false);
});

it('tracks an action across alternate keys, ignoring repeats and additional held keys', () => {
  const { input, clock, down, up } = setup();
  down('KeyW');
  clock.frame++;
  down('KeyW', true);
  down('ArrowUp');
  up('KeyW');
  expect(input.isDown('move_forward')).toBe(true);
  expect(input.wasPressed('move_forward')).toBe(false);
  up('ArrowUp');
  expect(input.isDown('move_forward')).toBe(false);
});

it('copies rebindings, drops stale edges and leaves unmapped keys and shortcuts alone', () => {
  const { input, down, send } = setup();
  down('KeyE');
  const keys = ['KeyR'];
  input.rebind('interact', keys);
  keys.pop();
  expect(input.wasPressed('interact')).toBe(false);
  expect(input.isDown('interact')).toBe(false);
  expect(down('KeyE')).toBe(true);
  expect(send('keydown', { code: 'KeyR', metaKey: true })).toBe(true);
  expect(down('KeyR')).toBe(false);
  expect(input.wasPressed('interact')).toBe(true);
  input.rebind('interact', []);
  expect(input.isDown('interact')).toBe(false);
});

it('lets go of everything with the pointer, or of all but the legs under a dialog that walks', () => {
  const { input, canvas, doc, down } = setup();
  const lock = (target: EventTarget | null) => {
    doc.pointerLockElement = target;
    doc.dispatchEvent(new Event('pointerlockchange'));
  };
  lock(canvas);
  down('KeyW');
  down('KeyQ');
  doc.querySelector.mockReturnValue({});
  lock(null);
  expect(input.isDown('move_forward')).toBe(true);
  expect(input.isDown('scan')).toBe(false);
  lock(canvas);
  doc.querySelector.mockReturnValue(null);
  lock(null);
  expect(input.isDown('move_forward')).toBe(false);
});

it('locks on click, ignores the entry click and accumulates relative motion only while locked', () => {
  const { input, canvas, doc, clock, send } = setup();
  input.rebind('interact', ['Mouse0']);
  const move = () => send('mousemove', { movementX: 4, movementY: -3 });
  move();
  send('mousedown', { button: 0 });
  canvas.dispatchEvent(new Event('click'));
  expect(canvas.requestPointerLock).toHaveBeenCalledOnce();
  doc.pointerLockElement = canvas;
  send('pointerlockchange', {});
  expect(canvas.focus).toHaveBeenCalledExactlyOnceWith({ preventScroll: true });
  expect(input.wasPressed('interact')).toBe(false);
  send('mousemove', { clientX: 640, clientY: 360, movementX: -640, movementY: -360 });
  expect(input.lookDelta()).toEqual([0, 0]);
  move();
  move();
  expect(input.lookDelta()).toEqual([8, -6]);
  expect(input.lookDelta()).toEqual([8, -6]);
  clock.frame++;
  expect(input.lookDelta()).toEqual([0, 0]);
  move();
  expect(input.lookDelta()).toEqual([4, -3]);
  send('mousedown', { button: 0 });
  expect(input.isDown('interact')).toBe(true);
  doc.pointerLockElement = null;
  send('pointerlockchange', {});
  expect(input.isDown('interact')).toBe(false);
  expect(input.lookDelta()).toEqual([0, 0]);
  doc.pointerLockElement = canvas;
  move();
  expect(input.lookDelta()).toEqual([4, -3]);
});

it('clears held keys on blur and removes listeners on disposal', () => {
  const { input, canvas, doc, view, down } = setup();
  down('KeyW');
  view.dispatchEvent(new Event('blur'));
  down('KeyW', true);
  expect(input.isDown('move_forward')).toBe(false);
  doc.pointerLockElement = canvas;
  input.dispose();
  down('KeyE');
  expect(doc.exitPointerLock).toHaveBeenCalledOnce();
  expect(input.wasPressed('interact')).toBe(false);
});

it('leaves Backquote uncancelled for the engine tools window handler', () => {
  const { input, canvas, doc, down, up } = setup();
  expect(down('Backquote')).toBe(true);
  expect(input.wasPressed('debug_menu')).toBe(true);
  up('Backquote');
  doc.pointerLockElement = canvas;
  expect(down('Backquote')).toBe(true);
  expect(input.isDown('debug_menu')).toBe(true);
  expect(down('Space')).toBe(false);
});

it('takes the push of a thumb and the keys of a button, and never asks for the mouse', () => {
  const { input, canvas, clock, doc } = setup();
  vi.stubGlobal(
    'KeyboardEvent',
    class extends Event {
      code: string;
      constructor(type: string, { code, ...rest }: EventInit & { code: string }) {
        super(type, rest);
        this.code = code;
      }
    },
  );
  // Nothing in a test counts as done by hand, so it is said here.
  (input as unknown as { take(device: string): void }).take('touch');
  input.touch.move(0, 0.5);
  expect(input.amount('move_forward')).toBe(0.5);
  expect(input.amount('move_back')).toBe(0);
  input.touch.look(10, -5);
  expect(input.lookDelta()).toEqual([16, -8]);
  canvas.dispatchEvent(new Event('click'));
  expect(canvas.requestPointerLock).not.toHaveBeenCalled();
  // The view is in the page, so what it hears the page hears.
  canvas.addEventListener('keydown', (event) => {
    doc.dispatchEvent(Object.assign(new Event('keydown'), { code: (event as KeyboardEvent).code }));
  });
  input.touch.press(['jump', 'swim_up'], true);
  expect(input.wasPressed('jump')).toBe(true);
  expect(input.isDown('swim_up')).toBe(true);
  clock.frame++;
  (input as unknown as { take(device: string): void }).take('keys');
  expect(input.amount('move_forward')).toBe(0);
  vi.unstubAllGlobals();
});

it('asks before the page is closed under somebody who holds Ctrl to dive', () => {
  const { input, view, doc, canvas, down, up } = setup();
  const leaves = () => view.dispatchEvent(new Event('beforeunload', { cancelable: true }));
  // Not at a menu, where Ctrl and W is what they mean.
  down('ControlLeft');
  expect(leaves()).toBe(true);
  doc.pointerLockElement = canvas;
  expect(leaves()).toBe(false);
  // The game loads the page anew by itself, and never has to ask for that.
  up('ControlLeft');
  down('KeyW');
  expect(leaves()).toBe(true);
  input.rebind('swim_down', ['ControlRight']);
  down('ControlRight');
  expect(leaves()).toBe(false);
  input.dispose();
  expect(leaves()).toBe(true);
});

it('takes the mouse raw if they want that, and as usual where nobody can', async () => {
  const { input, canvas } = setup();
  input.requestPointerLock();
  expect(canvas.requestPointerLock).toHaveBeenLastCalledWith();
  input.rawMouse(true);
  canvas.requestPointerLock.mockImplementation((how?: object) =>
    how ? Promise.reject(new DOMException('No', 'NotSupportedError')) : Promise.resolve(),
  );
  input.requestPointerLock();
  expect(canvas.requestPointerLock).toHaveBeenLastCalledWith({ unadjustedMovement: true });
  await vi.waitFor(() => {
    expect(canvas.requestPointerLock).toHaveBeenLastCalledWith();
  });
});
