/**
 * The browser draws a straight line from one sample to the next whenever it plays a sound slower or
 * faster than it was made. That adds a grit to bright sounds much like lowering their quality, and
 * nearly everything is played at a pace of its own. With twice as many samples the lines are so
 * short that nobody can hear them.
 */
export const FINE = 96000;

/** Bytes of a recording that is long. Wind, rain and open water hide the grit, and take much room. */
const LONG = 150_000;

let decoder: BaseAudioContext | undefined;

/** Decodes a recording with as many samples as it needs to sound clean at any pace. */
export function decodeFine(
  context: BaseAudioContext,
  bytes: ArrayBuffer,
  bed = false,
): Promise<AudioBuffer> {
  if ((bed && bytes.byteLength > LONG) || typeof OfflineAudioContext === 'undefined')
    return context.decodeAudioData(bytes);
  decoder ??= new OfflineAudioContext(1, 1, FINE);
  return decoder.decodeAudioData(bytes);
}

/**
 * How many seconds of a sound to ask for when it is started. Chrome counts them as seconds that go by,
 * if the sound has more samples than the speakers: one that is played slower would lose its end.
 * Asking for more than there is does no harm.
 */
export const lasting = (seconds: number, pace: number): number =>
  (1.1 * seconds) / Math.min(1, pace);

/** Samples a second in a computed sound, when it is played. */
export const refined = (rate: number): number => rate * Math.max(1, Math.round(48000 / rate));

/** Samples to either side that have a say in a new one. */
const REACH = 16;

/** Puts new samples between the ones there are, along the only curve that adds nothing of its own. */
export function finer(
  samples: Float32Array,
  times: number,
  /** Its end runs into its start. */
  loops = false,
): Float32Array<ArrayBuffer> {
  const { length } = samples;
  const at = (n: number) => samples[loops ? (n + length) % length : n] ?? 0;
  const out = new Float32Array(length * times);
  for (let step = 0; step < times; step++) {
    const part = step / times;
    const weights = Array.from({ length: 2 * REACH }, (_, i) => {
      const x = Math.PI * (i + 1 - REACH - part);
      return (x === 0 ? 1 : Math.sin(x) / x) * Math.cos(x / (2 * REACH)) ** 2;
    });
    for (let n = 0; n < length; n++) {
      let sum = 0;
      for (let i = 0; i < 2 * REACH; i++) sum += at(n + i + 1 - REACH) * (weights[i] ?? 0);
      out[n * times + step] = sum;
    }
  }
  return out;
}
