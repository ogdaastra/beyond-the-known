import { Sphere, Vector3, type BufferGeometry } from 'three';
import { depositModel } from './deposit-models';
import { SIMPLER, type SimplerShape } from '../core/simplify';
import { shellFor } from './find-shell';
import type { FindReply, FindRequest } from './find.worker';
import { unpack } from './packed';

type Take = (shape: BufferGeometry, shell: readonly Float32Array[]) => void;
interface Order {
  readonly model: string;
  readonly look: number;
  readonly take: Take;
}

/**
 * Shapes of what is gathered, made beside the game when somebody first comes near enough to see
 * them. Where there is no other thread to make them on they are there at once.
 */
export class FindShapes {
  private worker: Worker | null = null;
  private readonly orders = new Map<number, Order>();
  private asked = 0;

  ask(model: string, look: number, take: Take): void {
    const id = ++this.asked;
    this.orders.set(id, { model, look, take });
    const worker = this.start();
    if (worker) worker.postMessage({ id, model, look } satisfies FindRequest);
    else this.makeHere();
  }

  private start(): Worker | null {
    if (this.worker || typeof Worker === 'undefined') return this.worker;
    const worker = new Worker(new URL('./find.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data: { id, shape, simpler, shell, ball } }: MessageEvent<FindReply>) => {
      const order = this.orders.get(id);
      if (!this.orders.delete(id) || !order) return;
      const geometry = unpack(shape);
      const [x, y, z, radius] = ball;
      geometry.boundingSphere = new Sphere(new Vector3(x, y, z), radius);
      geometry.userData[SIMPLER] = simpler.map(({ shape, error }): SimplerShape => {
        const copy = unpack(shape);
        copy.boundingSphere = geometry.boundingSphere?.clone() ?? null;
        return { geometry: copy, error };
      });
      order.take(geometry, shell);
    };
    // Better a short halt than nothing to gather.
    worker.onerror = () => {
      this.makeHere();
    };
    return (this.worker = worker);
  }

  private makeHere(): void {
    const orders = [...this.orders.values()];
    this.orders.clear();
    for (const { model, look, take } of orders) {
      const kind = depositModel(model);
      const shape = (kind.looks?.[look] ?? kind.geometry)();
      take(shape, shellFor(kind, shape));
    }
  }

  dispose(): void {
    this.orders.clear();
    this.worker?.terminate();
    this.worker = null;
  }
}
