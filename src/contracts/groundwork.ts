import type { Matrix4 } from 'three';
import type { Vec2 } from './math';

/** Work on the ground that is done with nothing but the body: two hands, a fist or two boots. */
export type BodyWork = 'scoop' | 'smash' | 'stomp';

/** A moment at which a hand or a boot gets into the ground. */
export interface Beat {
  /** As a share of the whole job, and how hard it is, from 0 to 1. */
  readonly at: number;
  readonly hard: number;
  /** -1 is the left one, 1 the right one, and 0 both. */
  readonly side: -1 | 0 | 1;
  /** Metres to the right of the middle of it and towards them, as they see it. */
  readonly on: Vec2;
}

interface Job {
  readonly beats: readonly Beat[];
  /** Metres that their eyes are over the middle of it, and back from there. */
  readonly high: number;
  readonly back: number;
  /** Metres beyond the middle that they look at. */
  readonly past: number;
}

/**
 * How each of them goes. What is drawn of the ground, the hands, the boots, the eyes and the sounds
 * all follow this, so that they meet.
 */
export const GROUNDWORK: Readonly<Record<BodyWork, Job>> = {
  // Both hands go in, and come up with whatever is on them.
  scoop: {
    ...{ high: 0.54, back: 0.4, past: 0.03 },
    beats: [
      { at: 0.3, hard: 0.4, side: 0, on: [0, 0] },
      { at: 0.72, hard: 0.6, side: 0, on: [0, 0] },
    ],
  },
  smash: {
    ...{ high: 0.6, back: 0.45, past: 0.04 },
    beats: [
      { at: 0.3, hard: 0.55, side: 1, on: [0, 0] },
      { at: 0.61, hard: 0.75, side: 1, on: [-0.05, -0.05] },
      { at: 0.94, hard: 1, side: 1, on: [0.03, -0.01] },
    ],
  },
  stomp: {
    ...{ high: 1.5, back: 0.12, past: 0.38 },
    beats: [
      { at: 0.3, hard: 0.55, side: 1, on: [0.11, 0.01] },
      { at: 0.61, hard: 0.75, side: -1, on: [-0.1, -0.03] },
      { at: 0.94, hard: 1, side: 1, on: [0.075, -0.085] },
    ],
  },
};

/** One go at it, from the moment that they begin until it is done or they leave it. */
export interface Groundwork {
  readonly by: BodyWork;
  /** The middle of it, in metres: +Y out of the ground, and +Z towards whoever is at it. */
  readonly site: Matrix4;
  /** Where the surface was under each of the beats, over or under that middle. */
  readonly levels: readonly number[];
  /** How high the surface was at a place to the right of the middle and towards them. */
  readonly level: (right: number, near: number) => number;
  /** Metres from there down to the ground that it lies on. */
  readonly deep: number;
  /** How much of it is done, from 0 to 1. */
  readonly share: number;
  /** It lies under water. */
  readonly wet: boolean;
  /** They are still on their way to it, and it does not go on without them. */
  waits: boolean;
}
/** The share of the work that is only getting there. */
export const COMES = 0.1;
