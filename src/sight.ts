import { SYSTEM_ORDER, type GameServices, type GameSystem } from './contracts';

const { exp, max, min } = Math;
const ramp = (n: number, from: number, to: number) => {
  const t = max(0, min(1, (n - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** Seconds in which an eye goes most of the way from far to near, or back. */
const SETS = 0.16;

/** How far fear has narrowed what they see. It takes a real fright, and never closes all the way. */
export const narrowed = (fear: number): number => ramp(fear, 0.28, 0.95);

/**
 * What the state of the explorer does to their eyes. How those take the light is worked out where the
 * light is, in `rendering/eye.ts`.
 */
export class Sight implements GameSystem {
  readonly id = 'sight';
  readonly order = SYSTEM_ORDER.render - 2;
  private services: Pick<GameServices, 'render'> | null = null;
  private near = 0;

  constructor(
    private readonly fear: () => number,
    /** How far something in their hand is up before their eyes, from 0 to 1. */
    private readonly held: () => number,
    /** They want the world to go out of focus behind that. */
    private readonly focus: () => boolean,
  ) {}

  init(services: GameServices): void {
    this.services = services;
  }

  /** It runs on while the game stands still, because that is when somebody looks into their pack. */
  update(dt: number): void {
    const fear = narrowed(this.fear());
    // Whoever is hunted does not take their eyes off what is out there.
    const near = this.focus() ? ramp(this.held(), 0.45, 1) * (1 - fear) : 0;
    this.near += (near - this.near) * (1 - exp(-min(dt, 0.1) / SETS));
    if (near === 0 && this.near < 0.01) this.near = 0;
    this.services?.render.feel?.(fear, this.near);
  }

  dispose(): void {
    this.services?.render.feel?.(0, 0);
    this.services = null;
  }
}
