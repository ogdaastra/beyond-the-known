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
  /** The open questions that it belongs to. */
  readonly threads: readonly string[];
  /** Nobody has looked at it here yet. */
  readonly fresh: boolean;
}

/** Something still to be looked into. It is offered, never asked for. */
export interface Lead {
  readonly text: string;
  readonly depth: number;
  /** What the player wears bears the water that deep. */
  readonly reachable: boolean;
}

/** One question about the world. They have no order, and any find that bears on one opens it. */
export interface StoryThread {
  readonly id: string;
  readonly title: string;
  readonly question: string;
  readonly state: 'open' | 'answered';
  /** What has been found about it, oldest first. */
  readonly findings: readonly string[];
  readonly leads: readonly Lead[];
  readonly realisations: readonly {
    readonly id: string;
    readonly title: string;
    readonly text: string;
  }[];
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
  /** The questions that they have come across. */
  threads(): readonly StoryThread[];
  depths(): Depths;
  markSeen(id: string): void;
}

/** Something new in the record. Never sent for a loaded save. */
export interface FindingAdded {
  readonly entry: 'finding' | 'thread' | 'realisation' | 'depth';
  readonly id: string;
  readonly title: string;
  /** Only for a living thing, as in `Finding`. */
  readonly species?: string;
  /** Only for a finding. */
  readonly category?: FindingCategory;
  readonly how: 'scanned' | 'heard' | 'read' | 'seen' | 'understood';
  /** It has to do with the story. */
  readonly story: boolean;
}
