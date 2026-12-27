import { hoardFloor } from './hoard-floor';
import {
  lostShape,
  type Asked,
  type GroundAsked,
  type GroundReply,
  type LostReply,
} from './lost-shapes';
import { buffersOf, pack } from './packed';

self.onmessage = ({ data }: MessageEvent<Asked | GroundAsked>) => {
  if ('ground' in data) {
    const floor = pack(hoardFloor(data.ground));
    self.postMessage({ floor } satisfies GroundReply, { transfer: buffersOf(floor) });
    return;
  }
  const { id, ...asked } = data;
  const made = lostShape(asked);
  if (!made) {
    self.postMessage({ id, shape: null } satisfies LostReply);
    return;
  }
  const { skin, height, half, clear } = made;
  // One that is simple enough already is its own copy, and can only be handed over once.
  const levels = made.levels.map((one, i) =>
    pack(made.levels.indexOf(one) < i ? one.clone() : one),
  );
  const shape = { skin, height, half, levels, clear: clear && pack(clear) };
  self.postMessage({ id, shape } satisfies LostReply, {
    transfer: [...levels, ...(shape.clear ? [shape.clear] : [])].flatMap(buffersOf),
  });
};
