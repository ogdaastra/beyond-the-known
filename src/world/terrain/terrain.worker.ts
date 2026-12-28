import { readTile } from './decode';
import type { TileReply, TileRequest } from './loader';

self.onmessage = async ({ data: { id, url, coarse } }: MessageEvent<TileRequest>) => {
  try {
    const response = await fetch(url);
    if (!response.ok || !response.body) throw new Error(`Request failed (${response.status})`);
    const plain = response.body.pipeThrough(new DecompressionStream('gzip'));
    const bytes = new Uint8Array(await new Response(plain).arrayBuffer());
    const tile = await readTile(bytes, coarse);
    const { positions, normals, colours, kinds, floors, levels, spheres, solid, starts, faces } =
      tile;
    self.postMessage({ id, tile } satisfies TileReply, {
      transfer: [
        positions.buffer,
        normals.buffer,
        colours.buffer,
        kinds.buffer,
        floors.buffer,
        spheres.buffer,
        starts.buffer,
        faces.buffer,
        tile.lows.metres.buffer,
        ...levels.flatMap(({ squares }) => squares.map((list) => list.buffer)),
        ...(solid ? [solid.buffer] : []),
      ],
    });
  } catch (error) {
    self.postMessage({ id, error: String(error) } satisfies TileReply);
  }
};
