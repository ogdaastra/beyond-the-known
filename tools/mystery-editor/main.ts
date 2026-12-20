import type {
  DiscoveryDefinition,
  InsightDefinition,
  PuzzleDefinition,
  SpoilerTier,
} from '../../src/contracts';
import type { ContentFile, ContentSet } from '../../src/core/content';
import { MysteryEditorState } from './editor-state';
import {
  buildMysteryGraph,
  filterMysteryGraph,
  type EditorNodeKind,
  type GraphLayout,
  type GraphNode,
} from './graph-model';
import {
  auditAuthoringHygiene,
  buildCoordinatorMarkdownReport,
  buildStructuralSummary,
  computeStructuralCounts,
  maskSpoilerText,
} from './summary';
import {
  downloadContentFile,
  pickContentDirectory,
  supportsDirectoryPicker,
  writeFilesToDirectoryHandle,
  writeFilesToLocalBridge,
  type DirectoryHandleLike,
} from './writeback';

const SVG_NS = 'http://www.w3.org/2000/svg';

function byId<T extends HTMLElement>(id: string, ctor: new () => T): T {
  const el = document.getElementById(id);
  if (!(el instanceof ctor)) throw new Error(`Missing element #${id}`);
  return el;
}

function requireSvg(id: string): SVGSVGElement {
  const el = document.getElementById(id);
  if (!(el instanceof SVGSVGElement)) throw new Error(`Missing #${id}`);
  return el;
}

function svgEl<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number> = {},
): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
}

const contentModules = import.meta.glob<unknown>('../../content/**/*.json', {
  eager: true,
  import: 'default',
});

const allFiles: ContentFile[] = Object.entries(contentModules).map(([path, data]) => ({
  path: path.replace(/^(\.\.\/)+/, ''),
  data,
}));

const datasetSelect = byId('dataset', HTMLSelectElement);
const spoilerSafeBox = byId('spoiler-safe', HTMLInputElement);
const validatorOverlayBox = byId('validator-overlay-toggle', HTMLInputElement);
const issuesOnlyBox = byId('issues-only', HTMLInputElement);
const showDeprecatedBox = byId('show-deprecated', HTMLInputElement);
const searchInput = byId('search-query', HTMLInputElement);
const undoBtn = byId('undo-btn', HTMLButtonElement);
const redoBtn = byId('redo-btn', HTMLButtonElement);
const revertBtn = byId('revert-btn', HTMLButtonElement);
const connectDirBtn = byId('connect-dir', HTMLButtonElement);
const writeBackBtn = byId('write-back', HTMLButtonElement);
const exportJsonBtn = byId('export-json', HTMLButtonElement);
const resetViewBtn = byId('reset-view', HTMLButtonElement);
const copySummaryBtn = byId('copy-summary', HTMLButtonElement);
const copyReportBtn = byId('copy-report', HTMLButtonElement);
const regionListEl = byId('region-list', HTMLSpanElement);
const statusMsg = byId('status-msg', HTMLOutputElement);
const countsEl = byId('counts', HTMLDListElement);
const hygieneBadgeEl = byId('hygiene-badge', HTMLSpanElement);
const hygieneListEl = byId('hygiene-list', HTMLUListElement);
const fixSymmetryBtn = byId('fix-symmetry-btn', HTMLButtonElement);
const dirtyBadgeEl = byId('dirty-badge', HTMLSpanElement);
const dirtyListEl = byId('dirty-list', HTMLUListElement);
const issueBadgeEl = byId('issue-badge', HTMLSpanElement);
const issueListEl = byId('issue-list', HTMLUListElement);
const stageEl = byId('stage', HTMLDivElement);
const overlayHudEl = byId('validator-overlay', HTMLDivElement);
const svgRoot: SVGSVGElement = requireSvg('graph-svg');
const inspectorBody = byId('inspector-body', HTMLDivElement);

let editor: MysteryEditorState;
let baselineEdgeKeys = new Set<string>();
let fullLayout: GraphLayout;
let selectedId: string | null = null;
let directoryHandle: DirectoryHandleLike | null = null;
let panX = 24;
let panY = 24;
let zoom = 1;
const activeRegions = new Set<string>();

function selectedKinds(): Set<EditorNodeKind> {
  const kinds = new Set<EditorNodeKind>();
  const inputs = document.querySelectorAll('#kind-filters input[data-kind]');
  for (let i = 0; i < inputs.length; i += 1) {
    const input = inputs[i];
    if (input instanceof HTMLInputElement && input.checked) {
      const k = input.dataset['kind'];
      if (k === 'discovery' || k === 'pattern' || k === 'puzzle' || k === 'insight') kinds.add(k);
    }
  }
  return kinds;
}

function selectedTiers(): Set<SpoilerTier> {
  const tiers = new Set<SpoilerTier>();
  const inputs = document.querySelectorAll('#tier-filters input[data-tier]');
  for (let i = 0; i < inputs.length; i += 1) {
    const input = inputs[i];
    if (input instanceof HTMLInputElement && input.checked) {
      const n = Number(input.dataset['tier']);
      if (n === 0 || n === 1 || n === 2 || n === 3) tiers.add(n);
    }
  }
  return tiers;
}

function captureBaselineEdges(): void {
  const base = editor.baseline;
  const baseLayout = buildMysteryGraph(base.bundle, base.report);
  baselineEdgeKeys = new Set(baseLayout.edges.map((e) => e.key));
}

function loadDataset(set: ContentSet): void {
  editor = new MysteryEditorState(allFiles, set);
  captureBaselineEdges();
  rebuildView(`Loaded "${set}"`);
}

