/** What the player has found, sorted and joined up for reading. */
export type FindingCategory =
  | 'flora'
  | 'fauna'
  | 'architecture'
  | 'artefact'
  | 'inscription'
  | 'signal'
  | 'phenomenon'
  | 'place';

export interface Finding {
  readonly id: string;
  readonly category: FindingCategory;
  readonly title: string;
  readonly text: string;
  /** A longer passage, where there is one to read or hear. */
  readonly story?: string | undefined;
  readonly caption?: string | undefined;
  /** Lines added later, by a realisation. */
  readonly notes: readonly string[];
  readonly region: string;
  /** Metres down, or null. */
  readonly depth: number | null;
  readonly seconds: number;
  readonly threads: readonly string[];
  /** Not looked at yet. */
  readonly fresh: boolean;
}
export interface Lead {
  readonly text: string;
  readonly depth: number | null;
  readonly reachable: boolean;
}
export interface Thread {
  readonly id: string;
  readonly title: string;
  readonly question: string;
  readonly state: 'open' | 'answered';
  readonly entries: readonly string[];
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
  readonly found: number;
}
export interface Depths {
  readonly deepest: number;
  readonly reach: number;
  readonly bands: readonly DepthBand[];
}
export interface FindingsService {
  entries(): readonly Finding[];
  threads(): readonly Thread[];
  depths(): Depths;
  markSeen(id: string): void;
}
