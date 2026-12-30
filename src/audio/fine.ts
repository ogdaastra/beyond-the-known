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
