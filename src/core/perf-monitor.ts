export interface PerfSnapshot {
  readonly frames: number;
  readonly fps: number;
  readonly frameMsAvg: number;
  readonly frameMsP95: number;
  /** CPU milliseconds spent inside the loop per frame (all systems). */
  readonly cpuMsAvg: number;
  /** Average CPU milliseconds per system per frame, keyed by system id. */
  readonly systemsMs: Readonly<Record<string, number>>;
  readonly late: Late;
}

/** Frames that took so much longer than the others that they can be seen. */
export interface Late {
  /** Seconds since counting began. */
  readonly seconds: number;
  readonly worst: number;
  /** How many there were for each cause: a system's id, or `ELSEWHERE`. */
  readonly causes: Readonly<Record<string, number>>;
}
/** Every frame of a stretch of time, for whoever wants more than the last two seconds. */
export interface Tape {
  readonly frameMs: number[];
  readonly cpuMs: number[];
  /** Those that came late, by their number in the lists above, and why. */
  readonly late: { readonly frame: number; readonly cause: string }[];
  /** All that each system took. */
  readonly systems: Map<string, number>;
}
/** Not in the game's own code, but in the browser or on the graphics card. */
export const ELSEWHERE = 'outside the game';
/** The browser was at something else on the game's own thread when the frame should have begun. */
export const BETWEEN = 'the browser between frames';
/** How late a frame has to be, next to the usual one, and in milliseconds at least. */
const [LATE, LEAST] = [1.7, 24] as const;

/** Rolling-window frame statistics. Cheap enough to leave on in production builds. */
export class PerfMonitor {
  private readonly frameMs: Float64Array;
  private readonly cpuMs: Float64Array;
  private readonly systemTotals = new Map<string, number>();
  private systemSamples = 0;
  private index = 0;
  private filled = 0;
  private frames = 0;
  /** What each system took in the frame that is under way. */
  private readonly current = new Map<string, number>();
  /** What the last frame took of the processor, and who took the most. */
  private before = { cpu: 0, most: ELSEWHERE };
  private usual = 0;
  private readonly causes = new Map<string, number>();
  private watched = 0;
  private worst = 0;
  private tape: Tape | null = null;

  constructor(private readonly windowSize = 120) {
    this.frameMs = new Float64Array(windowSize);
    this.cpuMs = new Float64Array(windowSize);
  }

  /** `lagMs` is how long after its time the frame began. */
  recordFrame(frameMs: number, cpuMs: number, lagMs = 0): void {
    // How long a frame stood on the screen depends on what was done in the one before.
    this.watched += frameMs;
    this.tape?.frameMs.push(frameMs);
    this.tape?.cpuMs.push(cpuMs);
    if (this.usual && frameMs > Math.max(LEAST, LATE * this.usual)) {
      const cause =
        this.before.cpu > 0.6 * frameMs
          ? this.before.most
          : lagMs > 0.4 * frameMs
            ? BETWEEN
            : ELSEWHERE;
      this.tape?.late.push({ frame: this.tape.frameMs.length - 1, cause });
      this.causes.set(cause, (this.causes.get(cause) ?? 0) + 1);
      this.worst = Math.max(this.worst, frameMs);
    }
    this.usual += (Math.min(frameMs, 100) - this.usual) * (this.usual ? 0.05 : 1);
    let [most, longest] = [ELSEWHERE, 0];
    for (const [id, ms] of this.current) {
      // Only what it took more than it always does.
      const more = ms - (this.systemTotals.get(id) ?? 0) / Math.max(1, this.systemSamples);
      if (more > longest) [most, longest] = [id, more];
    }
    this.current.clear();
    this.before = { cpu: cpuMs, most };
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
    this.current.set(id, (this.current.get(id) ?? 0) + ms);
    this.tape?.systems.set(id, (this.tape.systems.get(id) ?? 0) + ms);
  }

  /** Count late frames from now on. */
  watch(): void {
    this.causes.clear();
    this.watched = this.worst = 0;
  }

  /** Write down every frame from now on. */
  record(): Tape {
    this.watch();
    return (this.tape = { frameMs: [], cpuMs: [], late: [], systems: new Map() });
  }

  stop(): void {
    this.tape = null;
  }

  snapshot(): PerfSnapshot {
    const n = this.filled;
    const late: Late = {
      seconds: this.watched / 1000,
      worst: this.worst,
      causes: Object.fromEntries([...this.causes].sort(([, a], [, b]) => b - a)),
    };
    if (n === 0) {
      return { frames: 0, fps: 0, frameMsAvg: 0, frameMsP95: 0, cpuMsAvg: 0, systemsMs: {}, late };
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
      late,
    };
  }
}
