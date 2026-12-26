/** The sections of the record, in the order to show them. */
export const FINDING_CATEGORIES = [
  'flora',
  'fauna',
  'architecture',
  'artefact',
  'inscription',
  'signal',
  'phenomenon',
  'place',
] as const;
export type FindingCategory = (typeof FINDING_CATEGORIES)[number];

/** One thing that the player has scanned, heard, read or come upon. */
export interface Finding {
  readonly id: string;
  readonly category: FindingCategory;
  readonly title: string;
  /** The scientific name, for a living thing. For a trace of one, whose it is as far as is known. */
  readonly species?: string;
  /** What can be measured or seen. */
  readonly text: string;
  /** What it was like to be there, for the finds that have it. */
  readonly story?: string;
  /** Lines that a realisation added later. */
  readonly notes: readonly string[];
  /** The region that it is in. */
  readonly place: string;
  /** Metres under the sea, or null on land and for whatever moves about. */
  readonly depth: number | null;
  /** Playtime when it was found. */
  readonly seconds: number;
  /** What has been worked out from it, together with other finds. */
  readonly insights: readonly {
    readonly id: string;
    readonly title: string;
    readonly text: string;
  }[];
  /** Nobody has looked at it here yet. */
  readonly fresh: boolean;
}

export interface DepthBand {
  readonly id: string;
  readonly name: string;
  readonly from: number;
  readonly to: number;
  readonly reached: boolean;
  /** How much has been found there. */
  readonly found: number;
}
export interface Depths {
  /** The deepest that the player has been, in metres. */
  readonly deepest: number;
  /** How deep what they wear bears the water. */
  readonly reach: number;
  /** From the surface down. */
  readonly bands: readonly DepthBand[];
}

/** Everything the player knows, for whatever shows it. It only ever holds what they have found. */
export interface FindingsService {
  entries(): readonly Finding[];
  depths(): Depths;
  markSeen(id: string): void;
}

/** Something new in the record. Never sent for a loaded save. */
export interface FindingAdded {
  readonly entry: 'finding' | 'realisation' | 'depth';
  readonly id: string;
  readonly title: string;
  /** Only for a living thing, as in `Finding`. */
  readonly species?: string;
  /** Only for a finding. */
  readonly category?: FindingCategory;
  readonly how: 'scanned' | 'heard' | 'read' | 'seen' | 'understood';
}
