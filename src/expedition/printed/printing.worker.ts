import type { BufferGeometry } from 'three';
import { make } from '.';

/** The numbers of one shape, by the name that each list has in it. */
export type Lists = Readonly<Record<string, readonly [values: Float32Array, each: number]>>;
export interface Shaped {
  readonly lists: Lists;
  readonly index: Uint32Array | Uint16Array;
}
export interface PrintReply {
  readonly id: number;
  readonly piece: {
    readonly solid: Shaped;
    readonly clear: Shaped | null;
    readonly height: number;
    readonly half: readonly [number, number];
  } | null;
}
export interface PrintRequest {
  readonly id: number;
  readonly item: string;
}

function lists(geometry: BufferGeometry): Shaped {
  return {
    lists: Object.fromEntries(
      Object.entries(geometry.attributes).map(([name, { array, itemSize }]) => [
        name,
        [array as Float32Array, itemSize] as const,
      ]),
    ),
    index: geometry.index?.array as Uint32Array,
  };
}

/** The big ones take a tenth of a second, which would be seen in the game. */
self.onmessage = ({ data: { id, item } }: MessageEvent<PrintRequest>) => {
  const made = make(item);
  const piece = made && {
    solid: lists(made.solid),
    clear: made.clear && lists(made.clear),
    height: made.height,
    half: made.half,
  };
  const all = piece ? [piece.solid, piece.clear].filter((one) => one !== null) : [];
  self.postMessage({ id, piece } satisfies PrintReply, {
    transfer: all.flatMap((one) => [
      one.index.buffer,
      ...Object.values(one.lists).map(([values]) => values.buffer),
    ]),
  });
};
