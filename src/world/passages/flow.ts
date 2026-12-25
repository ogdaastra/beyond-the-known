import type { Vec3, WaterMover } from '../../contracts';
import { plumes, SPENT, streams, type Reach, type Stream } from './plan';

const { abs, ceil, hypot, max, min } = Math;
const clamp = (v: number) => max(0, min(1, v));
const ease = (t: number) => t * t * (3 - 2 * t);

/** Metres between two points along a stream, once its corners are taken off. */
const STEP = 4;
/** Metres over which a stream gathers speed where it begins, and lets go where it ends. */
const ENDS = 22;
/** Metres a second at which it draws whoever is at its edge back to the middle. */
const HOLD = 0.55;
/** Pieces in one block that is looked at or passed over together. */
const BLOCK = 8;

/** One point of a stream: where, how wide, how fast the middle is and metres from its beginning. */
export interface Along {
  readonly at: Reach;
  readonly pace: number;
  readonly far: number;
}

function rounded(line: readonly Reach[]): Reach[] {
  const out: Reach[] = [];
  const last = line.length - 1;
  for (let i = 0; i < last; i++) {
    const at = (k: number) => line[max(0, min(last, k))] ?? [0, 0, 0, 1];
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const many = max(1, ceil(hypot(c[0] - b[0], c[1] - b[1], c[2] - b[2]) / STEP));
    for (let k = 0; k < many; k++) {
      const t = k / many;
      const mixed = (n: 0 | 1 | 2) =>
        0.5 *
        (2 * b[n] +
          (c[n] - a[n]) * t +
          (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t +
          (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t * t * t);
      // How wide it is never overshoots, or it would go into the rock.
      out.push([mixed(0), mixed(1), mixed(2), b[3] + (c[3] - b[3]) * t]);
    }
  }
  const end = line[last];
  if (end) out.push(end);
  return out;
}

/** A stream as a line of close points. The same water goes through all of it, so it is slow where it is wide. */
export function course({ line, pace, narrow }: Pick<Stream, 'line' | 'pace' | 'narrow'>): Along[] {
  const points = rounded(line);
  let far = 0;
  const fars = points.map(([x, y, z], i) => {
    const before = points[i - 1];
    if (before) far += hypot(x - before[0], y - before[1], z - before[2]);
    return far;
  });
  return points.map((at, i) => {
    const from = fars[i] ?? 0;
    const ends = 0.3 + 0.7 * ease(clamp(min(from, far - from) / ENDS));
    return { at, far: from, pace: pace * min(1, (narrow / at[3]) ** 1.4) * ends };
  });
}

interface Piece {
  readonly from: Along;
  readonly to: Along;
}
interface Block {
  readonly low: Vec3;
  readonly high: Vec3;
  readonly pieces: readonly Piece[];
}

function blocksOf(points: readonly Along[]): Block[] {
  const blocks: Block[] = [];
  for (let i = 0; i + 1 < points.length; i += BLOCK) {
    const some = points.slice(i, i + BLOCK + 1);
    const edge = (n: 0 | 1 | 2, way: 1 | -1) =>
      way * max(...some.map(({ at }) => way * at[n] + at[3]));
    blocks.push({
      low: [edge(0, -1), edge(1, -1), edge(2, -1)],
      high: [edge(0, 1), edge(1, 1), edge(2, 1)],
      pieces: some.slice(1).flatMap((to, k) => {
        const from = some[k];
        return from ? [{ from, to }] : [];
      }),
    });
  }
  return blocks;
}

/** What the stream does at a point: swift in the middle, still at its edge, and drawn together. */
function runs(blocks: readonly Block[]): WaterMover {
  return ([x, y, z], out) => {
    let least = 1;
    for (const { low, high, pieces } of blocks) {
      if (x < low[0] || x > high[0] || y < low[1] || y > high[1] || z < low[2] || z > high[2])
        continue;
      for (const { from, to } of pieces) {
        const [ax, ay, az, ar] = from.at,
          [bx, by, bz, br] = to.at;
        const [dx, dy, dz] = [bx - ax, by - ay, bz - az];
        const long2 = dx * dx + dy * dy + dz * dz;
        if (!long2) continue;
        const t = clamp(((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / long2);
        const [ox, oy, oz] = [x - ax - t * dx, y - ay - t * dy, z - az - t * dz];
        const r = ar + (br - ar) * t;
        const off = hypot(ox, oy, oz) / r;
        if (off >= least) continue;
        least = off;
        const pace = ((from.pace + (to.pace - from.pace) * t) * (1 - off * off)) / long2 ** 0.5;
        // It lets go of whoever is right at the edge, so that nobody is ever held.
        const draw = -(HOLD * 4 * off * (1 - off)) / (off * r || 1);
        out[0] = dx * pace + ox * draw;
        out[1] = dy * pace + oy * draw;
        out[2] = dz * pace + oz * draw;
      }
    }
    return least < 1;
  };
}

export const courses = streams.map((stream) => ({ stream, points: course(stream) }));
const running = courses.map(({ points }) => runs(blocksOf(points)));

/** How wide a column of gas is at a height over its foot. It comes apart on the way up. */
export const wideAt = (r: number, up: number) => r * (0.55 + 0.45 * clamp(up / 14)) + 0.012 * up;

const rises: WaterMover = ([x, y, z], out) => {
  for (const {
    at: [px, foot, pz],
    r,
    lift,
  } of plumes) {
    if (!lift || abs(x - px) > 3 * r || abs(z - pz) > 3 * r || y < foot - 1 || y > 0) continue;
    const off = hypot(x - px, z - pz);
    const wide = wideAt(r, y - foot);
    if (off >= wide) continue;
    const full = 1 - (off / wide) ** 2;
    // Slowly at first, and at the top it runs out to all sides.
    const top = ease(clamp((-SPENT - y) / 7));
    out[1] = lift * full * ease(clamp((y - foot + 1) / 9)) * top;
    const out_ = off > 0.05 ? ((1 - top) * 1.6 * (off / wide)) / off : 0;
    out[0] = (x - px) * out_;
    out[2] = (z - pz) * out_;
    return true;
  }
  return false;
};

/** The streams and the columns, one after the other. No two of them touch. */
export const passing: WaterMover = (at, out) =>
  running.some((stream) => stream(at, out)) || rises(at, out);

/** How near the closest of them is, for the ear: metres to its edge, and where that is. */
export interface Nearby {
  far: number;
  at: [number, number, number];
  /** Gas, and not a stream. */
  gas: boolean;
}
const nearby: Nearby = { far: Infinity, at: [0, 0, 0], gas: false };
export function nearest([x, y, z]: Vec3): Readonly<Nearby> {
  nearby.far = Infinity;
  const take = (px: number, py: number, pz: number, r: number, gas: boolean) => {
    const far = max(0, hypot(x - px, y - py, z - pz) - r);
    if (far >= nearby.far) return;
    nearby.far = far;
    nearby.gas = gas;
    nearby.at[0] = px;
    nearby.at[1] = py;
    nearby.at[2] = pz;
  };
  for (const { points } of courses)
    for (let i = 0; i < points.length; i += 3) {
      const point = points[i];
      if (point) take(...point.at, false);
    }
  for (const {
    at: [px, foot, pz],
    r,
  } of plumes)
    take(px, max(foot, min(-SPENT, y)), pz, r, true);
  return nearby;
}
