import type { GameServices } from './services';

/**
 * A system is a unit of per-frame work registered with the game loop.
 *
 * The loop runs `fixedUpdate` at a fixed 60 Hz simulation rate (deterministic gameplay and
 * physics), then `update` once per rendered frame with the interpolation factor `alpha`.
 */
export interface GameSystem {
  readonly id: string;
  /** Lower runs first. Use the SYSTEM_ORDER bands. */
  readonly order: number;
  init?(services: GameServices): void | Promise<void>;
  fixedUpdate?(dt: number): void;
  update?(dt: number, alpha: number): void;
  dispose?(): void;
}

export const SYSTEM_ORDER = {
  input: 0,
  player: 100,
  physics: 200,
  world: 300,
  gameplay: 400,
  discovery: 500,
  audio: 600,
  ui: 700,
  render: 1000,
} as const;

export const FIXED_TIMESTEP_SECONDS = 1 / 60;
