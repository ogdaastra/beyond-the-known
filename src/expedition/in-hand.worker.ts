import { buffersOf, pack, type Packed } from './packed';
import { drawInHand, type SupplyName } from './printed/in-hand';

export interface InHandReply {
  readonly name: SupplyName;
  readonly parts: readonly (readonly [part: string, solid: Packed, clear: Packed | null])[];
}

self.onmessage = ({ data: name }: MessageEvent<SupplyName>) => {
  const parts = Object.entries(drawInHand(name)).map(
    ([part, { solid, clear }]) => [part, pack(solid), clear && pack(clear)] as const,
  );
  self.postMessage({ name, parts } satisfies InHandReply, {
    transfer: parts.flatMap(([, solid, clear]) => [
      ...buffersOf(solid),
      ...(clear ? buffersOf(clear) : []),
    ]),
  });
};
