/**
 * npm run validate:content            validate schemas + mystery graph (main and mock sets)
 * npm run validate:content -- --strict   also fail on warnings
 * npm run content:report              spoiler-safe counts for the creative director
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  classifyContentPath,
  parseContent,
  type ContentFile,
  type ContentSet,
} from '../../src/core/content';
import type { ContentBundle } from '../../src/contracts';
import { validateContentGraph } from './content-graph';
import { hasFlag, listFiles, repoRoot } from './fs-utils';

const strict = hasFlag('--strict');
const report = hasFlag('--report');

const files: ContentFile[] = [];
let failures = 0;

for (const path of listFiles('content', (p) => p.endsWith('.json'))) {
  if (!classifyContentPath(path)) {
    console.error(`✖ ${path}: not inside a known content folder (see content/README.md)`);
    failures += 1;
    continue;
  }
  try {
    files.push({ path, data: JSON.parse(readFileSync(join(repoRoot, path), 'utf8')) as unknown });
  } catch (error) {
    console.error(`✖ ${path}: invalid JSON (${(error as Error).message})`);
    failures += 1;
  }
}

function summarise(set: ContentSet, bundle: ContentBundle): void {
  const counts = Object.entries(bundle)
    .map(([kind, items]) => `${kind} ${(items as unknown[]).length}`)
    .join(', ');
  console.log(`  ${set}: ${counts}`);
  if (!report) return;
  const byRegion = new Map<string, number>();
  const byTier = new Map<number, number>();
  for (const d of bundle.discoveries) {
    byRegion.set(d.region, (byRegion.get(d.region) ?? 0) + 1);
    byTier.set(d.spoilerTier, (byTier.get(d.spoilerTier) ?? 0) + 1);
  }
  console.log(
    `    discoveries by region: ${[...byRegion].map(([r, n]) => `${r} ${n}`).join(', ') || 'none'}`,
  );
  console.log(
    `    discoveries by spoiler tier: ${
      [...byTier]
        .sort()
        .map(([t, n]) => `T${t} ${n}`)
        .join(', ') || 'none'
    }`,
  );
}

for (const set of ['main', 'mock'] as const) {
  const { bundle, issues } = parseContent(files, set);
  console.log(`\nContent set "${set}"`);
  for (const issue of issues) {
    console.error(`  ✖ schema  ${issue.path}: ${issue.message}`);
    failures += 1;
  }
  const graph = validateContentGraph(bundle);
  for (const e of graph.errors) {
    // In report mode only codes and IDs are shown, never content text.
    console.error(`  ✖ ${e.code}  ${e.id}${report ? '' : `: ${e.message}`}`);
    failures += 1;
  }
  for (const w of graph.warnings) {
    console.warn(`  ⚠ ${w.code}  ${w.id}${report ? '' : `: ${w.message}`}`);
    if (strict) failures += 1;
  }
  summarise(set, bundle);
}

if (failures > 0) {
  console.error(`\nContent validation failed with ${failures} problem(s).`);
  process.exit(1);
}
console.log('\nContent validation passed.');
