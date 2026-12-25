/** As much of a gathering site as a survey has to know. */
export interface Surveyable {
  readonly x: number;
  readonly z: number;
  readonly spent: boolean;
}

const METRES = 48;
/** The most that one survey points out. */
export const MOST = 24;

/** More of the same round a site, the closest first. One survey of a kind tells all there is. */
export function alike<Site extends Surveyable>(
  site: Site,
  all: readonly Site[],
  there: (site: Site) => boolean,
): readonly Site[] {
  const far = ({ x, z }: Site) => Math.hypot(x - site.x, z - site.z);
  return all
    .filter((other) => other !== site && !other.spent && far(other) < METRES && there(other))
    .sort((a, b) => far(a) - far(b))
    .slice(0, MOST);
}
