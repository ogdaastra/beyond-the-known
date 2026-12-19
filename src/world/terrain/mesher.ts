import type { ChunkLod } from '../../contracts';
import type { Chunk } from '../chunk-grid';
import type { TerrainMesh } from './mesh';

export interface MeshRequest {
  readonly heights: Float32Array<ArrayBuffer>;
  readonly lod: ChunkLod;
}

export type MeshReply = { readonly mesh: TerrainMesh } | { readonly error: string };

/** A single reusable worker, fed sequentially by the chunk stream. */
export class TerrainMesher {
  private readonly worker = new Worker(new URL('./terrain.worker.ts', import.meta.url), {
    type: 'module',
  });
  private rejectPending: ((error: Error) => void) | undefined;
  private closed = false;

  constructor(private readonly tileUrl: (chunk: Chunk) => string | null) {
    this.worker.onerror = (event) => {
      this.close(new Error(event.message));
    };
    this.worker.onmessageerror = () => {
      this.close(new Error('Unreadable terrain worker reply'));
    };
  }

  /** Pass directly to ChunkStream. Only authored chunks have a source URL. */
  readonly prepare = async (chunk: Chunk): Promise<TerrainMesh | null> => {
    if (this.closed) throw new Error('Terrain worker closed');
    const url = this.tileUrl(chunk);
    if (url === null) return null;
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Tile ${chunk.key} request failed (${response.status})`);
    return this.mesh(new Float32Array(await response.arrayBuffer()), chunk.lod);
  };

  /** Transfers ownership of the entire height tile to the worker. */
  mesh(heights: Float32Array<ArrayBuffer>, lod: ChunkLod): Promise<TerrainMesh> {
    if (this.closed) return Promise.reject(new Error('Terrain worker closed'));
    if (this.rejectPending) return Promise.reject(new Error('Terrain worker busy'));
    if (heights.byteLength !== heights.buffer.byteLength)
      return Promise.reject(new Error('Expected a dedicated tile buffer'));
    return new Promise((resolve, reject) => {
      this.rejectPending = reject;
      this.worker.onmessage = ({ data }: MessageEvent<MeshReply>) => {
        this.rejectPending = undefined;
        this.worker.onmessage = null;
        if ('mesh' in data) resolve(data.mesh);
        else reject(new Error(data.error));
      };
      try {
        this.worker.postMessage({ heights, lod } satisfies MeshRequest, [heights.buffer]);
      } catch (error) {
        this.rejectPending = undefined;
        this.worker.onmessage = null;
        reject(error instanceof Error ? error : new Error(String(error)));
      }
    });
  }

  dispose(): void {
    this.close(new Error('Terrain mesher disposed'));
  }

  private close(error: Error): void {
    this.closed = true;
    this.worker.terminate();
    this.worker.onmessage = null;
    this.rejectPending?.(error);
    this.rejectPending = undefined;
  }
}
