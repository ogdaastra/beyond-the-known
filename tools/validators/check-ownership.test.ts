import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { agentFromBranch, ownerOf } from './check-ownership';
import { repoRoot } from './fs-utils';

const map = JSON.parse(
  readFileSync(join(repoRoot, 'docs/project/ownership.json'), 'utf8'),
) as Parameters<typeof ownerOf>[1];

describe('ownership map', () => {
  it('resolves the most specific owner', () => {
    expect(ownerOf('src/rendering/sky.ts', map)).toEqual({ kind: 'agent', agent: '1' });
    expect(ownerOf('src/rendering/materials/stone.ts', map)).toEqual({ kind: 'agent', agent: '4' });
    expect(ownerOf('src/core/content/parse-content.ts', map)).toEqual({
      kind: 'agent',
      agent: '6',
    });
    expect(ownerOf('src/contracts/events.ts', map)).toEqual({ kind: 'shared' });
    expect(ownerOf('docs/project/TASK_BOARD.md', map)).toEqual({ kind: 'commons' });
    expect(ownerOf('docs/project/ROADMAP.md', map)).toEqual({ kind: 'shared' });
  });

  it('gives every src module an owner', () => {
    for (const module of [
      'core',
      'rendering',
      'physics',
      'world',
      'player',
      'discovery',
      'gameplay',
      'audio',
      'ui',
      'persistence',
    ]) {
      expect(ownerOf(`src/${module}/x.ts`, map).kind, module).toBe('agent');
    }
  });

  it('reads the agent number from branch names', () => {
    expect(agentFromBranch('claude/a3-T-M1-A3-01-canon-rules')).toBe('3');
    expect(agentFromBranch('agent-5/player-controller')).toBe('5');
    expect(agentFromBranch('claude/fix-typo')).toBeNull();
    expect(agentFromBranch('main')).toBeNull();
  });
});
