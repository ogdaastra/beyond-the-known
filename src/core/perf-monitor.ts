export interface PerfSnapshot {
  readonly frames: number;
  readonly fps: number;
  readonly frameMsAvg: number;
  readonly frameMsP95: number;
  /** CPU milliseconds spent inside the loop per frame (all systems). */
  readonly cpuMsAvg: number;
  /** Average CPU milliseconds per system per frame, keyed by system id. */
  readonly systemsMs: Readonly<Record<string, number>>;
}

/** Rolling-window frame statistics. Cheap enough to leave on in production builds. */
export class PerfMonitor {
  private readonly frameMs: Float64Array;
  private readonly cpuMs: Float64Array;
  private readonly systemTotals = new Map<string, number>();
  private systemSamples = 0;
  private index = 0;
  private filled = 0;
  private frames = 0;

  constructor(private readonly windowSize = 120) {
    this.frameMs = new Float64Array(windowSize);
    this.cpuMs = new Float64Array(windowSize);
  }

  recordFrame(frameMs: number, cpuMs: number): void {
    this.frameMs[this.index] = frameMs;
    this.cpuMs[this.index] = cpuMs;
    this.index = (this.index + 1) % this.windowSize;
    this.filled = Math.min(this.filled + 1, this.windowSize);
    this.frames += 1;
    this.systemSamples += 1;
    if (this.systemSamples > this.windowSize) {
      // Decay totals so the per-system averages follow recent frames.
      for (const [id, total] of this.systemTotals) {
        this.systemTotals.set(id, total * 0.5);
      }
      this.systemSamples = Math.ceil(this.systemSamples * 0.5);
    }
  }

  recordSystem(id: string, ms: number): void {
    this.systemTotals.set(id, (this.systemTotals.get(id) ?? 0) + ms);
  }

  snapshot(): PerfSnapshot {
    const n = this.filled;
    if (n === 0) {
      return { frames: 0, fps: 0, frameMsAvg: 0, frameMsP95: 0, cpuMsAvg: 0, systemsMs: {} };
    }
    const frames = Array.from(this.frameMs.subarray(0, n)).sort((a, b) => a - b);
    const frameAvg = frames.reduce((sum, v) => sum + v, 0) / n;
    const cpuAvg = Array.from(this.cpuMs.subarray(0, n)).reduce((sum, v) => sum + v, 0) / n;
    const p95 = frames[Math.min(n - 1, Math.floor(n * 0.95))] ?? 0;
    const systemsMs: Record<string, number> = {};
    const samples = Math.max(1, this.systemSamples);
    for (const [id, total] of this.systemTotals) {
      systemsMs[id] = total / samples;
    }
    return {
      frames: this.frames,
      fps: frameAvg > 0 ? 1000 / frameAvg : 0,
      frameMsAvg: frameAvg,
      frameMsP95: p95,
      cpuMsAvg: cpuAvg,
      systemsMs,
    };
  }
}