function rebuildView(notice?: string): void {
  fullLayout = buildMysteryGraph(editor.bundle, editor.report, { baselineEdgeKeys });

  if (activeRegions.size === 0) {
    for (const r of fullLayout.regions) activeRegions.add(r);
  } else {
    for (const r of fullLayout.regions) {
      if (!activeRegions.has(r)) activeRegions.add(r);
    }
  }
  renderRegionCheckboxes();

  if (selectedId && !fullLayout.nodes.some((n) => n.id === selectedId)) {
    selectedId = null;
  }

  const dirty = editor.dirtyFiles();
  undoBtn.disabled = !editor.canUndo;
  redoBtn.disabled = !editor.canRedo;
  revertBtn.disabled = dirty.length === 0;
  writeBackBtn.disabled = dirty.length === 0;
  exportJsonBtn.disabled = dirty.length === 0;
  writeBackBtn.textContent = `Write back (${String(dirty.length)})`;

  const schemaNote =
    editor.schemaIssues.length > 0
      ? ` · ${String(editor.schemaIssues.length)} schema issue(s)`
      : '';
  const dirtyNote = dirty.length > 0 ? ` · ${String(dirty.length)} unsaved file(s)` : '';
  const prefix = notice ? `${notice} · ` : '';
  statusMsg.textContent = `${prefix}${String(fullLayout.nodes.length)} nodes, ${String(fullLayout.edges.length)} edges${dirtyNote}${schemaNote}`;

  renderSidebar();
  renderOverlayHud();
  renderGraph();
  renderInspector();
}

function renderRegionCheckboxes(): void {
  regionListEl.innerHTML = '';
  for (const region of fullLayout.regions) {
    const label = document.createElement('label');
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = activeRegions.has(region);
    cb.addEventListener('change', () => {
      if (cb.checked) activeRegions.add(region);
      else activeRegions.delete(region);
      renderGraph();
    });
    label.append(cb, ` ${region}`);
    regionListEl.append(label);
  }
}

function renderSidebar(): void {
  const c = computeStructuralCounts(editor.bundle, editor.report);
  countsEl.innerHTML = '';
  const rows: readonly [string, string][] = [
    ['Regions', String(c.regions)],
    ['Discoveries', `${String(c.reachableDiscoveries)} / ${String(c.discoveries)} reachable`],
    ['Patterns', String(c.patterns)],
    ['Puzzles', String(c.puzzles)],
    ['Insights', `${String(c.reachableInsights)} / ${String(c.insights)} reachable`],
    ['Revelations', `${String(c.revelations)} (${String(c.recontextualizations)} links)`],
    ['Creatures / Structs', `${String(c.creatures)} / ${String(c.structures)}`],
  ];
  for (const [label, value] of rows) {
    const dt = document.createElement('dt');
    dt.textContent = label;
    const dd = document.createElement('dd');
    dd.textContent = value;
    countsEl.append(dt, dd);
  }

  const hygiene = auditAuthoringHygiene(editor.bundle);
  hygieneBadgeEl.textContent = String(hygiene.totalIssues);
  hygieneBadgeEl.className = hygiene.totalIssues > 0 ? 'badge dirty' : 'badge';
  fixSymmetryBtn.hidden = hygiene.asymmetricPairs.length === 0;
  fixSymmetryBtn.textContent = `Fix asymmetric links (${String(hygiene.asymmetricPairs.length)})`;
  hygieneListEl.innerHTML = '';
  if (hygiene.totalIssues === 0) {
    const li = document.createElement('li');
    li.className = 'muted';
    li.textContent = 'Symmetric links, unique connections, clean style.';
    hygieneListEl.append(li);
  } else {
    for (const [a, b] of hygiene.asymmetricPairs) {
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'issue-btn warning';
      btn.textContent = `ASYM · ${a} → ${b} (missing reverse link)`;
      btn.addEventListener('click', () => {
        focusNode(a);
      });
      li.append(btn);
      hygieneListEl.append(li);
    }
    for (const dup of hygiene.duplicateConnections) {
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'issue-btn error';
      btn.textContent = `COLLISION · ${dup.insights.join(' & ')} (${dup.key})`;
      btn.addEventListener('click', () => {
        if (dup.insights[0]) focusNode(dup.insights[0]);
      });
      li.append(btn);
      hygieneListEl.append(li);
    }
    for (const st of hygiene.styleIssues) {
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'issue-btn warning';
      btn.textContent = `STYLE · ${st.id}: ${st.detail}`;
      btn.addEventListener('click', () => {
        focusNode(st.id);
      });
      li.append(btn);
      hygieneListEl.append(li);
    }
  }

  const dirty = editor.dirtyFiles();
  dirtyBadgeEl.textContent = String(dirty.length);
  dirtyBadgeEl.className = dirty.length > 0 ? 'badge dirty' : 'badge';
  dirtyListEl.innerHTML = '';
  if (dirty.length === 0) {
    const li = document.createElement('li');
    li.className = 'muted';
    li.textContent = 'Clean — matches content/ JSON.';
    dirtyListEl.append(li);
  } else {
    for (const file of dirty) {
      const li = document.createElement('li');
      li.className = 'dirty-item';
      li.textContent = file.path;
      dirtyListEl.append(li);
    }
  }

  const allIssues = [...editor.report.errors, ...editor.report.warnings];
  issueBadgeEl.textContent = `${String(editor.report.errors.length)}E · ${String(editor.report.warnings.length)}W`;
  issueListEl.innerHTML = '';

  if (allIssues.length === 0) {
    const li = document.createElement('li');
    li.className = 'muted';
    li.textContent = 'No validator errors or warnings.';
    issueListEl.append(li);
    return;
  }

  for (const issue of allIssues) {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `issue-btn ${issue.severity}`;
    const code = document.createElement('span');
    code.className = 'issue-code';
    code.textContent = `${issue.severity.toUpperCase()} · ${issue.code}`;
    const idSpan = document.createElement('span');
    idSpan.className = 'issue-id';
    idSpan.textContent = issue.id;
    const msg = document.createElement('span');
    msg.textContent = issue.message;
    btn.append(code, idSpan, msg);
    btn.addEventListener('click', () => {
      focusNode(issue.id);
    });
    li.append(btn);
    issueListEl.append(li);
  }
}

function formatDelta(n: number): string {
  if (n > 0) return ` (+${String(n)})`;
  if (n < 0) return ` (${String(n)})`;
  return '';
}

