import { lays } from './field';
import type { Library } from './library';
import { Strand } from './strand';

/**
 * Rain on open ground, or on a roof overhead. It plays on the ambience bus, so walls and water dull
 * it like everything else outside.
 */
export class RainVoice {
  private readonly open: Strand;
  private readonly roof: Strand;

  constructor(context: AudioContext, output: AudioNode, library: Library) {
    this.open = new Strand(context, library, 'world/rain-open-1', output, { lay: lays.falling });
    this.roof = new Strand(context, library, 'world/rain-roof-1', output, { lay: lays.overhead });
  }

  /** `amount` from 0 to 1. Call a few times a second. */
  set(amount: number, roofed: boolean): void {
    this.open.set(roofed ? 0 : 0.2 * amount, 0.4);
    this.roof.set(roofed ? 0.38 * amount : 0, 0.4);
  }
}
