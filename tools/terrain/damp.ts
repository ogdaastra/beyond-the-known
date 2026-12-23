import { topOf, type Columns } from './join';

const PITCH = 2;

/**
 * Where water would run off this land and where it would stand, 0 dry to 1 wet. Rain falls evenly,
 * fills every hollow until it spills, and then takes the steepest way down to the sea.
 */
export function dampness(land: Columns): (x: number, z: number) => number {
  const w = Math.ceil(land.wide / PITCH),
    d = Math.ceil(land.deep / PITCH);
  const n = w * d;
  const top = new Float32Array(n),
    full = new Float32Array(n).fill(Infinity),
    down = new Int32Array(n).fill(-1);
  for (let k = 0; k < d; k++)
    for (let i = 0; i < w; i++)
      top[k * w + i] = topOf(land, land.x0 + i * PITCH, land.z0 + k * PITCH) ?? -100;
  // A heap of cells by the level at which water leaves them, lowest first.
  const heap: number[] = [];
  const level = (i: number) => full[heap[i] ?? 0] ?? Infinity;
  const swap = (a: number, b: number) => {
    [heap[a], heap[b]] = [heap[b] ?? 0, heap[a] ?? 0];
  };
  const push = (cell: number) => {
    heap.push(cell);
    let i = heap.length - 1;
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (level(up) <= level(i)) break;
      swap(i, up);
      i = up;
    }
  };
  const pop = () => {
    const least = heap[0] ?? 0;
    const last = heap.pop() ?? 0;
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const a = 2 * i + 1,
          b = a + 1;
        let m = i;
        if (a < heap.length && level(a) < level(m)) m = a;
        if (b < heap.length && level(b) < level(m)) m = b;
        if (m === i) break;
        swap(i, m);
        i = m;
      }
    }
    return least;
  };
  for (let k = 0; k < d; k++)
    for (let i = 0; i < w; i++) {
      const at = k * w + i;
      if ((top[at] ?? 0) < 0 || i === 0 || k === 0 || i === w - 1 || k === d - 1) {
        full[at] = top[at] ?? 0;
        push(at);
      }
    }
  const order: number[] = [];
  const done = new Uint8Array(n);
  while (heap.length) {
    const at = pop();
    if (done[at]) continue;
    done[at] = 1;
    order.push(at);
    const i = at % w,
      k = (at - i) / w;
    for (let b = -1; b <= 1; b++)
      for (let a = -1; a <= 1; a++) {
        const x = i + a,
          z = k + b;
        if ((!a && !b) || x < 0 || z < 0 || x >= w || z >= d) continue;
        const to = z * w + x;
        if (done[to]) continue;
        const spill = Math.max(top[to] ?? 0, (full[at] ?? 0) + 0.002);
        if (spill < (full[to] ?? Infinity)) {
          full[to] = spill;
          down[to] = at;
          push(to);
        }
      }
  }
  const run = new Float32Array(n).fill(1);
  for (let m = order.length - 1; m >= 0; m--) {
    const at = order[m] ?? 0;
    const to = down[at] ?? -1;
    if (to >= 0) run[to] = (run[to] ?? 0) + (run[at] ?? 0);
  }
  const wet = new Float32Array(n);
  for (let at = 0; at < n; at++) {
    const y = top[at] ?? 0;
    const stands = Math.min(1, Math.max(0, ((full[at] ?? y) - y) / 0.8));
    const runs = Math.min(1, Math.max(0, (Math.log2(run[at] ?? 1) - 5) / 6));
    const shore = y < 1.4 ? 1 : 0;
    wet[at] = Math.max(stands, runs, shore);
  }
  // It soaks outwards.
  let soft = wet;
  for (let round = 0; round < 6; round++) {
    const next = new Float32Array(n);
    for (let k = 0; k < d; k++)
      for (let i = 0; i < w; i++) {
        const v = (a: number, b: number) =>
          soft[Math.min(d - 1, Math.max(0, k + b)) * w + Math.min(w - 1, Math.max(0, i + a))] ?? 0;
        const mean = (v(-1, 0) + v(1, 0) + v(0, -1) + v(0, 1)) / 4;
        next[k * w + i] = Math.max((wet[k * w + i] ?? 0) * 0.9, 0.5 * v(0, 0) + 0.5 * mean);
      }
    soft = next;
  }
  return (x, z) => {
    const i = Math.min(w - 1, Math.max(0, Math.round((x - land.x0) / PITCH))),
      k = Math.min(d - 1, Math.max(0, Math.round((z - land.z0) / PITCH)));
    return soft[k * w + i] ?? 0;
  };
}
