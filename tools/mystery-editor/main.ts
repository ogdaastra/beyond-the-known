import type { ContentBundle, DiscoveryDefinition, SpoilerTier } from '../../src/contracts';
import { parseContent, type ContentFile, type ContentSet } from '../../src/core/content';
import { validateContentGraph, type GraphReport } from '../validators/content-graph';
import {
  buildMysteryGraph,
  filterMysteryGraph,
  type EditorNodeKind,
  type GraphLayout,
  type GraphNode,
} from './graph-model';
import { buildStructuralSummary, computeStructuralCounts, maskSpoilerText } from './summary';

const SVG_NS = 'http://www.w3.org/2000/svg';

function byId<T extends HTMLElement>(id: string, ctor: new () => T): T {
  const el = document.getElementById(id);
  if (!(el instanceof ctor)) throw new Error(`Missing element #${id}`);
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
const issuesOnlyBox = byId('issues-only', HTMLInputElement);
const showDeprecatedBox = byId('show-deprecated', HTMLInputElement);
const resetViewBtn = byId('reset-view', HTMLButtonElement);
const copySummaryBtn = byId('copy-summary', HTMLButtonElement);
const regionListEl = byId('region-list', HTMLSpanElement);
const statusMsg = byId('status-msg', HTMLOutputElement);
const countsEl = byId('counts', HTMLDListElement);
const issueBadgeEl = byId('issue-badge', HTMLSpanElement);
const issueListEl = byId('issue-list', HTMLUListElement);
const stageEl = byId('stage', HTMLDivElement);
function requireSvg(id: string): SVGSVGElement {
  const el = document.getElementById(id);
  if (!(el instanceof SVGSVGElement)) throw new Error(`Missing #${id}`);
  return el;
}

const svgRoot: SVGSVGElement = requireSvg('graph-svg');
const inspectorBody = byId('inspector-body', HTMLDivElement);

let currentSet: ContentSet = 'main';
let currentBundle: ContentBundle;
let currentReport: GraphReport;
let fullLayout: GraphLayout;
let selectedId: string | null = null;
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

function loadDataset(set: ContentSet): void {
  currentSet = set;
  const parsed = parseContent(allFiles, set);
  currentBundle = parsed.bundle;
  currentReport = validateContentGraph(currentBundle);
  fullLayout = buildMysteryGraph(currentBundle, currentReport);

  activeRegions.clear();
  for (const r of fullLayout.regions) activeRegions.add(r);
  renderRegionCheckboxes();

  if (selectedId && !fullLayout.nodes.some((n) => n.id === selectedId)) {
    selectedId = null;
  }

  const schemaNote =
    parsed.issues.length > 0 ? ` · ${String(parsed.issues.length)} schema issue(s)` : '';
  statusMsg.textContent = `Loaded "${set}": ${String(fullLayout.nodes.length)} nodes, ${String(fullLayout.edges.length)} edges${schemaNote}`;

  renderSidebar();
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
  const c = computeStructuralCounts(currentBundle, currentReport);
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

  const allIssues = [...currentReport.errors, ...currentReport.warnings];
  issueBadgeEl.textContent = `${String(currentReport.errors.length)}E · ${String(currentReport.warnings.length)}W`;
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
  // Insight: diamond-chamfered frame; double border for revelations.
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
  const filtered = filterMysteryGraph(fullLayout, {
    regions: activeRegions,
    kinds: selectedKinds(),
    tiers: selectedTiers(),
    showDeprecated: showDeprecatedBox.checked,
    issuesOnly: issuesOnlyBox.checked,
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

    const markerEnd =
      edge.kind === 'recontextualizes'
        ? 'url(#arrow-amber)'
        : edge.kind === 'earnedBy'
          ? 'url(#arrow-earned)'
          : 'url(#arrow-default)';

    viewport.append(
      svgEl('path', {
        class: `edge edge-${edge.kind}`,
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
    if (node.issues.some((i) => i.severity === 'error')) classes.push('node-error');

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

function renderInspector(): void {
  inspectorBody.innerHTML = '';
  const node = fullLayout.nodes.find((n) => n.id === selectedId);
  if (!node) {
    const p = document.createElement('p');
    p.className = 'muted';
    p.textContent = 'Select any node on the canvas or click a validator issue to inspect.';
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

  // Incoming & outgoing links
  const outgoing = fullLayout.edges.filter((e) => e.from === node.id);
  const incoming = fullLayout.edges.filter((e) => e.to === node.id);
  const linksCard = document.createElement('div');
  linksCard.className = 'card';
  const lh = document.createElement('h3');
  lh.textContent = `Links (${String(incoming.length)} in · ${String(outgoing.length)} out)`;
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

  // Recontextualisation side-by-side comparison for Insights
  if (
    node.kind === 'insight' &&
    'recontextualizes' in node.raw &&
    node.raw.recontextualizes.length > 0
  ) {
    const reconCard = document.createElement('div');
    reconCard.className = 'card';
    const rh = document.createElement('h3');
    rh.textContent = `Recontextualises (${String(node.raw.recontextualizes.length)})`;
    reconCard.append(rh);

    const discMap = new Map(currentBundle.discoveries.map((d) => [d.id, d]));
    for (const entry of node.raw.recontextualizes) {
      const target = discMap.get(entry.discovery);
      const pair = document.createElement('div');
      pair.className = 'recon-pair';

      const before = document.createElement('div');
      before.className = 'recon-before';
      before.textContent = `Before (${entry.discovery}): ${
        target
          ? maskSpoilerText(target.observation, target.spoilerTier, safe)
          : '[missing discovery]'
      }`;

      const after = document.createElement('div');
      after.className = 'recon-after';
      after.textContent = `After (annotation): ${maskSpoilerText(entry.annotation, node.spoilerTier, safe)}`;

      pair.append(before, after);
      reconCard.append(pair);
    }
    inspectorBody.append(reconCard);
  }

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
  loadDataset(datasetSelect.value === 'mock' ? 'mock' : 'main');
});

spoilerSafeBox.addEventListener('change', renderInspector);
issuesOnlyBox.addEventListener('change', renderGraph);
showDeprecatedBox.addEventListener('change', renderGraph);

const filterCheckboxes = document.querySelectorAll('#kind-filters input, #tier-filters input');
for (let i = 0; i < filterCheckboxes.length; i += 1) {
  filterCheckboxes[i]?.addEventListener('change', renderGraph);
}

resetViewBtn.addEventListener('click', () => {
  panX = 24;
  panY = 24;
  zoom = 1;
  renderGraph();
});

copySummaryBtn.addEventListener('click', () => {
  const summary = buildStructuralSummary(currentSet, currentBundle, currentReport);
  void navigator.clipboard
    .writeText(summary)
    .then(() => {
      statusMsg.textContent = 'Copied spoiler-free structural summary to clipboard.';
    })
    .catch(() => {
      statusMsg.textContent = summary;
    });
});

loadDataset('main');
