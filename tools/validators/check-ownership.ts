/**
 * Reports files changed on this branch that fall outside the agent's ownership.
 *
 *   npm run validate:ownership                       agent inferred from the branch name
 *   npm run validate:ownership -- --agent 3 --base origin/main [--strict]
 *
 * Branch names carry the agent number: `claude/a3-T-M1-A3-01-canon-rules` or `agent-3/...`.
 * Never fails unless --strict: crossing ownership is sometimes right, but it must be explained
 * in the pull request and approved by the coordinator.
 */
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { flagValue, hasFlag, repoRoot } from './fs-utils';

interface OwnershipMap {
  agents: Record<string, { role: string; paths: string[] }>;
  shared: { paths: string[] };
  commons: { paths: string[] };
}

export type Owner =
  { kind: 'agent'; agent: string } | { kind: 'shared' } | { kind: 'commons' } | { kind: 'unowned' };

export function ownerOf(path: string, map: OwnershipMap): Owner {
  let best: { owner: Owner; length: number } = { owner: { kind: 'unowned' }, length: -1 };
  const consider = (prefix: string, owner: Owner): void => {
    const matches = prefix.endsWith('/') ? path.startsWith(prefix) : path === prefix;
    if (matches && prefix.length > best.length) best = { owner, length: prefix.length };
  };
  for (const [agent, entry] of Object.entries(map.agents)) {
    for (const prefix of entry.paths) consider(prefix, { kind: 'agent', agent });
  }
  for (const prefix of map.shared.paths) consider(prefix, { kind: 'shared' });
  for (const prefix of map.commons.paths) consider(prefix, { kind: 'commons' });
  return best.owner;
}

export function agentFromBranch(branch: string): string | null {
  const match = /(?:^|\/)(?:a|agent-?)([1-6])(?:[-/]|$)/i.exec(branch);
  return match?.[1] ?? null;
}

function git(command: string): string {
  return execSync(`git ${command}`, { cwd: repoRoot, stdio: ['ignore', 'pipe', 'ignore'] })
    .toString()
    .trim();
}

function main(): void {
  const map = JSON.parse(
    readFileSync(join(repoRoot, 'docs/project/ownership.json'), 'utf8'),
  ) as OwnershipMap;
  const branch = process.env['GITHUB_HEAD_REF'] || git('rev-parse --abbrev-ref HEAD');
  const agent = flagValue('--agent') ?? agentFromBranch(branch);
  const base = flagValue('--base') ?? 'origin/main';
  const ci = Boolean(process.env['GITHUB_ACTIONS']);

  if (!agent) {
    console.log(
      `Branch "${branch}" names no agent (expected "a<N>-" or "agent-<N>/"); skipping ownership check.`,
    );
    return;
  }

  let changed: string[];
  try {
    changed = git(`diff --name-only ${base}...HEAD`).split('\n').filter(Boolean);
  } catch {
    console.log(`Could not diff against ${base}; skipping ownership check.`);
    return;
  }

  const foreign: string[] = [];
  const shared: string[] = [];
  const unowned: string[] = [];
  for (const file of changed) {
    const owner = ownerOf(file, map);
    if (owner.kind === 'agent' && owner.agent !== agent)
      foreign.push(`${file} (Agent ${owner.agent})`);
    else if (owner.kind === 'shared') shared.push(file);
    else if (owner.kind === 'unowned') unowned.push(file);
  }

  const role = map.agents[agent]?.role ?? 'unknown role';
  console.log(
    `Ownership check for Agent ${agent} (${role}) on ${branch}: ${changed.length} file(s) changed.`,
  );
  const section = (title: string, files: string[]): void => {
    if (files.length === 0) return;
    console.log(`\n${title}`);
    for (const f of files) {
      console.log(`  - ${f}`);
      if (ci) console.log(`::warning file=${f.split(' ')[0] ?? f}::${title}`);
    }
  };
  section(
    "Files owned by another agent (explain in the PR; that agent's lane should know):",
    foreign,
  );
  section('Shared files (coordinator approval required):', shared);
  section('Files with no owner (add them to docs/project/ownership.json):', unowned);
  if (foreign.length + shared.length + unowned.length === 0)
    console.log('All changes are inside your ownership.');
  if (hasFlag('--strict') && foreign.length > 0) process.exit(1);
}

if (process.argv[1]?.endsWith('check-ownership.ts')) main();
