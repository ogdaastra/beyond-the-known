import { SYSTEM_ORDER, type GameSystem, type Vec2 } from '../contracts';
import { BESIDE } from '../core';

/**
 * How near to an edge of the window the pointer turns the view, in shares of its height. Over the
 * hologram it may be on its way to a button there, so that only counts at the very edge.
 */
const [BAND, RIM] = [0.075, 0.006];
/** How much of the speed of a key that turns the view this is. */
const SHARE = 0.8;

/** How hard a pointer at `at` pushes against the edge of a view that is `size` long, from -1 to 1. */
export function push(at: number, size: number, band: number): number {
  const over = Math.max(band - at, at - (size - band)) / band;
  if (!(over > 0)) return 0;
  return Math.min(1, over) * (at < size / 2 ? -1 : 1);
}

/**
 * While a hologram hangs beside them the mouse points, and so it cannot turn the view. Pushed to
 * the edge of the window, it still does. One that has left the window goes on, until it is back.
 */
export class EdgeLook implements GameSystem {
  readonly id = 'edge-look';
  readonly order = SYSTEM_ORDER.input;
  private at: Vec2 | null = null;
  private band = BAND;
  /** The pointer can appear at an edge by itself, and nobody has pushed it there. */
  private meant = false;
  private readonly listeners = new AbortController();

  constructor(private readonly view: Window) {}

  init(): void {
    const { view, listeners } = this;
    const { signal } = listeners;
    const { document } = view;
    const forget = () => {
      this.at = null;
      this.meant = false;
    };
    document.addEventListener(
      'mousemove',
      ({ target, clientX, clientY, movementX, movementY }) => {
        if (document.pointerLockElement || !document.querySelector(BESIDE)) {
          forget();
          return;
        }
        this.at = [clientX, clientY];
        const on = target instanceof Element && target.closest(BESIDE);
        this.band = on ? RIM : BAND;
        const [x, y] = this.pushed();
        this.meant ||= (!x && !y) || x * movementX > 0 || y * movementY > 0;
      },
      { signal },
    );
    document.addEventListener('pointerlockchange', forget, { signal });
    view.addEventListener('blur', forget, { signal });
  }

  private pushed(): Vec2 {
    if (!this.at) return [0, 0];
    const { innerWidth, innerHeight } = this.view;
    const band = innerHeight * this.band;
    return [
      push(this.at[0], innerWidth, band) * SHARE,
      push(this.at[1], innerHeight, band) * SHARE,
    ];
  }

  /** How hard the view is pushed to the right and down, from -1 to 1. */
  readonly amount = (): Vec2 =>
    this.meant && this.view.document.querySelector(BESIDE) ? this.pushed() : [0, 0];

  dispose(): void {
    this.listeners.abort();
  }
}
