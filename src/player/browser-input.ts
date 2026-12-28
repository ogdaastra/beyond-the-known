import type { GameClock, InputAction, InputDevice, InputService, Vec2 } from '../contracts';
import { BESIDE, HELD_DOWN, MENU, onPad } from '../core';
import { DEFAULT_BINDINGS } from './default-bindings';
import { FLIGHT, inFlight } from './flight-bindings';
import { Gamepads, type PadMenu } from './gamepad';
import { Sticks } from './sticks';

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
/** And for whoever flies by hand: pulled back, the nose comes up. */
const flight: typeof ways = {
  roll_right: [0, 1],
  roll_left: [0, -1],
  pitch_down: [1, 1],
  pitch_up: [1, -1],
};
/** A stick counts as a key that is held from here on. */
const HELD = 0.4;
/** A hand on the desk moves the mouse a little. More pixels than this at once are meant. */
const NUDGE = 3;
/** Nor does a worn stick on a pad that lies on the desk count, short of these. */
const PUSH = 0.4;
const SWEEP = 160;
/** Seconds up to which a button that can also be held down is only clicked. */
const CLICK = 0.22;

/** Milliseconds after a finger has left the screen in which a mouse that moves is only its echo. */
const ECHO = 800;
/** A finger on glass goes less far than a mouse on a desk, so the view turns further for it. */
const SWIPE = 1.6;
/** Buttons at the side of a tablet, and letters from a keyboard on its screen, are not a keyboard. */
const SIDE = /^$|^(Audio|Volume|Media|Browser|Launch|Power|Unidentified)/;

/** What the controls on the screen tell the game. */
export interface TouchHands {
  /** The stick under the left thumb, right and forward, from -1 to 1. */
  move(right: number, forward: number): void;
  /** A finger went over the view, by so many pixels. */
  look(dx: number, dy: number): void;
  /** A button for one or more actions goes down, or comes up. */
  press(actions: readonly InputAction[], down: boolean): void;
}

export interface PadOptions {
  readonly menu?: PadMenu;
  readonly changed?: (device: InputDevice) => void;
}

/** Events between ticks belong to the next frame. Every reader sees the same edges and look. */
export class BrowserInput implements InputService {
  private readonly layout = { ...DEFAULT_BINDINGS };
  /** What the keys do for as long as somebody flies by hand. */
  private flown: Readonly<Record<InputAction, readonly string[]>> | null = null;
  /** A button that is either clicked or held down, and for how long it has been down so far. */
  private waiting: { code: string; for: number } | null = null;
  private readonly held = new Set<string>();
  private readonly pressed = new Map<InputAction, number>();
  private readonly delta: [number, number] = [0, 0];
  private motionFrame = -1;
  private firstMotion = true;
  private readonly turned: [number, number] = [0, 0];
  private turnedFrame = -1;
  private readonly pads: Gamepads | null = null;
  private hands: InputDevice = 'keys';
  /** The stick on the screen, right and forward, and when a finger was last on the glass. */
  private thumb: Vec2 = still;
  private touched = -Infinity;
  /** The button of a pad that keeps them running after it is let go. */
  private running: string | null = null;
  private readonly listeners = new AbortController();

