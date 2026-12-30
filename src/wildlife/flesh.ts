import { BufferGeometry, Color, Float32BufferAttribute } from 'three';

type Triple = readonly [number, number, number];

/** One rounded section of a body. The nose is at the largest z. */
export interface Ring {
  readonly z: number;
  readonly half: number;
  readonly low: number;
  readonly high: number;
  /** 2 is an ellipse. Larger is boxier. */
  readonly square?: number;
}

/** Tint and light at a point of the skin. `around` is 0 at the side, 1 on top and -1 below. */
export type Skin = (
  x: number,
  y: number,
  z: number,
  around: number,
) => readonly [tint: number, glow?: number];

export interface Fin {
  readonly root: readonly [lead: Triple, trail: Triple];
  readonly tip: readonly [lead: Triple, trail: Triple];
  readonly thick: number;
  readonly steps?: number;
  /** Metres of bow between root and tip. */
  readonly bow?: number;
  readonly tint: number;
  readonly edge?: number;
  /** Light along the trailing edge. */
  readonly glow?: number;
  /** How far behind the first beat this one falls, in radians. 0 or more makes it a limb. */
  readonly beat?: number;
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** 0 up to `from`, 1 after `to`, and no corner on the way. */
export const soft = (v: number, from: number, to: number) => {
  const t = Math.min(1, Math.max(0, (v - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
/** 1 at `at`, and nothing much further off than `wide`. */
export const bump = (v: number, at: number, wide: number) => Math.exp(-(((v - at) / wide) ** 2));

/** 1 along a limb up to `from`, and round at the end of it. */
export const rounded = (t: number, from: number) =>
  Math.sqrt(Math.max(0, 1 - Math.max(0, (t - from) / (1 - from)) ** 2));

/** One colour running into another. */
export function dye(from: number, to: number, t: number): number {
  const c = Math.min(1, Math.max(0, t));
  const part = (shift: number) =>
    Math.round(mix((from >> shift) & 255, (to >> shift) & 255, c)) << shift;
  return part(16) | part(8) | part(0);
}

const parts = ['z', 'half', 'low', 'high', 'square'] as const;
/** Rings about `step` apart, on one smooth line through all of these. */
export function flowing(rings: readonly Ring[], step: number): Ring[] {
  const at = rings.map(({ z, half, low, high, square = 2 }) => ({ z, half, low, high, square }));
  const far = (a: Ring, b: Ring) =>
    Math.max(1e-6, Math.hypot(a.z - b.z, a.half - b.half, (a.high - a.low - b.high + b.low) / 2));
  const line: Ring[] = [];
  for (let i = 0; i + 1 < at.length; i++) {
    const [b, c] = [at[i], at[i + 1]];
    if (!b || !c) continue;
    const [a, d] = [at[i - 1] ?? b, at[i + 2] ?? c];
    const [ab, bc, cd] = [far(a, b) ** 0.5, far(b, c) ** 0.5, far(c, d) ** 0.5];
    const count = Math.max(1, Math.round(far(b, c) / step));
    for (let n = 0; n < count; n++) {
      const t = n / count;
      const [t2, t3] = [t * t, t * t * t];
      const next = { z: 0, half: 0, low: 0, high: 0, square: 2 };
      for (const k of parts) {
        // Slopes that take the distance between rings into account, so that it never swings out.
        const go = c[k] - b[k];
        const into = i ? go + bc * ((b[k] - a[k]) / ab - (c[k] - a[k]) / (ab + bc)) : go;
        const out =
          i + 2 < at.length ? go + bc * ((d[k] - c[k]) / cd - (d[k] - b[k]) / (bc + cd)) : go;
        next[k] =
          b[k] * (2 * t3 - 3 * t2 + 1) +
          into * (t3 - 2 * t2 + t) +
          c[k] * (3 * t2 - 2 * t3) +
          out * (t3 - t2);
      }
      next.half = Math.max(1e-3, next.half);
      line.push(next);
    }
  }
  const last = at.at(-1);
  if (last) line.push(last);
  return line;
}

/** The outline of a body that is turned about an axis, without a corner in it: a point every `step`. */
export const smooth = (
  profile: readonly (readonly [along: number, half: number])[],
  step: number,
): (readonly [along: number, half: number])[] =>
  flowing(
    profile.map(([z, half]) => ({ z, half, low: 0, high: 0 })),
    step,
  ).map(({ z, half }) => [z, half]);

/** One smooth line through all of these points, in `each` steps from one to the next. */
export function threaded(points: readonly Triple[], each: number): Triple[] {
  const line: Triple[] = [];
  for (let i = 0; i + 1 < points.length; i++) {
    const [b, c] = [points[i], points[i + 1]];
    if (!b || !c) continue;
    const [a, d] = [points[i - 1] ?? b, points[i + 2] ?? c];
    for (let n = 0; n < each; n++) {
      const t = n / each;
      const at = (k: 0 | 1 | 2) =>
        0.5 *
        (2 * b[k] +
          (c[k] - a[k]) * t +
          (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t +
          (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t);
      line.push([at(0), at(1), at(2)]);
    }
  }
  const last = points.at(-1);
  if (last) line.push(last);
  return line;
}

/**
 * Finds the four of the first so many points that are nearest to a place, and how far off they are,
 * squared. Of two that are as far, the first comes first. This is most of the work of a body, and
 * everybody waits for all of the bodies while the game loads. So the points are put in a row along
 * the body, and only those are looked at that can still be near enough.
 */
export function nearestFour(points: readonly number[], count: number) {
  const near = [0, 0, 0, 0];
  const gaps = [0, 0, 0, 0];
  const wide = [0, 1, 2].map((c) => {
    let [least, most] = [Infinity, -Infinity];
    for (let k = 0; k < count; k++) {
      const at = points[3 * k + c] as number;
      if (at < least) least = at;
      if (at > most) most = at;
    }
    return most - least;
  });
  const axis = wide.indexOf(Math.max(...wide));
  const row = Array.from({ length: count }, (_, k) => k);
  row.sort((k, l) => (points[3 * k + axis] as number) - (points[3 * l + axis] as number));
  const ids = Int32Array.from(row);
  const places = new Float64Array(3 * count);
  ids.forEach((k, n) => {
    for (let c = 0; c < 3; c++) places[3 * n + c] = points[3 * k + c] as number;
  });

  function nearest(x: number, y: number, z: number): void {
    gaps.fill(Infinity);
    const here = axis === 0 ? x : axis === 1 ? y : z;
    let [low, high] = [0, count];
    while (low < high) {
      const middle = (low + high) >> 1;
      if ((places[3 * middle + axis] as number) < here) low = middle + 1;
      else high = middle;
    }
    let down = low - 1;
    let up = low;
    let limit = Infinity;
    while (down >= 0 || up < count) {
      const below = down < 0 ? Infinity : here - (places[3 * down + axis] as number);
      const above = up === count ? Infinity : (places[3 * up + axis] as number) - here;
      const closer = below <= above;
      const least = closer ? below : above;
      if (least * least > limit) break;
      const n = closer ? down-- : up++;
      const dx = (places[3 * n] as number) - x;
      const dy = (places[3 * n + 1] as number) - y;
      const dz = (places[3 * n + 2] as number) - z;
      const gap = dx * dx + dy * dy + dz * dz;
      if (gap > limit) continue;
      const k = ids[n] as number;
      if (gap === limit && k > (near[3] as number)) continue;
      let rank = 3;
      while (rank > 0) {
        const other = gaps[rank - 1] as number;
        const first = near[rank - 1] as number;
        if (gap > other || (gap === other && k > first)) break;
        gaps[rank] = other;
        near[rank] = first;
        rank--;
      }
      gaps[rank] = gap;
      near[rank] = k;
      limit = gaps[3] as number;
    }
  }
  return { near, gaps, nearest };
}

/**
 * Builds one smooth animal in a single geometry. It faces +Z with +Y up, in metres.
 * `glow` is light of its own. `limb` holds how far a point is along a limb, and its beat.
 */
export class Flesh {
  private readonly points: number[] = [];
  private readonly tints: number[] = [];
  private readonly glows: number[] = [];
  private readonly limbs: number[] = [];
  private readonly faces: number[] = [];
  /** How far out of the trunk each point has to be before it has a skin of its own. */
  private readonly knits: number[] = [];
  private trunk = 0;
  private knit = 0;
  private readonly colour = new Color();

  /**
   * All that has been made so far is the trunk, and whatever is made from here on grows out of it: so
   * many metres of it take their light and their colour from the trunk, more and more towards the
   * root, and no join is to be seen. With 0, what follows is only set on it.
   */
  grows(metres: number): this {
    this.trunk ||= this.points.length / 3;
    this.knit = metres;
    return this;
  }

  private point(at: Triple, tint: number, glow = 0, along = 0, beat = 0): number {
    this.points.push(...at);
    this.colour.set(tint);
    this.tints.push(this.colour.r, this.colour.g, this.colour.b);
    this.glows.push(glow);
    this.limbs.push(along, beat);
    this.knits.push(this.knit);
    return this.points.length / 3 - 1;
  }

  /** Join two rings of `count` points. */
  private band(a: number, b: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const j = (i + 1) % count;
      this.faces.push(a + i, b + i, b + j, a + i, b + j, a + j);
    }
  }

  private cap(ring: number, count: number, at: Triple, front: boolean): void {
    const base = ring * 3;
    const c = (o: number) => this.tints[base + o] ?? 0;
    const middle = this.points.length / 3;
    this.points.push(...at);
    this.tints.push(c(0), c(1), c(2));
    this.glows.push(this.glows[ring] ?? 0);
    this.limbs.push(this.limbs[ring * 2] ?? 0, this.limbs[ring * 2 + 1] ?? 0);
    this.knits.push(this.knit);
    for (let i = 0; i < count; i++) {
      const j = (i + 1) % count;
      if (front) this.faces.push(middle, ring + i, ring + j);
      else this.faces.push(middle, ring + j, ring + i);
    }
  }

  /**
   * `limb` marks points of it as part of a limb, for a body that has to move by itself: all of them,
   * or each by where it is.
   */
  loft(
    rings: readonly Ring[],
    sides: number,
    skin: Skin,
    limb:
      | readonly [along: number, beat: number]
      | ((z: number, around: number) => readonly [along: number, beat: number]) = [0, 0],
  ): this {
    let last = -1;
    rings.forEach(({ z, half, low, high, square = 2 }, n) => {
      const first = this.points.length / 3;
      const middle = (low + high) / 2;
      const power = 2 / square;
      for (let i = 0; i < sides; i++) {
        const angle = (i / sides) * Math.PI * 2;
        const c = Math.cos(angle);
        const s = Math.sin(angle);
        const x = half * Math.sign(c) * Math.abs(c) ** power;
        const y = middle + ((high - low) / 2) * Math.sign(s) * Math.abs(s) ** power;
        const [tint, glow] = skin(x, y, z, s);
        this.point([x, y, z], tint, glow, ...(typeof limb === 'function' ? limb(z, s) : limb));
      }
      if (last >= 0) this.band(last, first, sides);
      else this.cap(first, sides, [0, middle, z], true);
      if (n === rings.length - 1) this.cap(first, sides, [0, middle, z], false);
      last = first;
    });
    return this;
  }

  /**
   * A body turned about an upright axis, from its top down. `lobes` swells it that many times on
   * the way round, by `depth` of its own width.
   */
  turned(
    profile: readonly (readonly [y: number, half: number])[],
    sides: number,
    skin: Skin,
    { lobes = 0, depth = 0, limb = [0, 0] as readonly [along: number, beat: number] } = {},
  ): this {
    let last = -1;
    for (const [y, half] of profile) {
      const first = this.points.length / 3;
      for (let i = 0; i < sides; i++) {
        const angle = (i / sides) * Math.PI * 2;
        const wide = Math.max(1e-4, half * (1 + depth * Math.cos(lobes * angle)));
        const x = Math.cos(angle) * wide;
        const z = Math.sin(angle) * wide;
        const [tint, glow] = skin(x, y, z, angle / Math.PI - 1);
        this.point([x, y, z], tint, glow, ...limb);
      }
      if (last >= 0)
        for (let i = 0; i < sides; i++) {
          const j = (i + 1) % sides;
          this.faces.push(last + i, first + j, first + i, last + i, last + j, first + j);
        }
      last = first;
    }
    return this;
  }

  /**
   * A leg that the graphics card will lay between a hip and a planted foot. Points hold only how
   * far they stand from the middle of it. `along` runs from hip to foot, and `beat` is its number.
   */
  leg(
    beat: number,
    sides: number,
    steps: number,
    half: (along: number) => number,
    skin: (along: number) => readonly [tint: number, glow?: number],
  ): this {
    let last = -1;
    for (let n = 0; n <= steps; n++) {
      const t = n / steps;
      const [tint, glow] = skin(t);
      const first = this.points.length / 3;
      for (let i = 0; i < sides; i++) {
        const angle = (i / sides) * Math.PI * 2;
        this.point([Math.cos(angle) * half(t), Math.sin(angle) * half(t), 0], tint, glow, t, beat);
      }
      if (last >= 0) this.band(last, first, sides);
      last = first;
    }
    return this;
  }

  /**
   * A blade with some thickness to it, and a rounded leading edge. `edges` gives both of its edges and
   * half its thickness from the root to the tip. It is best rooted inside of what it grows out of.
   */
  blade(
    steps: number,
    edges: (along: number) => readonly [lead: Triple, trail: Triple, half: number],
    skin: (along: number, chord: number) => readonly [tint: number, glow?: number],
    limb: (along: number) => readonly [along: number, beat: number],
    sides = 16,
  ): this {
    const chord = (v: number) => 0.5 - 0.5 * Math.cos(v * Math.PI * 2);
    const [root, tip] = [edges(0), edges(1)];
    // Which way round it is wound depends on the side of the body that it is on.
    const turn = tip[0][0] < root[0][0] ? -1 : 1;
    return this.patch(
      steps,
      sides,
      (u, v) => {
        const [lead, trail, half] = edges(u);
        const c = chord(v);
        const rise = turn * Math.sin(v * Math.PI * 2) * half * (1.3 - 0.75 * c);
        return [
          mix(lead[0], trail[0], c),
          mix(lead[1], trail[1], c) + rise,
          mix(lead[2], trail[2], c),
        ];
      },
      (u, v) => skin(u, chord(v)),
      { closed: true, limb },
    );
  }

  /**
   * A leaf that may lie any way at all. `line` gives its middle, and half its width and half its
   * thickness as two directions square to each other. `chord` goes from -1 to 1 across it.
   */
  leaf(
    steps: number,
    line: (along: number) => readonly [middle: Triple, wide: Triple, thick: Triple],
    skin: (along: number, chord: number) => readonly [tint: number, glow?: number],
    limb: (along: number) => readonly [along: number, beat: number] = () => [0, 0],
    sides = 10,
  ): this {
    // Closer together towards the tip, so that it comes out round.
    const row = (u: number) => 1 - (1 - u) ** 1.7;
    const [[a, [wx, wy, wz], [tx, ty, tz]], [b]] = [line(0.4), line(0.6)];
    // It is wound so that its outside is the side that is seen, whichever way it has been laid.
    const way =
      (wy * tz - wz * ty) * (b[0] - a[0]) +
      (wz * tx - wx * tz) * (b[1] - a[1]) +
      (wx * ty - wy * tx) * (b[2] - a[2]);
    return this.patch(
      steps,
      sides,
      (u, v) => {
        const angle = Math.sign(way) * v * Math.PI * 2;
        const [c, d] = [Math.cos(angle), Math.sin(angle)];
        const [middle, wide, thick] = line(row(u));
        const at = (k: 0 | 1 | 2) => middle[k] + wide[k] * c + thick[k] * d;
        return [at(0), at(1), at(2)];
      },
      (u, v) => skin(row(u), Math.cos(v * Math.PI * 2)),
      { closed: true, limb: (u) => limb(row(u)) },
    );
  }

  /**
   * A round limb along a line of points, from its root out to its tip. With `crowd` over 1 its rings
   * lie closer together towards the tip, for one that ends in something small and round.
   */
  tube(
    spine: readonly Triple[],
    half: (along: number) => number,
    sides: number,
    beat: number,
    skin: (along: number) => readonly [tint: number, glow?: number],
    { crowd = 1 }: { readonly crowd?: number } = {},
  ): this {
    let last = -1;
    let across: Triple | null = null;
    const ends = spine.length - 1;
    const place = (n: number) => 1 - (1 - n / ends) ** crowd;
    const line = spine.map((at, n): Triple => {
      if (crowd === 1) return at;
      const far = place(n) * ends;
      const [i, t] = [
        Math.min(ends - 1, Math.floor(far)),
        far - Math.min(ends - 1, Math.floor(far)),
      ];
      const [from, to] = [spine[i] ?? at, spine[i + 1] ?? at];
      return [mix(from[0], to[0], t), mix(from[1], to[1], t), mix(from[2], to[2], t)];
    });
    line.forEach((at, n) => {
      const t = place(n);
      const a = line[Math.max(0, n - 1)] ?? at;
      const b = line[Math.min(ends, n + 1)] ?? at;
      const way = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const;
      const long = Math.max(1e-6, Math.hypot(...way));
      // Any two lines square to it will do, as long as they do not turn from one ring to the next.
      const [wx, wy, wz] = [way[0] / long, way[1] / long, way[2] / long];
      const [px, py, pz]: Triple = across ?? (Math.abs(wx) < 0.8 ? [0, wz, -wy] : [-wz, 0, wx]);
      const off = px * wx + py * wy + pz * wz;
      const [sx, sy, sz] = [px - wx * off, py - wy * off, pz - wz * off];
      const wide = Math.max(1e-6, Math.hypot(sx, sy, sz));
      const u: Triple = [sx / wide, sy / wide, sz / wide];
      across = u;
      const v = [wy * u[2] - wz * u[1], wz * u[0] - wx * u[2], wx * u[1] - wy * u[0]] as const;
      const [tint, glow] = skin(t);
      const first = this.points.length / 3;
      for (let i = 0; i < sides; i++) {
        const angle = (i / sides) * Math.PI * 2;
        const [c, d] = [Math.cos(angle) * half(t), Math.sin(angle) * half(t)];
        this.point(
          [at[0] + u[0] * c + v[0] * d, at[1] + u[1] * c + v[1] * d, at[2] + u[2] * c + v[2] * d],
          ...[tint, glow, t, beat],
        );
      }
      if (last >= 0) this.band(first, last, sides);
      last = first;
    });
    const end = line.at(-1);
    if (end && last >= 0) this.cap(last, sides, end, true);
    return this;
  }

  /**
   * A single layer of skin between two edges, for a wing. Each row is one line across it, and its
   * `along` is that row's place on the limb. `limb.y` tells how far across it a point is, from 0
   * at the leading edge to 1. Give it a material that is drawn on both sides.
   */
  sheet(
    rows: readonly { readonly lead: Triple; readonly trail: Triple; readonly along: number }[],
    across: number,
    skin: (along: number, chord: number) => readonly [tint: number, glow?: number],
  ): this {
    let last = -1;
    for (const { lead, trail, along } of rows) {
      const first = this.points.length / 3;
      for (let i = 0; i <= across; i++) {
        const t = i / across;
        const [tint, glow] = skin(along, t);
        this.point(
          [mix(lead[0], trail[0], t), mix(lead[1], trail[1], t), mix(lead[2], trail[2], t)],
          tint,
          glow,
          along,
          t,
        );
      }
      if (last >= 0)
        for (let i = 0; i < across; i++)
          this.faces.push(
            ...[last + i, first + i, first + i + 1],
            ...[last + i, first + i + 1, last + i + 1],
          );
      last = first;
    }
    return this;
  }

  /**
   * Any surface at all: `at` gives its points, `along` by `across`, each from 0 to 1. `closed` joins
   * the last line of it to the first, for something that goes right round.
   */
  patch(
    along: number,
    across: number,
    at: (u: number, v: number) => Triple,
    skin: (u: number, v: number) => readonly [tint: number, glow?: number],
    {
      closed = false,
      limb = () => [0, 0] as const,
    }: {
      readonly closed?: boolean;
      readonly limb?: (u: number, v: number) => readonly [along: number, beat: number];
    } = {},
  ): this {
    const wide = closed ? across : across + 1;
    let last = -1;
    for (let n = 0; n <= along; n++) {
      const u = n / along;
      const first = this.points.length / 3;
      for (let i = 0; i < wide; i++) {
        const v = i / across;
        const [tint, glow] = skin(u, v);
        this.point(at(u, v), tint, glow, ...limb(u, v));
      }
      if (last >= 0)
        for (let i = 0; i < across; i++) {
          const j = (i + 1) % wide;
          this.faces.push(last + i, first + i, first + j, last + i, first + j, last + j);
        }
      last = first;
    }
    return this;
  }

  fin({ root, tip, thick, steps = 3, bow = 0, tint, edge = tint, glow = 0, beat }: Fin): this {
    let last = -1;
    const [rootLead, rootTrail] = root;
    const [tipLead, tipTrail] = tip;
    // Thick at right angles to the blade, whichever way it stands.
    const c = [0, 1, 2].map((k) => (rootLead[k] ?? 0) - (rootTrail[k] ?? 0));
    const d = [0, 1, 2].map(
      (k) => (tipLead[k] ?? 0) + (tipTrail[k] ?? 0) - (rootLead[k] ?? 0) - (rootTrail[k] ?? 0),
    );
    const [cx = 0, cy = 0, cz = 0] = c;
    const [dx = 0, dy = 0, dz = 0] = d;
    const across: Triple = [cy * dz - cz * dy, cz * dx - cx * dz, cx * dy - cy * dx];
    const long = Math.max(1e-6, Math.hypot(...across));
    // It ends in a curve: the last of it draws in towards a point a third of the way back.
    const rows = [
      ...Array.from({ length: steps }, (_, n) => (0.86 * n) / (steps - 1 || 1)),
      0.96,
      1,
    ];
    for (const t of rows) {
      const narrow = Math.sqrt(1 - Math.max(0, (t - 0.62) / 0.385) ** 2);
      const at = (a: Triple, b: Triple): Triple => [
        mix(a[0], b[0], t),
        mix(a[1], b[1], t) + bow * Math.sin(Math.PI * t * 0.5),
        mix(a[2], b[2], t),
      ];
      const [front, back] = [at(rootLead, tipLead), at(rootTrail, tipTrail)];
      const draw = (from: number): Triple => {
        const c = 0.38 + (from - 0.38) * narrow;
        return [mix(front[0], back[0], c), mix(front[1], back[1], c), mix(front[2], back[2], c)];
      };
      const [lead, trail] = [draw(0), draw(1)];
      const half = (thick / 2) * (1 - 0.85 * t);
      const spine: Triple = [
        mix(lead[0], trail[0], 0.35),
        mix(lead[1], trail[1], 0.35),
        mix(lead[2], trail[2], 0.35),
      ];
      const along = beat === undefined ? 0 : t;
      const off = (side: number): Triple => [
        spine[0] + (across[0] / long) * side * half,
        spine[1] + (across[1] / long) * side * half,
        spine[2] + (across[2] / long) * side * half,
      ];
      // A limb shines towards its tip.
      const shine = beat === undefined ? glow : glow * t;
      const first = this.point(lead, tint, 0.3 * shine, along, beat);
      this.point(off(1), tint, 0, along, beat);
      this.point(trail, edge, shine, along, beat);
      this.point(off(-1), tint, 0, along, beat);
      if (last >= 0) this.band(last, first, 4);
      last = first;
    }
    return this;
  }

  /** A small round drop, with its poles above and below. It is for lamps and beads. */
  bead(
    [x, y, z]: Triple,
    [wide, tall]: readonly [wide: number, tall: number],
    skin: (u: number) => readonly [tint: number, glow?: number],
    limb: readonly [along: number, beat: number] = [0, 0],
    rows = 5,
    round = 8,
  ): this {
    return this.patch(
      rows,
      round,
      (u, v) => {
        const [off, turn] = [u * Math.PI, -v * Math.PI * 2];
        const out = wide * Math.sin(off);
        return [x + Math.cos(turn) * out, y + tall * Math.cos(off), z + Math.sin(turn) * out];
      },
      skin,
      { closed: true, limb: () => limb },
    );
  }

  /** Both of a pair, mirrored across the middle. */
  pair(fin: Fin): this {
    const flip = ([x, y, z]: Triple): Triple => [-x, y, z];
    const { root, tip } = fin;
    return this.fin(fin).fin({
      ...fin,
      root: [flip(root[0]), flip(root[1])],
      tip: [flip(tip[0]), flip(tip[1])],
    });
  }

  /**
   * A knob of shell or stone, squashed to fit the skin it sits on. `rough` makes a lump of it, and
   * no two in different places come out the same.
   */
  knob(at: Triple, size: Triple, tint: number, crown = tint, glow = 0, sides = 8, rough = 0): this {
    const levels = sides > 9 ? [-0.6, -0.1, 0.4, 0.8] : [-0.6, 0.15, 0.75];
    const own = at[0] * 31 + at[1] * 17 + at[2] * 47;
    let last = -1;
    for (const level of levels) {
      const first = this.points.length / 3;
      const reach = Math.sqrt(1 - level * level);
      for (let i = 0; i < sides; i++) {
        const angle = ((i + 0.37 * (level + 1)) / sides) * Math.PI * 2;
        const wide =
          reach * (1 + rough * Math.sin(2 * angle + own) + 0.6 * rough * Math.sin(3 * angle - own));
        this.point(
          [
            at[0] + Math.cos(angle) * wide * size[0],
            at[1] + level * size[1],
            at[2] - Math.sin(angle) * wide * size[2],
          ],
          level > 0 ? crown : tint,
          glow,
        );
      }
      if (last >= 0)
        for (let i = 0; i < sides; i++) {
          const j = (i + 1) % sides;
          this.faces.push(last + i, last + j, first + j, last + i, first + j, first + i);
        }
      last = first;
    }
    const top = this.point([at[0], at[1] + size[1], at[2]], crown, glow);
    for (let i = 0; i < sides; i++) this.faces.push(last + i, last + ((i + 1) % sides), top);
    return this;
  }

  /**
   * One eye in its lids, on a head that has been made already. `out` is the way that it looks. `limb`
   * marks it as part of a head that moves by itself.
   */
  gaze(
    [x, y, z]: Triple,
    out: Triple,
    size: number,
    lid: number,
    iris: number,
    { glow = 0, round = 18, limb = [0, 0] as readonly [along: number, beat: number] } = {},
  ): this {
    const long = Math.hypot(...out);
    const [ox, oy, oz] = [out[0] / long, out[1] / long, out[2] / long];
    // Back along the head, and up from that.
    const flat = Math.max(1e-6, Math.hypot(ox, oz));
    const [fx, fz] = [-oz / flat, ox / flat];
    const [ux, uy, uz] = [-fz * oy, fz * ox - fx * oz, fx * oy];
    const ball = (
      set: number,
      [deep, high, wide]: Triple,
      skin: (u: number) => readonly [number, number],
    ) =>
      this.patch(
        round / 2,
        round,
        (u, v) => {
          const [turn, off] = [-v * Math.PI * 2, u * Math.PI];
          const o = set + deep * Math.cos(off);
          const h = high * Math.sin(off) * Math.sin(turn);
          const f = wide * Math.sin(off) * Math.cos(turn);
          return [
            x + ox * o + ux * h + fx * f,
            y + oy * o + uy * h,
            z + oz * o + uz * h + fz * f,
          ] as const;
        },
        skin,
        { closed: true, limb: () => limb },
      );
    this.grows(size * 0.9);
    ball(0, [size * 1.05, size * 1.35, size * 1.75], (u) => [
      dye(0x15161a, lid, soft(u, 0.2, 0.42)),
      0,
    ]);
    this.grows(0);
    ball(size * 0.42, [size * 0.85, size * 0.86, size], (u) => [
      dye(0x050608, iris, soft(u, 0.13, 0.2) * (1 - 0.6 * soft(u, 0.24, 0.42))),
      glow * soft(u, 0.13, 0.2),
    ]);
    return this;
  }

  /** The same on each side of the head, looking straight out to the side. */
  eye(
    [x, y, z]: Triple,
    size: number,
    lid: number,
    iris: number,
    glow = 0,
    { round = 18, limb = [0, 0] as readonly [along: number, beat: number] } = {},
  ): this {
    for (const side of [-1, 1])
      this.gaze([side * x, y, z], [side, 0, 0], size, lid, iris, { glow, round, limb });
    return this;
  }

  /** Let what grows out of the trunk begin with the skin that the trunk has there. */
  private join(geometry: BufferGeometry): void {
    const { points, tints, glows, knits, trunk } = this;
    const { array: normals } = geometry.getAttribute('normal');
    const [tint, glow] = [geometry.getAttribute('color'), geometry.getAttribute('glow')];
    const { near, gaps, nearest } = nearestFour(points, trunk);
    for (let i = trunk; i < knits.length; i++) {
      const knit = knits[i] ?? 0;
      if (!trunk || knit <= 0) continue;
      const [x = 0, y = 0, z = 0] = points.slice(i * 3, i * 3 + 3);
      nearest(x, y, z);
      // Skin of the trunk at the nearest place on it, out of the four points round that.
      const skin = [0, 0, 0, 0, 0, 0, 0, 0];
      let whole = 0;
      for (const [n, k] of near.entries()) {
        const share = 1 / ((gaps[n] ?? 0) + 1e-6);
        whole += share;
        for (const c of [0, 1, 2]) {
          skin[c] = (skin[c] ?? 0) + (normals[k * 3 + c] ?? 0) * share;
          skin[c + 3] = (skin[c + 3] ?? 0) + (tints[k * 3 + c] ?? 0) * share;
        }
        skin[6] = (skin[6] ?? 0) + (glows[k] ?? 0) * share;
        skin[7] =
          (skin[7] ?? 0) +
          share *
            ((x - (points[k * 3] ?? 0)) * (normals[k * 3] ?? 0) +
              (y - (points[k * 3 + 1] ?? 0)) * (normals[k * 3 + 1] ?? 0) +
              (z - (points[k * 3 + 2] ?? 0)) * (normals[k * 3 + 2] ?? 0));
      }
      const own = soft((skin[7] ?? 0) / whole, 0, knit);
      // How far apart the points of the trunk are here. Nothing further off than that grows from it.
      const [one, four] = [(near[0] ?? 0) * 3, (near[3] ?? 0) * 3];
      const wide = Math.hypot(
        ...[0, 1, 2].map((c) => (points[one + c] ?? 0) - (points[four + c] ?? 0)),
      );
      const off = Math.sqrt(gaps[0] ?? 0);
      const over = Math.max(own, soft(off, knit * 2 + wide, (knit * 2 + wide) * 2));
      if (over >= 1) continue;
      const turned = [0, 1, 2].map((c) =>
        mix((skin[c] ?? 0) / whole, normals[i * 3 + c] ?? 0, over),
      );
      const long = Math.max(1e-6, Math.hypot(...turned));
      for (const c of [0, 1, 2]) {
        normals[i * 3 + c] = (turned[c] ?? 0) / long;
        tint.setComponent(i, c, mix((skin[c + 3] ?? 0) / whole, tints[i * 3 + c] ?? 0, over));
      }
      glow.setX(i, mix((skin[6] ?? 0) / whole, glows[i] ?? 0, over));
    }
  }

  build(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(this.points, 3));
    geometry.setAttribute('color', new Float32BufferAttribute(this.tints, 3));
    geometry.setAttribute('glow', new Float32BufferAttribute(this.glows, 1));
    geometry.setAttribute('limb', new Float32BufferAttribute(this.limbs, 2));
    geometry.setIndex(this.faces);
    geometry.computeVertexNormals();
    this.join(geometry);
    geometry.computeBoundingSphere();
    return geometry;
  }
}
