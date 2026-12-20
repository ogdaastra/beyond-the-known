import type {
  ContentBundle,
  DiscoveryDefinition,
  InsightDefinition,
  PatternDefinition,
  PuzzleDefinition,
  SpoilerTier,
} from '../../src/contracts';
import type { GraphIssue, GraphReport } from '../validators/content-graph';

export type EditorNodeKind = 'discovery' | 'pattern' | 'puzzle' | 'insight';

export type EditorEdgeKind =
  'prerequisite' | 'reveals' | 'supportedBy' | 'earnedBy' | 'recontextualizes' | 'explainedBy';

export interface GraphNode {
  readonly id: string;
  readonly kind: EditorNodeKind;
  readonly label: string;
  readonly region: string | null;
  readonly spoilerTier: SpoilerTier;
  readonly deprecated: boolean;
  readonly reachable: boolean;
  readonly isRevelation: boolean;
  readonly badge: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly issues: readonly GraphIssue[];
  readonly errorCount: number;
  readonly warningCount: number;
  readonly primaryIssueCode: string | null;
  readonly raw: DiscoveryDefinition | PatternDefinition | PuzzleDefinition | InsightDefinition;
}

export interface GraphEdge {
  readonly id: string;
  readonly key: string;
  readonly kind: EditorEdgeKind;
  readonly from: string;
  readonly to: string;
  readonly label?: string;
  readonly isCycle: boolean;
  readonly isAdded: boolean;
}

export interface GraphFilter {
  readonly regions: ReadonlySet<string> | null;
  readonly kinds: ReadonlySet<EditorNodeKind> | null;
  readonly tiers: ReadonlySet<SpoilerTier> | null;
  readonly showDeprecated: boolean;
  readonly issuesOnly: boolean;
  /** Optional case-insensitive substring match against ID, region or structural badge. */
  readonly query?: string;
}

export interface GraphLayout {
  readonly nodes: readonly GraphNode[];
  readonly edges: readonly GraphEdge[];
  readonly width: number;
  readonly height: number;
  readonly regions: readonly string[];
}

export interface GraphBuildOptions {
  /** Edge keys present in the saved baseline; edges not in this set are flagged `isAdded`. */
  readonly baselineEdgeKeys?: ReadonlySet<string>;
}

export function edgeKey(kind: EditorEdgeKind, from: string, to: string, label?: string): string {
  return `${kind}|${from}|${to}|${label ?? ''}`;
}

const COLUMN_X: Record<EditorNodeKind, number> = {
  discovery: 120,
  pattern: 440,
  puzzle: 440,
  insight: 770,
};

const NODE_SIZE: Record<EditorNodeKind, { width: number; height: number }> = {
  discovery: { width: 210, height: 54 },
  pattern: { width: 196, height: 48 },
  puzzle: { width: 196, height: 52 },
  insight: { width: 214, height: 58 },
};

const ROW_GAP = 22;
const TOP_PADDING = 52;
const BOTTOM_PADDING = 52;
const RIGHT_PADDING = 140;

function extractCycleEdgeKeys(report: GraphReport): Set<string> {
  const keys = new Set<string>();
  for (const issue of report.errors) {
    if (issue.code !== 'prerequisite-cycle') continue;
    const prefix = 'prerequisite cycle: ';
    const idx = issue.message.indexOf(prefix);
    if (idx === -1) continue;
    const chain = issue.message
      .slice(idx + prefix.length)
      .split(' -> ')
      .map((s) => s.trim())
      .filter(Boolean);
    for (let i = 0; i < chain.length - 1; i += 1) {
      const dependent = chain[i];
      const prereq = chain[i + 1];
      if (dependent && prereq) {
        keys.add(edgeKey('prerequisite', prereq, dependent));
      }
    }
  }
  return keys;
}

