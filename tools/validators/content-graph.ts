/**
 * Mystery-graph validation. Pure function: takes a parsed content bundle, returns issues.
 *
 * Errors fail CI. Warnings are design smells.
 */
import type { ContentBundle, InsightTrigger } from '../../src/contracts';

export type IssueSeverity = 'error' | 'warning';

export interface GraphIssue {
  readonly severity: IssueSeverity;
  readonly code: string;
  readonly id: string;
  readonly message: string;
}

export interface GraphReport {
  readonly errors: readonly GraphIssue[];
  readonly warnings: readonly GraphIssue[];
  /** Discoveries whose prerequisites can be satisfied. */
  readonly reachableDiscoveries: ReadonlySet<string>;
  readonly reachableInsights: ReadonlySet<string>;
}

export function validateContentGraph(bundle: ContentBundle): GraphReport {
  const issues: GraphIssue[] = [];
  const error = (code: string, id: string, message: string): void => {
    issues.push({ severity: 'error', code, id, message });
  };
  const warn = (code: string, id: string, message: string): void => {
    issues.push({ severity: 'warning', code, id, message });
  };

  // 1. IDs are globally unique across every kind.
  const owners = new Map<string, string>();
  for (const [kind, items] of Object.entries(bundle) as [string, readonly { id: string }[]][]) {
    for (const item of items) {
      const existing = owners.get(item.id);
      if (existing) error('duplicate-id', item.id, `ID is used by both ${existing} and ${kind}`);
      else owners.set(item.id, kind);
    }
  }

  const regions = new Set(bundle.regions.map((r) => r.id));
  const discoveries = new Map(bundle.discoveries.map((d) => [d.id, d]));
  const patterns = new Set(bundle.patterns.map((p) => p.id));
  const puzzles = new Set(bundle.puzzles.map((p) => p.id));
  const insights = new Set(bundle.insights.map((i) => i.id));
  const deprecated = new Set(
    Object.values(bundle)
      .flat()
      .filter((item: { deprecated?: boolean }) => item.deprecated === true)
      .map((item: { id: string }) => item.id),
  );

  const ref = (
    set: ReadonlySet<string> | ReadonlyMap<string, unknown>,
    target: string,
    from: string,
    what: string,
  ): void => {
    if (!set.has(target))
      error('missing-reference', from, `references unknown ${what} "${target}"`);
    else if (deprecated.has(target) && !deprecated.has(from)) {
      warn('deprecated-reference', from, `references deprecated ${what} "${target}"`);
    }
  };

  // 2. References resolve.
  for (const region of bundle.regions) {
    for (const adj of region.adjacent) ref(regions, adj, region.id, 'region');
    const { min, max } = region.bounds;
    if (min[0] >= max[0] || min[1] >= max[1] || min[2] >= max[2]) {
      error('invalid-bounds', region.id, 'bounds.min must be less than bounds.max on every axis');
    }
  }
  for (const d of bundle.discoveries) {
    ref(regions, d.region, d.id, 'region');
    for (const r of d.relatedDiscoveries) ref(discoveries, r, d.id, 'discovery');
    for (const p of d.reveals) ref(patterns, p, d.id, 'pattern');
    for (const p of d.prerequisites) {
      if (p === d.id) error('self-prerequisite', d.id, 'lists itself as a prerequisite');
      else ref(discoveries, p, d.id, 'discovery');
    }
  }
  for (const p of bundle.puzzles) {
    ref(regions, p.region, p.id, 'region');
    for (const i of p.explainedBy) ref(insights, i, p.id, 'insight');
  }
  const twins = new Map<string, string>();
  for (const d of bundle.discoveries) {
    if (d.trace) {
      ref(discoveries, d.trace, d.id, 'discovery');
      if (!discoveries.get(d.trace)?.species)
        error('trace-of-nothing', d.id, `is a trace of "${d.trace}", which has no species`);
    }
    if (d.type === 'organism' ? !d.species === !d.trace : d.species || d.trace)
      error('species', d.id, 'an organism has a species or is a trace of one, and nothing else is');
    const twin = d.species && twins.get(d.species);
    if (twin) error('species', d.id, `has the same species as "${twin}"`);
    if (d.species) twins.set(d.species, d.id);
  }
  for (const c of bundle.creatures) {
    const { species, title } = discoveries.get(c.scanDiscovery ?? '') ?? {};
    if (species && title !== c.name)
      error('two-nicknames', c.id, `is "${c.name}" here and "${title ?? ''}" once it is scanned`);
    for (const r of c.regions) ref(regions, r, c.id, 'region');
    if (c.scanDiscovery) ref(discoveries, c.scanDiscovery, c.id, 'discovery');
  }
  for (const s of bundle.structures) {
    ref(regions, s.region, s.id, 'region');
    for (const d of s.discoveries) ref(discoveries, d, s.id, 'discovery');
  }
  const items = new Set((bundle.items ?? []).map((item) => item.id));
  const taught = new Set(
    (bundle.experiments ?? []).flatMap(({ teaches = [], deprecated }) =>
      deprecated ? [] : teaches,
    ),
  );
  const recipes = new Map((bundle.recipes ?? []).map((recipe) => [recipe.id, recipe]));
  for (const e of bundle.experiments ?? []) {
    for (const { item } of e.needs) ref(items, item, e.id, 'item');
    for (const id of e.teaches ?? []) {
      const recipe = recipes.get(id);
      // One that was retired still tells whoever had begun it, though pieces teach it now.
      if (e.deprecated ? !recipe : recipe?.unlock !== 'experiment')
        error('not-taught', e.id, `teaches "${id}", which is no recipe that waits for it`);
    }
  }
  for (const { id, unlock } of recipes.values())
    if (unlock === 'experiment' && !taught.has(id))
      error('never-taught', id, 'waits for an experiment, and there is none that teaches it');
  for (const st of bundle.story ?? []) {
    for (const r of st.regions) ref(regions, r, st.id, 'region');
    const pointed = new Set<string>();
    for (const thread of st.threads) {
      ref(insights, thread.answer, thread.id, 'insight');
      for (const i of thread.realisations) ref(insights, i, thread.id, 'insight');
      for (const d of thread.also) ref(discoveries, d, thread.id, 'discovery');
      for (const lead of thread.leads) {
        ref(discoveries, lead.discovery, thread.id, 'discovery');
        pointed.add(lead.discovery);
        const level = discoveries.get(lead.discovery)?.location?.position[1];
        if (level === undefined || level >= 0)
          error('lead-ashore', thread.id, `points to "${lead.discovery}", which is not in the sea`);
      }
      const twice = [...thread.leads.map((lead) => lead.discovery), ...thread.also];
      if (new Set(twice).size !== twice.length)
        error('duplicate-evidence', thread.id, 'lists the same discovery twice');
    }
    // The sea alone tells the whole of it: every question can be answered from what lies under water,
    // or swims in it.
    for (const { scanDiscovery, grounds, round } of bundle.creatures) {
      const at = [...(grounds?.map((ground) => ground.at) ?? []), ...(round ?? [])];
      if (scanDiscovery && at.length && at.every(([, y]) => y < 0)) pointed.add(scanDiscovery);
    }
    for (const { id, answer } of st.threads) {
      const by = bundle.insights.find((insight) => insight.id === answer)?.earnedBy ?? [];
      const told = by.some(
        (t) =>
          t.kind === 'connection' &&
          t.discoveries.filter((d) => pointed.has(d)).length >= (t.needs ?? t.discoveries.length),
      );
      if (!told) error('answer-ashore', id, `"${answer}" cannot be worked out from the sea alone`);
    }
    st.depths.forEach((band, i) => {
      const above = st.depths[i - 1]?.to ?? 0;
      if (band.from !== above || band.to <= band.from)
        error('broken-depths', band.id, 'must begin where the layer above it ends');
    });
    for (const grant of st.equipmentGrants) {
      for (const d of grant.discoveries) ref(discoveries, d, grant.id, 'discovery');
    }
    if (st.revelation) {
      ref(regions, st.revelation.region, st.revelation.id, 'region');
      ref(insights, st.revelation.insight, st.revelation.id, 'insight');
      ref(puzzles, st.revelation.puzzle, st.revelation.id, 'puzzle');
    }
  }
  const triggerRefs = (t: InsightTrigger, from: string): void => {
    if (t.kind === 'connection')
      for (const d of t.discoveries) ref(discoveries, d, from, 'discovery');
    else if (t.kind === 'solution') ref(puzzles, t.puzzle, from, 'puzzle');
    else ref(discoveries, t.discovery, from, 'discovery');
  };
  for (const i of bundle.insights) {
    for (const d of i.supportedBy) ref(discoveries, d, i.id, 'discovery');
    for (const t of i.earnedBy) triggerRefs(t, i.id);
    for (const r of i.recontextualizes) ref(discoveries, r.discovery, i.id, 'discovery');
    if (i.earnedBy.every((t) => t.kind === 'observation')) {
      warn(
        'told-not-deduced',
        i.id,
        'is earned only by observation; prefer a connection or solution',
      );
    }
  }

  // 3. Prerequisite cycles (contradictory prerequisites).
  const state = new Map<string, 'visiting' | 'done'>();
  const reportedCycles = new Set<string>();
  const visit = (id: string, path: string[]): void => {
    const s = state.get(id);
    if (s === 'done') return;
    if (s === 'visiting') {
      const cycle = [...path.slice(path.indexOf(id)), id];
      const key = [...cycle].sort().join('|');
      if (!reportedCycles.has(key)) {
        reportedCycles.add(key);
        error('prerequisite-cycle', id, `prerequisite cycle: ${cycle.join(' -> ')}`);
      }
      return;
    }
    state.set(id, 'visiting');
    for (const p of discoveries.get(id)?.prerequisites ?? []) {
      if (discoveries.has(p) && p !== id) visit(p, [...path, id]);
    }
    state.set(id, 'done');
  };
  for (const id of discoveries.keys()) visit(id, []);

  // 4. Reachability: a discovery is reachable when every prerequisite is reachable and live.
  const reachable = new Set<string>();
  let changed = true;
  while (changed) {
    changed = false;
    for (const d of bundle.discoveries) {
      if (reachable.has(d.id) || d.deprecated) continue;
      if (d.prerequisites.every((p) => reachable.has(p))) {
        reachable.add(d.id);
        changed = true;
      }
    }
  }
  for (const d of bundle.discoveries) {
    if (!d.deprecated && !reachable.has(d.id)) {
      error(
        'unreachable-discovery',
        d.id,
        'can never be recorded: its prerequisites cannot all be met',
      );
    }
  }

  const reachableInsights = new Set<string>();
  const triggerReachable = (t: InsightTrigger): boolean => {
    if (t.kind === 'connection')
      return (
        t.discoveries.filter((d) => reachable.has(d)).length >= (t.needs ?? t.discoveries.length)
      );
    if (t.kind === 'solution') return puzzles.has(t.puzzle) && !deprecated.has(t.puzzle);
    return reachable.has(t.discovery);
  };
  for (const i of bundle.insights) {
    if (i.deprecated) continue;
    if (i.earnedBy.some(triggerReachable)) reachableInsights.add(i.id);
    else
      error(
        'unreachable-insight',
        i.id,
        'no trigger can ever fire: every route depends on unreachable content',
      );
    for (const t of i.earnedBy) {
      if (t.kind === 'connection' && new Set(t.discoveries).size !== t.discoveries.length) {
        error('duplicate-connection-member', i.id, 'a connection lists the same discovery twice');
      }
    }
  }

  // 5. Design smells.
  const patternUse = new Map<string, number>();
  for (const d of bundle.discoveries) {
    for (const p of d.reveals) patternUse.set(p, (patternUse.get(p) ?? 0) + 1);
  }
  for (const p of bundle.patterns) {
    const uses = patternUse.get(p.id) ?? 0;
    if (uses === 0) warn('unused-pattern', p.id, 'is not revealed by any discovery');
    else if (uses === 1)
      warn('lonely-pattern', p.id, 'is revealed by only one discovery; a pattern needs repetition');
  }
  const supporting = new Set(bundle.insights.flatMap((i) => i.supportedBy));
  for (const d of bundle.discoveries) {
    if (
      !d.deprecated &&
      d.relatedDiscoveries.length === 0 &&
      d.reveals.length === 0 &&
      !supporting.has(d.id) &&
      // What only lives here has nothing to explain. Every plant and small animal has such a page.
      !(d.type === 'organism' && !d.location)
    ) {
      warn(
        'isolated-discovery',
        d.id,
        'is not related to anything, reveals no pattern and supports no insight',
      );
    }
  }

  return {
    errors: issues.filter((i) => i.severity === 'error'),
    warnings: issues.filter((i) => i.severity === 'warning'),
    reachableDiscoveries: reachable,
    reachableInsights,
  };
}
