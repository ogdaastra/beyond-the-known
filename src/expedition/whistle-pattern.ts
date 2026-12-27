import type { Whistle } from '../contracts';

/** Seconds from the start of one whistle to the start of the next, for them to belong together. */
const TOGETHER = 3.6;

/** Whistles in a row that mean something. Every one of these listens by itself. */
export class WhistlePattern {
  private reached = 0;
  private last = -Infinity;

  constructor(private readonly calls: readonly Whistle[]) {}

  /** One more whistle. True for the one that completes the row. */
  heard(call: Whistle, now: number): boolean {
    const late = now < this.last || now - this.last > TOGETHER;
    this.last = now;
    if (late) this.reached = 0;
    if (call !== this.calls[this.reached]) this.reached = 0;
    if (call === this.calls[this.reached]) this.reached++;
    if (this.reached < this.calls.length) return false;
    this.reached = 0;
    return true;
  }
}
