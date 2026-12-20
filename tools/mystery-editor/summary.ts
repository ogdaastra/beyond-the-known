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

export interface AuthoringHygieneIssue {
  readonly code: 'asymmetric-related' | 'duplicate-connection' | 'style-warning';
  readonly id: string;
  readonly detail: string;
}

export interface AuthoringHygieneReport {
  readonly asymmetricPairs: readonly (readonly [string, string])[];
  readonly duplicateConnections: readonly {
    readonly key: string;
    readonly insights: readonly string[];
  }[];
  readonly styleIssues: readonly AuthoringHygieneIssue[];
  readonly totalIssues: number;
}

const STYLE_RULES: readonly { readonly pattern: RegExp; readonly hint: string }[] = [
  { pattern: /\btoward\b/i, hint: 'use British English "towards"' },
  { pattern: /\bmeters?\b/i, hint: 'use British English "metre(s)"' },
  { pattern: /\bcolors?\b|\bcolored\b/i, hint: 'use British English "colour(ed)"' },
  { pattern: /\bcenters?\b/i, hint: 'use British English "centre(s)"' },
  { pattern: /\b(proves?|means?\s+that|must\s+have\s+been)\b/i, hint: 'avoid concluding language' },
];

/**
 * Spoiler-free authoring audit catching friction discovered during Chain 1 authoring:
 * one-way relatedDiscoveries links, duplicate insight connection sets, and style drift.
 */
export function auditAuthoringHygiene(bundle: ContentBundle): AuthoringHygieneReport {
  const byId = new Map(bundle.discoveries.map((d) => [d.id, d]));
  const asymmetricPairs: [string, string][] = [];
  for (const d of bundle.discoveries) {
    if (d.deprecated) continue;
    for (const rel of d.relatedDiscoveries) {
      const peer = byId.get(rel);
      if (peer && !peer.deprecated && !peer.relatedDiscoveries.includes(d.id)) {
        asymmetricPairs.push([d.id, rel]);
      }
    }
  }

  const connOwners = new Map<string, string[]>();
  for (const ins of bundle.insights) {
    if (ins.deprecated) continue;
    for (const trig of ins.earnedBy) {
      if (trig.kind !== 'connection') continue;
      const key = [...trig.discoveries].sort().join('+');
      const owners = connOwners.get(key) ?? [];
      owners.push(ins.id);
      connOwners.set(key, owners);
    }
  }
  const duplicateConnections = [...connOwners.entries()]
    .filter(([, owners]) => owners.length > 1)
    .map(([key, insights]) => ({ key, insights }));

  const styleIssues: AuthoringHygieneIssue[] = [];
  for (const d of bundle.discoveries) {
    if (d.deprecated) continue;
    if (!d.observation.trim().endsWith('.')) {
      styleIssues.push({
        code: 'style-warning',
        id: d.id,
        detail: 'observation should end with a full stop',
      });
    }
    if (d.observation.length > 340) {
      styleIssues.push({
        code: 'style-warning',
        id: d.id,
        detail: `observation exceeds 340 chars (${String(d.observation.length)})`,
      });
    }
    for (const rule of STYLE_RULES) {
      if (rule.pattern.test(d.observation)) {
        styleIssues.push({ code: 'style-warning', id: d.id, detail: rule.hint });
      }
    }
  }

  return {
    asymmetricPairs,
    duplicateConnections,
    styleIssues,
    totalIssues: asymmetricPairs.length + duplicateConnections.length + styleIssues.length,
  };
}

/**
 * Produces a strictly spoiler-free Markdown health summary (D-012, T-M3-A3-22) ready to paste
 * into content PRs and coordinator summaries.
 */
export function buildCoordinatorMarkdownReport(
  datasetLabel: string,
  bundle: ContentBundle,
  report: GraphReport,
): string {
  const c = computeStructuralCounts(bundle, report);
  const hygiene = auditAuthoringHygiene(bundle);
  const earnableRoutes = bundle.insights
    .filter((i) => !i.deprecated)
    .reduce((sum, i) => sum + i.earnedBy.length, 0);
  const regionLine =
    [...c.discoveriesByRegion.entries()].map(([r, n]) => `\`${r}: ${String(n)}\``).join(', ') ||
    'none';
  const tierLine =
    ([0, 1, 2, 3] as const)
      .filter((t) => c.discoveriesByTier.has(t))
      .map((t) => `\`T${String(t)}: ${String(c.discoveriesByTier.get(t) ?? 0)}\``)
      .join(', ') || 'none';

  return [
    `### Content health report (\`${datasetLabel}\`, spoiler-free)`,
    '',
    `- **Counts:** regions \`${String(c.regions)}\`, discoveries \`${String(c.discoveries)}\` (${regionLine}; ${tierLine}), patterns \`${String(c.patterns)}\`, insights \`${String(c.insights)}\` (\`${String(earnableRoutes)}\` earnable routes, \`${String(c.recontextualizations)}\` recontextualisation links), puzzles \`${String(c.puzzles)}\`, creatures \`${String(c.creatures)}\`, structures \`${String(c.structures)}\`.`,
    `- **Strict validator:** \`${String(c.errors)}\` error(s), \`${String(c.warnings)}\` warning(s) (\`${String(c.reachableDiscoveries)}/${String(c.discoveries)}\` discoveries reachable, \`${String(c.reachableInsights)}/${String(c.insights)}\` insights reachable).`,
    `- **Authoring hygiene:** \`${String(hygiene.asymmetricPairs.length)}\` asymmetric link(s), \`${String(hygiene.duplicateConnections.length)}\` colliding connection(s), \`${String(hygiene.styleIssues.length)}\` style warning(s).`,
  ].join('\n');
}
