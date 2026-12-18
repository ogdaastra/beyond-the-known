import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseContent } from '../../src/core/content';
import { validateContentGraph } from '../../tools/validators/content-graph';
import { listFiles, repoRoot } from '../../tools/validators/fs-utils';

describe('mock content set', () => {
  it('parses and forms a valid mystery graph, so every system can develop against it', () => {
    const files = listFiles('content/_mock', (p) => p.endsWith('.json')).map((path) => ({
      path,
      data: JSON.parse(readFileSync(join(repoRoot, path), 'utf8')) as unknown,
    }));
    const { bundle, issues } = parseContent(files, 'mock');
    expect(issues).toEqual([]);
    const report = validateContentGraph(bundle);
    expect(report.errors).toEqual([]);
    expect(report.reachableInsights.size).toBe(bundle.insights.length);
  });
});
