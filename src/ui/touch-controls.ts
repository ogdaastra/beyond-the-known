import {
  SYSTEM_ORDER,
  type GameServices,
  type GameSystem,
  type InputAction,
  type InputService,
  type Unsubscribe,
} from '../contracts';
import { MENU, keyName } from '../core';
import { icon } from './menu-icons';
import './touch-controls.css';

/** What the screen tells the game (src/player/browser-input.ts). */
interface Hands {
  move(right: number, forward: number): void;
  look(dx: number, dy: number): void;
  press(actions: readonly InputAction[], down: boolean): void;
}

/** Pixels from the middle of the stick to its rim, and how much further out they run. */
const REACH = 58;
const RUN = 1.45;
/** Shares of a full push: below the first a thumb only rests, and they run on down to the last. */
const REST = 0.14;
const STILL_RUNS = 1.25;
/** The part of the view that belongs to the left thumb, in shares of its width and height. */
const [SIDE, TOP] = [0.42, 0.25];
/** A finger that stays within so many pixels, for so many milliseconds, has tapped. */
const SLIP = 10;
const TAP = 300;

/** Under the right thumb. It can go on looking around from any of these while it holds them. */
const near: readonly (readonly InputAction[])[] = [
  ['interact'],
  ['scan'],
  ['use_equipment'],
  ['jump', 'swim_up'],
  ['crouch', 'swim_down'],
  ['hold_breath'],
  ['whistle'],
  ['throttle_up'],
  ['throttle_down'],
  ['yaw_left'],
  ['yaw_right'],
];
/** There only for somebody who flies by hand, with the stick under their left thumb. */
const flies = ['throttle_up', 'throttle_down', 'yaw_left', 'yaw_right'] as const;
/** In the corner, once More has been pressed. */
const more = {
  foot: ['lamp', 'glance', 'quick_use', 'recharge', 'build', 'camera', 'bare_hands', 'close_eyes'],
  helm: ['lamp', 'outside_view', 'quiet', 'horn', 'recharge', 'close_eyes'],
} as const;
/** Held on a keyboard. Both thumbs are busy here, so one tap begins it and the next one ends it. */
const STAYS: ReadonlySet<InputAction> = new Set(['glance', 'quiet', 'hold_breath', 'close_eyes']);

/** How far a thumb pushes the stick: right and forward from -1 to 1, and all of it from 0 up. */
export function pushed(dx: number, dy: number): readonly [right: number, on: number, far: number] {
  const far = Math.hypot(dx, dy) / REACH;
  if (far < REST) return [0, 0, far];
  const share = (Math.min(1, far) - REST) / (1 - REST) / far / REACH;
  // Nobody pushes a stick quite straight.
  const straight = (to: number, other: number) =>
    Math.abs(to) < Math.abs(other) * 0.16 ? 0 : to * share;
  return [straight(dx, dy), straight(-dy, dx), far];
}

/**
 * The controls on the screen. They come up with the first touch and go as soon as somebody takes the
 * mouse, a key or a controller. The left thumb has a stick wherever it lands, and the right one looks
 * around on all of the rest. Every button presses the key of what it does.
 */
export class TouchControls implements GameSystem {
  readonly id = 'touch-controls';
  readonly order = SYSTEM_ORDER.ui;
  private readonly panel = document.createElement('div');
  private readonly stick = document.createElement('div');
  private readonly knob = document.createElement('i');
  private readonly tray = document.createElement('div');
  private readonly buttons = new Map<InputAction, HTMLButtonElement>();
  /** Which finger is on the stick, and where it came down. */
  private thumb: { id: number; x: number; y: number } | null = null;
  private running = false;
  /** Fingers that look around, and where they were last. */
  private readonly fingers = new Map<number, { x: number; y: number }>();
  /** What is held down now, by a finger or since a tap. */
  private readonly down = new Map<HTMLElement, readonly InputAction[]>();
  private readonly off: Unsubscribe[] = [];
  private readonly gone = new AbortController();
  private services: Pick<GameServices, 'clock' | 'input'> | null = null;

  constructor(
    private readonly root: HTMLElement,
    private readonly canvas: HTMLElement,
    private readonly hands: Hands,
    /** A tap on the view, beside everything. */
    private readonly tapped: () => void = () => undefined,
    /** Whether anything they hold or drive has a use for the tool's button. */
    private readonly tooled: () => boolean = () => false,
  ) {}

