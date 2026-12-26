/** Hertz of the samples that are looked at. */
type Rate = number;

/** Decibels that the peaks of noise, a splash or a blow stand above the mean. Clean ones reach 9 to 14. */
const PRESSED = 7.8;

/** How much a stretch is like itself a little later: near 1 for a note, near 0 for noise. */
function sung(samples: Float32Array, rate: Rate): number {
  let own = 1e-9;
  for (const value of samples) own += value * value;
  let most = 0;
  for (let lag = Math.round(rate / 800); lag < rate / 50; lag += 1) {
    let sum = 0;
    for (let i = lag; i < samples.length; i += 2)
      sum += (samples[i] ?? 0) * (samples[i - lag] ?? 0);
    most = Math.max(most, (2 * sum) / own / (1 - lag / samples.length));
  }
  return most;
}

/**
 * Whether a tape was recorded too loud, so that every peak stops at the same height. It can't be mended
 * afterwards, and it is what people hear as bit crush. Notes and growls have low peaks by nature, and so
 * does thunder, so only what hisses, splashes or strikes can be told.
 */
export function pressedFlat(samples: Float32Array, rate: Rate): boolean {
  const size = Math.round(rate / 20);
  const parts = Array.from({ length: Math.floor(samples.length / size) }, (_, i) => {
    const part = samples.subarray(i * size, (i + 1) * size);
    let [sum, top, turns] = [1e-12, 0, 0];
    for (let n = 0; n < part.length; n++) {
      const value = part[n] ?? 0;
      sum += value * value;
      top = Math.max(top, Math.abs(value));
      if (n && value < 0 !== (part[n - 1] ?? 0) < 0) turns++;
    }
    const mean = Math.sqrt(sum / size);
    return { part, mean, crest: 20 * Math.log10(top / mean), pitch: (turns * rate) / size / 2 };
  });
  const loudest = Math.max(...parts.map(({ mean }) => mean));
  const loud = parts.filter(({ mean }) => mean > loudest / 2);
  const middle = (of: (part: (typeof loud)[number]) => number) =>
    loud.map(of).sort((a, b) => a - b)[Math.floor(loud.length / 2)] ?? 0;
  if (!loud.length || middle(({ crest }) => crest) >= PRESSED) return false;
  return middle(({ pitch }) => pitch) > 180 && middle(({ part }) => sung(part, rate)) < 0.6;
}

/** Tapes that sound crushed from beginning to end, by a piece of their names. */
export const crushed: readonly string[] = [
  'BOATSub_Submarine ballast release',
  'G54-08-Reverberant Splash',
  'ICECrsh_Cement slab',
  'R16-34-Banging Metal Pipe',
  'R23-09-Water Splashes',
  'R23-45-Jumping Into Water',
  'R26-21-Metal Hand Tools on Stone',
  'R26-22-Hitting Objects on Stone Wall',
  'R27-12-Heavy Splashing',
  'R28-07-Big Blasts of Air',
  'R28-55-Thumps on Large Hollow',
  'R28-56-Sand Bags',
  'ROCKCrsh_Heavy stone falling',
  'WATRStm_Large burst of steam',
  'some distortion',
  // A recorder that hums louder than what it stands beside.
  '140319riosecoseaweeddrying',
];
