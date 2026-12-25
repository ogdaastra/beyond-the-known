import { SYSTEM_ORDER, type GameSystem } from '../contracts';
import { mayMove } from '../core';

/** Radians that the view turns when the pointer is at the edge of the window, across and up. */
const TURN = [0.03, 0.02] as const;
/** How quickly it goes there: about this many times nearer in a second. */
const RATE = 4.2;
/** From here on it is there. It has to come to rest, or nobody could press anything. */
const THERE = 0.002;

/**
 * Where somebody looks while they work on a sheet of light. The view leans a little towards the
 * pointer, or towards whatever a controller is on, as eyes do. `share` is how much of that they
 * want, where 1 is the usual.
 */
export class Regard implements GameSystem {
  readonly id = 'regard';
  readonly order = SYSTEM_ORDER.input;
  /** Across and down the window, from -1 to 1, and still on its way there. */
  readonly at: [number, number] = [0, 0];
  private readonly goal: [number, number] = [0, 0];
  private open: Element | null = null;
  /** The sheet is held up by a machine, and not by the wrist. */
  private wall = false;
  private readonly listeners = new AbortController();

  constructor(
    private readonly root: HTMLElement,
    private readonly share: () => number,
  ) {}

  init(): void {
    const { root, goal } = this;
    const { signal } = this.listeners;
    const look = (x: number, y: number) => {
      const place = (v: number) => Math.max(-1, Math.min(1, v * 2 - 1));
      goal[0] = place(x / innerWidth);
      goal[1] = place(y / innerHeight);
    };
    root.addEventListener(
      'pointermove',
      ({ target, clientX, clientY }) => {
        if (target instanceof Element && target.closest('.kit-menu')) look(clientX, clientY);
      },
      { signal },
    );
    root.addEventListener(
      'focusin',
      ({ target }) => {
        if (!(target instanceof HTMLElement) || !target.matches(':focus-visible')) return;
        // Until the sheet has its place, nothing on it is where it is going to be.
        if (!target.closest('.kit-menu:not([data-waiting])')) return;
        const { left, right, top, bottom } = target.getBoundingClientRect();
        look((left + right) / 2, (top + bottom) / 2);
      },
      { signal },
    );
  }

  /** How far the head is turned over the wrist, in radians to the left and up. */
  readonly glance = (): readonly [yaw: number, pitch: number] =>
    this.wall ? [0, 0] : [-this.at[0] * TURN[0], -this.at[1] * TURN[1]];
  /** Where they look on the sheet of a machine, from -1 to 1 to the right and down. */
  readonly onWall = (): readonly [number, number] => (this.wall ? this.at : [0, 0]);

  update(dt: number): void {
    const { root, at, goal } = this;
    const open = root.querySelector('.kit-menu[open]');
    // Each of them begins straight ahead.
    if (open !== this.open) goal[0] = goal[1] = 0;
    if (open) this.wall = open.hasAttribute('data-wall');
    this.open = open;
    const share = open && mayMove(open) ? this.share() : 0;
    const step = 1 - Math.exp(-RATE * dt);
    for (const i of [0, 1] as const) {
      const left = goal[i] * share - at[i];
      at[i] = Math.abs(left) < THERE ? goal[i] * share : at[i] + left * step;
    }
  }

  dispose(): void {
    this.listeners.abort();
  }
}
