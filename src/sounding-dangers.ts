import type { GameSystem } from './contracts';
import type { Expedition } from './expedition/expedition';
import type { InteractionSystem } from './gameplay';

export interface Explorer {
  readonly kit: Expedition;
  readonly interaction: InteractionSystem;
  /** Inside a home, or in the cabin of something. */
  sheltered(): boolean;
  /** At the controls of something that is moved by the water. */
  piloting(): boolean;
  still(): boolean;
  /** Fills the lungs by this share. False when they are full already. */
  breathe(share: number): boolean;
}

/** What the water does in the rooms under the trench, and where there is air. Only main uses it. */
export function soundingDangers(_explorer: Explorer): GameSystem[] {
  return [];
}
