import { audioCueId, type AudioCueId } from '../../contracts';

/** Something that exists on Earth, recorded there. Files are cut and listed by `tools/sound`. */
export interface Recorded {
  /** Names in the library, such as `body/stone-1`. No two in a row are the same one. */
  readonly takes: readonly string[];
  readonly gain: number;
  readonly caption?: string;
  /** Random spread of pitch and force. Several takes do more than this can, so keep it small. */
  readonly vary?: number;
  /** Metres it carries before it begins to fade. A metre when absent. */
  readonly carry?: number;
  /** How fast to play it. Something of the same kind but larger is slower, and lower. */
  readonly speed?: number;
  /** It goes on until it is stopped, or for two seconds where nobody will stop it. */
  readonly loops?: true;
  /** Seconds that something which goes on takes to come in. A quarter when absent. */
  readonly rise?: number;
  /** It was heard through water, or is made in it, so diving does not make it any duller. */
  readonly wet?: true;
  /** Seconds before it begins, to leave what comes just before it clear. */
  readonly wait?: number;
  /** Long and seldom heard. It is downloaded when it is first asked for. */
  readonly late?: true;
}

/** The names of so many takes: `takes('body/stone', 3)` is `body/stone-1` to `body/stone-3`. */
export const takes = (name: string, count: number): string[] =>
  Array.from({ length: count }, (_, i) => `${name}-${String(i + 1)}`);

export const cue = (name: string, sound: Recorded): [AudioCueId, Recorded] => [
  audioCueId(name),
  sound,
];

/** A cue with words for the first time, and its repeat (`name_on`), which has none. */
export const spoken = (
  name: string,
  caption: string,
  sound: Recorded,
): [AudioCueId, Recorded][] => [cue(name, { ...sound, caption }), cue(`${name}_on`, sound)];

/** Something from the far side of the sea. It is put near the ear, and is as loud as it says. */
export const far = { carry: 60, wet: true, late: true } as const;
