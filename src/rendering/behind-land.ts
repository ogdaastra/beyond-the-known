import type { Lows } from '../contracts';

/** Tiles along each side of the chart, which has its middle at 0, and columns along each side of one. */
const TILES = 12;
/** Directions round the eye. Up to 230 m two neighbours are less than one column apart. */
const WAYS = 720;
const STEP = (2 * Math.PI) / WAYS;
const COS = Float64Array.from({ length: WAYS }, (_, way) => Math.cos(way * STEP));
const SIN = Float64Array.from({ length: WAYS }, (_, way) => Math.sin(way * STEP));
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
/**
 * Metres that the eye may go before it is all worked out again. Whoever stands still sways, breathes
 * and never quite holds their head still.
 */
const SWAYS = 0.004;
/** Metres by which rock counts as less tall for that: the eye and what it looks at are both off by it. */
const LAG = 2.5 * SWAYS;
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
   * it up to the top. Nothing is where it is not known. The three numbers of a column lie next to each
   * other, because most of the time goes into fetching them.
   */
  let rocks = new Float32Array(0);
  /** By direction, then by ring: the steepest line of sight that is still blocked. */
  const blocked = new Float32Array(WAYS * RINGS.length);
  /** For which look each direction was worked out. Whoever only turns their head has most of them. */
  const known = new Uint32Array(WAYS);
  let looked = 0;
  let spare = 0;
  let from = 0;
  let ways = 0;
  let ready = false;
  /** Where the eye was when it was last worked out. */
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
          const start = 3 * ((j * columns + row) * side + i * columns);
          rocks.fill(-Infinity, start, start + 3 * columns);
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
        const to = 3 * ((z * columns + j) * side + x * columns + i);
        // A column without any land hides nothing.
        rocks[to] = low === Infinity ? -Infinity : low;
        rocks[to + 1] = under;
        rocks[to + 2] = over > under ? over : -Infinity;
      }
  }

  /** The column that a place is in, or -1 off the chart. */
  function columnAt(x: number, z: number): number {
    const half = side / 2;
    const i = Math.floor(x / metres) + half,
      j = Math.floor(z / metres) + half;
    return i < 0 || j < 0 || i >= side || j >= side ? -1 : j * side + i;
  }
  /** The columns that the last direction went through, by ring. The next one starts out from them. */
  const passed = new Int32Array(RINGS.length);
  function pass(way: number) {
    const cos = COS[way] ?? 0,
      sin = SIN[way] ?? 0;
    for (let ring = 0; ring < RINGS.length; ring++) {
      const far = RINGS[ring] ?? 0;
      passed[ring] = columnAt(ex + cos * far, ez + sin * far);
    }
  }

  /** How steeply one has to look up to clear the land between one direction and the next, by ring. */
  function clear(way: number) {
    const count = RINGS.length;
    const next = way + 1 === WAYS ? 0 : way + 1;
    const cos = COS[next] ?? 0,
      sin = SIN[next] ?? 0;
    let most = -Infinity;
    for (let ring = 0; ring < count; ring++) {
      const far = RINGS[ring] ?? 0;
      const one = passed[ring] ?? -1,
        two = columnAt(ex + cos * far, ez + sin * far);
      passed[ring] = two;
      if (one >= 0 && two >= 0) {
        // What is rock in all of the columns between the two places.
        let lowest = rocks[3 * one] ?? 0,
          roof = rocks[3 * one + 1] ?? 0,
          top = rocks[3 * one + 2] ?? 0;
        if (one !== two) {
          const i = one % side,
            k = two % side;
          const [third, fourth] = [one - i + k, two - k + i];
          for (let n = 0; n < 3; n++) {
            const at = 3 * (n === 0 ? two : n === 1 ? third : fourth);
            const low = rocks[at] ?? 0,
              under = rocks[at + 1] ?? 0,
              over = rocks[at + 2] ?? 0;
            if (low < lowest) lowest = low;
            if (under > roof) roof = under;
            if (over < top) top = over;
          }
        }
        const steep = (lowest - ey - LAG) / far - spare;
        if (steep > most) most = steep;
        // Rock with a cave under it counts once nothing can be seen through the cave.
        if (top > roof && (roof - ey + LAG) / far + spare < most) {
          const over = (top - ey - LAG) / far - spare;
          if (over > most) most = over;
        }
      }
      blocked[way * count + ring] = most;
    }
  }

  return {
    /** A tile of land is drawn from now on. `x` and `z` are its north-west corner in metres. */
    add(key: object, x: number, z: number, lows: Lows) {
      if (!columns) {
        columns = lows.columns;
        metres = lows.size;
        side = TILES * columns;
        rocks = new Float32Array(3 * side * side).fill(-Infinity);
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
      const [dx, dy, dz] = [x - ex, y - ey, z - ez];
      if (stale.size || spare !== SPARE * pixel || dx * dx + dy * dy + dz * dz > SWAYS * SWAYS) {
        looked++;
        [ex, ey, ez] = [x, y, z];
      }
      let left = AT_ONCE;
      for (const at of stale) {
        if (!left--) break;
        stale.delete(at);
        learn(at);
      }
      spare = SPARE * pixel;
      // From inside the ground, or off the chart, nobody can tell.
      const here = columnAt(x, z);
      if (here >= 0) {
        const [lowest = 0, roof = 0, top = 0] = rocks.subarray(3 * here, 3 * here + 3);
        if (y <= lowest || (y >= roof && y <= top)) return;
      }
      from = Math.floor((heading - half) / STEP);
      ways = Math.min(WAYS, Math.ceil((heading + half) / STEP) - from);
      let last = -1;
      for (let i = 0; i < ways; i++) {
        const way = (((from + i) % WAYS) + WAYS) % WAYS;
        if (known[way] === looked) continue;
        if (last < 0 || (last + 1) % WAYS !== way) pass(way);
        clear(way);
        known[way] = looked;
        last = way;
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
      const far = Math.sqrt(dx * dx + dz * dz);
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