function renderOverlayHud(): void {
  const visible = validatorOverlayBox.checked;
  overlayHudEl.hidden = !visible;
  if (!visible) return;

  const delta = editor.validatorDelta();
  const dirty = editor.dirtyFiles();
  const unreachable =
    editor.bundle.discoveries.filter(
      (d) => !d.deprecated && !editor.report.reachableDiscoveries.has(d.id),
    ).length +
    editor.bundle.insights.filter(
      (i) => !i.deprecated && !editor.report.reachableInsights.has(i.id),
    ).length;

  const statusKind = delta.currentErrors > 0 ? 'error' : delta.currentWarnings > 0 ? 'warn' : 'ok';
  const statusLabel =
    statusKind === 'error'
      ? 'VALIDATOR · BLOCKED'
      : statusKind === 'warn'
        ? 'VALIDATOR · WARNINGS'
        : 'VALIDATOR · STRICT CLEAN';

  overlayHudEl.className = `validator-overlay ${statusKind}`;
  overlayHudEl.innerHTML = '';

  const head = document.createElement('div');
  head.className = `overlay-head ${statusKind}`;
  head.textContent = statusLabel;

  const counts = document.createElement('div');
  counts.textContent = `Errors: ${String(delta.currentErrors)}${formatDelta(delta.errorDelta)} · Warnings: ${String(delta.currentWarnings)}${formatDelta(delta.warningDelta)}`;

  const reach = document.createElement('div');
  reach.className = 'muted';
  reach.textContent = `Unreachable: ${String(unreachable)} · Unsaved files: ${String(dirty.length)}`;

  overlayHudEl.append(head, counts, reach);
}

function focusNode(id: string): void {
  const node = fullLayout.nodes.find((n) => n.id === id);
  selectedId = id;
  if (node) {
    const rect = stageEl.getBoundingClientRect();
    panX = rect.width / 2 - (node.x + node.width / 2) * zoom;
    panY = rect.height / 2 - (node.y + node.height / 2) * zoom;
  }
  renderGraph();
  renderInspector();
}

function nodeShapeElement(node: GraphNode): SVGElement[] {
  const { width: w, height: h } = node;
  if (node.kind === 'discovery') {
    return [
      svgEl('rect', { class: 'node-shape', x: 0, y: 0, width: w, height: h, rx: 10, ry: 10 }),
    ];
  }
  if (node.kind === 'pattern') {
    return [
      svgEl('ellipse', {
        class: 'node-shape',
        cx: w / 2,
        cy: h / 2,
        rx: w / 2,
        ry: h / 2,
      }),
    ];
  }
  if (node.kind === 'puzzle') {
    const cut = 18;
    const pts = `${String(cut)},0 ${String(w - cut)},0 ${String(w)},${String(h / 2)} ${String(w - cut)},${String(h)} ${String(cut)},${String(h)} 0,${String(h / 2)}`;
    return [svgEl('polygon', { class: 'node-shape', points: pts })];
  }
  const c = 14;
  const outer = `${String(c)},0 ${String(w - c)},0 ${String(w)},${String(h / 2)} ${String(w - c)},${String(h)} ${String(c)},${String(h)} 0,${String(h / 2)}`;
  const shapes: SVGElement[] = [svgEl('polygon', { class: 'node-shape', points: outer })];
  if (node.isRevelation) {
    const pad = 4;
    const inner = `${String(c + 2)},${String(pad)} ${String(w - c - 2)},${String(pad)} ${String(w - pad)},${String(h / 2)} ${String(w - c - 2)},${String(h - pad)} ${String(c + 2)},${String(h - pad)} ${String(pad)},${String(h / 2)}`;
    shapes.push(
      svgEl('polygon', {
        class: 'node-shape',
        points: inner,
        fill: 'none',
      }),
    );
  }
  return shapes;
}

