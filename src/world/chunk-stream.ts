import type { ChunkLod, EventBus, QualitySettings, Vec3, WorldService } from '../contracts';
import { chunkIndex, chunkPlan, type Chunk } from './chunk-grid';

interface StreamOptions<Data> {
  readonly bus: Pick<EventBus, 'emit'>;
  readonly quality: () => QualitySettings;
  /** Prepare CPU data only. Missing tiles return null. */
  readonly prepare: (chunk: Chunk) => Promise<Data | null>;
  /** Install current data only. Return a release function specific to this instance. */
  readonly install: (chunk: Chunk, data: Data) => () => void;
  readonly onError: (chunk: Chunk, error: unknown) => void;
}

interface Resident {
  readonly lod: ChunkLod;
  readonly release: () => void;
}

/** One outstanding preparation. Replanning drops queued work without touching retained tiles. */
export class ChunkStream<Data> implements Pick<WorldService, 'setFocus'> {
  private readonly resident = new Map<string, Resident>();
  private pending = new Map<string, Chunk>();
  private active: Chunk | undefined;
  private cx = NaN;
  private cz = NaN;
  private distance = NaN;
  private disposed = false;

  constructor(private readonly options: StreamOptions<Data>) {}

  setFocus(position: Vec3, refresh = false): void {
    if (this.disposed) return;
    const x = chunkIndex(position[0]);
    const z = chunkIndex(position[2]);
    const distance = this.options.quality().viewDistance;
    if (!refresh && x === this.cx && z === this.cz && distance === this.distance) return;
    this.cx = x;
    this.cz = z;
    this.distance = distance;
    this.pending = chunkPlan(x, z, distance);
    for (const [key, tile] of this.resident) {
      const requested = this.pending.get(key);
      if (!requested) this.unload(key, tile);
      else if (tile.lod === requested.lod) this.pending.delete(key);
    }
    this.next();
  }

  dispose(): void {
    this.disposed = true;
    this.pending.clear();
    for (const [key, tile] of this.resident) this.unload(key, tile);
  }

  private unload(key: string, tile: Resident): void {
    this.resident.delete(key);
    tile.release();
    this.options.bus.emit('world:chunk-unloaded', { chunk: key });
  }

  private next(): void {
    if (this.active) return;
    const next = this.pending.values().next();
    if (next.done) return;
    this.active = next.value;
    void this.load(next.value);
  }

  private async load(chunk: Chunk): Promise<void> {
    const { key, lod } = chunk;
    const { prepare, install, bus, onError } = this.options;
    try {
      const data = await prepare(chunk);
      if (data === null || this.pending.get(key)?.lod !== lod) return;
      const previous = this.resident.get(key);
      const release = install(chunk, data);
      this.resident.set(key, { lod, release });
      previous?.release();
      bus.emit('world:chunk-loaded', { chunk: key, lod });
    } catch (error) {
      if (this.pending.get(key)?.lod === lod) onError(chunk, error);
    } finally {
      // A later plan may still need this key at a different detail level.
      if (this.pending.get(key)?.lod === lod) this.pending.delete(key);
      this.active = undefined;
      this.next();
    }
  }
}
