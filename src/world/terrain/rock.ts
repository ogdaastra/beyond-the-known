import type { Lows, TerrainTile } from '../../contracts';
import { BIN, BIN_RIM, BINS } from './tile-file';

/** Rock thinner than this hides next to nothing. */
const THIN = 0.4;
/** Where in a column to count what lies above. Never along the edge of a face. */
const LOOKS = [
  [0.4137, 0.5713],
  [0.7291, 0.2371],
] as const;

/**
 * Where the land is rock right across a column. Between the heights of all the faces that touch a
 * column there is either rock everywhere or none at all, and the faces above tell which it is: below
 * one that looks up there is rock, until one looks down again.
 */
export function rockOf(points: Float32Array, finest?: TerrainTile['levels'][number]): Lows {
  const metres = new Float32Array(BINS * BINS * 4);
  for (let at = 0; at < metres.length; at += 4)
    metres.set([Infinity, Infinity, -Infinity, -Infinity], at);
  const lows = { metres, columns: BINS - 2 * BIN_RIM, rim: BIN_RIM, size: BIN };
  if (!finest) return lows;

  const total = finest.squares.reduce((sum, { length }) => sum + length, 0);
  const faces = new Uint16Array(total);
  let filled = 0;
  for (const list of finest.squares) {
    faces.set(list, filled);
    filled += list.length;
  }
  const bin = (v: number) => Math.min(BINS - 1, Math.max(0, Math.floor(v / BIN) + BIN_RIM));
  /** Which columns each face touches, and how it climbs to the east and to the south. */
  const reach = new Uint8Array((total / 3) * 4);
  const climbs = new Float32Array((total / 3) * 2);
  const starts = new Uint32Array(BINS * BINS + 1);
  for (let n = 0; 3 * n < total; n++) {
    const [a, b, c] = [
      3 * (faces[3 * n] ?? 0),
      3 * (faces[3 * n + 1] ?? 0),
      3 * (faces[3 * n + 2] ?? 0),
    ];
    const ax = points[a] ?? 0,
      ay = points[a + 1] ?? 0,
      az = points[a + 2] ?? 0;
    const ux = (points[b] ?? 0) - ax,
      uy = (points[b + 1] ?? 0) - ay,
      uz = (points[b + 2] ?? 0) - az,
      vx = (points[c] ?? 0) - ax,
      vy = (points[c + 1] ?? 0) - ay,
      vz = (points[c + 2] ?? 0) - az;
    const area = uz * vx - ux * vz;
    if (Math.abs(area) > 1e-3) {
      climbs[2 * n] = (uz * vy - uy * vz) / area;
      climbs[2 * n + 1] = (uy * vx - ux * vy) / area;
    } else climbs[2 * n] = NaN;
    const x0 = (reach[4 * n] = bin(ax + Math.min(0, ux, vx))),
      x1 = (reach[4 * n + 1] = bin(ax + Math.max(0, ux, vx))),
      z0 = (reach[4 * n + 2] = bin(az + Math.min(0, uz, vz))),
      z1 = (reach[4 * n + 3] = bin(az + Math.max(0, uz, vz)));
    for (let z = z0; z <= z1; z++)
      for (let x = x0; x <= x1; x++) starts[z * BINS + x + 1] = (starts[z * BINS + x + 1] ?? 0) + 1;
  }
  let most = 0;
  for (let i = 1; i < starts.length; i++) {
    most = Math.max(most, starts[i] ?? 0);
    starts[i] = (starts[i] ?? 0) + (starts[i - 1] ?? 0);
  }
  const touching = new Uint32Array(starts[starts.length - 1] ?? 0);
  const next = starts.slice();
  for (let n = 0; 3 * n < total; n++)
    for (let z = reach[4 * n + 2] ?? 0; z <= (reach[4 * n + 3] ?? 0); z++)
      for (let x = reach[4 * n] ?? 0; x <= (reach[4 * n + 1] ?? 0); x++) {
        const column = z * BINS + x;
        const to = next[column] ?? 0;
        touching[to] = n;
        next[column] = to + 1;
      }

  /** Which way the face looks where it lies over this point: up is 1, down is -1, and 0 is beside it. */
  function over(n: number, x: number, z: number): number {
    const [a, b, c] = [
      3 * (faces[3 * n] ?? 0),
      3 * (faces[3 * n + 1] ?? 0),
      3 * (faces[3 * n + 2] ?? 0),
    ];
    const side = (p: number, q: number) =>
      ((points[q + 2] ?? 0) - (points[p + 2] ?? 0)) * (x - (points[p] ?? 0)) -
      ((points[q] ?? 0) - (points[p] ?? 0)) * (z - (points[p + 2] ?? 0));
    const [i, j, k] = [side(a, b), side(b, c), side(c, a)];
    if (i > 0 && j > 0 && k > 0) return 1;
    return i < 0 && j < 0 && k < 0 ? -1 : 0;
  }

  const highs = new Float32Array(most),
    deeps = new Float32Array(most);
  const order: number[] = [];
  const stray = finest.stray;
  for (let column = 0; column < BINS * BINS; column++) {
    const from = starts[column] ?? 0,
      count = (starts[column + 1] ?? 0) - from;
    if (!count) continue;
    const west = ((column % BINS) - BIN_RIM) * BIN,
      north = (Math.floor(column / BINS) - BIN_RIM) * BIN;
    let low = Infinity;
    order.length = 0;
    for (let i = 0; i < count; i++) {
      const n = touching[from + i] ?? 0;
      const [a, b, c] = [
        3 * (faces[3 * n] ?? 0),
        3 * (faces[3 * n + 1] ?? 0),
        3 * (faces[3 * n + 2] ?? 0),
      ];
      const [p, q, r] = [points[a + 1] ?? 0, points[b + 1] ?? 0, points[c + 1] ?? 0];
      let deep = Math.min(p, q, r),
        high = Math.max(p, q, r);
      const east = climbs[2 * n] ?? NaN,
        south = climbs[2 * n + 1] ?? NaN;
      // Of a large face that slopes, only the piece in this column.
      if (!Number.isNaN(east)) {
        const middle =
          p +
          east * (west + BIN / 2 - (points[a] ?? 0)) +
          south * (north + BIN / 2 - (points[a + 2] ?? 0));
        const swing = ((Math.abs(east) + Math.abs(south)) * BIN) / 2 + 0.01;
        deep = Math.max(deep, middle - swing);
        high = Math.min(high, middle + swing);
      }
      deeps[i] = deep;
      highs[i] = high;
      low = Math.min(low, deep);
      order.push(i);
    }
    order.sort((i, j) => (highs[j] ?? 0) - (highs[i] ?? 0));
    const at = 4 * column;
    metres[at] = low - stray;
    metres[at + 3] = (highs[order[0] ?? 0] ?? 0) + stray;
    const above = LOOKS.map(() => 0);
    let floor = Infinity;
    for (const i of order) {
      const high = highs[i] ?? 0;
      if (floor - high > THIN + 2 * stray && above.every((sum) => sum === 1)) {
        metres[at + 1] = high + stray;
        metres[at + 2] = floor - stray;
        break;
      }
      const n = touching[from + i] ?? 0;
      LOOKS.forEach(([x, z], k) => {
        above[k] = (above[k] ?? 0) + over(n, west + x * BIN, north + z * BIN);
      });
      floor = Math.min(floor, deeps[i] ?? 0);
    }
  }
  return lows;
}
