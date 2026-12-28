import type { SaveSlotId, SurvivalMode } from '../contracts';
import type { Preferences } from './settings';

/** What lies over the page while a save is loading, and is there to be played with meanwhile. */
export interface Cover {
  /** How far it has come, from 0 to 1. */
  progress(share: number): void;
  /**
   * The game can be played. Resolves when somebody wants to, which is at once if they only wait.
   * From then on the cover is only still to be seen, and the page under it can be used.
   */
  ready(): Promise<void>;
  /** Gives way to the game. */
  leave(): void;
  /** It cannot be played, and why. The only way from here leads back to the title. */
  fail(words: string): void;
}

/** What was chosen on the title. The game that it is for is only loaded after that. */
export interface Launch {
  readonly slot: SaveSlotId;
  readonly fresh: boolean;
  /** The save in that slot as the title showed it. No other one is ever replaced by a new game. */
  readonly seen: string | undefined;
  /** The settings and the keys, as a save would hold them. */
  readonly settings: unknown;
  /** Settings that were changed on the title, and that the save does not know of yet. */
  readonly early: Preferences | null;
  readonly mode: SurvivalMode;
  readonly oneLife: boolean;
  readonly cover: Cover;
}