export function buildMysteryGraph(
  bundle: ContentBundle,
  report: GraphReport,
  options: GraphBuildOptions = {},
): GraphLayout {
  const issuesById = new Map<string, GraphIssue[]>();
  for (const issue of [...report.errors, ...report.warnings]) {
    const list = issuesById.get(issue.id);
    if (list) list.push(issue);
    else issuesById.set(issue.id, [issue]);
  }
  const cycleEdges = extractCycleEdgeKeys(report);
  const baselineEdgeKeys = options.baselineEdgeKeys;

  const issueStats = (
    id: string,
  ): {
    issues: readonly GraphIssue[];
    errorCount: number;
    warningCount: number;
    primaryIssueCode: string | null;
  } => {
    const issues = issuesById.get(id) ?? [];
    let errorCount = 0;
    let warningCount = 0;
    let firstError: string | null = null;
    let firstWarning: string | null = null;
    for (const item of issues) {
      if (item.severity === 'error') {
        errorCount += 1;
        firstError ??= item.code;
      } else {
        warningCount += 1;
        firstWarning ??= item.code;
      }
    }
    return {
      issues,
      errorCount,
      warningCount,
      primaryIssueCode: firstError ?? firstWarning,
    };
  };

  const patternUses = new Map<string, number>();
  for (const d of bundle.discoveries) {
    for (const p of d.reveals) patternUses.set(p, (patternUses.get(p) ?? 0) + 1);
  }

  const regionOrder = new Map<string, number>();
  bundle.regions.forEach((r, idx) => regionOrder.set(r.id, idx));

  const sortedDiscoveries = [...bundle.discoveries].sort((a, b) => {
    const ra = regionOrder.get(a.region) ?? 999;
    const rb = regionOrder.get(b.region) ?? 999;
    return ra !== rb ? ra - rb : a.id.localeCompare(b.id);
  });

  const nodes: GraphNode[] = [];
  const nodeIds = new Set<string>();

  let discY = TOP_PADDING;
  for (const d of sortedDiscoveries) {
    const size = NODE_SIZE.discovery;
    nodes.push({
      id: d.id,
      kind: 'discovery',
      label: d.id,
      region: d.region,
      spoilerTier: d.spoilerTier,
      deprecated: d.deprecated === true,
      reachable: report.reachableDiscoveries.has(d.id),
      isRevelation: false,
      badge: `${d.type} · ${d.trigger} · T${String(d.spoilerTier)}`,
      x: COLUMN_X.discovery,
      y: discY,
      width: size.width,
      height: size.height,
      ...issueStats(d.id),
      raw: d,
    });
    nodeIds.add(d.id);
    discY += size.height + ROW_GAP;
  }

  let midY = TOP_PADDING;
  const sortedPatterns = [...bundle.patterns].sort((a, b) => a.id.localeCompare(b.id));
  for (const p of sortedPatterns) {
    const size = NODE_SIZE.pattern;
    const count = patternUses.get(p.id) ?? 0;
    nodes.push({
      id: p.id,
      kind: 'pattern',
      label: p.id,
      region: null,
      spoilerTier: p.spoilerTier,
      deprecated: p.deprecated === true,
      reachable: count > 0,
      isRevelation: false,
      badge: `author-only · ${String(count)} disc · T${String(p.spoilerTier)}`,
      x: COLUMN_X.pattern,
      y: midY,
      width: size.width,
      height: size.height,
      ...issueStats(p.id),
      raw: p,
    });
    nodeIds.add(p.id);
    midY += size.height + ROW_GAP;
  }

  if (sortedPatterns.length > 0 && bundle.puzzles.length > 0) {
    midY += ROW_GAP;
  }

  const sortedPuzzles = [...bundle.puzzles].sort((a, b) => a.id.localeCompare(b.id));
  for (const z of sortedPuzzles) {
    const size = NODE_SIZE.puzzle;
    nodes.push({
      id: z.id,
      kind: 'puzzle',
      label: z.id,
      region: z.region,
      spoilerTier: z.spoilerTier,
      deprecated: z.deprecated === true,
      reachable: z.deprecated !== true,
      isRevelation: false,
      badge: `knowledge-free · ${String(z.explainedBy.length)} exp · T${String(z.spoilerTier)}`,
      x: COLUMN_X.puzzle,
      y: midY,
      width: size.width,
      height: size.height,
      ...issueStats(z.id),
      raw: z,
    });
    nodeIds.add(z.id);
    midY += size.height + ROW_GAP;
  }

  let insY = TOP_PADDING;
  const sortedInsights = [...bundle.insights].sort((a, b) => {
    const revA = a.recontextualizes.length > 0 ? 1 : 0;
    const revB = b.recontextualizes.length > 0 ? 1 : 0;
    return revA !== revB ? revA - revB : a.id.localeCompare(b.id);
  });
  for (const ins of sortedInsights) {
    const size = NODE_SIZE.insight;
    const kinds = [...new Set(ins.earnedBy.map((t) => t.kind))].join('/');
    const isRevelation = ins.recontextualizes.length > 0;
    nodes.push({
      id: ins.id,
      kind: 'insight',
      label: ins.id,
      region: null,
      spoilerTier: ins.spoilerTier,
      deprecated: ins.deprecated === true,
      reachable: report.reachableInsights.has(ins.id),
      isRevelation,
      badge: `${isRevelation ? 'revelation · ' : ''}${kinds} · T${String(ins.spoilerTier)}`,
      x: COLUMN_X.insight,
      y: insY,
      width: size.width,
      height: size.height,
      ...issueStats(ins.id),
      raw: ins,
    });
    nodeIds.add(ins.id);
    insY += size.height + ROW_GAP;
  }

  const edges: GraphEdge[] = [];
  let edgeSeq = 0;
  const addEdge = (kind: EditorEdgeKind, from: string, to: string, label?: string): void => {
    if (!nodeIds.has(from) || !nodeIds.has(to)) return;
    edgeSeq += 1;
    const key = edgeKey(kind, from, to, label);
    edges.push({
      id: `e_${String(edgeSeq)}_${kind}`,
      key,
      kind,
      from,
      to,
      ...(label !== undefined ? { label } : {}),
      isCycle: cycleEdges.has(key),
      isAdded: baselineEdgeKeys ? !baselineEdgeKeys.has(key) : false,
    });
  };

  for (const d of bundle.discoveries) {
    for (const pre of d.prerequisites) addEdge('prerequisite', pre, d.id);
    for (const pat of d.reveals) addEdge('reveals', d.id, pat);
  }

  for (const z of bundle.puzzles) {
    for (const ins of z.explainedBy) addEdge('explainedBy', z.id, ins, 'explains');
  }

  for (const ins of bundle.insights) {
    for (const sup of ins.supportedBy) addEdge('supportedBy', sup, ins.id);
    for (const trig of ins.earnedBy) {
      if (trig.kind === 'connection') {
        for (const member of trig.discoveries) addEdge('earnedBy', member, ins.id, 'connection');
      } else if (trig.kind === 'solution') {
        addEdge('earnedBy', trig.puzzle, ins.id, 'solution');
      } else {
        addEdge('earnedBy', trig.discovery, ins.id, 'observation');
      }
    }
    for (const recon of ins.recontextualizes) {
      addEdge('recontextualizes', ins.id, recon.discovery, 'recontextualises');
    }
  }

  const maxY = Math.max(discY, midY, insY, 320) + BOTTOM_PADDING;
  const width = COLUMN_X.insight + NODE_SIZE.insight.width + RIGHT_PADDING;
  const regions = [
    ...new Set([
      ...bundle.regions.map((r) => r.id),
      ...bundle.discoveries.map((d) => d.region),
      ...bundle.puzzles.map((p) => p.region),
    ]),
  ];

  return { nodes, edges, width, height: maxY, regions };
}

export function filterMysteryGraph(layout: GraphLayout, filter: GraphFilter): GraphLayout {
  const needle = filter.query?.trim().toLowerCase() ?? '';
  const visibleNodes = layout.nodes.filter((node) => {
    if (!filter.showDeprecated && node.deprecated) return false;
    if (filter.issuesOnly && node.issues.length === 0) return false;
    if (filter.kinds && !filter.kinds.has(node.kind)) return false;
    if (filter.tiers && !filter.tiers.has(node.spoilerTier)) return false;
    if (filter.regions && node.region !== null && !filter.regions.has(node.region)) return false;
    if (needle.length > 0) {
      const hay = `${node.id} ${node.region ?? ''} ${node.badge}`.toLowerCase();
      if (!hay.includes(needle)) return false;
    }
    return true;
  });

  const visibleIds = new Set(visibleNodes.map((n) => n.id));
  const visibleEdges = layout.edges.filter((e) => visibleIds.has(e.from) && visibleIds.has(e.to));

  return {
    ...layout,
    nodes: visibleNodes,
    edges: visibleEdges,
  };
}
