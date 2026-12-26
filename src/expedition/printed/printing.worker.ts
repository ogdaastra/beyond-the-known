import { make } from '.';
import { buffersOf, pack, type Packed } from '../packed';

export interface PrintReply {
  readonly id: number;
  readonly piece: {
    readonly solid: Packed;
    readonly clear: Packed | null;
    readonly height: number;
    readonly half: readonly [number, number];
  } | null;
}
export interface PrintRequest {
  readonly id: number;
  readonly item: string;
}

/** The big ones take a tenth of a second, which would be seen in the game. */
self.onmessage = ({ data: { id, item } }: MessageEvent<PrintRequest>) => {
  const made = make(item);
  const piece = made && {
    solid: pack(made.solid),
    clear: made.clear && pack(made.clear),
    height: made.height,
    half: made.half,
  };
  const all = piece ? [piece.solid, piece.clear].filter((one) => one !== null) : [];
  self.postMessage({ id, piece } satisfies PrintReply, {
    transfer: all.flatMap(buffersOf),
  });
};
