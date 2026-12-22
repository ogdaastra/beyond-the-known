/**
 * Enforces module boundaries in src/ so six workstreams stay decoupled.
 *
 *  - src/contracts imports nothing from other modules (types from 'three' and 'zod' only).
 *  - src/core imports only contracts.
 *  - Feature modules (rendering, physics, world, ...) import contracts, core and themselves.
 *    They talk to each other through service interfaces and events, never directly.
 *  - src/main.ts (the composition root) may import anything.
 *  - Rapier is confined to src/physics. Node built-ins are forbidden everywhere in src/.
 *  - Outside src/, modules may import from assets/ (e.g. `?raw` shaders); only main.ts reads content/
 *    (unit tests may load content/_mock/ fixtures).
 *
 * Exceptions require a decision record (docs/project/DECISIONS.md) and an entry below.
 */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { listFiles, repoRoot } from './fs-utils';

const EXCEPTIONS: readonly { from: string; to: string; decision: string }[] = [];

const FEATURE_MODULES = new Set([
  'rendering',
  'physics',
  'world',
  'player',
  'discovery',
  'gameplay',
  'audio',
  'ui',
  'persistence',
  'expedition',
  'wildlife',
]);

const PACKAGE_RULES: readonly { pkg: RegExp; allowed: (module: string) => boolean; why: string }[] =
  [
    {
      pkg: /^@dimforge\/rapier3d/,
      allowed: (m) => m === 'physics',
      why: 'Rapier is wrapped by the PhysicsService',
    },
    {
      pkg: /^(node:|fs$|path$|child_process$|os$|url$)/,
      allowed: () => false,
      why: 'src/ runs in the browser',
    },
  ];

const IMPORT_RE =
  /(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)|import\s*['"]([^'"]+)['"]/g;

function moduleOf(path: string): string {
  const rest = path.slice('src/'.length);
  return rest.includes('/') ? (rest.split('/')[0] ?? 'root') : 'root';
}

function allowedModuleImport(from: string, to: string): boolean {
  if (from === 'root' || from === to) return true;
  if (to === 'contracts') return true;
  if (from === 'contracts') return false;
  if (to === 'core') return from !== 'contracts';
  return false;
}

const violations: string[] = [];

for (const file of listFiles('src', (p) => /\.(ts|tsx)$/.test(p))) {
  const fromModule = moduleOf(file);
  const source = readFileSync(join(repoRoot, file), 'utf8');
  for (const match of source.matchAll(IMPORT_RE)) {
    const spec = match[1] ?? match[2] ?? match[3];
    if (!spec) continue;
    if (spec.startsWith('.')) {
      const target = normalize(join(dirname(file), spec))
        .split('\\')
        .join('/');
      if (!target.startsWith('src/')) {
        // The composition root may load content/; any module but contracts may load assets/.
        const contentOk = fromModule === 'root' && target.startsWith('content/');
        const assetOk = fromModule !== 'contracts' && target.startsWith('assets/');
        const fixtureOk = file.endsWith('.test.ts') && target.startsWith('content/_mock/');
        if (!contentOk && !assetOk && !fixtureOk)
          violations.push(`${file}: imports "${spec}" from outside src/`);
        continue;
      }
      const absolute = join(repoRoot, target);
      const isDirectory = existsSync(absolute) && statSync(absolute).isDirectory();
      const toModule = moduleOf(isDirectory ? `${target}/index.ts` : target);
      const excepted = EXCEPTIONS.some((e) => file.startsWith(e.from) && target.startsWith(e.to));
      if (!allowedModuleImport(fromModule, toModule) && !excepted) {
        violations.push(
          `${file}: src/${fromModule} must not import src/${toModule} ("${spec}"). Use a service interface or event from src/contracts.`,
        );
      }
    } else {
      for (const rule of PACKAGE_RULES) {
        if (rule.pkg.test(spec) && !rule.allowed(fromModule)) {
          violations.push(`${file}: may not import "${spec}" (${rule.why})`);
        }
      }
    }
  }
}

const unknownModules = listFiles('src')
  .map(moduleOf)
  .filter((m) => m !== 'root' && m !== 'contracts' && m !== 'core' && !FEATURE_MODULES.has(m));
for (const m of new Set(unknownModules)) {
  violations.push(
    `src/${m}/ is not a registered module (add it to this script and record why in docs/project/DECISIONS.md)`,
  );
}

if (violations.length > 0) {
  console.error('Module boundary violations:\n' + violations.map((v) => `  ✖ ${v}`).join('\n'));
  process.exit(1);
}
console.log('Module boundaries OK.');
