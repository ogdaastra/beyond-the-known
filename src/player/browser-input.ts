import type { GameClock, InputAction, InputDevice, InputService, Vec2 } from '../contracts';
import { BESIDE, MENU, onPad } from '../core';
import { DEFAULT_BINDINGS } from './default-bindings';
import { Gamepads, type PadMenu } from './gamepad';

const actions = Object.keys(DEFAULT_BINDINGS) as InputAction[];
const still: Vec2 = [0, 0];
/** What the legs do. Something held in one hand can be looked at while they go on. */
const legs: readonly InputAction[] = [
  'move_forward',
  'move_back',
  'move_left',
  'move_right',
  'sprint',
  'swim_up',
  'swim_down',
];
/** Keys that belong to the control that has them, wherever it is. */
const controls = /^(Enter|NumpadEnter|Space|Tab|Arrow\w+|Escape|Pad\w+)$/;
/** The way that the left stick is pushed for each of these, right and forward. */
const ways: Partial<Record<InputAction, readonly [axis: 0 | 1, sign: 1 | -1]>> = {
  move_right: [0, 1],
  move_left: [0, -1],
  move_forward: [1, 1],
  move_back: [1, -1],
};
/** A stick counts as a key that is held from here on. */
const HELD = 0.4;
/** A hand on the desk moves the mouse a little. More pixels than this at once are meant. */
const NUDGE = 3;
/** Nor does a worn stick on a pad that lies on the desk count, short of these. */
const PUSH = 0.4;
const SWEEP = 160;

export interface PadOptions {
  readonly menu?: PadMenu;
  readonly changed?: (device: InputDevice) => void;
}

