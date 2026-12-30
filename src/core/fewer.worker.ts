import { fewer, type Drawn, type Fewer } from './fewer';

export interface FewerAsk {
  readonly id: number;
  readonly shape: Drawn;
  readonly errors: readonly number[];
}
export interface FewerReply {
  readonly id: number;
  readonly found: readonly Fewer[];
}

self.onmessage = ({ data: { id, shape, errors } }: MessageEvent<FewerAsk>) => {
  const found = fewer(shape, errors);
  const transfer = found.map(({ index }) => index.buffer as ArrayBuffer);
  self.postMessage({ id, found } satisfies FewerReply, { transfer });
};
