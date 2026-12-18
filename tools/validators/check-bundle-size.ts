/**
 * Fails the build when the compressed initial download exceeds its budget.
 * Run after `npm run build`. Budgets: docs/technical/PERFORMANCE.md.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { listFiles, repoRoot } from './fs-utils';

const MB = 1024 * 1024;
const INITIAL_BUDGET_GZIP = 20 * MB;
const DIST_BUDGET_RAW = 200 * MB; // Azure Static Web Apps free plan: 250 MB per app.

const files = listFiles('dist', (p) => !p.endsWith('.map'));
if (files.length === 0) {
  console.error('dist/ is empty: run `npm run build` first.');
  process.exit(1);
}

let initialGzip = 0;
let rawTotal = 0;
for (const file of files) {
  const bytes = readFileSync(join(repoRoot, file));
  rawTotal += bytes.length;
  // Everything Vite emits into dist/assets plus index.html is the initial download.
  // Streamed world data should live under dist/streamed/ (added by Agent 2) and is excluded.
  if (!file.startsWith('dist/streamed/')) initialGzip += gzipSync(bytes, { level: 9 }).length;
}

const lines = [
  `initial download (gzip): ${(initialGzip / MB).toFixed(2)} MB / ${INITIAL_BUDGET_GZIP / MB} MB`,
  `dist total (raw):        ${(rawTotal / MB).toFixed(2)} MB / ${DIST_BUDGET_RAW / MB} MB`,
];
console.log(lines.join('\n'));

if (initialGzip > INITIAL_BUDGET_GZIP || rawTotal > DIST_BUDGET_RAW) {
  console.error('Bundle size budget exceeded.');
  process.exit(1);
}
