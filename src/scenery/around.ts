import type { Matrix4 } from 'three';
import {
  DynamicDrawUsage,
  InstancedInterleavedBuffer,
  InstancedMesh,
  InterleavedBufferAttribute,
  type BufferGeometry,
  type InstancedBufferAttribute,
  type Material,
  type PerspectiveCamera,
} from 'three';

/** Slices of the whole way round. */
const SLICES = 32;
/** The first of them are kept twice, so that a view across the seam is still one run. */
const KEPT = SLICES * 1.5;
const TURN = Math.PI * 2;
const SLICE = TURN / SLICES;
/** Further round than this either way, there is no telling where it starts and ends. */
const wrap = (angle: number) => angle - TURN * Math.floor((angle + Math.PI) / TURN);

/** Metres from the middle at which the things in a slice are told apart by how far off they are. */
const BANDS = [30, 60, 120, 240] as const;
const PER_SLICE = BANDS.length + 1;

/** Which way somebody looks, and how far to either side they see. All the way round if PI. */
export interface Wedge {
  middle: number;
  half: number;
}
/** The way to something from here, as an angle that a `Wedge` can be held against. */
export const bearing = (x: number, z: number) => Math.atan2(x, z);

/** What a camera takes in from side to side, however far up or down it looks. */
export function wedgeOf(camera: PerspectiveCamera, into: Wedge): Wedge {
  const e = camera.matrixWorld.elements;
  const p = camera.projectionMatrix.elements;
  const [wide, tall] = [1 / p[0], 1 / p[5]];
  into.middle = bearing(-e[8], -e[10]);
  // Looking so far up or down that straight up or down is in the picture, it is in all directions.
  const ahead = Math.abs(e[9]) * 1.02;
  if (Math.abs(e[1]) <= wide * ahead && Math.abs(e[5]) <= tall * ahead) {
    into.half = Math.PI;
    return into;
  }
  into.half = 0;
  for (const side of [-wide, wide])
    for (const up of [-tall, tall]) {
      const x = e[0] * side + e[4] * up - e[8];
      const z = e[2] * side + e[6] * up - e[10];
      into.half = Math.max(into.half, Math.abs(wrap(bearing(x, z) - into.middle)));
    }
  into.half = Math.min(Math.PI, into.half + 0.02);
  return into;
}

interface Store {
  readonly buffer: InstancedInterleavedBuffer;
  readonly width: number;
}
const store = (width: number, count: number): Store => {
  const buffer = new InstancedInterleavedBuffer(new Float32Array(width * count), width);
  buffer.setUsage(DynamicDrawUsage);
  return { buffer, width };
};
/** Three asks everything it draws many of to let go of its list. This has none of its own. */
class Stretch extends InterleavedBufferAttribute {
  dispose(): void {
    // The list belongs to the whole of it.
  }
}
const from = ({ buffer, width }: Store, start: number) =>
  // Three reads no more of this than it has in common with the kind it asks for.
  new Stretch(buffer, width, start * width) as unknown as InstancedBufferAttribute;

/**
 * Many of one thing, all the way round somebody, in the order of the way they lie in. Whoever turns
 * round sees another run of the same list, so nothing has to be copied or sent to the graphics card
 * until they have walked some way.
 *
 * Call `begin`, then `take` for everything there is, then `settle`. After that `aim` as often as the
 * view turns.
 */
export class Around<M extends Material = Material> extends InstancedMesh<BufferGeometry, M> {
  private places: Store;
  private paints: Store | null;
  private size: number;
  /** Where every slice starts, and the end of the last. */
  private readonly starts = new Uint32Array(KEPT + 1);
  /** How far whatever is in a slice reaches to either side of the middle of it. */
  private readonly low = new Float32Array(SLICES);
  private readonly high = new Float32Array(SLICES);
  /** What was taken: how many, from where, and in which slice. */
  private readonly rows: Float32Array[] = [];
  private readonly tones: (Float32Array | null)[] = [];
  private readonly firsts: number[] = [];
  private readonly counts: number[] = [];
  private readonly slices: number[] = [];
  private start = 0;
  /** For each distance in each slice: the lowest and the highest of it, and how near it comes. */
  private readonly feet = new Float32Array(SLICES * PER_SLICE);
  private readonly heads = new Float32Array(SLICES * PER_SLICE);
  private readonly nears = new Float32Array(SLICES * PER_SLICE);
  /** Where all of the angles and distances were taken from. */
  private readonly middle = { x: 0, z: 0 };
  /** The slices that are drawn now, for as long as they are one run. */
  private run: readonly [first: number, stop: number] | null = null;

