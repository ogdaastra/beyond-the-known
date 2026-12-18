import type { GameClock } from '../contracts';

export class SimulationClock implements GameClock {
  private elapsedSeconds = 0;
  private frameCount = 0;
  private isPaused = false;

  get elapsed(): number {
    return this.elapsedSeconds;
  }

  get frame(): number {
    return this.frameCount;
  }

  get paused(): boolean {
    return this.isPaused;
  }

  setPaused(paused: boolean): void {
    this.isPaused = paused;
  }

  /** Called by the game loop once per fixed simulation step. */
  advance(dt: number): void {
    this.elapsedSeconds += dt;
  }

  /** Called by the game loop once per rendered frame. */
  nextFrame(): void {
    this.frameCount += 1;
  }

  /** Used when restoring a save. */
  restoreElapsed(seconds: number): void {
    this.elapsedSeconds = seconds;
  }
}
