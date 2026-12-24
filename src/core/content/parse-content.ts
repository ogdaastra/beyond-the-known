import {
  CONTENT_KINDS,
  emptyContentBundle,
  isContentKind,
  type ContentBundle,
  type ContentKind,
} from '../../contracts';

export interface ContentFile {
  /** Repository-relative path, e.g. "content/discoveries/arrival_basin.json". */
  readonly path: string;
  readonly data: unknown;
}

export interface ContentParseIssue {
  readonly path: string;
  readonly message: string;
}

export interface ContentParseResult {
  readonly bundle: ContentBundle;
  readonly issues: readonly ContentParseIssue[];
}

export type ContentSet = 'main' | 'mock';

/**
 * `content/<kind>/**.json` is real content; `content/_mock/<kind>/**.json` is placeholder data
 * that lets systems be built before real content exists. Returns null for files to ignore.
 */
export function classifyContentPath(path: string): { set: ContentSet; kind: ContentKind } | null {
  const parts = path
    .replace(/\\/g, '/')
    .replace(/^\.?\//, '')
    .split('/');
  const start = parts.indexOf('content');
  if (start === -1) return null;
  const rest = parts.slice(start + 1);
  const set: ContentSet = rest[0] === '_mock' ? 'mock' : 'main';
  const kind = set === 'mock' ? rest[1] : rest[0];
  if (kind === undefined || !isContentKind(kind)) return null;
  return { set, kind };
}

/**
 * Parses content files into a typed bundle. A file holds one definition object or an array of
 * them. Invalid definitions are reported and skipped, never thrown, so one bad file cannot stop
 * the game from booting in development.
 */
export function parseContent(files: readonly ContentFile[], set: ContentSet): ContentParseResult {
  const issues: ContentParseIssue[] = [];
  const out: Record<ContentKind, unknown[]> = {
    regions: [],
    discoveries: [],
    patterns: [],
    insights: [],
    puzzles: [],
    creatures: [],
    structures: [],
    story: [],
    items: [],
    recipes: [],
    experiments: [],
    deposits: [],
    salvage: [],
    fragments: [],
    modules: [],
    vehicles: [],
  };

  for (const file of files) {
    const classified = classifyContentPath(file.path);
    if (!classified || classified.set !== set) continue;
    const schema = CONTENT_KINDS[classified.kind];
    const entries: unknown[] = Array.isArray(file.data) ? file.data : [file.data];
    entries.forEach((entry, index) => {
      const result = schema.safeParse(entry);
      if (result.success) {
        out[classified.kind].push(result.data);
      } else {
        for (const issue of result.error.issues) {
          const where = [Array.isArray(file.data) ? `[${index}]` : '', ...issue.path.map(String)]
            .filter(Boolean)
            .join('.');
          issues.push({ path: file.path, message: `${where || '(root)'}: ${issue.message}` });
        }
      }
    });
  }

  // The schemas above produced exactly these shapes; the cast only restores the per-kind typing.
  const bundle = { ...emptyContentBundle(), ...out } as unknown as ContentBundle;
  return { bundle, issues };
}
