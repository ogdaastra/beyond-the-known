import { readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const repoRoot = fileURLToPath(new URL('../../', import.meta.url));

/** Recursively lists files under `dir` (repo-relative, forward slashes). */
export function listFiles(dir: string, filter: (path: string) => boolean = () => true): string[] {
  const absolute = join(repoRoot, dir);
  const out: string[] = [];
  const walk = (current: string): void => {
    let entries: string[];
    try {
      entries = readdirSync(current);
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry === 'node_modules' || entry.startsWith('.git')) continue;
      const full = join(current, entry);
      if (statSync(full).isDirectory()) walk(full);
      else {
        const rel = relative(repoRoot, full).split(sep).join('/');
        if (filter(rel)) out.push(rel);
      }
    }
  };
  walk(absolute);
  return out.sort();
}

export function hasFlag(flag: string): boolean {
  return process.argv.includes(flag);
}

export function flagValue(flag: string): string | undefined {
  const index = process.argv.indexOf(flag);
  return index === -1 ? undefined : process.argv[index + 1];
}
