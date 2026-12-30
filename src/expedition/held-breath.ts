import {
  SYSTEM_ORDER,
  audioCueId,
  type GameServices,
  type GameSystem,
  type Unsubscribe,
} from '../contracts';

const { exp, max, min } = Math;
const clamp = (n: number) => max(0, min(1, n));
const ramp = (n: number, from: number, to: number) => {
  const t = clamp((n - from) / (to - from));
  return t * t * (3 - 2 * t);
};

/** Seconds that somebody calm can keep it up for who does not move at all. */
export const LONGEST = 26;
/** Seconds at rest until their lungs have all of it back. */
const REST = 10;
/** Whoever has less than this left is still panting, and cannot shut their mouth again yet. */
const READY = 0.7;
/** Seconds that a breath is held for at the least. A finger that slips is no reason to stutter. */
const LEAST = 0.7;
/** Their chest starts to heave once so much of it is gone. */
const HEAVES = 0.5;
/** Seconds that a gasp is heard for by whatever listens. */
const RINGS = 2.2;

/** How much more there is in the chest of somebody who has had the best of nights. */
const DEEPER = 0.5;

/** How many times as long somebody can keep it up who has slept that well, from 0 to 1. */
const depthOf = (fresh: number): number => 1 + DEEPER * clamp(fresh);
/** Whole seconds of it, for somebody calm who does not move. */
export const breathSeconds = (fresh: number): number => Math.round(LONGEST * depthOf(fresh));

/** What only the composition root can say about the explorer. */
export interface Chest {
  /** It is their own breath, and nothing else has their mind or their keys. */
  free(): boolean;
  /** Metres a second. */
  pace(): number;
  /** From 0 to 1. */
  fear(): number;
  /** What they held it for is over, so that whatever they let go of now comes out as relief. */
  relieved?(): boolean;
}

/** How fast the air in their chest goes, where 1 is somebody calm who does not move. */
export const spending = (pace: number, fear: number): number =>
  1 + 1.5 * ramp(pace, 0.9, 3.8) + 0.5 * clamp(fear);

/**
 * Holding their breath, to be hard to find. It gives them silence and takes it back with interest:
 * the longer it lasts the harder their chest pulls, and whoever does not let go in time gasps, which
 * is the loudest thing that they can do out there.
 */
export class HeldBreath implements GameSystem {
  readonly id = 'held-breath';
  /** Before the breath that goes on without them (breath.ts). */
  readonly order = SYSTEM_ORDER.gameplay + 5;
  holding = false;
  /** How much of it is gone, from 0 to 1. */
  used = 0;
  /** How far everything has gone silent, from 0 to 1. */
  hush = 0;
  /** How much of their own heart they hear for it. It takes a while to be forgotten. */
  pulse = 0;
  /** How plainly their gasp can be heard, from 0 to 1. */
  gasp = 0;
  /** The view closes in with this, from 0 to 1. */
  dim = 0;
  private since = 0;
  private heaveIn = 0;
  /** The key has to come up before it counts again. */
  private stuck = false;
  private drowning = false;
  private told = new Set<string>();
  private services: GameServices | null = null;
  private readonly off: Unsubscribe[] = [];

  constructor(
    private readonly chest: Chest,
    /** How silent it is in their ears, from 0 to 1. Told in every frame. */
    private readonly silence: (hush: number) => void = () => undefined,
    /** Their chest heaves, that hard from 0 to 1. */
    private readonly heaved: (strength: number) => void = () => undefined,
  ) {}

  /** How much it hurts, from 0 to 1. */
  get strain(): number {
    return ramp(this.used, 0.35, 1);
  }

  init(services: GameServices): void {
    this.services = services;
    const { bus } = services;
    this.off.push(
      bus.on('player:dive-changed', ({ phase }) => {
        this.drowning = phase === 'ascending';
      }),
      // Whatever happens to them now, happens to somebody who breathes.
      bus.on('survival:collapsed', () => {
        if (!this.holding) return;
        this.holding = false;
        this.stuck = true;
        this.say(false);
      }),
      bus.on('save:loaded', () => {
        this.holding = this.stuck = this.drowning = false;
        this.used = this.hush = this.pulse = this.gasp = this.dim = 0;
        this.silence(0);
      }),
    );
  }

