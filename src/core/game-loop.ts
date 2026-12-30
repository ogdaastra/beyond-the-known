import { FIXED_TIMESTEP_SECONDS, type GameSystem } from '../contracts';
import type { SimulationClock } from './clock';
import type { PerfMonitor } from './perf-monitor';
import { frameBegan } from './rest';

/** Tolerance for floating-point drift, so 1/30 s reliably yields two 1/60 s steps. */
const EPSILON = 1e-9;

export interface FrameScheduler {
  request(callback: (timeMs: number) => void): number;
  cancel(handle: number): void;
  now(): number;
}

export const browserScheduler: FrameScheduler = {
  request: (callback) => requestAnimationFrame(callback),
  cancel: (handle) => {
    cancelAnimationFrame(handle);
  },
  now: () => performance.now(),
};

export interface GameLoopOptions {
  readonly systems: readonly GameSystem[];
  readonly clock: SimulationClock;
  readonly perf?: PerfMonitor;
  readonly scheduler?: FrameScheduler;
  /** Upper bound on fixed steps per frame, so a slow frame cannot spiral. */
  readonly maxSubSteps?: number;
}

/**
 * Fixed-timestep loop: simulation runs at exactly 60 Hz (`fixedUpdate`), rendering runs once
 * per display frame (`update`) with an interpolation factor. Systems run in `order`.
 */
export class GameLoop {
  private readonly systems: readonly GameSystem[];
  private readonly scheduler: FrameScheduler;
  private readonly maxSubSteps: number;
  private accumulator = 0;
  private lastTime: number | null = null;
  private handle: number | null = null;

  constructor(private readonly options: GameLoopOptions) {
    this.systems = [...options.systems].sort((a, b) => a.order - b.order);
    this.scheduler = options.scheduler ?? browserScheduler;
    this.maxSubSteps = options.maxSubSteps ?? 15;
  }

  get running(): boolean {
    return this.handle !== null;
  }

  start(): void {
    if (this.handle !== null) return;
    this.lastTime = null;
    const frame = (time: number): void => {
      this.handle = this.scheduler.request(frame);
      this.tick(time);
    };
    this.handle = this.scheduler.request(frame);
  }

  stop(): void {
    if (this.handle !== null) this.scheduler.cancel(this.handle);
    this.handle = null;
  }

  /** Advance one display frame. Public so tests can drive the loop deterministically. */
  tick(timeMs: number): void {
    const { clock, perf } = this.options;
    frameBegan(timeMs);
    const cpuStart = this.scheduler.now();
    const frameSeconds =
      this.lastTime === null ? 0 : Math.min((timeMs - this.lastTime) / 1000, 0.25);
    this.lastTime = timeMs;

    if (!clock.paused) {
      this.accumulator += frameSeconds;
      let steps = 0;
      while (this.accumulator >= FIXED_TIMESTEP_SECONDS - EPSILON && steps < this.maxSubSteps) {
        for (const system of this.systems) {
          if (system.fixedUpdate)
            this.timed(system, () => system.fixedUpdate?.(FIXED_TIMESTEP_SECONDS));
        }
        clock.advance(FIXED_TIMESTEP_SECONDS);
        this.accumulator = Math.max(0, this.accumulator - FIXED_TIMESTEP_SECONDS);
        steps += 1;
      }
      if (steps === this.maxSubSteps) this.accumulator = 0;
    }

    const alpha = clock.paused ? 1 : this.accumulator / FIXED_TIMESTEP_SECONDS;
    for (const system of this.systems) {
      if (system.update) this.timed(system, () => system.update?.(frameSeconds, alpha));
    }
    clock.nextFrame();
    perf?.recordFrame(frameSeconds * 1000, this.scheduler.now() - cpuStart, cpuStart - timeMs);
  }

  private timed(system: GameSystem, run: () => void): void {
    const perf = this.options.perf;
    if (!perf) {
      run();
      return;
    }
    const start = this.scheduler.now();
    run();
    perf.recordSystem(system.id, this.scheduler.now() - start);
  }
}
