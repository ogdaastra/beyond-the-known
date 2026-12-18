import type { AudioService } from '../contracts';

/** Silent AudioService. Agent 6 replaces it with the Web Audio engine. */
export function createNullAudio(): AudioService {
  return {
    unlocked: false,
    resume: () => Promise.resolve(),
    play: () => null,
    setListener: () => undefined,
    setAmbience: () => undefined,
    setMasterVolume: () => undefined,
  };
}
