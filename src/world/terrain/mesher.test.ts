import { afterEach, expect, it, vi } from 'vitest';
import type { Chunk } from '../chunk-grid';
import { TerrainMesher, type MeshReply, type MeshRequest } from './mesher';

const chunk: Chunk = { x: 0, z: 0, key: '0,0', lod: 'low' };

class WorkerStub {
  static latest: WorkerStub;
  constructor() {
    WorkerStub.latest = this;
  }
  onmessage: ((event: { data: MeshReply }) => void) | null = null;
  terminate = vi.fn();
  postMessage = vi.fn((_request: MeshRequest, _buffers: ArrayBuffer[]) => {});
}

function setup() {
  vi.stubGlobal('Worker', WorkerStub);
  const fetchTile = vi.fn(() => Promise.resolve(new Response(new ArrayBuffer(67 * 67 * 4))));
  vi.stubGlobal('fetch', fetchTile);
  const mesher = new TerrainMesher((tile) => (tile.x === 0 ? '/streamed/test-east.bin' : null));
  return { worker: WorkerStub.latest, fetchTile, mesher };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

it('skips missing sources, passes the requested detail and transfers the tile buffer', async () => {
  const { worker, fetchTile, mesher } = setup();
  const prepare = mesher.prepare;
  await expect(prepare({ ...chunk, x: 1, key: '1,0' })).resolves.toBeNull();
  expect(fetchTile).not.toHaveBeenCalled();
  const pending = prepare(chunk);
  await vi.waitFor(() => {
    expect(worker.postMessage).toHaveBeenCalledOnce();
  });
  const call = worker.postMessage.mock.calls[0];
  if (!call) throw new Error('No worker request');
  const [request, buffers] = call;
  expect(fetchTile).toHaveBeenCalledWith('/streamed/test-east.bin');
  expect(request.lod).toBe('low');
  expect(buffers[0]).toBe(request.heights.buffer);
  const mesh = {
    positions: new Float32Array(),
    normals: new Float32Array(),
    indices: new Uint32Array(),
  };
  worker.onmessage?.({ data: { mesh } });
  await expect(pending).resolves.toBe(mesh);
  mesher.dispose();
});

it('reports bad tiles, rejects overlapping jobs and settles pending work on shutdown', async () => {
  const { worker, mesher, fetchTile } = setup();
  fetchTile.mockResolvedValueOnce(new Response(null, { status: 404 }));
  await expect(mesher.prepare(chunk)).rejects.toThrow('404');
  const data = new Float32Array(67 * 67);
  const first = mesher.mesh(data, 'full');
  worker.onmessage?.({ data: { error: 'bad tile' } });
  await expect(first).rejects.toThrow('bad tile');
  const pending = mesher.mesh(data, 'low');
  await expect(mesher.mesh(data, 'full')).rejects.toThrow('busy');
  mesher.dispose();
  await expect(pending).rejects.toThrow('disposed');
  await expect(mesher.prepare(chunk)).rejects.toThrow('closed');
  expect(worker.terminate).toHaveBeenCalledOnce();
});