function renderGraph(): void {
  const overlayOn = validatorOverlayBox.checked;
  const filtered = filterMysteryGraph(fullLayout, {
    regions: activeRegions,
    kinds: selectedKinds(),
    tiers: selectedTiers(),
    showDeprecated: showDeprecatedBox.checked,
    issuesOnly: issuesOnlyBox.checked,
    query: searchInput.value,
  });

  const nodeMap = new Map(filtered.nodes.map((n) => [n.id, n]));
  svgRoot.innerHTML = '';

  const defs = svgEl('defs');
  const addMarker = (id: string, color: string): void => {
    const marker = svgEl('marker', {
      id,
      viewBox: '0 0 10 10',
      refX: 9,
      refY: 5,
      markerWidth: 6,
      markerHeight: 6,
      orient: 'auto-start-reverse',
    });
    marker.append(svgEl('path', { d: 'M 0 1 L 10 5 L 0 9 z', fill: color }));
    defs.append(marker);
  };
  addMarker('arrow-default', '#7696ad');
  addMarker('arrow-earned', '#7cc4fa');
  addMarker('arrow-amber', '#f5b951');
  addMarker('arrow-added', '#5ef2d6');
  addMarker('arrow-error', '#ff7b7b');
  svgRoot.append(defs);

  const viewport = svgEl('g', {
    id: 'viewport',
    transform: `translate(${String(panX)}, ${String(panY)}) scale(${String(zoom)})`,
  });

  for (const edge of filtered.edges) {
    const a = nodeMap.get(edge.from);
    const b = nodeMap.get(edge.to);
    if (!a || !b) continue;

    let d: string;
    let labelX: number;
    let labelY: number;

    if (edge.kind === 'recontextualizes') {
      const startX = a.x;
      const startY = a.y + a.height / 2;
      const endX = b.x + b.width;
      const endY = b.y + b.height / 2;
      const ctrlY = Math.min(startY, endY) - 48;
      d = `M ${String(startX)} ${String(startY)} Q ${String((startX + endX) / 2)} ${String(ctrlY)} ${String(endX)} ${String(endY)}`;
      labelX = (startX + endX) / 2;
      labelY = ctrlY + 12;
    } else if (edge.kind === 'prerequisite') {
      const startX = a.x;
      const startY = a.y + a.height / 2;
      const endX = b.x;
      const endY = b.y + b.height / 2;
      const ctrlX = startX - 48;
      d = `M ${String(startX)} ${String(startY)} C ${String(ctrlX)} ${String(startY)} ${String(ctrlX)} ${String(endY)} ${String(endX)} ${String(endY)}`;
      labelX = ctrlX;
      labelY = (startY + endY) / 2;
    } else {
      const startX = a.x + a.width;
      const startY = a.y + a.height / 2;
      const endX = b.x;
      const endY = b.y + b.height / 2;
      const midX = (startX + endX) / 2;
      d = `M ${String(startX)} ${String(startY)} C ${String(midX)} ${String(startY)} ${String(midX)} ${String(endY)} ${String(endX)} ${String(endY)}`;
      labelX = midX;
      labelY = (startY + endY) / 2 - 4;
    }

    const edgeClasses = ['edge', `edge-${edge.kind}`];
    let markerEnd =
      edge.kind === 'recontextualizes'
        ? 'url(#arrow-amber)'
        : edge.kind === 'earnedBy'
          ? 'url(#arrow-earned)'
          : 'url(#arrow-default)';

    if (overlayOn && edge.isCycle) {
      edgeClasses.push('edge-cycle');
      markerEnd = 'url(#arrow-error)';
    } else if (edge.isAdded) {
      edgeClasses.push('edge-added');
      markerEnd = 'url(#arrow-added)';
    }

    viewport.append(
      svgEl('path', {
        class: edgeClasses.join(' '),
        d,
        'marker-end': markerEnd,
      }),
    );

    if (edge.label) {
      const txt = svgEl('text', {
        class: 'edge-label',
        x: labelX,
        y: labelY,
        'text-anchor': 'middle',
      });
      txt.textContent = edge.label;
      viewport.append(txt);
    }
  }

  for (const node of filtered.nodes) {
    const classes = ['node', `node-${node.kind}`];
    if (node.isRevelation) classes.push('node-revelation');
    if (node.id === selectedId) classes.push('node-selected');
    if (overlayOn) {
      if (node.errorCount > 0) classes.push('node-error');
      else if (node.warningCount > 0) classes.push('node-warning');
      if (!node.reachable && !node.deprecated) classes.push('node-unreachable');
    }

    const group = svgEl('g', {
      class: classes.join(' '),
      transform: `translate(${String(node.x)}, ${String(node.y)})`,
      tabindex: 0,
      role: 'button',
      'aria-label': `${node.kind} ${node.id}`,
    });

    for (const shape of nodeShapeElement(node)) group.append(shape);

    const title = svgEl('text', {
      class: 'node-title',
      x: node.width / 2,
      y: node.height / 2 - 4,
      'text-anchor': 'middle',
    });
    title.textContent = node.label;

    const badge = svgEl('text', {
      class: 'node-badge',
      x: node.width / 2,
      y: node.height / 2 + 13,
      'text-anchor': 'middle',
    });
    badge.textContent = node.badge;
    group.append(title, badge);

    // Live validator overlay badge pill on any node carrying errors or warnings.
    if (overlayOn && (node.errorCount > 0 || node.warningCount > 0)) {
      const severity = node.errorCount > 0 ? 'error' : 'warning';
      const label = `${node.errorCount > 0 ? `${String(node.errorCount)}E` : `${String(node.warningCount)}W`} · ${node.primaryIssueCode ?? severity}`;
      const pillW = Math.min(node.width, Math.max(76, label.length * 6.2 + 14));
      const pillX = node.width - pillW + 6;
      const pillY = -11;
      const bg = svgEl('rect', {
        class: `overlay-pill-bg ${severity}`,
        x: pillX,
        y: pillY,
        width: pillW,
        height: 18,
      });
      const text = svgEl('text', {
        class: 'overlay-pill-text',
        x: pillX + pillW / 2,
        y: pillY + 12,
        'text-anchor': 'middle',
      });
      text.textContent = label;
      group.append(bg, text);
    }

    group.addEventListener('click', (event) => {
      event.stopPropagation();
      selectedId = node.id;
      renderGraph();
      renderInspector();
    });
    group.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        selectedId = node.id;
        renderGraph();
        renderInspector();
      }
    });
    viewport.append(group);
  }

  svgRoot.append(viewport);
}

function makeSelect(options: readonly string[], placeholder: string): HTMLSelectElement {
  const select = document.createElement('select');
  const empty = document.createElement('option');
  empty.value = '';
  empty.textContent = placeholder;
  select.append(empty);
  for (const opt of options) {
    const item = document.createElement('option');
    item.value = opt;
    item.textContent = opt;
    select.append(item);
  }
  return select;
}

function renderEditableChipSection(
  title: string,
  values: readonly string[],
  availableOptions: readonly string[],
  placeholder: string,
  onAdd: (value: string) => boolean,
  onRemove: (value: string) => boolean,
  allowRemoveLast = true,
  extraControl?: HTMLElement,
): HTMLDivElement {
  const wrap = document.createElement('div');
  wrap.className = 'editable-group';

  const h4 = document.createElement('h4');
  h4.textContent = `${title} (${String(values.length)})`;
  wrap.append(h4);

  const chips = document.createElement('div');
  chips.className = 'chip-row';
  if (values.length === 0) {
    const empty = document.createElement('span');
    empty.className = 'muted';
    empty.textContent = 'None';
    chips.append(empty);
  } else {
    for (const val of values) {
      const chip = document.createElement('span');
      chip.className = 'edit-chip';
      const label = document.createElement('button');
      label.type = 'button';
      label.className = 'chip-jump';
      label.textContent = val;
      label.title = `Jump to ${val}`;
      label.addEventListener('click', () => {
        focusNode(val);
      });
      chip.append(label);
      if (allowRemoveLast || values.length > 1) {
        const rm = document.createElement('button');
        rm.type = 'button';
        rm.textContent = '×';
        rm.setAttribute('aria-label', `Remove ${val} from ${title}`);
        rm.addEventListener('click', () => {
          if (onRemove(val)) rebuildView(`Removed ${val}`);
        });
        chip.append(rm);
      }
      chips.append(chip);
    }
  }
  wrap.append(chips);

  const candidates = availableOptions.filter((opt) => !values.includes(opt));
  const row = document.createElement('div');
  row.className = 'add-row';
  const select = makeSelect(candidates, placeholder);
  const addBtn = document.createElement('button');
  addBtn.type = 'button';
  addBtn.textContent = 'Add';
  addBtn.disabled = candidates.length === 0;
  addBtn.addEventListener('click', () => {
    if (!select.value) return;
    if (onAdd(select.value)) rebuildView(`Linked ${select.value}`);
  });
  row.append(select, addBtn);
  if (extraControl) row.append(extraControl);
  wrap.append(row);

  return wrap;
}