/** Events between ticks belong to the next frame. Every reader sees the same edges and look. */
export class BrowserInput implements InputService {
  private readonly layout = { ...DEFAULT_BINDINGS };
  private readonly held = new Set<string>();
  private readonly pressed = new Map<InputAction, number>();
  private readonly delta: [number, number] = [0, 0];
  private motionFrame = -1;
  private firstMotion = true;
  private readonly turned: [number, number] = [0, 0];
  private turnedFrame = -1;
  private readonly pads: Gamepads | null = null;
  private hands: InputDevice = 'keys';
  /** The button of a pad that keeps them running after it is let go. */
  private running: string | null = null;
  private readonly listeners = new AbortController();

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly clock: Pick<GameClock, 'frame'>,
    private readonly pad: PadOptions = {},
  ) {
    const doc = canvas.ownerDocument;
    const options = { signal: this.listeners.signal };
    canvas.addEventListener(
      'click',
      () => {
        // The mouse is a pointer for as long as something hangs there to be pointed at.
        if (!doc.querySelector(BESIDE)) this.requestPointerLock();
      },
      options,
    );
    doc.addEventListener(
      'pointerlockchange',
      () => {
        if (!this.pointerLocked) {
          this.release();
          return;
        }
        // Closing the pause menu restores focus to its button. Hand keyboard
        // input back to the view only after the browser actually grants lock.
        canvas.tabIndex = -1;
        canvas.focus({ preventScroll: true });
      },
      options,
    );
    doc.defaultView?.addEventListener(
      'blur',
      () => {
        this.reset();
      },
      options,
    );
    doc.addEventListener(
      'visibilitychange',
      () => {
        if (doc.hidden) this.reset();
      },
      options,
    );
    // Before anybody else, so that whatever this opens already has the right names on it.
    const keys = { ...options, capture: true };
    const byHand = (event: Event) => {
      if (event.isTrusted) this.take('keys');
    };
    for (const kind of ['keydown', 'mousedown']) doc.addEventListener(kind, byHand, keys);
    doc.addEventListener(
      'mousemove',
      (event) => {
        if (Math.hypot(event.movementX, event.movementY) > NUDGE) byHand(event);
      },
      keys,
    );
    doc.addEventListener(
      'keydown',
      (event) => {
        // Leave controls, editable elements and browser shortcuts to the UI.
        if (
          event.defaultPrevented ||
          event.isComposing ||
          event.metaKey ||
          event.altKey ||
          // Escape restores focus to the field's pause button. Its native
          // activation keys still belong to it, but movement and tools work again.
          (event.target !== doc &&
            event.target !== doc.body &&
            event.target !== canvas &&
            !this.walks(event) &&
            !(
              event.target instanceof HTMLButtonElement &&
              event.target.hasAttribute('data-game-input') &&
              event.code !== 'Enter' &&
              event.code !== 'NumpadEnter' &&
              event.code !== 'Space' &&
              event.code !== 'Tab'
            ))
        )
          return;
        if (event.ctrlKey && !this.pointerLocked && !event.code.startsWith('Control')) return;
        // Without the pointer in the view, Tab goes round the controls on the page.
        if (event.code === 'Tab' && !this.pointerLocked) return;
        // An open dialog closes with Escape, wherever in it the focus is.
        if (event.code === 'Escape' && doc.querySelector('dialog[open]')) return;
        if (!actions.some((action) => this.layout[action].includes(event.code))) return;
        // Engine tools listen on window and ignore already-cancelled key events.
        if (!this.layout.debug_menu.includes(event.code)) event.preventDefault();
        if (!event.repeat) this.press(event.code);
      },
      options,
    );
    doc.addEventListener('keyup', (event) => this.held.delete(event.code), options);
    doc.addEventListener(
      'mousemove',
      (event) => {
        // A dialog has the pointer from the moment it opens, which is a little before the lock ends.
        if (!this.pointerLocked || doc.querySelector(MENU)) return;
        if (this.firstMotion) {
          // Chromium can report a warp to (0, 0) when acquiring lock.
          this.firstMotion = false;
          if (event.movementX === -event.clientX && event.movementY === -event.clientY) return;
        }
        if (this.motionFrame !== clock.frame) {
          this.delta[0] = this.delta[1] = 0;
          this.motionFrame = clock.frame;
        }
        this.delta[0] += event.movementX;
        this.delta[1] += event.movementY;
      },
      options,
    );
    doc.addEventListener(
      'mousedown',
      (event) => {
        if (this.pointerLocked) this.press('Mouse' + String(event.button));
      },
      options,
    );
    doc.addEventListener(
      'mouseup',
      (event) => {
        this.held.delete('Mouse' + String(event.button));
        // The ones at the side would leave the page.
        if (this.pointerLocked && event.button > 2) event.preventDefault();
      },
      options,
    );
    canvas.addEventListener(
      'contextmenu',
      (event) => {
        if (this.pointerLocked) event.preventDefault();
      },
      options,
    );
    if (doc.defaultView) this.pads = this.listen(doc.defaultView);
  }

  /**
   * The buttons of a pad come in as keys do, with codes of their own. So whatever listens for the
   * key of an action, such as a menu that shuts on the key that opened it, knows them as well.
   */
  private listen(view: Window): Gamepads {
    const { canvas, pad } = this;
    const doc = canvas.ownerDocument;
    const send = (type: 'keydown' | 'keyup', code: string) => {
      const open = doc.querySelector(MENU);
      const inside = open && doc.activeElement?.closest(MENU) ? doc.activeElement : open;
      const event = new KeyboardEvent(type, { code, bubbles: true, cancelable: true });
      (inside ?? canvas).dispatchEvent(event);
    };
    return new Gamepads(
      view,
      {
        down: (code, again) => {
          this.take('pad');
          const { menu } = pad;
          const stick = !onPad(code);
          if (stick && !menu?.wantsStick) return;
          if (menu?.press(code, again) || stick || again) return;
          if (this.running === code) {
            this.running = null;
            this.held.delete(code);
            return;
          }
          send('keydown', code);
        },
        up: (code) => {
          if (this.layout.sprint.includes(code) && this.held.has(code) && this.onTheirWay())
            this.running = code;
          else send('keyup', code);
        },
        look: (dx, dy, dt) => {
          const meant =
            Math.hypot(dx, dy) > SWEEP * dt ||
            !!this.pads?.move.some((far) => Math.abs(far) > PUSH);
          if (meant) this.take('pad');
          else if (this.hands !== 'pad') return;
          if (this.running && !this.onTheirWay()) {
            this.held.delete(this.running);
            this.running = null;
          }
          if (doc.querySelector(MENU)) {
            if (dx || dy) pad.menu?.scroll(dx, dy, dt);
            return;
          }
          if (this.turnedFrame !== this.clock.frame) {
            this.turned[0] = this.turned[1] = 0;
            this.turnedFrame = this.clock.frame;
          }
          this.turned[0] += dx;
          this.turned[1] += dy;
        },
        gone: () => {
          // It ran out of charge, or fell off the sofa. Nothing should happen to them meanwhile.
          if (this.hands !== 'pad') return;
          const [pause = ''] = this.layout.pause;
          if (!doc.querySelector(MENU)) send('keydown', pause);
          this.take('keys');
        },
      },
      this.listeners.signal,
    );
  }

  /** A stick cannot be pushed and clicked for long, so a click lasts for as long as they move. */
  private onTheirWay(): boolean {
    return legs.some((action) => action !== 'sprint' && this.amount(action) > 0);
  }

  private take(device: InputDevice): void {
    if (this.hands === device) return;
    this.hands = device;
    this.pad.changed?.(device);
  }

  /** How far the left stick is pushed the way of an action. A dialog may have the use of it. */
  private push(action: InputAction): number {
    const way = ways[action];
    if (!way || !this.pads || this.hands !== 'pad') return 0;
    const far = this.pads.move[way[0]] * way[1];
    if (far <= 0) return 0;
    const open = this.canvas.ownerDocument.querySelector(MENU);
    return !open || open.hasAttribute('data-walk') ? far : 0;
  }

  /** A dialog marked with `data-walk` has the pointer and leaves the player their legs. */
  private walks({ target, code }: KeyboardEvent): boolean {
    return (
      target instanceof Element &&
      !!target.closest('[data-walk]') &&
      !target.closest('select, textarea, input:not([type="checkbox"], [type="range"])') &&
      // One that hangs beside them takes nothing from them but the mouse.
      (target.closest(BESIDE)
        ? code === 'Space' || !controls.test(code)
        : !controls.test(code) && legs.some((action) => this.layout[action].includes(code)))
    );
  }

  /** The pointer is gone. Whoever is on their way stays on it when their legs are still theirs. */
  private release(): void {
    const kept = this.canvas.ownerDocument.querySelector('[data-walk]')
      ? [...this.held].filter((code) => legs.some((action) => this.layout[action].includes(code)))
      : [];
    this.reset();
    for (const code of kept) this.held.add(code);
  }

  get pointerLocked(): boolean {
    return this.canvas.ownerDocument.pointerLockElement === this.canvas;
  }

  requestPointerLock(): void {
    if (this.pointerLocked || this.listeners.signal.aborted) return;
    try {
      // Older browsers return void. A denied request can be retried on the next click.
      void Promise.resolve(this.canvas.requestPointerLock()).catch(() => undefined);
    } catch {
      // Unsupported or disallowed in this document.
    }
  }

  private press(code: string): void {
    for (const action of actions) {
      if (this.layout[action].includes(code) && !this.isDown(action))
        this.pressed.set(action, this.clock.frame);
    }
    this.held.add(code);
  }

  isDown(action: InputAction): boolean {
    for (const code of this.layout[action]) if (this.held.has(code)) return true;
    return this.push(action) > HELD;
  }

  amount(action: InputAction): number {
    for (const code of this.layout[action]) if (this.held.has(code)) return 1;
    return this.push(action);
  }

  get device(): InputDevice {
    return this.hands;
  }

  wasPressed(action: InputAction): boolean {
    return this.pressed.get(action) === this.clock.frame;
  }

  lookDelta(): Vec2 {
    return this.motionFrame === this.clock.frame ? this.delta : still;
  }

  stickDelta(): Vec2 {
    return this.turnedFrame === this.clock.frame ? this.turned : still;
  }

  bindings(): Readonly<Record<InputAction, readonly string[]>> {
    return this.layout;
  }

  rebind(action: InputAction, codes: readonly string[]): void {
    this.layout[action] = [...new Set(codes)];
    this.pressed.delete(action);
  }

  private reset(): void {
    this.held.clear();
    this.pressed.clear();
    this.motionFrame = this.turnedFrame = -1;
    this.running = null;
    this.firstMotion = true;
  }

  dispose(): void {
    this.listeners.abort();
    this.reset();
    if (this.pointerLocked) this.canvas.ownerDocument.exitPointerLock();
  }
}
