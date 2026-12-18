import type { EventBus, GameEventMap, Unsubscribe } from '../contracts';

type Handler = (payload: never) => void;

/**
 * Synchronous, typed publish/subscribe bus.
 *
 * A throwing handler is isolated: the error is reported and the remaining handlers still run,
 * so one workstream's bug cannot silently break another's system.
 */
export class TypedEventBus<M extends object = GameEventMap> implements EventBus<M> {
  private readonly handlers = new Map<keyof M, Set<Handler>>();

  constructor(
    private readonly onHandlerError: (error: unknown, type: keyof M) => void = reportError,
  ) {}

  on<K extends keyof M>(type: K, handler: (payload: M[K]) => void): Unsubscribe {
    let set = this.handlers.get(type);
    if (!set) {
      set = new Set();
      this.handlers.set(type, set);
    }
    const stored = handler as Handler;
    set.add(stored);
    return () => {
      set.delete(stored);
    };
  }

  once<K extends keyof M>(type: K, handler: (payload: M[K]) => void): Unsubscribe {
    const unsubscribe = this.on(type, (payload) => {
      unsubscribe();
      handler(payload);
    });
    return unsubscribe;
  }

  emit<K extends keyof M>(type: K, payload: M[K]): void {
    const set = this.handlers.get(type);
    if (!set || set.size === 0) return;
    // Copy so handlers may unsubscribe (or subscribe) during dispatch.
    for (const handler of [...set]) {
      try {
        (handler as (payload: M[K]) => void)(payload);
      } catch (error) {
        this.onHandlerError(error, type);
      }
    }
  }

  listenerCount(type: keyof M): number {
    return this.handlers.get(type)?.size ?? 0;
  }
}

function reportError(error: unknown, type: PropertyKey): void {
  console.error(`[event-bus] handler for "${String(type)}" threw`, error);
}
