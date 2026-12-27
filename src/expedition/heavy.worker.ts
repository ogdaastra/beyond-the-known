import { buffersOf, pack, type Packed } from './packed';
import { drawHeavy, type HeavyName } from './printed/heavy';

export interface HeavyReply {
  readonly name: HeavyName;
  readonly shape: Packed;
}

self.onmessage = ({ data: name }: MessageEvent<HeavyName>) => {
  const shape = pack(drawHeavy(name));
  self.postMessage({ name, shape } satisfies HeavyReply, { transfer: buffersOf(shape) });
};