  constructor(geometry: BufferGeometry, material: M, room: number, painted = false) {
    super(geometry, material, 0);
    this.size = room;
    this.places = store(16, room);
    this.paints = painted ? store(3, room) : null;
    this.point(0);
    this.count = 0;
    this.visible = false;
    // The part of the list that is drawn is chosen in `aim`.
    this.frustumCulled = false;
  }

  /** Everything there is, the way round and back to the start. */
  get total(): number {
    return this.starts[SLICES] ?? 0;
  }

  begin(x = 0, z = 0): void {
    this.middle.x = x;
    this.middle.z = z;
    this.feet.fill(Infinity);
    this.heads.fill(-Infinity);
    this.nears.fill(Infinity);
    this.rows.length = this.tones.length = 0;
    this.firsts.length = this.counts.length = this.slices.length = 0;
    this.low.fill(Infinity);
    this.high.fill(-Infinity);
  }

  /**
   * Take `count` of `rows`, sixteen numbers each, starting with number `first`. They all lie within
   * `reach` of the way `angle`, no nearer than `near`, and between the heights `foot` and `head`.
   */
  take(
    rows: Float32Array,
    tones: Float32Array | null,
    first: number,
    count: number,
    angle: number,
    reach: number,
    [foot, head, near]: readonly [number, number, number] = [-Infinity, Infinity, 0],
  ): void {
    const round = angle - TURN * Math.floor(angle / TURN);
    const slice = Math.min(SLICES - 1, Math.floor(round / SLICE));
    const off = round - (slice + 0.5) * SLICE;
    this.low[slice] = Math.min(this.low[slice] ?? 0, off - reach);
    this.high[slice] = Math.max(this.high[slice] ?? 0, off + reach);
    let band = slice * PER_SLICE;
    for (const far of BANDS) if (near > far) band++;
    this.feet[band] = Math.min(this.feet[band] ?? 0, foot);
    this.heads[band] = Math.max(this.heads[band] ?? 0, head);
    this.nears[band] = Math.min(this.nears[band] ?? 0, near);
    this.rows.push(rows);
    this.tones.push(tones);
    this.firsts.push(first);
    this.counts.push(count);
    this.slices.push(slice);
  }

  /** Put all that was taken in order. Within a slice it stays as it came. */
  settle(): void {
    const { starts, slices, counts, firsts, rows, tones } = this;
    starts.fill(0);
    slices.forEach((slice, i) => {
      starts[slice + 1] = (starts[slice + 1] ?? 0) + (counts[i] ?? 0);
    });
    for (let s = 1; s <= SLICES; s++) starts[s] = (starts[s] ?? 0) + (starts[s - 1] ?? 0);
    const { total } = this;
    for (let s = SLICES + 1; s <= KEPT; s++) starts[s] = total + (starts[s - SLICES] ?? 0);
    const all = starts[KEPT] ?? 0;
    this.fit(all);
    const next = starts.slice(0, SLICES);
    const into = this.places.buffer.array as Float32Array;
    const paint = this.paints?.buffer.array as Float32Array | undefined;
    for (let i = 0; i < rows.length; i++) {
      const source = rows[i];
      const slice = slices[i] ?? 0;
      const [first, count, to] = [firsts[i] ?? 0, counts[i] ?? 0, next[slice] ?? 0];
      if (!source) continue;
      next[slice] = to + count;
      if (count === 1) for (let j = 0; j < 16; j++) into[to * 16 + j] = source[first * 16 + j] ?? 0;
      else into.set(source.subarray(first * 16, (first + count) * 16), to * 16);
      const tone = tones[i];
      if (paint && tone) paint.set(tone.subarray(first * 3, (first + count) * 3), to * 3);
    }
    into.copyWithin(total * 16, 0, (all - total) * 16);
    paint?.copyWithin(total * 3, 0, (all - total) * 3);
    for (const kept of [this.places, this.paints]) {
      if (!kept || !all) continue;
      kept.buffer.clearUpdateRanges();
      kept.buffer.addUpdateRange(0, all * kept.width);
      kept.buffer.needsUpdate = true;
    }
    // Let go of the squares it came from.
    rows.length = tones.length = 0;
  }

