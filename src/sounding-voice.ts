import type { WebAudio } from './audio';
import type { GameServices, GameSystem } from './contracts';

/** What the rooms under the trench sound like to somebody in them. Only main uses it. */
export function soundingVoice(
  _audio: WebAudio,
  _services: GameServices,
  /** At the controls of something, with a hull between them and the water. */
  _aboard: () => boolean,
): GameSystem[] {
  return [];
}
