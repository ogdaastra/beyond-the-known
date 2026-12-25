import { audioCueId, type AudioCueId } from '../contracts';
import { TAU, noise, ring, type FieldSound } from './field-sounds';

export type Voice = (t: number, dt: number) => number;

export const arch = (t: number, from: number, rise: number, to: number, fall: number) =>
  Math.max(0, Math.min(1, (t - from) / rise)) * Math.max(0, Math.min(1, (to - t) / fall));

/** A voice heard down a long valley of water. Its echoes lose their edge as they come back. */
export function valley(voice: Voice, wet: number, decay: number): Voice {
  const paths = [0.173, 0.241, 0.317, 0.419].map((seconds) => ({
    seconds,
    line: new Float32Array(0),
    at: 0,
    dull: 0,
  }));
  return (t, dt) => {
    const dry = voice(t, dt);
    let sum = 0;
    for (const path of paths) {
      if (!path.line.length)
        path.line = new Float32Array(Math.max(1, Math.round(path.seconds / dt)));
      const back = path.line[path.at] ?? 0;
      path.dull += (back - path.dull) * (1 - Math.exp(-TAU * 520 * dt));
      path.line[path.at] = dry + path.dull * decay;
      path.at = (path.at + 1) % path.line.length;
      sum += back;
    }
    return dry * (1 - wet) + (sum * wet) / 2;
  };
}

/** Folds of flesh opening and closing `pitch(t)` times a second, in a body of the given sizes. */
export function throat(
  pitch: (t: number) => number,
  bodies: readonly (readonly [frequency: number, width: number, level: number])[],
  breath = 0.05,
  seed = 811,
): Voice {
  const random = noise(seed);
  const rooms = bodies.map(([frequency, width, level]) => ({
    sound: ring(frequency, width),
    level,
  }));
  let phase = 0;
  return (t, dt) => {
    phase = (phase + pitch(t) * dt) % 1;
    // A soft-edged pulse, so that the voice is full without a buzz.
    const work = Math.max(0, Math.sin(TAU * phase)) ** 3 - 0.21 + random() * breath;
    let sum = 0;
    for (const { sound, level } of rooms) sum += sound(work, dt) * level;
    return sum;
  };
}

type Call = readonly [name: string, caption: string, sound: FieldSound];

/** A captioned first call for each animal, and an uncaptioned `_on` for the rest. */
export const callsOf = (calls: readonly Call[]): ReadonlyMap<AudioCueId, FieldSound> =>
  new Map(
    calls.flatMap(([name, caption, sound]): [AudioCueId, FieldSound][] => [
      [audioCueId(name), { ...sound, caption }],
      [audioCueId(`${name}_on`), sound],
    ]),
  );
