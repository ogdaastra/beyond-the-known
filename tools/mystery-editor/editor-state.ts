import {
  CONTENT_KINDS,
  type ContentBundle,
  type ContentKind,
  type DiscoveryDefinition,
  type InsightDefinition,
  type InsightTrigger,
  type PuzzleDefinition,
} from '../../src/contracts';
import {
  classifyContentPath,
  parseContent,
  type ContentFile,
  type ContentParseIssue,
  type ContentSet,
} from '../../src/core/content';
import { validateContentGraph, type GraphReport } from '../validators/content-graph';

export interface SerializedContentFile {
  /** Repository-relative path, e.g. "content/discoveries/arrival_basin.json". */
  readonly path: string;
  readonly json: string;
}

export interface ValidatorDelta {
  readonly baselineErrors: number;
  readonly baselineWarnings: number;
  readonly currentErrors: number;
  readonly currentWarnings: number;
  readonly errorDelta: number;
  readonly warningDelta: number;
}

interface RawRecord {
  readonly id?: unknown;
  [key: string]: unknown;
}

function deepClone<T>(value: T): T {
  return structuredClone(value);
}

export function formatContentJson(data: unknown): string {
  return `${JSON.stringify(data, null, 2)}\n`;
}

function normalizeFiles(files: readonly ContentFile[], set: ContentSet): ContentFile[] {
  return files
    .filter((f) => classifyContentPath(f.path)?.set === set)
    .map((f) => ({ path: f.path, data: deepClone(f.data) }))
    .sort((a, b) => a.path.localeCompare(b.path));
}

function uniquePush(list: readonly string[], item: string): string[] {
  if (list.includes(item)) return [...list];
  return [...list, item];
}

function removeValue(list: readonly string[], item: string): string[] {
  return list.filter((v) => v !== item);
}

/**
 * Mutable-via-snapshot editor workspace for Mystery Editor v1.
 *
 * Keeps `ContentFile[]` as the ground truth so edits preserve original file partitioning
 * (single object vs array) and round-trip cleanly back to `content/` JSON.
 */
export class MysteryEditorState {
  readonly set: ContentSet;
  private baselineFiles: ContentFile[];
  private baselineJson: Map<string, string>;
  private baselineReport: GraphReport;
  private files: ContentFile[];
  private undoStack: ContentFile[][] = [];
  private redoStack: ContentFile[][] = [];
  private cachedBundle: ContentBundle;
  private cachedSchemaIssues: readonly ContentParseIssue[];
  private cachedReport: GraphReport;

  constructor(allFiles: readonly ContentFile[], set: ContentSet) {
    this.set = set;
    this.baselineFiles = normalizeFiles(allFiles, set);
    this.baselineJson = new Map(this.baselineFiles.map((f) => [f.path, formatContentJson(f.data)]));
    this.files = deepClone(this.baselineFiles);
    const parsed = parseContent(this.files, this.set);
    this.cachedBundle = parsed.bundle;
    this.cachedSchemaIssues = parsed.issues;
    this.cachedReport = validateContentGraph(parsed.bundle);
    this.baselineReport = this.cachedReport;
  }

  get bundle(): ContentBundle {
    return this.cachedBundle;
  }

  get schemaIssues(): readonly ContentParseIssue[] {
    return this.cachedSchemaIssues;
  }

  get report(): GraphReport {
    return this.cachedReport;
  }

  get baseline(): { readonly bundle: ContentBundle; readonly report: GraphReport } {
    return {
      bundle: parseContent(this.baselineFiles, this.set).bundle,
      report: this.baselineReport,
    };
  }

  get canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  get canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  validatorDelta(): ValidatorDelta {
    const baselineErrors = this.baselineReport.errors.length;
    const baselineWarnings = this.baselineReport.warnings.length;
    const currentErrors = this.cachedReport.errors.length;
    const currentWarnings = this.cachedReport.warnings.length;
    return {
      baselineErrors,
      baselineWarnings,
      currentErrors,
      currentWarnings,
      errorDelta: currentErrors - baselineErrors,
      warningDelta: currentWarnings - baselineWarnings,
    };
  }

  sourcePathOf(id: string): string | null {
    for (const file of this.files) {
      const entries = Array.isArray(file.data) ? file.data : [file.data];
      for (const entry of entries) {
        if (entry && typeof entry === 'object' && (entry as RawRecord).id === id) {
          return file.path;
        }
      }
    }
    return null;
  }

