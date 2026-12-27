/** What a worklet has around it. The types of the page don't know them. */
declare const sampleRate: number;
declare const currentFrame: number;
declare abstract class AudioWorkletProcessor {
  readonly port: MessagePort;
  abstract process(inputs: readonly (readonly Float32Array[])[]): boolean;
}
declare function registerProcessor(name: string, make: new () => AudioWorkletProcessor): void;

/** A stretch of sound, and the frame of the audio clock that it begins with. */
export interface Stretch {
  readonly from: number;
  readonly sides: readonly [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>];
}

/**
 * Hands on what comes in, a quarter of a second at a time. The thread that plays the sound does nothing
 * else for it, because whatever takes long here can be heard as a crack.
 */
class Tape extends AudioWorkletProcessor {
  private sides = this.fresh();
  private filled = 0;
  private runs = true;

  constructor() {
    super();
    this.port.onmessage = () => {
      this.runs = false;
    };
  }

  private fresh(): Stretch['sides'] {
    const length = 128 * Math.round(sampleRate / 512);
    return [new Float32Array(length), new Float32Array(length)];
  }

  process([input]: readonly (readonly Float32Array[])[]): boolean {
    const [left, right] = this.sides;
    const block = input?.[0]?.length ?? 128;
    // With nothing to hear there may be no channel at all, and what is only in one goes to both ears.
    if (input?.[0]) {
      left.set(input[0], this.filled);
      right.set(input[1] ?? input[0], this.filled);
    }
    this.filled += block;
    if (this.filled >= left.length) {
      const from = currentFrame + block - this.filled;
      const stretch: Stretch = { from, sides: this.sides };
      this.port.postMessage(stretch, [left.buffer, right.buffer]);
      this.sides = this.fresh();
      this.filled = 0;
    }
    return this.runs;
  }
}

registerProcessor('tape', Tape);
