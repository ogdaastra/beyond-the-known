import type { Chunk } from '../chunk-grid';
import type { Lows } from '../../contracts';
import type { TerrainTile } from './tile-file';

export interface TileRequest {
  readonly id: number;
  readonly url: string;
  readonly coarse: boolean;
}
/** Land that has gone again, so nobody asks any more what it hides. */
export interface TileGone {
  readonly gone: number;
}
export type TileReply =
  | { readonly id: number; readonly tile: TerrainTile }
  | { readonly id: number; readonly lows: Lows }
  | { readonly id: number; readonly error: string };

interface Pending {
  readonly resolve: (tile: TerrainTile) => void;
  readonly reject: (error: Error) => void;
}

/** One worker that fetches, unpacks and sorts the land, away from the frame. */
export class TileLoader {
  private readonly worker = new Worker(new URL('./terrain.worker.ts', import.meta.url), {
    type: 'module',
  });
  private readonly pending = new Map<number, Pending>();
  /** Land that is there already. What it hides is told later. */
  private readonly untold = new Map<number, (lows: Lows) => void>();
  private readonly ids = new WeakMap<TerrainTile, number>();
  private next = 0;
  private closed: Error | null = null;

  /** Everything to be loaded for a square: the land, and any that lies under it. */
  constructor(private readonly tileUrls: (chunk: Chunk) => readonly string[]) {
    this.worker.onmessage = ({ data }: MessageEvent<TileReply>) => {
      if ('lows' in data) {
        this.untold.get(data.id)?.(data.lows);
        this.untold.delete(data.id);
        return;
      }
      const waiting = this.pending.get(data.id);
      this.pending.delete(data.id);
      if ('tile' in data) {
        const lows = new Promise<Lows>((tell) => this.untold.set(data.id, tell));
        const tile = { ...data.tile, lows };
        this.ids.set(tile, data.id);
        waiting?.resolve(tile);
      } else waiting?.reject(new Error(data.error));
    };
    this.worker.onerror = (event) => {
      this.close(new Error(event.message));
    };
    this.worker.onmessageerror = () => {
      this.close(new Error('Unreadable terrain worker reply'));
    };
  }

  /** Pass directly to ChunkStream. Only charted chunks have a file. */
  readonly prepare = (chunk: Chunk): Promise<readonly TerrainTile[] | null> => {
    if (this.closed) return Promise.reject(this.closed);
    const urls = this.tileUrls(chunk);
    if (!urls.length) return Promise.resolve(null);
    return Promise.all(urls.map((url) => this.fetch(chunk, url)));
  };

  private fetch(chunk: Chunk, url: string): Promise<TerrainTile> {
    return new Promise((resolve, reject) => {
      const id = this.next++;
      this.pending.set(id, { resolve, reject });
      this.worker.postMessage({
        id,
        url: new URL(url, self.location.href).href,
        coarse: chunk.lod !== 'full',
      } satisfies TileRequest);
    });
  }

  /** Call this once the land has been taken away. */
  forget(tile: TerrainTile): void {
    const gone = this.ids.get(tile);
    if (gone !== undefined && this.untold.delete(gone))
      this.worker.postMessage({ gone } satisfies TileGone);
  }

  dispose(): void {
    this.close(new Error('Terrain loader closed'));
  }

  private close(error: Error): void {
    this.closed ??= error;
    this.worker.terminate();
    for (const { reject } of this.pending.values()) reject(this.closed);
    this.pending.clear();
    this.untold.clear();
  }
}