  dirtyFiles(): SerializedContentFile[] {
    const dirty: SerializedContentFile[] = [];
    for (const file of this.files) {
      const json = formatContentJson(file.data);
      if (this.baselineJson.get(file.path) !== json) {
        dirty.push({ path: file.path, json });
      }
    }
    return dirty;
  }

  /**
   * Validates every modified file against its Zod content schema before returning serialized
   * payloads for write-back. Never emits invalid JSON back to `content/`.
   */
  prepareWriteBack():
    | { readonly ok: true; readonly files: readonly SerializedContentFile[] }
    | { readonly ok: false; readonly errors: readonly string[] } {
    const dirty = this.dirtyFiles();
    const errors: string[] = [];

    for (const item of dirty) {
      const classified = classifyContentPath(item.path);
      if (!classified) {
        errors.push(`${item.path}: unrecognised content folder`);
        continue;
      }
      const schema = CONTENT_KINDS[classified.kind];
      const parsed = JSON.parse(item.json) as unknown;
      const entries = Array.isArray(parsed) ? parsed : [parsed];
      entries.forEach((entry, index) => {
        const res = schema.safeParse(entry);
        if (!res.success) {
          for (const issue of res.error.issues) {
            const loc = [Array.isArray(parsed) ? `[${index}]` : '', ...issue.path.map(String)]
              .filter(Boolean)
              .join('.');
            errors.push(`${item.path}${loc ? ` (${loc})` : ''}: ${issue.message}`);
          }
        }
      });
    }

    if (errors.length > 0) return { ok: false, errors };
    return { ok: true, files: dirty };
  }

  /** Marks the current in-memory state as saved after a successful write-back to disk. */
  markSaved(): void {
    this.baselineFiles = deepClone(this.files);
    this.baselineJson = new Map(this.baselineFiles.map((f) => [f.path, formatContentJson(f.data)]));
    this.baselineReport = this.cachedReport;
  }

  undo(): boolean {
    const previous = this.undoStack.pop();
    if (!previous) return false;
    this.redoStack.push(deepClone(this.files));
    this.files = previous;
    this.recompute();
    return true;
  }

  redo(): boolean {
    const next = this.redoStack.pop();
    if (!next) return false;
    this.undoStack.push(deepClone(this.files));
    this.files = next;
    this.recompute();
    return true;
  }

  revertAll(): boolean {
    if (this.dirtyFiles().length === 0) return false;
    this.undoStack.push(deepClone(this.files));
    this.redoStack = [];
    this.files = deepClone(this.baselineFiles);
    this.recompute();
    return true;
  }

  // ---------------------------------------------------------------------------
  // In-place link editing operations

  addDiscoveryPrerequisite(discoveryId: string, prerequisiteId: string): boolean {
    if (!prerequisiteId) return false;
    return this.mutateEntries('discoveries', (entries) => {
      const target = entries.find((d) => d.id === discoveryId) as DiscoveryDefinition | undefined;
      if (!target || target.prerequisites.includes(prerequisiteId)) return false;
      target.prerequisites = uniquePush(target.prerequisites, prerequisiteId);
      return true;
    });
  }

  removeDiscoveryPrerequisite(discoveryId: string, prerequisiteId: string): boolean {
    return this.mutateEntries('discoveries', (entries) => {
      const target = entries.find((d) => d.id === discoveryId) as DiscoveryDefinition | undefined;
      if (!target || !target.prerequisites.includes(prerequisiteId)) return false;
      target.prerequisites = removeValue(target.prerequisites, prerequisiteId);
      return true;
    });
  }

  addDiscoveryPattern(discoveryId: string, patternId: string): boolean {
    if (!patternId) return false;
    return this.mutateEntries('discoveries', (entries) => {
      const target = entries.find((d) => d.id === discoveryId) as DiscoveryDefinition | undefined;
      if (!target || target.reveals.includes(patternId)) return false;
      target.reveals = uniquePush(target.reveals, patternId);
      return true;
    });
  }

  removeDiscoveryPattern(discoveryId: string, patternId: string): boolean {
    return this.mutateEntries('discoveries', (entries) => {
      const target = entries.find((d) => d.id === discoveryId) as DiscoveryDefinition | undefined;
      if (!target || !target.reveals.includes(patternId)) return false;
      target.reveals = removeValue(target.reveals, patternId);
      return true;
    });
  }