function renderDiscoveryLinkEditor(d: DiscoveryDefinition): HTMLDivElement {
  const card = document.createElement('div');
  card.className = 'card';
  const h3 = document.createElement('h3');
  h3.textContent = 'Edit links in place';
  card.append(h3);

  const allDiscIds = editor.bundle.discoveries
    .map((item) => item.id)
    .filter((id) => id !== d.id)
    .sort();
  const allPatternIds = editor.bundle.patterns.map((p) => p.id).sort();

  const symLabel = document.createElement('label');
  symLabel.className = 'toggle';
  const symBox = document.createElement('input');
  symBox.type = 'checkbox';
  symBox.checked = true;
  symLabel.append(symBox, 'Symmetric');

  card.append(
    renderEditableChipSection(
      'Prerequisites',
      d.prerequisites,
      allDiscIds,
      'Add prerequisite…',
      (target) => editor.addDiscoveryPrerequisite(d.id, target),
      (target) => editor.removeDiscoveryPrerequisite(d.id, target),
    ),
    renderEditableChipSection(
      'Reveals patterns',
      d.reveals,
      allPatternIds,
      'Add pattern…',
      (target) => editor.addDiscoveryPattern(d.id, target),
      (target) => editor.removeDiscoveryPattern(d.id, target),
    ),
    renderEditableChipSection(
      'Related discoveries',
      d.relatedDiscoveries,
      allDiscIds,
      'Add related discovery…',
      (target) => editor.addDiscoveryRelated(d.id, target, symBox.checked),
      (target) => editor.removeDiscoveryRelated(d.id, target, symBox.checked),
      true,
      symLabel,
    ),
  );
  return card;
}

function renderPuzzleLinkEditor(z: PuzzleDefinition): HTMLDivElement {
  const card = document.createElement('div');
  card.className = 'card';
  const h3 = document.createElement('h3');
  h3.textContent = 'Edit links in place (non-gating, D-006)';
  card.append(h3);

  const allInsightIds = editor.bundle.insights.map((i) => i.id).sort();
  card.append(
    renderEditableChipSection(
      'Explained by insights',
      z.explainedBy,
      allInsightIds,
      'Add explaining insight…',
      (target) => editor.addPuzzleExplainedBy(z.id, target),
      (target) => editor.removePuzzleExplainedBy(z.id, target),
    ),
  );
  return card;
}

