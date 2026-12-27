/** What a dream sounds like. */
export interface DreamSound {
  /** Seconds that it lasts. */
  readonly span: number;
  /** The cue of an animal that they heard, in the place that they dream of. */
  readonly voice: string | null;
  readonly bad: boolean;
  /** They asked for sudden things to come more gently. */
  readonly gentle: boolean;
}
