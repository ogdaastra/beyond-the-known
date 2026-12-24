import { takes } from './computed';
import { renderSound } from './field-sounds';

/** Make every sound there is, at the rate that the browser plays them at unless they say otherwise. */
export interface SoundOrder {
  readonly rate: number;
}
export interface MadeSound {
  /** Its number in `takes`. */
  readonly take: number;
  readonly samples: Float32Array<ArrayBuffer>;
}

self.onmessage = ({ data: { rate } }: MessageEvent<SoundOrder>) => {
  takes.forEach((sound, take) => {
    const samples = renderSound(sound, sound.rate ?? rate);
    self.postMessage({ take, samples } satisfies MadeSound, { transfer: [samples.buffer] });
  });
};
