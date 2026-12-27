import {
  SYSTEM_ORDER,
  audioCueId,
  type GameServices,
  type GameSystem,
  type Unsubscribe,
} from '../contracts';

const { exp, max, min, random } = Math;
const clamp = (n: number) => max(0, min(1, n));
const ramp = (n: number, from: number, to: number) => {
  const t = clamp((n - from) / (to - from));
  return t * t * (3 - 2 * t);
};

/** Seconds of nothing at all after the last pull, before their chest finds out. */
const DAWNS = 2.4;
/** Seconds between two times that it pulls, at first and at its worst. */
const PULLS = [4, 0.85] as const;
/** Without any harm in it, how far it goes, and in how many seconds. */
const SAFE = 0.6;
const LASTS = 60;
/** Whoever goes under again this soon goes on from where they were. */
const AGAIN = 8;
/** Seconds after the first air in which that gasp is still the only one. */
const FRESH = 1;

/** What becomes of whoever is out of air, for the rest of the game to show. */
export interface Starving {
  /** The last of it has gone, or there is air again. */
  emptied(out: boolean): void;
  /** Their chest pulls, that hard from 0 to 1. */
  heaved(strength: number): void;
  /** They have air, and need it that badly from 0 to 1. */
  winded(strength: number): void;
  /** Sudden sounds are to come more gently. */
  gentle(): boolean;
}

/**
 * From the last breath to the next one. The tank gives one dry pull and then nothing, their body
 * fights for air behind shut lips, the world goes away until there is only a heart, and that slows
 * down. It is laid over however long they have, which survival decides, and one great gasp ends it.
 */
export class LastAir implements GameSystem {
  readonly id = 'last-air';
  /** After survival has counted what it costs, and before the breath that they are not taking. */
  readonly order = SYSTEM_ORDER.gameplay + 4;
  out = false;
  /** How far gone they are, from 0 to 1, where they black out. */
  gone = 0;
  /** How silent the world is, how much of their heart they hear, and how dark it gets. From 0 to 1. */
  hush = 0;
  pulse = 0;
  dim = 0;
  /** How well they were when it began, which is all that they have to lose. */
  private began = 1;
  private seconds = 0;
  private since = Infinity;
  private pullIn = 0;
  private readonly told = new Set<string>();
  private services: GameServices | null = null;
  private readonly off: Unsubscribe[] = [];

  constructor(private readonly body: Starving) {}

  /** How hard their heart works, from 0 to 1. */
  get strain(): number {
    return 0.5 + 0.5 * ramp(this.gone, 0, 0.4);
  }

  /** They have no air, or had none a moment ago. */
  get fresh(): boolean {
    return this.out || this.since < FRESH;
  }

  init(services: GameServices): void {
    this.services = services;
    const { bus } = services;
    this.off.push(
      // The same rule as in survival-system.ts, so both begin and end together.
      bus.on('player:dive-changed', ({ breath, phase }) => {
        const out = phase === 'ascending' && breath <= 0.02;
        if (out === this.out) return;
        if (out) this.run();
        else this.gasp();
      }),
      // They black out. Whatever they breathe next, they do not notice.
      bus.on('survival:collapsed', () => {
        if (!this.out) return;
        this.out = false;
        this.since = Infinity;
        this.body.emptied(false);
      }),
      bus.on('save:loaded', () => {
        if (this.out) this.body.emptied(false);
        this.out = false;
        this.gone = this.hush = this.pulse = this.dim = 0;
        this.since = Infinity;
      }),
    );
  }

  private get condition(): number {
    return this.services?.survival?.condition ?? 1;
  }

  /** In words the first time. After that it is known. */
  private play(name: string, volume: number): void {
    const again = this.told.has(name);
    this.told.add(name);
    this.services?.audio.play(audioCueId(again ? `${name}_on` : name), { volume });
  }

  private run(): void {
    this.out = true;
    if (this.since > AGAIN) {
      this.began = max(0.01, this.condition);
      this.gone = this.seconds = 0;
    }
    this.pullIn = DAWNS;
    this.body.emptied(true);
    this.play('air_empty', 1);
  }

  private gasp(): void {
    this.out = false;
    this.since = 0;
    // Even somebody who was only just out of it needs that one.
    const need = 0.55 + 0.45 * ramp(this.gone, 0, 0.45);
    this.play('air_gasp', need * (this.body.gentle() ? 0.6 : 1));
    this.body.emptied(false);
    this.body.winded(need);
  }

  private suffer(dt: number): void {
    this.seconds += dt;
    const left = this.condition / this.began;
    const far = left < 1 ? 1 - left : min(SAFE, this.seconds / LASTS);
    // A blow takes some of it all at once, and they feel that a moment later.
    this.gone += (clamp(far) - this.gone) * (1 - exp(-3 * dt));
    this.pullIn -= dt;
    if (this.pullIn > 0) return;
    const { gone } = this;
    const hard = ramp(gone, 0, 0.6);
    // In the end they have no strength left for it.
    const strength = (0.4 + 0.6 * hard) * (1 - 0.75 * ramp(gone, 0.72, 1));
    this.pullIn = (PULLS[0] + (PULLS[1] - PULLS[0]) * hard) * (0.85 + 0.3 * random());
    this.play('air_fight', strength);
    this.body.heaved(strength);
  }

  update(dt: number): void {
    const { services } = this;
    if (!services || services.clock.paused || dt <= 0) return;
    this.since += dt;
    if (this.out) this.suffer(dt);
    const { out, gone } = this;
    const quiet = out ? 0.3 + 0.7 * ramp(gone, 0.4, 0.92) : 0;
    const dark = out ? 0.12 + 0.88 * ramp(gone, 0.3, 1) : 0;
    // It goes away slowly, and all of it is back at once.
    this.hush += (quiet - this.hush) * (1 - exp(-(out ? 2 : 8) * dt));
    this.pulse += (Number(out) - this.pulse) * (1 - exp(-(out ? 2 : 0.4) * dt));
    this.dim += (dark - this.dim) * (1 - exp(-(out ? 2 : 3) * dt));
    for (const key of ['hush', 'pulse', 'dim'] as const) if (this[key] < 0.004) this[key] = 0;
  }

  dispose(): void {
    for (const stop of this.off.splice(0)) stop();
    this.services = null;
  }
}
