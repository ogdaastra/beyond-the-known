import { readTile } from './decode';
import type { TileGone, TileReply, TileRequest } from './loader';
import { rockOf } from './rock';

/** Milliseconds without another tile after which nobody is taken to wait for land. */
const QUIET = 1000;
/** What is left to do for the tiles that have gone out, one at a time. */
const later = new Map<number, () => void>();
let resting: ReturnType<typeof setTimeout> | undefined;
function rest(wait: number) {
  clearTimeout(resting);
  if (later.size)
    resting = setTimeout(() => {
      const [id = 0, job] = later.entries().next().value ?? [];
      later.delete(id);
      job?.();
      rest(0);
    }, wait);
}

self.onmessage = async ({ data }: MessageEvent<TileRequest | TileGone>) => {
  if ('gone' in data) {
    later.delete(data.gone);
    return;
  }
  const { id, url, coarse } = data;
  rest(QUIET);
  try {
    const response = await fetch(url);
    if (!response.ok || !response.body) throw new Error(`Request failed (${response.status})`);
    const plain = response.body.pipeThrough(new DecompressionStream('gzip'));
    const bytes = new Uint8Array(await new Response(plain).arrayBuffer());
    const tile = await readTile(bytes, coarse);
    const { positions, normals, colours, kinds, floors, levels, spheres, solid, starts, faces } =
      tile;
    // The tile is given away. This much of it stays.
    const [points, [finest]] = [positions.slice(), levels];
    const mine = finest && { ...finest, squares: finest.squares.map((list) => list.slice()) };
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
        ...levels.flatMap(({ squares }) => squares.map((list) => list.buffer)),
        ...(solid ? [solid.buffer] : []),
      ],
    });
    later.set(id, () => {
      const lows = rockOf(points, mine);
      self.postMessage({ id, lows } satisfies TileReply, { transfer: [lows.metres.buffer] });
    });
  } catch (error) {
    self.postMessage({ id, error: String(error) } satisfies TileReply);
  }
  rest(QUIET);
};
