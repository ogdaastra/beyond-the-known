import type { Drawn, Fewer } from './fewer';
import type { FewerAsk, FewerReply } from './fewer.worker';

let worker: Worker | null = null;
let asked = 0;
const waiting = new Map<number, (found: readonly Fewer[]) => void>();

/** `fewer`, worked out beside the game. Nothing is found where that cannot be done. */
export function fewerLater(shape: Drawn, errors: readonly number[]): Promise<readonly Fewer[]> {
  if (typeof Worker === 'undefined') return Promise.resolve([]);
  if (!worker) {
    worker = new Worker(new URL('./fewer.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data: { id, found } }: MessageEvent<FewerReply>) => {
      waiting.get(id)?.(found);
      waiting.delete(id);
    };
    // Everything is then drawn as it was made.
    worker.onerror = () => {
      for (const done of waiting.values()) done([]);
      waiting.clear();
    };
  }
  const id = ++asked;
  return new Promise((done) => {
    waiting.set(id, done);
    worker?.postMessage({ id, shape, errors } satisfies FewerAsk);
  });
}
