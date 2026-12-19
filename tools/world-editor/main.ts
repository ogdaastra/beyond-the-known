import { exportPlacements, type Marker } from './placements';
import { sources, survey } from './survey';
import { z as schema } from 'zod';

function find(selector: string): HTMLElement;
function find<T extends HTMLElement>(selector: string, type: new () => T): T;
function find(selector: string, type: typeof HTMLElement = HTMLElement) {
  const el = document.querySelector(selector);
  if (!(el instanceof type)) throw new Error('Missing ' + selector);
  return el;
}
const canvas = find('canvas', HTMLCanvasElement);
const status = find('#status');
const grid = find('#grid', HTMLInputElement);
const region = find('#region', HTMLButtonElement);
const points = find('#points', HTMLButtonElement);
const input = (id: string) => find('#' + id, HTMLInputElement).value;

function download(name: string, data: unknown) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2) + '\n'], { type: 'application/json' }),
  );
  link.download = name + '.json';
  link.click();
  setTimeout(() => {
    URL.revokeObjectURL(link.href);
  }, 1000);
}

async function load() {
  const response = await fetch('/streamed/world.json');
  const test =
    response.status === 404 || response.headers.get('content-type')?.includes('text/html');
  if (!test && !response.ok) throw new Error('Cannot read world layout');
  const files = test
    ? [
        { x: -1, z: 0, file: 'test-west.bin' },
        { x: 0, z: 0, file: 'test-east.bin' },
      ]
    : schema.object({ tiles: sources }).parse(await response.json()).tiles;
  const tiles = await Promise.all(
    files.map(async (tile) => {
      const r = await fetch('/streamed/' + tile.file);
      if (!r.ok) throw new Error('Cannot open ' + tile.file);
      return { ...tile, heights: new Float32Array(await r.arrayBuffer()) };
    }),
  );
  const { west, north, east, south, sample, region: exportRegion } = survey(tiles);
  find('#source').textContent =
    (test ? 'Test surface' : 'World surface') + ' · ' + String(tiles.length) + ' tiles';
  find('#extent').textContent = `${east - west} × ${south - north} m  /  2 m pitch`;
  const cols = (east - west) / 2,
    rows = (south - north) / 2;
  const scale = Math.max(1, Math.floor(1536 / Math.max(cols, rows)));
  canvas.width = cols * scale;
  canvas.height = rows * scale;
  const base = document.createElement('canvas');
  base.width = canvas.width;
  base.height = canvas.height;
  const bg = base.getContext('2d'),
    ctx = canvas.getContext('2d');
  if (!bg || !ctx) throw new Error('Cannot draw map');
  let low = Infinity,
    high = -Infinity;
  for (let z = north; z < south; z += 2)
    for (let x = west; x < east; x += 2) {
      const h = sample(x, z);
      if (h !== null) {
        low = Math.min(low, h);
        high = Math.max(high, h);
      }
    }
  find('#low').textContent = low.toFixed(1) + ' m';
  find('#high').textContent = high.toFixed(1) + ' m';
  const palette = [
    [19, 55, 80],
    [49, 137, 135],
    [144, 157, 115],
    [224, 191, 128],
    [255, 242, 216],
  ] as const;
  const px = (x: number) => ((x - west) * scale) / 2;
  const py = (z: number) => ((z - north) * scale) / 2;
  for (let z = north; z < south; z += 2)
    for (let x = west; x < east; x += 2) {
      const h = sample(x, z);
      if (h === null) continue;
      const t = ((h - low) / Math.max(0.001, high - low)) * 4;
      const i = Math.min(3, Math.floor(t));
      const a = palette[i],
        b = palette[i + 1];
      if (!a || !b) continue;
      const shade = Math.max(
        0.65,
        Math.min(1.25, 1 + ((sample(x - 2, z) ?? h) + (sample(x, z - 2) ?? h) - 2 * h) * 0.09),
      );
      const rgb = a.map((v, k) => Math.round((v + ((b[k] ?? v) - v) * (t - i)) * shade));
      bg.fillStyle = 'rgb(' + rgb.join(',') + ')';
      bg.fillRect(px(x), py(z), scale, scale);
    }
  const markers: Marker[] = [];
  let spawn: Marker | undefined, selected: Marker | undefined;
  let serial = 0;
  const inspector = find('#inspector');
  const id = find('#marker-id', HTMLInputElement),
    kind = find('#kind', HTMLSelectElement),
    yaw = find('#yaw', HTMLInputElement),
    setSpawn = find('#spawn', HTMLButtonElement);
  id.oninput = () => {
    if (selected) selected.id = id.value;
  };
  kind.onchange = () => {
    if (selected) selected.kind = kind.value === 'structure' ? 'structure' : 'landmark';
    update();
  };
  yaw.oninput = () => {
    if (selected) selected.yaw = yaw.value;
    draw();
  };
  setSpawn.onclick = () => {
    spawn = selected;
    update();
  };
  let x = west,
    z = north;
  function draw() {
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(base, 0, 0);
    const unit = canvas.width / Math.max(1, canvas.clientWidth);
    if (grid.checked) {
      ctx.fillStyle = '#09191c55';
      for (let i = 0; i < canvas.width; i += scale * 16) ctx.fillRect(i, 0, unit, canvas.height);
      for (let j = 0; j < canvas.height; j += scale * 16) ctx.fillRect(0, j, canvas.width, unit);
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `bold ${12 * unit}px monospace`;
    markers.forEach((p, i) => {
      const u = px(p.position[0]) + scale / 2,
        v = py(p.position[2]) + scale / 2;
      ctx.beginPath();
      if (p.kind === 'structure') ctx.rect(u - 10 * unit, v - 10 * unit, 20 * unit, 20 * unit);
      else ctx.arc(u, v, 11 * unit, 0, 2 * Math.PI);
      ctx.fillStyle = p === spawn ? '#ffcb73' : 'white';
      ctx.fill();
      ctx.strokeStyle = '#12252a';
      ctx.lineWidth = 2 * unit;
      ctx.stroke();
      ctx.fillStyle = '#12252a';
      ctx.fillText(String(i + 1), u, v);
      if (p === selected) {
        const angle = (Number(p.yaw) * Math.PI) / 180;
        ctx.beginPath();
        ctx.arc(u, v, 16 * unit, 0, 2 * Math.PI);
        if (Number.isFinite(angle)) {
          ctx.moveTo(u - 16 * unit * Math.sin(angle), v - 16 * unit * Math.cos(angle));
          ctx.lineTo(u - 26 * unit * Math.sin(angle), v - 26 * unit * Math.cos(angle));
        }
        ctx.strokeStyle = '#fff';
        ctx.stroke();
      }
    });
    const h = sample(x, z);
    find('#coords').textContent =
      `X ${x} m   ·   Y ${h === null ? '—' : h.toFixed(2) + ' m'}   ·   Z ${z} m`;
    if (document.activeElement === canvas) {
      ctx.strokeStyle = 'white';
      ctx.lineWidth = unit;
      ctx.strokeRect(px(x) - unit, py(z) - unit, scale + 2 * unit, scale + 2 * unit);
    }
  }
  function update() {
    find('#markers').replaceChildren();
    find('#count').textContent = String(markers.length);
    markers.forEach((p, i) => {
      const row = document.createElement('div'),
        pick = document.createElement('button'),
        remove = document.createElement('button');
      row.className = 'row';
      pick.textContent = `${i + 1} · ${p.kind}${p === spawn ? ' · spawn' : ''}\n${p.position[0]}, ${p.position[1].toFixed(2)}, ${p.position[2]}`;
      pick.setAttribute('aria-pressed', String(p === selected));
      pick.title = 'Edit marker';
      pick.onclick = () => {
        selected = p;
        update();
      };
      remove.textContent = '×';
      remove.setAttribute('aria-label', 'Remove marker ' + String(i + 1));
      remove.onclick = () => {
        markers.splice(i, 1);
        if (spawn === p) spawn = markers[0];
        if (selected === p) selected = spawn;
        update();
      };
      row.append(pick, remove);
      find('#markers').append(row);
    });
    points.disabled = region.disabled = !spawn;
    inspector.hidden = !selected;
    if (selected) {
      id.value = selected.id;
      kind.value = selected.kind;
      yaw.value = selected.yaw;
      setSpawn.disabled = selected === spawn;
      setSpawn.textContent = selected === spawn ? 'Current spawn' : 'Set as spawn';
    }
    status.textContent = spawn
      ? 'Circles are landmarks. Squares are structures.'
      : 'Place a marker to begin.';
    draw();
  }
  function place() {
    const y = sample(x, z);
    if (y === null) {
      status.textContent = 'No ground at this location.';
      return;
    }
    const existing = markers.find((p) => p.position[0] === x && p.position[2] === z);
    if (existing) selected = existing;
    else {
      const p: Marker = {
        position: [x, y, z],
        kind: 'landmark',
        id: 'marker_' + String(++serial),
        yaw: '0',
      };
      selected = p;
      markers.push(p);
      spawn ??= p;
    }
    update();
  }
  function locate(e: MouseEvent) {
    const r = canvas.getBoundingClientRect();
    x =
      west +
      2 * Math.min(cols - 1, Math.max(0, Math.floor(((e.clientX - r.left) * cols) / r.width)));
    z =
      north +
      2 * Math.min(rows - 1, Math.max(0, Math.floor(((e.clientY - r.top) * rows) / r.height)));
    draw();
  }
  canvas.onpointermove = locate;
  canvas.onclick = (e) => {
    locate(e);
    place();
  };
  canvas.onkeydown = (e) => {
    if (e.key === 'Enter') {
      place();
      return;
    }
    if (!e.key.startsWith('Arrow')) return;
    e.preventDefault();
    x = Math.min(
      east - 2,
      Math.max(west, x + (e.key === 'ArrowLeft' ? -2 : e.key === 'ArrowRight' ? 2 : 0)),
    );
    z = Math.min(
      south - 2,
      Math.max(north, z + (e.key === 'ArrowUp' ? -2 : e.key === 'ArrowDown' ? 2 : 0)),
    );
    draw();
  };
  canvas.onfocus = canvas.onblur = grid.onchange = draw;
  window.addEventListener('resize', draw);
  region.onclick = () => {
    if (!spawn) return;
    try {
      const data = exportRegion(input('id'), input('name'), input('biome'), spawn.position);
      download(data.id, data);
      status.textContent = 'Region exported. Save placements separately.';
    } catch (error) {
      status.textContent =
        error instanceof schema.ZodError
          ? 'Check ' +
            error.issues.map((i) => i.path.join('.')).join(', ') +
            '. Use lowercase snake_case IDs and a display name.'
          : String(error);
    }
  };
  points.onclick = () => {
    if (!spawn) return;
    try {
      const data = exportPlacements(input('id'), markers, spawn);
      download(data.region + '-placements', data);
      status.textContent = 'Exported ' + String(data.placements.length) + ' placements.';
    } catch (error) {
      status.textContent =
        error instanceof schema.ZodError
          ? 'Check the region ID. Use lowercase snake_case.'
          : error instanceof Error
            ? error.message
            : String(error);
    }
  };
  update();
}
if (import.meta.env.DEV)
  void load().catch((error: unknown) => {
    status.textContent = String(error);
    find('#source').textContent = 'Load failed';
  });
