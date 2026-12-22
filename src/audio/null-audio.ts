import type { AudioService } from '../contracts';

/** Silent AudioService for tests and tools. */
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