  init({ bus, clock, input }: Pick<GameServices, 'bus' | 'clock' | 'input'>): void {
    this.services = { clock, input };
    const { panel, stick, knob, tray, root } = this;
    panel.className = 'touch-controls';
    panel.hidden = true;
    panel.setAttribute('role', 'group');
    panel.setAttribute('aria-label', 'Touch controls');
    stick.className = 'touch-stick';
    stick.setAttribute('aria-hidden', 'true');
    stick.append(knob);
    const thumb = document.createElement('div');
    thumb.className = 'touch-near';
    thumb.append(...near.map((actions) => this.button(input, actions, true)));
    const corner = document.createElement('div');
    corner.className = 'touch-corner';
    const rest = document.createElement('button');
    rest.type = 'button';
    rest.tabIndex = -1;
    rest.textContent = 'More';
    rest.setAttribute('aria-expanded', 'false');
    rest.onclick = () => {
      tray.hidden = !tray.hidden;
      rest.setAttribute('aria-expanded', String(!tray.hidden));
    };
    const pause = this.button(input, ['pause']);
    pause.setAttribute('aria-label', 'Pause');
    pause.replaceChildren(icon('pause'));
    corner.append(rest, this.button(input, ['inventory']), pause);
    tray.className = 'touch-more';
    tray.hidden = true;
    const all = new Set<InputAction>([...more.helm, ...more.foot]);
    tray.append(...[...all].map((action) => this.button(input, [action])));
    this.offer(more.foot);
    this.fly(false);
    this.buttons.get('use_equipment')?.toggleAttribute('hidden', true);
    panel.append(stick, thumb, corner, tray);
    root.append(panel);
    this.listen();
    this.off.push(
      bus.on('interaction:focus-changed', ({ verb, blocked, scan }) => {
        const scans = verb === 'scan' || !!scan;
        this.buttons.get('scan')?.toggleAttribute('data-ready', scans);
        const use = !!verb && verb !== 'scan' && !blocked;
        this.buttons.get('interact')?.toggleAttribute('data-ready', use);
      }),
      bus.on('player:breath-held', ({ held }) => {
        if (!held) this.lift(this.buttons.get('hold_breath'));
      }),
      bus.on('player:eyes-changed', ({ shut }) => {
        if (!shut) this.lift(this.buttons.get('close_eyes'));
      }),
      bus.on('player:movement-mode-changed', ({ mode, previous }) => {
        if ((mode === 'piloting') === (previous === 'piloting')) return;
        for (const on of STAYS) this.lift(this.buttons.get(on));
        this.offer(mode === 'piloting' ? more.helm : more.foot);
        // A vehicle has air of its own, and nobody hears a whistle through its hull.
        for (const own of ['hold_breath', 'whistle'] as const)
          this.buttons.get(own)?.toggleAttribute('hidden', mode === 'piloting');
      }),
    );
  }

  private flying = false;
  private fly(on: boolean): void {
    this.flying = on;
    if (on) this.run(false);
    for (const own of flies) this.buttons.get(own)?.toggleAttribute('hidden', !on);
  }

  private offer(actions: readonly InputAction[]): void {
    for (const each of this.tray.children)
      if (each instanceof HTMLElement)
        each.hidden = !actions.some((action) => this.buttons.get(action) === each);
  }

