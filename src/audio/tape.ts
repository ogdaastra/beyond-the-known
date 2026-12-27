import { oggOf, type Packet } from './ogg';
import type { Stretch } from './tape.worklet';
import worklet from './tape.worklet.ts?worker&url';

/** Seconds of sound with a photo, and how many of them were before it was taken. */
const SPAN = 10;
const BEFORE = 5.5;
/** Less than this is not worth keeping. */
const LEAST = 2.5;
/** Bits a second for both ears. Nobody can tell it from what was played. */
const BITS = 192_000;

/** How loud its loudest half second is kept, and the most that a sound is made louder for that. */
const LEVEL = 0.075;
const LIFT = 4;
/** The highest that a wave may go. A roar is over the limit before the mix presses it down. */
const PEAK = 0.85;
/** Hertz below which nothing counts for how loud it is. */
const RUMBLE = 160;

/** Let everything else have its turn. A frame is short, and this is in no hurry. */
const breath = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/** By how much a sound is made louder, going by its loudest half second, or null if there is none. */
export async function liftOf(stretches: readonly Stretch[], rate: number): Promise<number | null> {
  const keeps = 1 - Math.exp((-2 * Math.PI * RUMBLE) / rate);
  const low = [0, 0];
  const powers: number[] = [];
  let peak = 0;
  for (const { sides } of stretches) {
    let sum = 0;
    for (const [ear, side] of sides.entries()) {
      let below = low[ear] ?? 0;
      for (const sample of side) {
        below += (sample - below) * keeps;
        sum += (sample - below) ** 2;
        peak = Math.max(peak, Math.abs(sample));
      }
      low[ear] = below;
    }
    powers.push(sum / (2 * sides[0].length));
    await breath();
  }
  if (peak < 1e-4) return null;
  const loudest = Math.max(...powers.map((power, i) => (power + (powers[i + 1] ?? power)) / 2));
  return Math.min(LIFT, LEVEL / Math.sqrt(loudest), PEAK / peak);
}

/** Makes a file of it that is small enough to keep. Null where the browser can't. */
export async function pack(stretches: readonly Stretch[], rate: number): Promise<Blob | null> {
  if (typeof AudioEncoder === 'undefined') return null;
  const config = { codec: 'opus', sampleRate: rate, numberOfChannels: 2, bitrate: BITS };
  if (!(await AudioEncoder.isConfigSupported(config)).supported) return null;
  const lift = await liftOf(stretches, rate);
  if (lift === null) return null;

  const packets: Packet[] = [];
  const heads: Uint8Array[] = [];
  const encoder = new AudioEncoder({
    output: (chunk, about) => {
      const bytes = new Uint8Array(chunk.byteLength);
      chunk.copyTo(bytes);
      packets.push({ bytes, frames: Math.round(((chunk.duration ?? 20_000) * 48) / 1000) });
      const told = about?.decoderConfig?.description;
      if (told)
        heads.push(
          ArrayBuffer.isView(told)
            ? new Uint8Array(told.buffer, told.byteOffset, told.byteLength).slice()
            : new Uint8Array(told).slice(),
        );
    },
    // `flush` fails as well, and that is where it is noticed.
    error: () => undefined,
  });
  encoder.configure(config);
  let frames = 0;
  for (const { sides } of stretches) {
    const [{ length }] = sides;
    const data = new Float32Array(2 * length);
    for (const [ear, side] of sides.entries())
      for (let i = 0; i < length; i++) data[ear * length + i] = (side[i] ?? 0) * lift;
    const piece = new AudioData({
      ...{ format: 'f32-planar', sampleRate: rate, numberOfFrames: length, numberOfChannels: 2 },
      ...{ timestamp: Math.round((frames / rate) * 1e6), data },
    });
    encoder.encode(piece);
    piece.close();
    frames += length;
    await breath();
  }
  await encoder.flush();
  encoder.close();
  const [head] = heads;
  if (!head) return null;
  return oggOf(head, packets, Math.round((frames * 48_000) / rate));
}

interface Take {
  /** Frames of the audio clock. */
  readonly from: number;
  readonly to: number;
  readonly done: (stretches: readonly Stretch[]) => void;
}

/**
 * Listens along while the camera is out, and always has the last seconds, because what was worth a
 * photo was mostly heard before it was taken.
 */
export class Tape {
  private wanted = false;
  private broken = false;
  private node: AudioWorkletNode | null = null;
  private loads: Promise<void> | null = null;
  private stretches: Stretch[] = [];
  private takes: Take[] = [];

  constructor(
    private readonly context: AudioContext,
    private readonly source: AudioNode,
  ) {}

  /** Call it as often as is convenient. */
  run(on: boolean): void {
    if (on === this.wanted) return;
    this.wanted = on;
    if (!on) this.rest();
    else if (!this.node)
      void this.start().catch(() => {
        this.fail();
      });
  }
  /** Nothing is going to come. */
  private fail(): void {
    this.broken = true;
    for (const { done } of this.takes.splice(0)) done([]);
  }

  private async start(): Promise<void> {
    const { context, source } = this;
    // Only a page with a safe connection has them.
    if (!('audioWorklet' in context)) throw new Error('No worklets');
    await (this.loads ??= context.audioWorklet.addModule(worklet));
    // It may be put away again by now, but not before the end of what it was asked for.
    if ((!this.wanted && !this.takes.length) || this.node) return;
    const node = new AudioWorkletNode(context, 'tape', {
      ...{ channelCount: 2, channelCountMode: 'explicit', outputChannelCount: [2] },
    });
    node.port.onmessage = ({ data }: MessageEvent<Stretch>) => {
      if (this.node === node) this.hear(data);
    };
    source.connect(node);
    // Nothing comes out of it, but only what leads somewhere is ever run.
    node.connect(context.destination);
    this.node = node;
  }

  /** Put it away, once it has the end of everything that it was asked for. */
  private rest(): void {
    const { node, source } = this;
    if (this.wanted || this.takes.length || !node) return;
    source.disconnect(node);
    node.disconnect();
    node.port.postMessage('stop');
    this.node = null;
    this.stretches = [];
  }

  private hear(stretch: Stretch): void {
    const { stretches, context } = this;
    stretches.push(stretch);
    const end = stretch.from + stretch.sides[0].length;
    for (const take of this.takes.filter(({ to }) => end >= to)) {
      this.takes = this.takes.filter((one) => one !== take);
      take.done(stretches.filter(({ from }) => from >= take.from && from < take.to));
    }
    const first = Math.min(
      end - BEFORE * context.sampleRate,
      ...this.takes.map(({ from }) => from),
    );
    while (stretches[0] && stretches[0].from < first) stretches.shift();
    this.rest();
  }

  /** What is heard round this moment. It takes until a few seconds after it. */
  async keep(): Promise<Blob | null> {
    const { context, stretches } = this;
    if (!this.wanted || this.broken) return null;
    const { sampleRate: rate } = context;
    const now = context.currentTime * rate;
    const from = Math.max(now - BEFORE * rate, stretches[0]?.from ?? now);
    const heard = await new Promise<readonly Stretch[]>((done) => {
      this.takes.push({ from, to: from + SPAN * rate, done });
    });
    const frames = heard.reduce((sum, { sides }) => sum + sides[0].length, 0);
    return frames < LEAST * rate ? null : pack(heard, rate);
  }

  dispose(): void {
    this.wanted = false;
    this.fail();
    this.rest();
  }
}