  addDiscoveryRelated(discoveryId: string, relatedId: string, reciprocal = true): boolean {
    if (!relatedId || discoveryId === relatedId) return false;
    return this.mutateEntries('discoveries', (entries) => {
      const a = entries.find((d) => d.id === discoveryId) as DiscoveryDefinition | undefined;
      if (!a) return false;
      let changed = false;
      if (!a.relatedDiscoveries.includes(relatedId)) {
        a.relatedDiscoveries = uniquePush(a.relatedDiscoveries, relatedId);
        changed = true;
      }
      if (reciprocal) {
        const b = entries.find((d) => d.id === relatedId) as DiscoveryDefinition | undefined;
        if (b && !b.relatedDiscoveries.includes(discoveryId)) {
          b.relatedDiscoveries = uniquePush(b.relatedDiscoveries, discoveryId);
          changed = true;
        }
      }
      return changed;
    });
  }

  removeDiscoveryRelated(discoveryId: string, relatedId: string, reciprocal = true): boolean {
    return this.mutateEntries('discoveries', (entries) => {
      const a = entries.find((d) => d.id === discoveryId) as DiscoveryDefinition | undefined;
      if (!a) return false;
      let changed = false;
      if (a.relatedDiscoveries.includes(relatedId)) {
        a.relatedDiscoveries = removeValue(a.relatedDiscoveries, relatedId);
        changed = true;
      }
      if (reciprocal) {
        const b = entries.find((d) => d.id === relatedId) as DiscoveryDefinition | undefined;
        if (b && b.relatedDiscoveries.includes(discoveryId)) {
          b.relatedDiscoveries = removeValue(b.relatedDiscoveries, discoveryId);
          changed = true;
        }
      }
      return changed;
    });
  }

  addPuzzleExplainedBy(puzzleId: string, insightId: string): boolean {
    if (!insightId) return false;
    return this.mutateEntries('puzzles', (entries) => {
      const target = entries.find((p) => p.id === puzzleId) as PuzzleDefinition | undefined;
      if (!target || target.explainedBy.includes(insightId)) return false;
      target.explainedBy = uniquePush(target.explainedBy, insightId);
      return true;
    });
  }

  removePuzzleExplainedBy(puzzleId: string, insightId: string): boolean {
    return this.mutateEntries('puzzles', (entries) => {
      const target = entries.find((p) => p.id === puzzleId) as PuzzleDefinition | undefined;
      if (!target || !target.explainedBy.includes(insightId)) return false;
      target.explainedBy = removeValue(target.explainedBy, insightId);
      return true;
    });
  }

  addInsightSupportedBy(insightId: string, discoveryId: string): boolean {
    if (!discoveryId) return false;
    return this.mutateEntries('insights', (entries) => {
      const target = entries.find((i) => i.id === insightId) as InsightDefinition | undefined;
      if (!target || target.supportedBy.includes(discoveryId)) return false;
      target.supportedBy = uniquePush(target.supportedBy, discoveryId);
      return true;
    });
  }

  removeInsightSupportedBy(insightId: string, discoveryId: string): boolean {
    return this.mutateEntries('insights', (entries) => {
      const target = entries.find((i) => i.id === insightId) as InsightDefinition | undefined;
      // Schema requires at least one supporting discovery.
      if (!target || target.supportedBy.length <= 1 || !target.supportedBy.includes(discoveryId)) {
        return false;
      }
      target.supportedBy = removeValue(target.supportedBy, discoveryId);
      return true;
    });
  }

  addInsightTrigger(insightId: string, trigger: InsightTrigger): boolean {
    return this.mutateEntries('insights', (entries) => {
      const target = entries.find((i) => i.id === insightId) as InsightDefinition | undefined;
      if (!target) return false;
      const key = JSON.stringify(trigger);
      if (target.earnedBy.some((existing) => JSON.stringify(existing) === key)) return false;
      target.earnedBy = [...target.earnedBy, deepClone(trigger)];
      return true;
    });
  }

  removeInsightTrigger(insightId: string, index: number): boolean {
    return this.mutateEntries('insights', (entries) => {
      const target = entries.find((i) => i.id === insightId) as InsightDefinition | undefined;
      // Schema requires at least one earnedBy trigger.
      if (!target || target.earnedBy.length <= 1 || index < 0 || index >= target.earnedBy.length) {
        return false;
      }
      target.earnedBy = target.earnedBy.filter((_, idx) => idx !== index);
      return true;
    });
  }