  private button(
    input: InputService,
    actions: readonly InputAction[],
    looks = false,
  ): HTMLButtonElement {
    const control = document.createElement('button');
    const [first = 'interact'] = actions;
    control.type = 'button';
    // The keys stay with the view.
    control.tabIndex = -1;
    control.dataset['does'] = first;
    control.textContent = keyName({ device: 'touch', bindings: () => input.bindings() }, first);
    this.buttons.set(first, control);
    const stays = STAYS.has(first);
    if (stays) control.setAttribute('aria-pressed', 'false');
    control.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      if (stays && this.down.has(control)) {
        this.lift(control);
        return;
      }
      // Whoever does something else has looked at their wrist for long enough.
      if (first !== 'glance') this.lift(this.buttons.get('glance'));
      this.down.set(control, actions);
      control.setAttribute(stays ? 'aria-pressed' : 'data-pressed', 'true');
      this.hands.press(actions, true);
      if (stays) return;
      control.setPointerCapture(event.pointerId);
      if (looks) this.fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    });
    if (looks)
      control.addEventListener('pointermove', (event) => {
        this.look(event);
      });
    if (!stays)
      control.addEventListener('lostpointercapture', ({ pointerId }) => {
        this.fingers.delete(pointerId);
        this.lift(control);
      });
    return control;
  }

  private lift(control: HTMLElement | undefined): void {
    const actions = control && this.down.get(control);
    if (!actions) return;
    this.down.delete(control);
    control.removeAttribute('data-pressed');
    if (control.hasAttribute('aria-pressed')) control.setAttribute('aria-pressed', 'false');
    this.hands.press(actions, false);
  }

  private listen(): void {
    const { canvas, fingers } = this;
    const options = { signal: this.gone.signal };
    let tap: { id: number; x: number; y: number; at: number } | null = null;
    canvas.addEventListener(
      'pointerdown',
      ({ pointerType, pointerId: id, clientX: x, clientY: y, timeStamp: at }) => {
        if (pointerType === 'mouse' || !this.playing) return;
        canvas.setPointerCapture(id);
        if (!this.thumb && x < innerWidth * SIDE && y > innerHeight * TOP) {
          this.thumb = { id, x, y };
          this.stick.style.translate = `${String(x)}px ${String(y)}px`;
          this.stick.toggleAttribute('data-held', true);
          return;
        }
        fingers.set(id, { x, y });
        tap = { id, x, y, at };
      },
      options,
    );
    canvas.addEventListener(
      'pointermove',
      (event) => {
        const { pointerId: id, clientX: x, clientY: y } = event;
        if (this.thumb?.id === id) this.push(x - this.thumb.x, y - this.thumb.y);
        else this.look(event);
        if (tap?.id === id && Math.hypot(x - tap.x, y - tap.y) > SLIP) tap = null;
      },
      options,
    );
    canvas.addEventListener(
      'pointerup',
      ({ pointerId, timeStamp }) => {
        if (tap?.id === pointerId && timeStamp - tap.at < TAP) this.tapped();
      },
      options,
    );
    canvas.addEventListener(
      'lostpointercapture',
      ({ pointerId }) => {
        fingers.delete(pointerId);
        if (tap?.id === pointerId) tap = null;
        if (this.thumb?.id === pointerId) this.letGo();
      },
      options,
    );
    window.addEventListener(
      'blur',
      () => {
        this.drop();
      },
      options,
    );
  }

  private look({ pointerId, clientX: x, clientY: y }: PointerEvent): void {
    const was = this.fingers.get(pointerId);
    if (!was) return;
    this.hands.look(x - was.x, y - was.y);
    was.x = x;
    was.y = y;
  }

  private push(dx: number, dy: number): void {
    const [right, on, far] = pushed(dx, dy);
    this.hands.move(right, on);
    const back = Math.min(1, 1 / far);
    this.knob.style.translate = `${String(dx * back)}px ${String(dy * back)}px`;
    // Up there a full push is only a full push.
    this.run(!this.flying && far > (this.running ? STILL_RUNS : RUN));
  }

  private run(on: boolean): void {
    if (on === this.running) return;
    this.running = on;
    this.stick.toggleAttribute('data-runs', on);
    this.hands.press(['sprint'], on);
  }

  private letGo(): void {
    this.thumb = null;
    this.run(false);
    this.hands.move(0, 0);
    this.knob.style.translate = this.stick.style.translate = '';
    this.stick.removeAttribute('data-held');
  }

  /** Every finger is off the screen, or counts for nothing until it comes down again. */
  private drop(): void {
    if (this.thumb) this.letGo();
    this.fingers.clear();
    for (const control of [...this.down.keys()]) this.lift(control);
  }

  private get playing(): boolean {
    const { services } = this;
    return (
      services?.input.device === 'touch' && !services.clock.paused && !document.querySelector(MENU)
    );
  }

  update(): void {
    const { panel, playing, services } = this;
    const flying = !!services?.input.flying;
    if (flying !== this.flying) this.fly(flying);
    const tool = this.buttons.get('use_equipment');
    if (tool && tool.hidden === this.tooled()) {
      if (!tool.hidden) this.lift(tool);
      tool.hidden = !tool.hidden;
    }
    if (panel.hidden !== playing) return;
    if (!playing) this.drop();
    panel.hidden = !playing;
  }

  dispose(): void {
    this.gone.abort();
    for (const stop of this.off.splice(0)) stop();
    this.drop();
    this.panel.remove();
    this.services = null;
  }
}