  /** They want the mouse without the acceleration of their system. */
  private raw = false;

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
    // Ctrl is for going down and W for going on, and together they close the tab. No page can keep
    // that from happening, but it can have the browser ask first.
    doc.defaultView?.addEventListener(
      'beforeunload',
      (event) => {
        const dives = this.held.has('ControlLeft') || this.held.has('ControlRight');
        if (this.pointerLocked && dives) event.preventDefault();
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
      if (!event.isTrusted) return;
      if (this.hands === 'touch') {
        // Every tap is followed by the clicks of a mouse that is not there.
        if (event.type !== 'keydown' && event.timeStamp - this.touched < ECHO) return;
        if (event.type === 'keydown' && SIDE.test((event as KeyboardEvent).code)) return;
      }
      this.take('keys');
    };
    const byFinger = (event: PointerEvent) => {
      if (!event.isTrusted || event.pointerType === 'mouse') return;
      if (event.type === 'pointerdown') this.take('touch');
      this.touched = event.timeStamp;
    };
    for (const kind of ['pointerdown', 'pointerup', 'pointercancel'] as const)
      doc.addEventListener(kind, byFinger, keys);
    // A finger that rests on the glass asks for nothing, unless it is on something to write in.
    doc.addEventListener(
      'contextmenu',
      (event) => {
        const { target } = event;
        const writes = target instanceof Element && target.matches('input[type="text"], textarea');
        if (this.hands === 'touch' && !writes) event.preventDefault();
      },
      keys,
    );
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
        const keys = this.inUse();
        if (!actions.some((action) => keys[action].includes(event.code))) return;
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
        if (!this.pointerLocked || this.hands === 'touch' || doc.querySelector(MENU)) return;
        if (this.firstMotion) {
          // Chromium can report a warp to (0, 0) when acquiring lock.
          this.firstMotion = false;
          if (event.movementX === -event.clientX && event.movementY === -event.clientY) return;
        }
        this.turn(event.movementX, event.movementY);
      },
      options,
    );
    doc.addEventListener(
      'mousedown',
      (event) => {
        if (this.pointerLocked && this.hands !== 'touch')
          this.press('Mouse' + String(event.button));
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

  private readonly send = (type: 'keydown' | 'keyup', code: string): void => {
    const doc = this.canvas.ownerDocument;
    const open = doc.querySelector(MENU);
    const inside = open && doc.activeElement?.closest(MENU) ? doc.activeElement : open;
    const event = new KeyboardEvent(type, { code, bubbles: true, cancelable: true });
    (inside ?? this.canvas).dispatchEvent(event);
  };

  /** The buttons on the screen press the keys of their actions, as those of a pad do. */
  readonly touch: TouchHands = {
    move: (right, forward) => {
      this.thumb = [right, forward];
    },
    look: (dx, dy) => {
      if (this.hands === 'touch') this.turn(dx * SWIPE, dy * SWIPE);
    },
    press: (actions, down) => {
      const codes = actions.flatMap((action) => {
        const all = this.inUse()[action];
        return all.find((code) => !onPad(code)) ?? all[0] ?? [];
      });
      for (const code of new Set(codes)) this.send(down ? 'keydown' : 'keyup', code);
    },
  };

  /** Keys and a mouse that nobody holds, for a test that plays by itself. */
  readonly script = {
    hold: (held: readonly InputAction[]) => {
      this.held.clear();
      for (const action of held) this.held.add(this.inUse()[action][0] ?? '');
    },
    turn: (dx: number, dy: number) => {
      this.turn(dx, dy);
    },
  };

  private turn(dx: number, dy: number): void {
    if (this.motionFrame !== this.clock.frame) {
      this.delta[0] = this.delta[1] = 0;
      this.motionFrame = this.clock.frame;
    }
    this.delta[0] += dx;
    this.delta[1] += dy;
  }

  /**
   * The buttons of a pad come in as keys do, with codes of their own. So whatever listens for the
   * key of an action, such as a menu that shuts on the key that opened it, knows them as well.
   */
  private listen(view: Window): Gamepads {
    const { pad } = this;
    const doc = this.canvas.ownerDocument;
    const send = this.send;
    /** It is either clicked or held down, and which of them it was is only known later. */
    const clicked = (code: string) => !!this.flown && this.does(code + HELD_DOWN);
    const sticks = new Sticks({
      down: (code, again) => {
        const { menu } = pad;
        const stick = !onPad(code);
        if (stick && !menu?.wantsStick) return;
        if (menu?.press(code, again) || stick || again) return;
        if (this.running === code) {
          this.running = null;
          this.held.delete(code);
          return;
        }
        if (clicked(code)) this.waiting = { code, for: 0 };
        else send('keydown', code);
      },
      up: (code) => {
        if (this.waiting?.code === code) {
          const short = this.waiting.for < CLICK;
          this.waiting = null;
          if (short) send('keydown', code);
          else send('keyup', code + HELD_DOWN);
        }
        if (
          !this.flown &&
          this.layout.sprint.includes(code) &&
          this.held.has(code) &&
          this.onTheirWay()
        )
          this.running = code;
        else send('keyup', code);
      },
      forget: (code) => {
        if (this.waiting?.code === code) this.waiting = null;
        this.held.delete(code);
        this.held.delete(code + HELD_DOWN);
        const keys = this.inUse();
        for (const action of actions) if (keys[action].includes(code)) this.pressed.delete(action);
      },
      slow: clicked,
      going: () => this.onTheirWay(),
    });
    return new Gamepads(
      view,
      {
        down: (code, again) => {
          this.take('pad');
          sticks.down(code, again);
        },
        up: (code) => {
          sticks.up(code);
        },
        look: (dx, dy, dt) => {
          sticks.update(dt);
          const meant =
            Math.hypot(dx, dy) > SWEEP * dt ||
            !!this.pads?.move.some((far) => Math.abs(far) > PUSH);
          if (meant) this.take('pad');
          else if (this.hands !== 'pad') return;
          const { waiting } = this;
          if (waiting) {
            const before = waiting.for;
            waiting.for += dt;
            if (before < CLICK && waiting.for >= CLICK) send('keydown', waiting.code + HELD_DOWN);
          }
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
    this.thumb = still;
    this.pad.changed?.(device);
    // Nobody needs the mouse now. Whoever hears that it is free knows by then why.
    if (device === 'touch' && this.pointerLocked) this.canvas.ownerDocument.exitPointerLock();
  }

  /** How far the left stick, or the one on the screen, is pushed the way of an action. A dialog may have the use of it. */
  private push(action: InputAction): number {
    const way = (this.flown ? flight : ways)[action];
    if (!way || this.hands === 'keys') return 0;
    const stick = this.hands === 'pad' ? this.pads?.move : this.thumb;
    const far = (stick?.[way[0]] ?? 0) * way[1];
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
        : !controls.test(code) && this.walked(code))
    );
  }

  /** Whether a key moves them, or whatever they fly. */
  private walked(code: string): boolean {
    const keys = this.inUse();
    return [...legs, ...(this.flown ? FLIGHT : [])].some((action) => keys[action].includes(code));
  }
  /** Whether a key does anything right now. */
  private does(code: string): boolean {
    return Object.values(this.inUse()).some((codes) => codes.includes(code));
  }

  /** The pointer is gone. Whoever is on their way stays on it when their legs are still theirs. */
  private release(): void {
    const kept = this.canvas.ownerDocument.querySelector('[data-walk]')
      ? [...this.held].filter((code) => this.walked(code))
      : [];
    this.reset();
    for (const code of kept) this.held.add(code);
  }

  get pointerLocked(): boolean {
    return this.canvas.ownerDocument.pointerLockElement === this.canvas;
  }

  rawMouse(on: boolean): void {
    this.raw = on;
  }

  requestPointerLock(): void {
    // A finger turns the view without it.
    if (this.pointerLocked || this.hands === 'touch' || this.listeners.signal.aborted) return;
    try {
      // Older browsers return void. A denied request can be retried on the next click.
      const { canvas, raw } = this;
      const usual = () =>
        Promise.resolve(canvas.requestPointerLock()).catch(() => undefined) as Promise<unknown>;
      if (!raw) {
        void usual();
        return;
      }
      void Promise.resolve(canvas.requestPointerLock({ unadjustedMovement: true })).catch(
        // This system or this browser cannot do it. The mouse works as it always has.
        (error: unknown) =>
          error instanceof Error && error.name === 'NotSupportedError' ? usual() : undefined,
      );
    } catch {
      // Unsupported or disallowed in this document.
    }
  }

  private press(code: string): void {
    const keys = this.inUse();
    for (const action of actions) {
      if (keys[action].includes(code) && !this.isDown(action))
        this.pressed.set(action, this.clock.frame);
    }
    this.held.add(code);
  }

  isDown(action: InputAction): boolean {
    for (const code of this.inUse()[action]) if (this.held.has(code)) return true;
    return this.push(action) > HELD;
  }

  amount(action: InputAction): number {
    // A trigger that is squeezed a little turns the hull a little.
    const soft = this.flown && this.hands === 'pad' && FLIGHT.includes(action);
    let most = 0;
    for (const code of this.inUse()[action]) {
      const pulled = soft ? this.pads?.pulled(code) : undefined;
      if (pulled !== undefined) most = Math.max(most, pulled);
      else if (this.held.has(code)) return 1;
    }
    return Math.max(most, this.push(action));
  }

  shake(low: number, high: number, pull?: number): void {
    // Nobody wants a pad to buzz on the table while they use the keys.
    if (this.hands === 'pad' || !(low + high + (pull ?? 0))) this.pads?.shake(low, high, pull);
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
    if (this.flown) this.flown = inFlight(this.layout);
    this.pressed.delete(action);
  }

  arrange(flying: boolean): void {
    if (flying === !!this.flown) return;
    // What a button of the pad did a moment ago is not what it does from now on.
    for (const code of [...this.held]) if (onPad(code) || code === 'Mouse2') this.held.delete(code);
    this.running = this.waiting = null;
    this.flown = flying ? inFlight(this.layout) : null;
  }

  get flying(): boolean {
    return !!this.flown;
  }

  inUse(): Readonly<Record<InputAction, readonly string[]>> {
    return this.flown ?? this.layout;
  }

  private reset(): void {
    this.held.clear();
    this.pressed.clear();
    this.motionFrame = this.turnedFrame = -1;
    this.running = this.waiting = null;
    this.firstMotion = true;
  }

  dispose(): void {
    this.listeners.abort();
    this.reset();
    if (this.pointerLocked) this.canvas.ownerDocument.exitPointerLock();
  }
}