  /** Draw what lies in this view, and as little else as one run allows. */
  aim({ middle, half }: Wedge): void {
    const { starts, low, high, total } = this;
    const round = middle - TURN * Math.floor(middle / TURN);
    const here = Math.min(SLICES - 1, Math.floor(round / SLICE));
    let [first, last] = [SLICES, -SLICES];
    let whole = half >= Math.PI;
    for (let i = -SLICES / 2; i < SLICES / 2 && !whole; i++) {
      const slice = (here + i + SLICES) % SLICES;
      if (starts[slice] === starts[slice + 1]) continue;
      const off = (here + i + 0.5) * SLICE - round;
      const [from, to] = [off + (low[slice] ?? 0), off + (high[slice] ?? 0)];
      // Close by, a thing can reach into the view from behind.
      if (to >= TURN - half || from <= half - TURN) whole = true;
      if (from > half || to < -half) continue;
      first = Math.min(first, i);
      last = i;
    }
    this.run = whole ? [0, SLICES] : null;
    let [start, end] = [0, total];
    if (!whole) {
      const slice = (here + first + SLICES) % SLICES;
      const stop = slice + last - first + 1;
      if (last < first) end = 0;
      else if (stop <= KEPT) {
        [start, end] = [starts[slice] ?? 0, starts[stop] ?? 0];
        this.run = [slice, stop];
      }
    }
    this.show(start, end);
  }

  private show(start: number, end: number): void {
    this.count = end - start;
    this.visible = end > start;
    if (this.visible && start !== this.start) this.point(start);
  }

  /**
   * Leave out what nobody at `x`, `z` can see, from either end of what is drawn now. `lost` hears
   * the lowest and the highest of a few things, and that they are no nearer than so many metres.
   * Returns how to put it back, or null where nothing was left out.
   */
  trim(
    x: number,
    z: number,
    lost: (foot: number, head: number, near: number) => boolean,
  ): (() => void) | null {
    if (!this.run || !this.visible) return null;
    const moved = Math.hypot(x - this.middle.x, z - this.middle.z);
    const gone = (slice: number) => {
      const from = (slice % SLICES) * PER_SLICE;
      for (let band = from; band < from + PER_SLICE; band++) {
        const near = this.nears[band] ?? 0;
        if (near === Infinity) continue;
        if (!lost(this.feet[band] ?? 0, this.heads[band] ?? 0, near - moved)) return false;
      }
      return true;
    };
    let [first, stop] = this.run;
    while (first < stop && gone(first)) first++;
    while (stop > first && gone(stop - 1)) stop--;
    const { start, count } = this;
    const [from, to] = [this.starts[first] ?? 0, this.starts[stop] ?? 0];
    if (to - from === count) return null;
    this.show(from, to);
    return () => {
      this.show(start, start + count);
    };
  }

  override getMatrixAt(index: number, matrix: Matrix4): Matrix4 {
    return matrix.fromArray(this.places.buffer.array, (this.start + index) * 16);
  }

  /** Have the graphics card read the lists from here on. It has them already. */
  private point(start: number): void {
    this.start = start;
    this.instanceMatrix = from(this.places, start);
    if (this.paints) this.instanceColor = from(this.paints, start);
  }

  private fit(count: number): void {
    if (count <= this.size) return;
    // Room to spare, so that this is soon over.
    this.size = Math.ceil(count * 1.5);
    // Three gives back the old lists when it hears this.
    this.dispose();
    this.places = store(16, this.size);
    if (this.paints) this.paints = store(3, this.size);
    this.point(0);
  }
}
