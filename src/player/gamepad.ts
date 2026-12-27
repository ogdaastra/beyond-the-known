import type { Vec2 } from '../contracts';
import { PAD_BUTTONS } from '../core';

/** Triggers count as pressed from here on. Between the two they stay as they were. */
const PRESS = 0.4;
const LET_GO = 0.25;
/** Of a trigger that counts for as much as it is squeezed, this much is only a finger on it. */
const SLACK = 0.08;
/** A stick at rest is never quite in the middle, and never quite reaches the rim. */
const REST = 0.17;
const RIM = 0.94;
/** Beside a full push one way, this much of the other is only an unsteady thumb. */
const STRAIGHT = 0.16;
/** Full speed of the view, in the pixels of a mouse for each second. Up and down is slower. */
const TURN: Vec2 = [1400, 900];
/** Pushed half way, the view turns at a quarter or so of its speed, for looking at small things. */
const CURVE = 1.9;
/** Seconds before a direction that is held in a menu goes on by itself, and between its steps. */
const WAIT = 0.38;
const EVERY = 0.11;
/** A stick is as good as four buttons in a menu from here on. */
const FLICK = 0.55;

/** The menu that is open, if there is one. */
export interface PadMenu {
  /** Whether a menu wants the left stick, to go from one thing to the next. */
  readonly wantsStick: boolean;
  /** A button went down, or is held long enough to count again. True when it was for the menu. */
  press(code: string, again: boolean): boolean;
  /** The right stick, for this long. */
  scroll(x: number, y: number, dt: number): void;
}

interface Sink {
  down(code: string, again: boolean): void;
  up(code: string): void;
  look(dx: number, dy: number, dt: number): void;
  /** The last controller has gone, or the page has lost it. */
  gone(): void;
}

/** What the browser says about the motors of a pad. TypeScript doesn't know the list of them yet. */
interface Actuator {
  readonly effects?: readonly string[];
  playEffect?(type: string, how: Readonly<Record<string, number>>): Promise<unknown>;
  reset?(): Promise<unknown>;
}
/** Milliseconds that the motors go on by themselves. Whoever wants more has to ask again before that. */
const LASTS = 130;

const REPEATS = new Set(['PadUp', 'PadDown', 'PadLeft', 'PadRight']);

/** Direction as it is, and strength from 0 at rest to 1 at the rim. */
export function shape(x: number, y: number): Vec2 {
  const far = Math.hypot(x, y);
  if (!(far > REST)) return [0, 0];
  const push = Math.min(1, (far - REST) / (RIM - REST)) / far;
  return [x * push, y * push];
}

/** A stick goes round in a circle. Pushed into a corner it means both ways in full, as keys do. */
export function square([x, y]: Vec2): Vec2 {
  const [ax, ay] = [Math.abs(x), Math.abs(y)];
  const most = Math.max(ax, ay);
  if (!most) return [0, 0];
  const grow = Math.hypot(x, y) / most;
  return [ax < ay * STRAIGHT ? 0 : x * grow, ay < ax * STRAIGHT ? 0 : y * grow];
}

/**
 * Reads whatever controllers are connected, once for each frame that is drawn. A browser has no
 * events for their buttons, so this makes them. Nothing runs until one is connected. Only pads in
 * the standard layout count: what the others call a stick can be anything.
 */
export class Gamepads {
  /** The left stick, right and forward. */
  move: Vec2 = [0, 0];
  private readonly held = new Map<string, number>();
  private readonly triggers = new Map([
    ['PadLT', 0],
    ['PadRT', 0],
  ]);
  private frame = 0;
  private last = 0;
  private way: string | null = null;
  private wayFor = 0;

  constructor(
    private readonly view: Window,
    private readonly sink: Sink,
    signal: AbortSignal,
  ) {
    view.addEventListener(
      'gamepadconnected',
      () => {
        this.start();
      },
      { signal },
    );
    signal.addEventListener('abort', () => {
      if (this.frame) view.cancelAnimationFrame(this.frame);
      this.frame = 0;
    });
    if (this.pads().length) this.start();
  }

  /** How far a trigger is squeezed, from 0 to 1. Undefined for a button, which is down or not. */
  pulled(code: string): number | undefined {
    const value = this.triggers.get(code);
    return value === undefined ? undefined : Math.max(0, (value - SLACK) / (1 - SLACK));
  }

  private pads(): Gamepad[] {
    const { navigator } = this.view as Partial<Window>;
    // Refused on a page that is not allowed to see them.
    try {
      return (navigator?.getGamepads() ?? []).filter(
        (pad): pad is Gamepad => !!pad?.connected && pad.mapping === 'standard',
      );
    } catch {
      return [];
    }
  }

