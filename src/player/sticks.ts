import { BOTH_STICKS } from '../core';

const pair = ['PadLS', 'PadRS'] as const;
type Stick = (typeof pair)[number];
const isStick = (code: string): code is Stick => code === 'PadLS' || code === 'PadRS';

/** Seconds that a stick which goes in waits for the other one. Two thumbs are never quite together. */
export const TOGETHER = 0.1;
/** Whoever has kept the left one in for longer than this on their way has it in to run. */
const RUNS = 0.5;

interface Buttons {
  down(code: string, again: boolean): void;
  up(code: string): void;
  /** It is not down any more, and nothing comes of it. */
  forget(code: string): void;
  /** Whether nothing comes of it for a while anyhow, so that it can be told at once. */
  slow(code: string): boolean;
  /** Whether they are on their way with the left stick. */
  going(): boolean;
}

/**
 * Both sticks pushed in at once are a button of their own, and neither of the two does what it does by
 * itself. So one that goes in alone counts a moment later than it did, and comes out later by as much.
 */
export class Sticks {
  /** In, and for how many seconds. */
  private readonly held = new Map<Stick, number>();
  /** In alone so far, and nobody has been told of it. */
  private waiting: Stick | null = null;
  /** Out again, and nobody has been told of that yet. */
  private leaving: { readonly code: Stick; left: number } | null = null;
  private both = false;

  constructor(private readonly to: Buttons) {}

  down(code: string, again: boolean): void {
    if (!isStick(code)) {
      this.to.down(code, again);
      return;
    }
    this.leave();
    const other = code === pair[0] ? pair[1] : pair[0];
    const since = this.held.get(other);
    this.held.set(code, 0);
    const runs = other === pair[0] && (since ?? 0) > RUNS && !this.both && this.to.going();
    if (since === undefined || runs) {
      if (this.to.slow(code)) this.to.down(code, false);
      else this.waiting = code;
      return;
    }
    if (this.waiting !== other) this.to.forget(other);
    this.waiting = null;
    this.both = true;
    this.to.down(BOTH_STICKS, false);
  }

  up(code: string): void {
    if (!isStick(code)) {
      this.to.up(code);
      return;
    }
    const since = this.held.get(code) ?? 0;
    this.held.delete(code);
    if (this.both) {
      // The first one out ends it, and the other one has nothing left to say.
      if (this.held.size) this.to.up(BOTH_STICKS);
      else this.both = false;
    } else if (this.waiting === code) {
      this.waiting = null;
      this.to.down(code, false);
      this.leaving = { code, left: since };
    } else if (this.to.slow(code)) this.to.up(code);
    else this.leaving = { code, left: TOGETHER };
  }

  /** Once for each frame. */
  update(dt: number): void {
    for (const [code, since] of this.held) this.held.set(code, since + dt);
    const { waiting, leaving } = this;
    if (waiting && (this.held.get(waiting) ?? 0) >= TOGETHER) {
      this.waiting = null;
      this.to.down(waiting, false);
    }
    if (leaving && (leaving.left -= dt) <= 0) this.leave();
  }

  private leave(): void {
    const { leaving } = this;
    this.leaving = null;
    if (leaving) this.to.up(leaving.code);
  }
}
