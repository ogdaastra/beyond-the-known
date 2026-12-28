import type { Lows } from '../contracts';

/** Tiles along each side of the chart, which has its middle at 0, and columns along each side of one. */
const TILES = 12;
/** Directions round the eye. Up to 230 m two neighbours are less than one column apart. */
const WAYS = 720;
const STEP = (2 * Math.PI) / WAYS;
/** Metres from the eye at which the land is looked up. */
const RINGS: readonly number[] = (() => {
  const all = [];
  for (let far = 2; far < 220; far += Math.max(1, 0.035 * far)) all.push(far);
  return all;
})();
/** The last ring that is no further off than this many whole metres. */
const RING_AT = Int16Array.from({ length: 221 }, (_, far) => RINGS.findLastIndex((d) => d <= far));
/** Pixels by which something has to be out of sight, because far land is drawn a little simpler. */
const SPARE = 2.5;
/** Tiles to work out again for one drawing. Until then nothing is hidden behind them. */
const AT_ONCE = 3;

interface Laid {
  readonly x: number;
  readonly z: number;
  readonly lows: Lows;
}

const slot = (x: number, z: number) =>
  x < 0 || z < 0 || x >= TILES || z >= TILES ? -1 : z * TILES + x;

/**
 * Tells what stands completely behind land, so that it need not be drawn. The land has no gaps and
 * a floor under every cave, so a line of sight that is in rock anywhere has met a face on its way.
 * For each direction this keeps how steeply one has to look up to clear all that has come so far. It
 * errs towards drawing.
 */