  private say(lost: boolean): void {
    const { holding: held, used } = this;
    this.services?.bus.emit('player:breath-held', { held, lost, used });
  }

  /** In words the first time. After that it is known, except for what gives them away. */
  private play(name: string, volume = 1): void {
    const again = this.told.has(name);
    this.told.add(name);
    this.services?.audio.play(audioCueId(again ? `${name}_on` : name), { volume });
  }

  private take(): void {
    this.holding = true;
    this.since = 0;
    this.heaveIn = 0;
    this.gasp = 0;
    this.play('hold_in');
    this.say(false);
  }

  private letGo(): void {
    this.holding = false;
    if (this.chest.relieved?.()) {
      this.play('hold_relief');
      this.say(false);
      return;
    }
    this.play('hold_out', 0.6 + 0.4 * this.used);
    this.say(false);
    // Bubbles again, and a little more of them than before.
    this.gasp = max(this.gasp, 0.35 * this.strain);
  }

  /** They gasp for air, whether or not they still held it. Nobody is left to hear that. */
  relieve(): void {
    this.stuck = true;
    if (this.holding) this.letGo();
    else this.play('hold_relief');
  }

  /** It is knocked out of them, or they cannot do it any longer. */
  lose(): void {
    if (!this.holding) return;
    if (this.chest.relieved?.()) {
      this.relieve();
      return;
    }
    this.holding = false;
    this.stuck = true;
    this.used = max(this.used, 0.85);
    this.gasp = 1;
    this.play('hold_gasp');
    this.say(true);
  }

  private heave(dt: number): void {
    if (this.used < HEAVES) return;
    this.heaveIn -= dt;
    if (this.heaveIn > 0) return;
    const hard = clamp((this.used - HEAVES) / (1 - HEAVES));
    this.heaveIn = 3.4 - 2.5 * hard;
    this.play('hold_heave', 0.45 + 0.55 * hard);
    this.heaved(0.35 + 0.65 * hard);
  }

  update(dt: number): void {
    const { services, chest } = this;
    if (!services || services.clock.paused || dt <= 0) return;
    const free = chest.free() && (services.survival?.condition ?? 1) > 0;
    const wanted = services.input.isDown('hold_breath');
    if (!wanted) this.stuck = false;
    // More air goes in, and takes as much longer to get back. So a tank lasts no longer for it.
    const depth = depthOf(services.survival?.fresh ?? 0);
    if (this.holding) {
      this.since += dt;
      this.used = min(
        1,
        this.used + (dt / (LONGEST * depth)) * spending(chest.pace(), chest.fear()),
      );
      if (this.used >= 1 || this.drowning) this.lose();
      else if (!free || (!wanted && this.since > LEAST)) this.letGo();
      else this.heave(dt);
    } else {
      this.used = max(0, this.used - dt / (REST * depth));
      if (wanted && free && !this.stuck && !this.drowning && this.used < READY) this.take();
    }
    const { holding, strain } = this;
    // It goes quiet as the breath comes in, and all of it is back at once.
    const quiet = holding && this.since > 0.35 ? 1 : 0;
    this.hush += (quiet - this.hush) * (1 - exp(-(quiet ? 3.2 : 7) * dt));
    this.pulse += (Number(holding) - this.pulse) * (1 - exp(-(holding ? 1.6 : 0.5) * dt));
    this.dim += ((holding ? strain : 0) - this.dim) * (1 - exp(-(holding ? 3 : 2.2) * dt));
    for (const key of ['hush', 'pulse', 'dim'] as const) if (this[key] < 0.004) this[key] = 0;
    this.gasp = max(0, this.gasp - dt / RINGS);
    this.silence(this.hush);
  }

  dispose(): void {
    for (const stop of this.off.splice(0)) stop();
    this.services = null;
  }
}