function renderInsightLinkEditor(ins: InsightDefinition, safe: boolean): HTMLDivElement {
  const card = document.createElement('div');
  card.className = 'card';
  const h3 = document.createElement('h3');
  h3.textContent = 'Edit insight links in place';
  card.append(h3);

  const allDiscIds = editor.bundle.discoveries.map((d) => d.id).sort();
  const allPuzzleIds = editor.bundle.puzzles.map((p) => p.id).sort();

  card.append(
    renderEditableChipSection(
      'Supported by discoveries',
      ins.supportedBy,
      allDiscIds,
      'Add supporting discovery…',
      (target) => editor.addInsightSupportedBy(ins.id, target),
      (target) => editor.removeInsightSupportedBy(ins.id, target),
      false,
    ),
  );

  // Earned-by triggers editor
  const trigGroup = document.createElement('div');
  trigGroup.className = 'editable-group';
  const th = document.createElement('h4');
  th.textContent = `Earned by triggers (${String(ins.earnedBy.length)})`;
  trigGroup.append(th);

  ins.earnedBy.forEach((trig, index) => {
    const row = document.createElement('div');
    row.className = 'trigger-item';
    const code = document.createElement('code');
    if (trig.kind === 'connection') {
      code.textContent = `connection: ${trig.discoveries.join(' + ')}`;
    } else if (trig.kind === 'solution') {
      code.textContent = `solution: ${trig.puzzle}`;
    } else {
      code.textContent = `observation: ${trig.discovery}`;
    }
    row.append(code);
    if (ins.earnedBy.length > 1) {
      const rm = document.createElement('button');
      rm.type = 'button';
      rm.className = 'danger';
      rm.textContent = '×';
      rm.setAttribute('aria-label', `Remove trigger ${String(index + 1)}`);
      rm.addEventListener('click', () => {
        if (editor.removeInsightTrigger(ins.id, index)) rebuildView('Removed insight trigger');
      });
      row.append(rm);
    }
    trigGroup.append(row);
  });

  // Add connection trigger (multi-select >= 2 discoveries)
  const connMulti = document.createElement('select');
  connMulti.multiple = true;
  connMulti.className = 'multi-select';
  connMulti.setAttribute('aria-label', 'Select 2 or more discoveries for a connection trigger');
  for (const id of allDiscIds) {
    const opt = document.createElement('option');
    opt.value = id;
    opt.textContent = id;
    connMulti.append(opt);
  }
  const addConnBtn = document.createElement('button');
  addConnBtn.type = 'button';
  addConnBtn.textContent = 'Add connection (2+ selected)';
  addConnBtn.addEventListener('click', () => {
    const picked = Array.from(connMulti.selectedOptions, (o) => o.value);
    if (picked.length < 2) {
      statusMsg.textContent = 'Select at least 2 discoveries to add a connection trigger.';
      return;
    }
    if (editor.addInsightTrigger(ins.id, { kind: 'connection', discoveries: picked })) {
      rebuildView(`Added connection trigger (${String(picked.length)} discoveries)`);
    }
  });
  trigGroup.append(connMulti, addConnBtn);

  // Add puzzle solution trigger
  const solRow = document.createElement('div');
  solRow.className = 'add-row';
  solRow.style.marginTop = '0.45rem';
  const solSelect = makeSelect(allPuzzleIds, 'Add puzzle solution trigger…');
  const addSolBtn = document.createElement('button');
  addSolBtn.type = 'button';
  addSolBtn.textContent = 'Add solution';
  addSolBtn.addEventListener('click', () => {
    if (!solSelect.value) return;
    if (editor.addInsightTrigger(ins.id, { kind: 'solution', puzzle: solSelect.value })) {
      rebuildView(`Added solution trigger (${solSelect.value})`);
    }
  });
  solRow.append(solSelect, addSolBtn);
  trigGroup.append(solRow);
  card.append(trigGroup);

  // Recontextualises editor
  const reconGroup = document.createElement('div');
  reconGroup.className = 'editable-group';
  const rh = document.createElement('h4');
  rh.textContent = `Recontextualises (${String(ins.recontextualizes.length)})`;
  reconGroup.append(rh);

  const discMap = new Map(editor.bundle.discoveries.map((d) => [d.id, d]));
  for (const entry of ins.recontextualizes) {
    const target = discMap.get(entry.discovery);
    const pair = document.createElement('div');
    pair.className = 'recon-pair';

    const before = document.createElement('div');
    before.className = 'recon-before';
    before.textContent = `Before (${entry.discovery}): ${
      target ? maskSpoilerText(target.observation, target.spoilerTier, safe) : '[missing discovery]'
    }`;

    const after = document.createElement('div');
    after.className = 'recon-after';
    after.textContent = `After (annotation): ${maskSpoilerText(entry.annotation, ins.spoilerTier, safe)}`;

    const actions = document.createElement('div');
    actions.className = 'recon-actions';
    const rmBtn = document.createElement('button');
    rmBtn.type = 'button';
    rmBtn.className = 'danger';
    rmBtn.textContent = 'Remove';
    rmBtn.addEventListener('click', () => {
      if (editor.removeInsightRecontextualizes(ins.id, entry.discovery)) {
        rebuildView(`Removed recontextualisation on ${entry.discovery}`);
      }
    });
    actions.append(rmBtn);

    pair.append(before, after, actions);
    reconGroup.append(pair);
  }

  const addReconRow = document.createElement('div');
  addReconRow.className = 'add-row';
  addReconRow.style.marginTop = '0.5rem';
  const reconTargetSelect = makeSelect(allDiscIds, 'Target discovery to recontextualise…');
  const reconInput = document.createElement('textarea');
  reconInput.className = 'recon-input';
  reconInput.placeholder = 'British English recontextualisation annotation…';
  const addReconBtn = document.createElement('button');
  addReconBtn.type = 'button';
  addReconBtn.textContent = 'Save annotation';
  addReconBtn.addEventListener('click', () => {
    if (!reconTargetSelect.value || reconInput.value.trim().length === 0) {
      statusMsg.textContent = 'Choose a target discovery and enter annotation text.';
      return;
    }
    if (editor.upsertInsightRecontextualizes(ins.id, reconTargetSelect.value, reconInput.value)) {
      rebuildView(`Updated recontextualisation on ${reconTargetSelect.value}`);
    }
  });
  addReconRow.append(reconTargetSelect, reconInput, addReconBtn);
  reconGroup.append(addReconRow);
  card.append(reconGroup);

  return card;
}