  /**
   * Turn the motors, each from 0 to 1: the heavy one, the light one, and the one in the right trigger.
   * An Xbox pad has that one, and others leave it out.
   */
  shake(low: number, high: number, pull = 0): void {
    for (const pad of this.pads()) {
      const motors = (pad as { readonly vibrationActuator?: Actuator | null }).vibrationActuator;
      if (!motors) continue;
      // The page can lose the pad at any moment, and then there is nothing left to be felt.
      const lost = () => undefined;
      try {
        if (low + high + pull <= 0) void motors.reset?.().catch(lost);
        else {
          const pulls = motors.effects?.includes('trigger-rumble');
          void motors
            .playEffect?.(pulls ? 'trigger-rumble' : 'dual-rumble', {
              startDelay: 0,
              duration: LASTS,
              strongMagnitude: Math.min(1, low),
              weakMagnitude: Math.min(1, high),
              ...(pulls && { leftTrigger: 0, rightTrigger: Math.min(1, pull) }),
            })
            .catch(lost);
        }
      } catch {
        // An older browser refuses at once.
      }
    }
  }

  private start(): void {
    if (this.frame) return;
    this.last = 0;
    const tick = (now: number) => {
      const dt = this.last ? Math.min(0.1, (now - this.last) / 1000) : 0;
      this.last = now;
      const pads = this.pads();
      if (!pads.length) {
        this.frame = 0;
        this.drop();
        this.sink.gone();
        return;
      }
      this.frame = this.view.requestAnimationFrame(tick);
      if (this.view.document.hasFocus()) this.read(pads, dt);
      else this.drop();
    };
    this.frame = this.view.requestAnimationFrame(tick);
  }

  /** Everything is let go of. */
  private drop(): void {
    this.move = [0, 0];
    for (const code of this.triggers.keys()) this.triggers.set(code, 0);
    this.way = null;
    for (const code of [...this.held.keys()]) this.release(code);
  }

  private release(code: string): void {
    if (this.held.delete(code)) this.sink.up(code);
  }

  /** Two pads work as one. */
  read(pads: readonly Gamepad[], dt: number): void {
    const stick = (at: number): Vec2 => {
      let most: Vec2 = [0, 0];
      for (const { axes } of pads) {
        const next = shape(axes[at] ?? 0, axes[at + 1] ?? 0);
        if (Math.hypot(...next) > Math.hypot(...most)) most = next;
      }
      return most;
    };
    const [x, y] = square(stick(0));
    this.move = [x, y ? -y : 0];
    const [rx, ry] = stick(2);
    const far = Math.hypot(rx, ry);
    const gain = far ? far ** (CURVE - 1) * dt : 0;
    this.sink.look(rx * gain * TURN[0], ry * gain * TURN[1], dt);
    PAD_BUTTONS.forEach(([code], i) => {
      const value = Math.max(
        ...pads.map(({ buttons }) => {
          const button = buttons[i];
          // Some report a plain button as pressed and leave its value alone.
          return button ? Math.max(button.value, button.pressed && i !== 6 && i !== 7 ? 1 : 0) : 0;
        }),
      );
      if (this.triggers.has(code)) this.triggers.set(code, value);
      const time = this.held.get(code);
      if (time === undefined) {
        if (value < PRESS) return;
        this.held.set(code, 0);
        this.sink.down(code, false);
      } else if (value < LET_GO) this.release(code);
      else if (REPEATS.has(code)) this.held.set(code, this.again(code, time, dt));
    });
    this.steer(dt);
  }

  private again(code: string, time: number, dt: number): number {
    const next = time + dt;
    if (next < WAIT) return next;
    this.sink.down(code, true);
    return next - EVERY;
  }

  /** The left stick as one of four directions. The sink takes these for a menu and nothing else. */
  private steer(dt: number): void {
    const [x, y] = this.move;
    const [ax, ay] = [Math.abs(x), Math.abs(y)];
    // Whichever way it already goes has the better claim to a corner.
    const across = this.way ? /[LR]/.test(this.way) : null;
    const way =
      Math.max(ax, ay) < (this.way ? FLICK - 0.15 : FLICK)
        ? null
        : ax * (across ? 1.6 : 1) > ay * (across === false ? 1.6 : 1)
          ? x > 0
            ? 'StickRight'
            : 'StickLeft'
          : y > 0
            ? 'StickUp'
            : 'StickDown';
    if (way && way === this.way) {
      this.wayFor = this.again(way, this.wayFor, dt);
      return;
    }
    this.way = way;
    this.wayFor = 0;
    if (way) this.sink.down(way, false);
  }
}
