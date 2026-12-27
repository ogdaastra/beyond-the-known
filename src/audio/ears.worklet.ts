import { EarBench, type Heard } from './ear-bench';

/** What a worklet has around it. The types of the page don't know them. */
declare const sampleRate: number;
declare abstract class AudioWorkletProcessor {
  readonly port: MessagePort;
  abstract process(
    inputs: readonly (readonly Float32Array[])[],
    outputs: readonly (readonly Float32Array[])[],
  ): boolean;
}
declare function registerProcessor(
  name: string,
  make: new (options: AudioWorkletNodeOptions) => AudioWorkletProcessor,
): void;

/** Other ears, where some of the sounds are, or that nobody listens any more. */
export type Told = Heard | Float32Array<ArrayBuffer> | null;

class Bench extends AudioWorkletProcessor {
  private readonly bench: EarBench;
  private runs = true;

  constructor({ numberOfInputs = 1, numberOfOutputs = 1 }: AudioWorkletNodeOptions) {
    super();
    this.bench = new EarBench(sampleRate, numberOfInputs, numberOfOutputs);
    this.port.onmessage = ({ data }: MessageEvent<Told>) => {
      if (!data) this.runs = false;
      else if (data instanceof Float32Array) this.bench.tell(data);
      else this.bench.wear(data);
    };
  }

  process(
    inputs: readonly (readonly Float32Array[])[],
    outputs: readonly (readonly Float32Array[])[],
  ): boolean {
    this.bench.process(inputs, outputs);
    return this.runs;
  }
}

registerProcessor('ears', Bench);
