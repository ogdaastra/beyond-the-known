/**
 * Seconds that each tape goes on for. They are old records that somebody put on tape for the crew:
 * `tape_1` and so on, in `src/audio/recorded/records.ts`.
 */
export const TAPES: readonly number[] = [91, 98.7, 120.8, 100, 117.4];

/** What is on each of them, for a label. */
export const TAPE_NAMES: readonly string[] = [
  'Cello and piano',
  'Dance band',
  'Piano',
  'Two accordions',
  'Violin, cello and piano',
];

/** A machine that plays them in turn. */
export class TapePlayer {
  private last = 0;
  private until = 0;

  playing(now: number): boolean {
    // Whoever goes back in time finds it switched off.
    return now < this.until && now >= this.until - (TAPES[this.last - 1] ?? 0);
  }

  /** Which tape is on, from 1, or null. */
  on(now: number): number | null {
    return this.playing(now) ? this.last : null;
  }

  label(now: number): string {
    return this.playing(now) ? 'Stop the tape' : 'Play a tape';
  }

  /** The cue for whatever its one button does now. */
  press(now: number): string {
    if (this.playing(now)) return this.stop();
    return this.put(now, (this.last % TAPES.length) + 1);
  }

  /** The cue for one of them in particular. */
  put(now: number, tape: number): string {
    this.last = tape;
    this.until = now + (TAPES[tape - 1] ?? 0);
    return `tape_${String(tape)}`;
  }

  stop(): string {
    this.until = 0;
    return 'tape_stop';
  }
}
