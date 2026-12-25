/** As much of a gathering site as a survey has to know. */
export interface Surveyable {
  readonly x: number;
  readonly z: number;
  readonly spent: boolean;
}

const METRES = 48;
/** The most that one survey points out. */
export const MOST = 24;
const near = (a: Surveyable, b: Surveyable) => Math.hypot(a.x - b.x, a.z - b.z);

/**
 * Which sites are still to be surveyed, of those that the first survey of a kind turned up. They stay
 * the same ones until each has had its turn, so the count only ever goes down.
 */
export class Surveys<Site extends Surveyable> {
  private readonly left = new Map<string, readonly Site[]>();

  /** `known` holds every kind that was ever surveyed. */
  constructor(private readonly known: Set<string>) {}

  /** A survey of this one would tell something. */
  offers(kind: string, site: Site): boolean {
    return !this.known.has(kind) || !!this.left.get(kind)?.includes(site);
  }

  /** Look one over. Returns the ones near it that nobody has surveyed or emptied yet. */
  survey(
    kind: string,
    site: Site,
    all: readonly Site[],
    there: (site: Site) => boolean,
  ): readonly Site[] {
    const from = this.known.has(kind)
      ? (this.left.get(kind) ?? [])
      : all
          .filter((other) => near(other, site) < METRES && there(other))
          .sort((a, b) => near(a, site) - near(b, site))
          .slice(0, MOST + 1);
    this.known.add(kind);
    const left = from.filter((other) => other !== site && !other.spent).slice(0, MOST);
    this.left.set(kind, left);
    return left;
  }

  /** Another save is about to say what is known. */
  forget(): void {
    this.left.clear();
  }
}
