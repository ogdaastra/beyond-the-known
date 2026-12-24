import type { InputAction, InputService, Vec2 } from '../contracts';
import { DEFAULT_BINDINGS } from './default-bindings';

/** Stand-in InputService that reports no input. */
export function createNullInput(): InputService {
  const bindings: Record<InputAction, readonly string[]> = { ...DEFAULT_BINDINGS };
  return {
    isDown: () => false,
    amount: () => 0,
    wasPressed: () => false,
    lookDelta: (): Vec2 => [0, 0],
    stickDelta: (): Vec2 => [0, 0],
    device: 'keys',
    pointerLocked: false,
    requestPointerLock: () => undefined,
    bindings: () => bindings,
    rebind(action, codes) {
      bindings[action] = [...codes];
    },
  };
}
