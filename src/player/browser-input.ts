import type { GameClock, InputAction, InputService, Vec2 } from '../contracts';
import { DEFAULT_BINDINGS } from './default-bindings';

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
const controls = /^(Enter|NumpadEnter|Space|Tab|Arrow\w+|Escape)$/;

/** Events between ticks belong to the next frame. Every reader sees the same edges and look. */
export class BrowserInput implements InputService {
  private readonly layout = { ...DEFAULT_BINDINGS };
  private readonly held = new Set<string>();
  private readonly pressed = new Map<InputAction, number>();
  private readonly delta: [number, number] = [0, 0];
  private motionFrame = -1;
  private firstMotion = true;
  private readonly listeners = new AbortController();

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly clock: Pick<GameClock, 'frame'>,
  ) {
    const doc = canvas.ownerDocument;
    const options = { signal: this.listeners.signal };
    canvas.addEventListener(
      'click',
      () => {
        this.requestPointerLock();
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
        if (event.code !== 'Backquote') event.preventDefault();
        if (!event.repeat) this.press(event.code);
      },
      options,
    );
    doc.addEventListener('keyup', (event) => this.held.delete(event.code), options);
    doc.addEventListener(
      'mousemove',
      (event) => {
        // A dialog has the pointer from the moment it opens, which is a little before the lock ends.
        if (!this.pointerLocked || doc.querySelector('dialog[open]')) return;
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
      (event) => this.held.delete('Mouse' + String(event.button)),
      options,
    );
    canvas.addEventListener(
      'contextmenu',
      (event) => {
        if (this.pointerLocked) event.preventDefault();
      },
      options,
    );
  }

  /** A dialog marked with `data-walk` has the pointer and leaves the player their legs. */
  private walks({ target, code }: KeyboardEvent): boolean {
    return (
      target instanceof Element &&
      !!target.closest('[data-walk]') &&
      !target.closest('select, textarea, input:not([type="checkbox"], [type="range"])') &&
      !controls.test(code) &&
      legs.some((action) => this.layout[action].includes(code))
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
    return false;
  }

  wasPressed(action: InputAction): boolean {
    return this.pressed.get(action) === this.clock.frame;
  }

  lookDelta(): Vec2 {
    return this.motionFrame === this.clock.frame ? this.delta : still;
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
    this.motionFrame = -1;
    this.firstMotion = true;
  }

  dispose(): void {
    this.listeners.abort();
    this.reset();
    if (this.pointerLocked) this.canvas.ownerDocument.exitPointerLock();
  }
}
