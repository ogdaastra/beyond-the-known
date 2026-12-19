import type { ContentBundle, SpoilerTier } from '../../src/contracts';
import type { GraphReport } from '../validators/content-graph';

export interface StructuralCounts {
  readonly regions: number;
  readonly discoveries: number;
  readonly patterns: number;
  readonly insights: number;
  readonly puzzles: number;
  readonly creatures: number;
  readonly structures: number;
  readonly revelations: number;
  readonly recontextualizations: number;
  readonly reachableDiscoveries: number;
  readonly reachableInsights: number;
  readonly errors: number;
  readonly warnings: number;
  readonly discoveriesByRegion: ReadonlyMap<string, number>;
  readonly discoveriesByTier: ReadonlyMap<SpoilerTier, number>;
}

export function computeStructuralCounts(
  bundle: ContentBundle,
  report: GraphReport,
): StructuralCounts {
  const discoveriesByRegion = new Map<string, number>();
  const discoveriesByTier = new Map<SpoilerTier, number>();

  for (const d of bundle.discoveries) {
    discoveriesByRegion.set(d.region, (discoveriesByRegion.get(d.region) ?? 0) + 1);
    discoveriesByTier.set(d.spoilerTier, (discoveriesByTier.get(d.spoilerTier) ?? 0) + 1);
  }

  let revelations = 0;
  let recontextualizations = 0;
  for (const ins of bundle.insights) {
    if (ins.recontextualizes.length > 0) {
      revelations += 1;
      recontextualizations += ins.recontextualizes.length;
    }
  }

  return {
    regions: bundle.regions.length,
    discoveries: bundle.discoveries.length,
    patterns: bundle.patterns.length,
    insights: bundle.insights.length,
    puzzles: bundle.puzzles.length,
    creatures: bundle.creatures.length,
    structures: bundle.structures.length,
    revelations,
    recontextualizations,
    reachableDiscoveries: report.reachableDiscoveries.size,
    reachableInsights: report.reachableInsights.size,
    errors: report.errors.length,
    warnings: report.warnings.length,
    discoveriesByRegion,
    discoveriesByTier,
  };
}

/**
 * Produces a strictly spoiler-free structural summary (D-012) safe to share with the creative
 * director: counts, region/tier tallies, reachability and issue codes only — never lore text.
 */
export function buildStructuralSummary(
  datasetLabel: string,
  bundle: ContentBundle,
  report: GraphReport,
): string {
  const c = computeStructuralCounts(bundle, report);
  const regionLine =
    [...c.discoveriesByRegion.entries()].map(([r, n]) => `${r}: ${String(n)}`).join(', ') || 'none';
  const tierLine =
    ([0, 1, 2, 3] as const)
      .filter((t) => c.discoveriesByTier.has(t))
      .map((t) => `T${String(t)}: ${String(c.discoveriesByTier.get(t) ?? 0)}`)
      .join(', ') || 'none';

  const lines = [
    `Mystery graph summary (${datasetLabel}, spoiler-free)`,
    `Counts: regions ${String(c.regions)}, discoveries ${String(c.discoveries)}, patterns ${String(c.patterns)}, puzzles ${String(c.puzzles)}, insights ${String(c.insights)}, creatures ${String(c.creatures)}, structures ${String(c.structures)}`,
    `Revelations: ${String(c.revelations)} (${String(c.recontextualizations)} recontextualisation edge(s))`,
    `Reachability: discoveries ${String(c.reachableDiscoveries)}/${String(c.discoveries)}, insights ${String(c.reachableInsights)}/${String(c.insights)}`,
    `Discoveries by region: ${regionLine}`,
    `Discoveries by spoiler tier: ${tierLine}`,
    `Validator: ${String(c.errors)} error(s), ${String(c.warnings)} warning(s)`,
  ];

  if (report.errors.length > 0) {
    lines.push(`Error codes: ${report.errors.map((e) => `${e.code} (${e.id})`).join('; ')}`);
  }
  if (report.warnings.length > 0) {
    lines.push(`Warning codes: ${report.warnings.map((w) => `${w.code} (${w.id})`).join('; ')}`);
  }

  return lines.join('\n');
}

export function maskSpoilerText(
  text: string,
  spoilerTier: SpoilerTier,
  spoilerSafeMode: boolean,
): string {
  if (!spoilerSafeMode || spoilerTier === 0) return text;
  return `[Hidden in spoiler-safe mode · T${String(spoilerTier)}]`;
}