function renderInspector(): void {
  inspectorBody.innerHTML = '';
  const node = fullLayout.nodes.find((n) => n.id === selectedId);
  if (!node) {
    const p = document.createElement('p');
    p.className = 'muted';
    p.textContent =
      'Select any node on the canvas or click a validator issue to inspect and edit links in place.';
    inspectorBody.append(p);
    return;
  }

  const safe = spoilerSafeBox.checked;
  const metaCard = document.createElement('div');
  metaCard.className = 'card';
  const h3 = document.createElement('h3');
  h3.textContent = `${node.kind.toUpperCase()} · ${node.id}`;
  metaCard.append(h3);

  const dl = document.createElement('dl');
  dl.className = 'meta-grid';
  const addMeta = (k: string, v: string): void => {
    const dt = document.createElement('dt');
    dt.textContent = k;
    const dd = document.createElement('dd');
    dd.textContent = v;
    dl.append(dt, dd);
  };
  const sourcePath = editor.sourcePathOf(node.id);
  if (sourcePath) addMeta('File', sourcePath);
  addMeta('Spoiler tier', `T${String(node.spoilerTier)}`);
  addMeta('Reachable', node.reachable ? 'Yes' : 'No');
  if (node.region) addMeta('Region', node.region);
  if (node.deprecated) addMeta('Deprecated', 'true');

  if (node.kind === 'discovery') {
    const d = node.raw as DiscoveryDefinition;
    addMeta('Type / Trigger', `${d.type} / ${d.trigger}`);
    addMeta('Title', maskSpoilerText(d.title, d.spoilerTier, safe));
    addMeta('Observation', maskSpoilerText(d.observation, d.spoilerTier, safe));
    if (d.location) {
      addMeta('Location', `[${d.location.position.join(', ')}] (r=${String(d.location.radius)} m)`);
    }
  } else if (node.kind === 'pattern' && 'description' in node.raw) {
    addMeta('Description', maskSpoilerText(node.raw.description, node.spoilerTier, safe));
  } else if (node.kind === 'puzzle' && 'mechanism' in node.raw) {
    addMeta('Mechanism', maskSpoilerText(node.raw.mechanism, node.spoilerTier, safe));
  } else if (node.kind === 'insight' && 'statement' in node.raw) {
    addMeta('Title', maskSpoilerText(node.raw.title, node.spoilerTier, safe));
    addMeta('Statement', maskSpoilerText(node.raw.statement, node.spoilerTier, safe));
  }
  metaCard.append(dl);
  inspectorBody.append(metaCard);

  // In-place wording editor (respects D-012 spoiler-safe lock on T1-T3 text)
  if (node.kind === 'discovery' || node.kind === 'insight') {
    const canEditText = !safe || node.spoilerTier === 0;
    const textCard = document.createElement('div');
    textCard.className = 'card';
    const th = document.createElement('h3');
    th.textContent = 'Edit wording in place';
    textCard.append(th);
    if (!canEditText) {
      const locked = document.createElement('p');
      locked.className = 'muted';
      locked.textContent = `Disable Spoiler-safe (D-012) to edit T${String(node.spoilerTier)} text.`;
      textCard.append(locked);
    } else {
      const form = document.createElement('div');
      form.className = 'text-edit-form';
      const isDisc = node.kind === 'discovery';
      const disc = node.raw as DiscoveryDefinition;
      const ins = node.raw as InsightDefinition;
      const titleInput = document.createElement('input');
      titleInput.type = 'text';
      titleInput.maxLength = 80;
      titleInput.value = isDisc ? disc.title : ins.title;
      titleInput.setAttribute('aria-label', 'Entry title');
      const bodyInput = document.createElement('textarea');
      bodyInput.value = isDisc ? disc.observation : ins.statement;
      bodyInput.setAttribute('aria-label', isDisc ? 'Discovery observation' : 'Insight statement');
      const saveTextBtn = document.createElement('button');
      saveTextBtn.type = 'button';
      saveTextBtn.textContent = 'Apply wording';
      saveTextBtn.addEventListener('click', () => {
        const changed = isDisc
          ? editor.updateDiscoveryText(node.id, {
              title: titleInput.value,
              observation: bodyInput.value,
            })
          : editor.updateInsightText(node.id, {
              title: titleInput.value,
              statement: bodyInput.value,
            });
        if (changed) rebuildView(`Updated wording on ${node.id}`);
        else statusMsg.textContent = 'No wording change applied (empty or unchanged).';
      });
      form.append(titleInput, bodyInput, saveTextBtn);
      textCard.append(form);
    }
    inspectorBody.append(textCard);
  }

  // In-place link editors by kind
  if (node.kind === 'discovery') {
    inspectorBody.append(renderDiscoveryLinkEditor(node.raw as DiscoveryDefinition));
  } else if (node.kind === 'puzzle') {
    inspectorBody.append(renderPuzzleLinkEditor(node.raw as PuzzleDefinition));
  } else if (node.kind === 'insight') {
    inspectorBody.append(renderInsightLinkEditor(node.raw as InsightDefinition, safe));
  }

  // Incoming & outgoing links navigation
  const outgoing = fullLayout.edges.filter((e) => e.from === node.id);
  const incoming = fullLayout.edges.filter((e) => e.to === node.id);
  const linksCard = document.createElement('div');
  linksCard.className = 'card';
  const lh = document.createElement('h3');
  lh.textContent = `Graph edges (${String(incoming.length)} in · ${String(outgoing.length)} out)`;
  linksCard.append(lh);

  const linkWrap = document.createElement('div');
  linkWrap.className = 'link-list';
  for (const edge of [...incoming, ...outgoing]) {
    const target = edge.from === node.id ? edge.to : edge.from;
    const dir = edge.from === node.id ? '→' : '←';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'link-chip';
    btn.textContent = `${dir} ${edge.kind}: ${target}`;
    btn.addEventListener('click', () => {
      focusNode(target);
    });
    linkWrap.append(btn);
  }
  if (linkWrap.childElementCount === 0) {
    const empty = document.createElement('span');
    empty.className = 'muted';
    empty.textContent = 'No connected edges.';
    linkWrap.append(empty);
  }
  linksCard.append(linkWrap);
  inspectorBody.append(linksCard);

  // Issues for this node
  if (node.issues.length > 0) {
    const issCard = document.createElement('div');
    issCard.className = 'card';
    const ih = document.createElement('h3');
    ih.textContent = `Node issues (${String(node.issues.length)})`;
    issCard.append(ih);
    for (const issue of node.issues) {
      const p = document.createElement('p');
      p.textContent = `[${issue.severity}] ${issue.code}: ${issue.message}`;
      issCard.append(p);
    }
    inspectorBody.append(issCard);
  }
}

async function handleWriteBack(): Promise<void> {
  const prepared = editor.prepareWriteBack();
  if (!prepared.ok) {
    statusMsg.textContent = `Write-back blocked by schema errors: ${prepared.errors[0] ?? 'invalid JSON'}`;
    return;
  }
  if (prepared.files.length === 0) {
    statusMsg.textContent = 'No unsaved changes to write back.';
    return;
  }

  try {
    if (directoryHandle) {
      const written = await writeFilesToDirectoryHandle(directoryHandle, prepared.files);
      editor.markSaved();
      captureBaselineEdges();
      rebuildView(`Wrote ${String(written.length)} file(s) to content/`);
      return;
    }

    // Try local dev write-back bridge (`npx tsx tools/mystery-editor/writeback-node.ts`) first.
    try {
      const written = await writeFilesToLocalBridge(prepared.files);
      editor.markSaved();
      captureBaselineEdges();
      rebuildView(`Wrote ${String(written.length)} file(s) via local bridge`);
      return;
    } catch {
      // Fall back to File System Access directory picker if available.
    }

    if (supportsDirectoryPicker()) {
      directoryHandle = await pickContentDirectory();
      connectDirBtn.textContent = `Connected: ${directoryHandle.name}/`;
      const written = await writeFilesToDirectoryHandle(directoryHandle, prepared.files);
      editor.markSaved();
      captureBaselineEdges();
      rebuildView(`Wrote ${String(written.length)} file(s) to ${directoryHandle.name}/`);
      return;
    }

    // Universal fallback: download each modified JSON file.
    for (const file of prepared.files) downloadContentFile(file);
    statusMsg.textContent = `Downloaded ${String(prepared.files.length)} modified JSON file(s).`;
  } catch (error) {
    statusMsg.textContent = `Write-back cancelled or failed: ${error instanceof Error ? error.message : String(error)}`;
  }
}

// Pan & zoom controls
let dragging = false;
let dragStartX = 0;
let dragStartY = 0;

stageEl.addEventListener('pointerdown', (event) => {
  if (event.target instanceof Element && event.target.closest('.node')) return;
  dragging = true;
  dragStartX = event.clientX - panX;
  dragStartY = event.clientY - panY;
  stageEl.classList.add('dragging');
});

