import type { Vec3 } from './math';

/** What they can say to whatever lives out there: one that goes up and calls, one that goes down and calms. */
export type Whistle = 'rising' | 'falling';

/** Whistles in a row that are one thing to say. Two or three short ones, or a short and a long one. */
export const WHISTLES = {
  rising: ['rising'],
  falling: ['falling'],
  twice: ['rising', 'rising'],
  thrice: ['rising', 'rising', 'rising'],
  'short-long': ['rising', 'falling'],
  'long-short': ['falling', 'rising'],
} as const satisfies Readonly<Record<string, readonly Whistle[]>>;
export type Call = keyof typeof WHISTLES;

export type MovementMode =
  | 'walking'
  | 'running'
  | 'crouching'
  | 'airborne'
  | 'swimming'
  | 'diving'
  | 'climbing'
  /** At the controls of a vehicle, which moves the player. */
  | 'piloting';

/** The medium the camera is in; drives fog, audio filtering and UI tint. */
export type Medium = 'air' | 'water';

export interface PlayerSnapshot {
  readonly position: Vec3;
  /** Yaw and pitch in radians. */
  readonly yaw: number;
  readonly pitch: number;
  readonly mode: MovementMode;
  readonly medium: Medium;
}

/** Something small that was gathered, as it looks in a hand. */
export interface Find {
  readonly shape: 'stone' | 'crystal' | 'soft' | 'vial' | 'part';
  /** Its main colour, as `#rrggbb`. */
  readonly tint: string;
}

export type InteractionVerb =
  'use' | 'scan' | 'listen' | 'read' | 'touch' | 'pet' | 'take' | 'cling';