  upsertInsightRecontextualizes(
    insightId: string,
    discoveryId: string,
    annotation: string,
  ): boolean {
    const trimmed = annotation.trim();
    if (!discoveryId || trimmed.length === 0) return false;
    return this.mutateEntries('insights', (entries) => {
      const target = entries.find((i) => i.id === insightId) as InsightDefinition | undefined;
      if (!target) return false;
      const existing = target.recontextualizes.find((r) => r.discovery === discoveryId);
      if (existing) {
        if (existing.annotation === trimmed) return false;
        existing.annotation = trimmed;
        return true;
      }
      target.recontextualizes = [
        ...target.recontextualizes,
        { discovery: discoveryId, annotation: trimmed },
      ];
      return true;
    });
  }

  removeInsightRecontextualizes(insightId: string, discoveryId: string): boolean {
    return this.mutateEntries('insights', (entries) => {
      const target = entries.find((i) => i.id === insightId) as InsightDefinition | undefined;
      if (!target || !target.recontextualizes.some((r) => r.discovery === discoveryId)) {
        return false;
      }
      target.recontextualizes = target.recontextualizes.filter((r) => r.discovery !== discoveryId);
      return true;
    });
  }

  updateDiscoveryText(
    discoveryId: string,
    patch: { readonly title?: string; readonly observation?: string },
  ): boolean {
    const nextTitle = patch.title?.trim();
    const nextObs = patch.observation?.trim();
    if (nextTitle !== undefined && (nextTitle.length === 0 || nextTitle.length > 80)) return false;
    if (nextObs !== undefined && nextObs.length === 0) return false;
    return this.mutateEntries('discoveries', (entries) => {
      const target = entries.find((d) => d.id === discoveryId) as DiscoveryDefinition | undefined;
      if (!target) return false;
      let changed = false;
      if (nextTitle !== undefined && target.title !== nextTitle) {
        target.title = nextTitle;
        changed = true;
      }
      if (nextObs !== undefined && target.observation !== nextObs) {
        target.observation = nextObs;
        changed = true;
      }
      return changed;
    });
  }

  updateInsightText(
    insightId: string,
    patch: { readonly title?: string; readonly statement?: string },
  ): boolean {
    const nextTitle = patch.title?.trim();
    const nextStmt = patch.statement?.trim();
    if (nextTitle !== undefined && (nextTitle.length === 0 || nextTitle.length > 80)) return false;
    if (nextStmt !== undefined && nextStmt.length === 0) return false;
    return this.mutateEntries('insights', (entries) => {
      const target = entries.find((i) => i.id === insightId) as InsightDefinition | undefined;
      if (!target) return false;
      let changed = false;
      if (nextTitle !== undefined && target.title !== nextTitle) {
        target.title = nextTitle;
        changed = true;
      }
      if (nextStmt !== undefined && target.statement !== nextStmt) {
        target.statement = nextStmt;
        changed = true;
      }
      return changed;
    });
  }

  /** Makes every one-way relatedDiscoveries edge bidirectional in a single undoable edit. */
  fixAllAsymmetricLinks(): number {
    let fixed = 0;
    this.mutateEntries('discoveries', (entries) => {
      const byId = new Map(
        entries.map((entry) => [String(entry.id), entry as unknown as DiscoveryDefinition]),
      );
      for (const entry of byId.values()) {
        if (entry.deprecated) continue;
        for (const rel of entry.relatedDiscoveries) {
          const peer = byId.get(rel);
          if (peer && !peer.deprecated && !peer.relatedDiscoveries.includes(entry.id)) {
            peer.relatedDiscoveries = uniquePush(peer.relatedDiscoveries, entry.id);
            fixed += 1;
          }
        }
      }
      return fixed > 0;
    });
    return fixed;
  }

  // ---------------------------------------------------------------------------
  // Internal helpers

  private mutateEntries(kind: ContentKind, mutate: (entries: RawRecord[]) => boolean): boolean {
    const snapshot = deepClone(this.files);
    const matching: RawRecord[] = [];
    for (const file of snapshot) {
      const classified = classifyContentPath(file.path);
      if (classified?.kind !== kind) continue;
      if (Array.isArray(file.data)) {
        for (const item of file.data) {
          if (item && typeof item === 'object') matching.push(item as RawRecord);
        }
      } else if (file.data && typeof file.data === 'object') {
        matching.push(file.data as RawRecord);
      }
    }

    const changed = mutate(matching);
    if (!changed) return false;

    this.undoStack.push(deepClone(this.files));
    this.redoStack = [];
    this.files = snapshot;
    this.recompute();
    return true;
  }

  private recompute(): void {
    const parsed = parseContent(this.files, this.set);
    this.cachedBundle = parsed.bundle;
    this.cachedSchemaIssues = parsed.issues;
    this.cachedReport = validateContentGraph(parsed.bundle);
  }
}