window.addEventListener('pointermove', (event) => {
  if (!dragging) return;
  panX = event.clientX - dragStartX;
  panY = event.clientY - dragStartY;
  const vp = document.getElementById('viewport');
  if (vp)
    vp.setAttribute(
      'transform',
      `translate(${String(panX)}, ${String(panY)}) scale(${String(zoom)})`,
    );
});

window.addEventListener('pointerup', () => {
  dragging = false;
  stageEl.classList.remove('dragging');
});

stageEl.addEventListener(
  'wheel',
  (event) => {
    event.preventDefault();
    const factor = event.deltaY < 0 ? 1.1 : 0.9;
    zoom = Math.max(0.35, Math.min(2.4, zoom * factor));
    renderGraph();
  },
  { passive: false },
);

stageEl.addEventListener('keydown', (event) => {
  const step = 40;
  if (event.key === 'ArrowLeft') panX += step;
  else if (event.key === 'ArrowRight') panX -= step;
  else if (event.key === 'ArrowUp') panY += step;
  else if (event.key === 'ArrowDown') panY -= step;
  else return;
  event.preventDefault();
  renderGraph();
});

datasetSelect.addEventListener('change', () => {
  activeRegions.clear();
  loadDataset(datasetSelect.value === 'mock' ? 'mock' : 'main');
});

spoilerSafeBox.addEventListener('change', renderInspector);
validatorOverlayBox.addEventListener('change', () => {
  renderOverlayHud();
  renderGraph();
});
issuesOnlyBox.addEventListener('change', renderGraph);
showDeprecatedBox.addEventListener('change', renderGraph);

const filterCheckboxes = document.querySelectorAll('#kind-filters input, #tier-filters input');
for (let i = 0; i < filterCheckboxes.length; i += 1) {
  filterCheckboxes[i]?.addEventListener('change', renderGraph);
}

undoBtn.addEventListener('click', () => {
  if (editor.undo()) rebuildView('Undid link edit');
});

redoBtn.addEventListener('click', () => {
  if (editor.redo()) rebuildView('Redid link edit');
});

revertBtn.addEventListener('click', () => {
  if (editor.revertAll()) rebuildView('Reverted unsaved link edits');
});

connectDirBtn.addEventListener('click', () => {
  if (!supportsDirectoryPicker()) {
    statusMsg.textContent =
      'Directory picker unavailable in this browser; run `npx tsx tools/mystery-editor/writeback-node.ts` or use Export JSON.';
    return;
  }
  void pickContentDirectory()
    .then((handle) => {
      directoryHandle = handle;
      connectDirBtn.textContent = `Connected: ${handle.name}/`;
      statusMsg.textContent = `Connected folder "${handle.name}/" for direct write-back.`;
    })
    .catch(() => {
      statusMsg.textContent = 'Folder connection cancelled.';
    });
});

writeBackBtn.addEventListener('click', () => {
  void handleWriteBack();
});

exportJsonBtn.addEventListener('click', () => {
  const prepared = editor.prepareWriteBack();
  if (!prepared.ok) {
    statusMsg.textContent = `Export blocked by schema errors: ${prepared.errors[0] ?? 'invalid JSON'}`;
    return;
  }
  for (const file of prepared.files) downloadContentFile(file);
  statusMsg.textContent = `Exported ${String(prepared.files.length)} modified JSON file(s).`;
});

resetViewBtn.addEventListener('click', () => {
  panX = 24;
  panY = 24;
  zoom = 1;
  renderGraph();
});

copySummaryBtn.addEventListener('click', () => {
  const summary = buildStructuralSummary(editor.set, editor.bundle, editor.report);
  void navigator.clipboard
    .writeText(summary)
    .then(() => {
      statusMsg.textContent = 'Copied spoiler-free structural summary to clipboard.';
    })
    .catch(() => {
      statusMsg.textContent = summary;
    });
});

copyReportBtn.addEventListener('click', () => {
  const md = buildCoordinatorMarkdownReport(editor.set, editor.bundle, editor.report);
  void navigator.clipboard
    .writeText(md)
    .then(() => {
      statusMsg.textContent = 'Copied spoiler-free Markdown PR report to clipboard.';
    })
    .catch(() => {
      statusMsg.textContent = md;
    });
});

fixSymmetryBtn.addEventListener('click', () => {
  const count = editor.fixAllAsymmetricLinks();
  if (count > 0) rebuildView(`Added ${String(count)} reciprocal link(s)`);
});

searchInput.addEventListener('input', renderGraph);
searchInput.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') {
    const filtered = filterMysteryGraph(fullLayout, {
      regions: activeRegions,
      kinds: selectedKinds(),
      tiers: selectedTiers(),
      showDeprecated: showDeprecatedBox.checked,
      issuesOnly: issuesOnlyBox.checked,
      query: searchInput.value,
    });
    if (filtered.nodes[0]) focusNode(filtered.nodes[0].id);
  } else if (event.key === 'Escape') {
    searchInput.value = '';
    searchInput.blur();
    renderGraph();
  }
});

window.addEventListener('keydown', (event) => {
  const target = event.target;
  const inTextField =
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement;

  if (!inTextField && event.key === '/') {
    event.preventDefault();
    searchInput.focus();
    searchInput.select();
    return;
  }
  if (!inTextField && event.key === 'Escape') {
    if (searchInput.value.length > 0) {
      searchInput.value = '';
      renderGraph();
    } else if (selectedId !== null) {
      selectedId = null;
      renderGraph();
      renderInspector();
    }
    return;
  }
  if (!inTextField && (event.metaKey || event.ctrlKey)) {
    const lower = event.key.toLowerCase();
    if (lower === 'z' && !event.shiftKey) {
      event.preventDefault();
      if (editor.undo()) rebuildView('Undid edit');
    } else if ((lower === 'z' && event.shiftKey) || lower === 'y') {
      event.preventDefault();
      if (editor.redo()) rebuildView('Redid edit');
    }
  }
});

loadDataset('main');
