/**
 * Seconds that each tape goes on for. They are old records that somebody put on tape for the crew:
 * `tape_1` and so on, in `src/audio/recorded/records.ts`.
 */
export const TAPES: readonly number[] = [91, 98.7, 120.8, 100, 117.4];

/** A machine that plays them in turn. */
export class TapePlayer {
  private last = 0;
  private until = 0;

  playing(now: number): boolean {
    // Whoever goes back in time finds it switched off.
    return now < this.until && now >= this.until - (TAPES[this.last - 1] ?? 0);
  }

  label(now: number): string {
    return this.playing(now) ? 'Stop the tape' : 'Play a tape';
  }

  /** The cue for whatever its one button does now. */
  press(now: number): string {
    if (this.playing(now)) return this.stop();
    this.last = (this.last % TAPES.length) + 1;
    this.until = now + (TAPES[this.last - 1] ?? 0);
    return `tape_${String(this.last)}`;
  }

  stop(): string {
    this.until = 0;
    return 'tape_stop';
  }
}