export function createBehindLand() {
  const laid = new Map<object, Laid>();
  const stale = new Set<number>();
  let columns = 0;
  let metres = 1;
  let side = 0;
  /**
   * For each column of the chart, all is rock under the lowest, and from the roof of the caves below
   * it up to the top. Nothing is where it is not known.
   */
  let lowest = new Float32Array(0),
    roof = new Float32Array(0),
    top = new Float32Array(0);
  /** By direction, then by ring: the steepest line of sight that is still blocked. */
  const blocked = new Float32Array(WAYS * RINGS.length);
  /** For which look each direction was worked out. Whoever only turns their head has most of them. */
  const known = new Uint32Array(WAYS);
  let looked = 0;
  let spare = 0;
  let from = 0;
  let ways = 0;
  let ready = false;
  let ex = 0,
    ey = 0,
    ez = 0;

  function spoil({ x, z }: Laid) {
    for (let j = z - 1; j <= z + 1; j++)
      for (let i = x - 1; i <= x + 1; i++) {
        const at = slot(i, j);
        if (at < 0) continue;
        // Never trust what may be gone.
        for (let row = 0; row < columns; row++) {
          const start = (j * columns + row) * side + i * columns;
          lowest.fill(-Infinity, start, start + columns);
          top.fill(-Infinity, start, start + columns);
        }
        stale.add(at);
      }
  }

  function learn(at: number) {
    const x = at % TILES,
      z = (at - x) / TILES;
    const near = [...laid.values()].filter(
      (one) => Math.abs(one.x - x) <= 1 && Math.abs(one.z - z) <= 1,
    );
    if (!near.some((one) => one.x === x && one.z === z)) return;
    for (let j = 0; j < columns; j++)
      for (let i = 0; i < columns; i++) {
        let low = Infinity,
          under = Infinity,
          over = -Infinity,
          high = -Infinity;
        for (const one of near) {
          const { metres: known, rim } = one.lows;
          const across = columns + 2 * rim;
          // Faces belong to one tile and may reach a little way into the next.
          const u = i + (x - one.x) * columns + rim,
            v = j + (z - one.z) * columns + rim;
          if (u < 0 || v < 0 || u >= across || v >= across) continue;
          const from = 4 * (v * across + u);
          const least = known[from] ?? Infinity,
            most = known[from + 3] ?? -Infinity;
          if (least === Infinity) continue;
          const [under2, over2] = [known[from + 1] ?? Infinity, known[from + 2] ?? -Infinity];
          // The faces of two tiles can share a column. What one takes for rock is only that where
          // nothing of the other is in it or over it.
          if (most > high) [under, over] = [Math.max(under2, high), over2];
          else if (most < over) under = Math.max(under, most);
          else over = -Infinity;
          high = Math.max(high, most);
          low = Math.min(low, least);
        }
        const to = (z * columns + j) * side + x * columns + i;
        // A column without any land hides nothing.
        lowest[to] = low === Infinity ? -Infinity : low;
        roof[to] = under;
        top[to] = over > under ? over : -Infinity;
      }
  }

  /** What is rock in all of the columns between two places next to each other: see `lowest`. */
  const rock = { lowest: 0, roof: 0, top: 0 };
  function between(ax: number, az: number, bx: number, bz: number) {
    const half = side / 2;
    const i = Math.floor(ax / metres) + half,
      j = Math.floor(az / metres) + half,
      k = Math.floor(bx / metres) + half,
      l = Math.floor(bz / metres) + half;
    rock.lowest = rock.top = -Infinity;
    if (Math.min(i, j, k, l) < 0 || Math.max(i, j, k, l) >= side) return;
    const first = j * side + i;
    rock.lowest = lowest[first] ?? 0;
    rock.roof = roof[first] ?? 0;
    rock.top = top[first] ?? 0;
    if (i !== k) narrow(j * side + k);
    if (j !== l) narrow(l * side + i);
    if (i !== k && j !== l) narrow(l * side + k);
  }
  function narrow(at: number) {
    rock.lowest = Math.min(rock.lowest, lowest[at] ?? 0);
    rock.roof = Math.max(rock.roof, roof[at] ?? 0);
    rock.top = Math.min(rock.top, top[at] ?? 0);
  }

  return {
    /** A tile of land is drawn from now on. `x` and `z` are its north-west corner in metres. */
    add(key: object, x: number, z: number, lows: Lows) {
      if (!columns) {
        columns = lows.columns;
        metres = lows.size;
        side = TILES * columns;
        lowest = new Float32Array(side * side).fill(-Infinity);
        roof = new Float32Array(side * side);
        top = new Float32Array(side * side).fill(-Infinity);
      }
      const tile = columns * metres;
      const one = {
        x: Math.round(x / tile) + TILES / 2,
        z: Math.round(z / tile) + TILES / 2,
        lows,
      };
      laid.set(key, one);
      spoil(one);
    },
    remove(key: object) {
      const one = laid.get(key);
      if (!one) return;
      laid.delete(key);
      spoil(one);
    },
    /**
     * Look round from here. `heading` is the angle of the middle of the view from east towards south,
     * `half` how far it goes to either side of that, and `pixel` the tangent of one pixel.
     */
    look(x: number, y: number, z: number, heading: number, half: number, pixel: number) {
      ready = false;
      if (!laid.size) return;
      if (stale.size || x !== ex || y !== ey || z !== ez || spare !== SPARE * pixel) looked++;
      let left = AT_ONCE;
      for (const at of stale) {
        if (!left--) break;
        stale.delete(at);
        learn(at);
      }
      [ex, ey, ez] = [x, y, z];
      spare = SPARE * pixel;
      // From inside the ground, or off the chart, nobody can tell.
      between(x, z, x, z);
      if (y <= rock.lowest || (y >= rock.roof && y <= rock.top)) return;
      from = Math.floor((heading - half) / STEP);
      ways = Math.min(WAYS, Math.ceil((heading + half) / STEP) - from);
      const count = RINGS.length;
      let ax = Math.cos(from * STEP),
        az = Math.sin(from * STEP);
      for (let way = 0; way < ways; way++) {
        const bx = Math.cos((from + way + 1) * STEP),
          bz = Math.sin((from + way + 1) * STEP);
        const own = (((from + way) % WAYS) + WAYS) % WAYS;
        let most = -Infinity;
        for (let ring = known[own] === looked ? count : 0; ring < count; ring++) {
          const far = RINGS[ring] ?? 0;
          between(ex + ax * far, ez + az * far, ex + bx * far, ez + bz * far);
          most = Math.max(most, (rock.lowest - ey) / far - spare);
          // Rock with a cave under it counts once nothing can be seen through the cave.
          if (rock.top > rock.roof && (rock.roof - ey) / far + spare < most)
            most = Math.max(most, (rock.top - ey) / far - spare);
          blocked[own * count + ring] = most;
        }
        known[own] = looked;
        ax = bx;
        az = bz;
      }
      ready = true;
    },
    /** Nobody looks any more. */
    rest() {
      ready = false;
    },
    /**
     * Whether all of something round that is in view is behind land. `tall` is how far it reaches
     * above its middle, where that is less than its radius.
     */
    hides(x: number, y: number, z: number, radius: number, tall = radius): boolean {
      if (!ready) return false;
      const dx = x - ex,
        dz = z - ez;
      const far = Math.hypot(dx, dz);
      const near = far - radius;
      if (near < 3) return false;
      const ring = RING_AT[Math.min(220, Math.floor(near))] ?? -1;
      if (ring < 0) return false;
      const top = y + tall - ey;
      const steep = top > 0 ? top / near : top / (far + radius);
      const middle = Math.atan2(dz, dx) / STEP;
      const wide = Math.asin(radius / far) / STEP;
      const count = RINGS.length;
      const first = Math.floor(middle - wide),
        last = Math.floor(middle + wide);
      let seen = false;
      for (let way = first; way <= last; way++) {
        if ((((way - from) % WAYS) + WAYS) % WAYS >= ways) continue;
        const at = ((way % WAYS) + WAYS) % WAYS;
        seen = true;
        if (steep >= (blocked[at * count + ring] ?? -Infinity)) return false;
      }
      // Out of view to the side is for others to judge.
      return seen;
    },
  };
}
