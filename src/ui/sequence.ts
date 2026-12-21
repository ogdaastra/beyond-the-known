import type { ContentBundle } from '../contracts';
import fallback from './sequence.json';

export interface Sequence {
  readonly puzzle: string;
  readonly returnPrompt: string;
  readonly beats: readonly {
    readonly heading: string;
    readonly text: string;
    readonly caption: string;
    readonly durationSeconds: number;
  }[];
}

/** A3's story collection supersedes the temporary excerpt once available. */
export function fieldSequence(
  bundle: ContentBundle & {
    story?: readonly { revelation?: Sequence | undefined }[];
  },
): Sequence {
  return bundle.story?.[0]?.revelation ?? fallback;
}
