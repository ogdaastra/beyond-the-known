import type { InputAction, InputService, Vec2 } from '../contracts';
import { DEFAULT_BINDINGS } from './default-bindings';

/** Stand-in InputService that reports no input. Agent 5 replaces it with keyboard/mouse input. */
export function createNullInput(): InputService {
  const bindings: Record<InputAction, readonly string[]> = { ...DEFAULT_BINDINGS };
  return {
    isDown: () => false,
    wasPressed: () => false,
    lookDelta: (): Vec2 => [0, 0],
    pointerLocked: false,
    requestPointerLock: () => undefined,
    bindings: () => bindings,
    rebind(action, codes) {
      bindings[action] = [...codes];
    },
  };
}
