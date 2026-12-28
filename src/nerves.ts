import { roarCues } from './audio';
import { SYSTEM_ORDER, type GameServices, type GameSystem, type Unsubscribe } from './contracts';

const { exp, hypot, max, min } = Math;
const ramp = (n: number, from: number, to: number) => {
  const t = max(0, min(1, (n - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** What went through them: a voice from close by, a blow, or a blow to what they sit in. */
export type Shock = 'roar' | 'blow' | 'hull';

/** Metres from which a roar is as bad as it gets, and from which it is only loud. */
const [HERE, THERE] = [15, 90];
/** A part of their health that is lost at once is a blow. Cold and thirst never take so much. */
const BLOW = 0.035;
/** Seconds that hands shake after a shock. */
const SHAKES = 4.5;

/**
 * What fear, cold and pain do to a body, in numbers from 0 to 1 that the hands, the eyes, the ears and
 * the controller all read. So what happens to the explorer happens to every part of them at once.
 */
export class Nerves implements GameSystem {
  readonly id = 'nerves';
  readonly order = SYSTEM_ORDER.gameplay + 2;
  /** How much their hands shake, and how hard they close. */
  tremble = 0;
  clench = 0;
  private after = 0;
  private health: number | null = null;
  private hull: number | null = null;
  private services: GameServices | null = null;
  private readonly told: ((what: Shock, strength: number) => void)[] = [];
  private readonly off: Unsubscribe[] = [];

  constructor(
    /** How frightened they are, from 0 to 1. */
    private readonly fear: () => number,
    /** Somewhere that nothing gets in. */
    private readonly safe: () => boolean,
  ) {}

  /** Hear of every shock, and how bad it is, from 0 to 1. */
  onShock(tell: (what: Shock, strength: number) => void): void {
    this.told.push(tell);
  }

  init(services: GameServices): void {
    this.services = services;
    const { bus, render } = services;
    this.off.push(
      bus.on('audio:cue', ({ cue, position }) => {
        if (!position || !roarCues.has(cue)) return;
        const { x, y, z } = render.camera.position;
        const far = hypot(position[0] - x, position[1] - y, position[2] - z);
        this.shock('roar', (1 - 0.75 * ramp(far, HERE, THERE)) * (this.safe() ? 0.35 : 1));
      }),
      bus.on('vehicle:instruments', (shown) => {
        const lost = (this.hull ?? 0) - (shown?.hull ?? 0);
        const same = this.hull !== null && shown;
        this.hull = shown?.hull ?? null;
        // Water that comes in takes it a little at a time.
        if (same && lost > 0.02) this.shock('hull', min(1, 0.35 + 3 * lost));
      }),
      bus.on('save:loaded', () => {
        this.health = this.hull = null;
        this.tremble = this.clench = this.after = 0;
      }),
    );
  }

  private shock(what: Shock, strength: number): void {
    this.after = max(this.after, strength);
    for (const tell of this.told) tell(what, strength);
  }

  update(dt: number): void {
    const { services } = this;
    if (!services || services.clock.paused || dt <= 0) return;
    const { survival } = services;
    const { condition = 1, warmth = 1, bends } = survival ?? {};
    const dizzy = ramp(bends?.level ?? 0, 0.3, 0.9);
    const lost = (this.health ?? condition) - condition;
    this.health = condition;
    if (lost > BLOW && condition > 0) this.shock('blow', min(1, 0.3 + 3.5 * lost));

    const [fear, cold] = [this.fear(), 1 - ramp(warmth, 0.08, 0.36)];
    // Good sleep makes for steadier hands, as soon as there is nothing left to be afraid of.
    const steadies = 1 + (survival?.fresh ?? 0) * (1 - fear);
    this.after *= exp((-dt * steadies) / SHAKES);
    const harm = 1 - ramp(condition, 0.05, 0.32);
    const shakes = max(cold, 0.7 * ramp(fear, 0.6, 1), 0.7 * harm, 0.8 * this.after, 0.9 * dizzy);
    this.tremble += (shakes - this.tremble) * (1 - exp(-3 * dt));
    const holds = max(ramp(fear, 0.2, 0.9), 0.6 * cold, this.after, 0.7 * dizzy);
    this.clench += (holds - this.clench) * (1 - exp(-4 * dt));
  }

  dispose(): void {
    for (const stop of this.off.splice(0)) stop();
    this.told.length = 0;
    this.services = null;
  }
}
