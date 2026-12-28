import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Uint16BufferAttribute,
  Matrix4,
  Vector3,
} from 'three';

/** What each vertex is carried by, and how much of it. */
export type Hold = readonly (readonly [bone: number, share: number])[];

/** One section of a limb. Millimetres, along the bone, with its middle off to one side. */
export interface Ring {
  readonly z: number;
  readonly rx: number;
  readonly ry?: number;
  readonly x?: number;
  readonly y?: number;
  /** From here to the next section. */
  readonly tint: number;
  readonly hold: Hold;
}

/** A piece of another colour that runs along a limb, between two clean edges. */
export interface Panel {
  /** How many faces it is wide. */
  readonly sides: number;
  readonly tint: number;
  /** The middle of it and half of its width, in radians, at that point along the limb. */
  readonly at: (z: number) => readonly [middle: number, half: number];
  /** Millimetres that it stands out, as a strap does. It goes down to nothing at its ends. */
  readonly lift?: number;
  /** A raised seam along both of its edges. */
  readonly pipe?: number;
  /** Bands of the limb that show their own colour here as well. */
  readonly under?: (z: number) => boolean;
}

export interface Shape {
  readonly sides: number;
  /** 2 is an ellipse, and more than that is flatter on its sides. */
  readonly square?: number;
  /** In the order of their middles, from -PI. */
  readonly panels?: readonly Panel[];
  /** Millimetres to add to the radius: muscle, bone and folds. */
  readonly swell?: (z: number, angle: number) => number;
}

/** A limb that has been drawn, for whatever is laid over it. */
export interface Surface {
  readonly place: Matrix4;
  /** A point at that angle, so many millimetres off the skin. */
  readonly at: (z: number, angle: number, up: number, point: Vector3) => Vector3;
  readonly hold: (z: number) => Hold;
}

/** A skin of loose faces. */
export interface Drawn {
  readonly points: readonly Vector3[];
  readonly normals: readonly Vector3[];
  readonly holds: readonly Hold[];
  /** Three corners, and the number of its colour. */
  readonly faces: readonly (readonly [number, number, number, number])[];
}

/** A hard piece on top of a limb, which follows its shape. */
export interface Plate {
  /** Where it starts and ends along the limb. The first is the higher one. */
  readonly from: number;
  readonly to: number;
  /** The middle of it and half of its width, in radians, at that point along the limb. */
  readonly at: (z: number) => readonly [middle: number, half: number];
  /** 0 has square corners, and 1 has none at all. */
  readonly round?: number;
  /** Millimetres that it is drawn out along the limb, from -1 to 1 across it: down is more. */
  readonly sweep?: (across: number) => number;
  /** Millimetres that it stands out: from -1 to 1 along the limb, and from -1 to 1 across it. */
  readonly lift: number | ((along: number, across: number) => number);
  readonly tint: number | ((along: number, across: number) => number);
  /** The slope round its edge: how wide that is, and its colour. */
  readonly bevel?: number;
  readonly edge?: number;
  /** Faces along it and across it. */
  readonly faces?: readonly [number, number];
}

/** A raised line over the skin. */
export interface Cord {
  /** Where it runs, from 0 to 1: along the limb, and round it. */
  readonly path: (t: number) => readonly [z: number, angle: number];
  readonly steps: number;
  /** Half of its width, and its height. */
  readonly wide: number;
  readonly high: number;
  readonly tint: number | ((t: number) => number);
  /** It goes down to nothing at both ends. */
  readonly tapered?: boolean;
  /** A blade with a clean edge, and not a round line. */
  readonly blade?: boolean;
}

/** A hump round a point, 1 at its top, for shapes that have no edges. */
export const bump = (off: number, wide: number): number => Math.exp(-((off / wide) ** 2));
/** The way round from one angle to another, without its sign. */
export const apart = (a: number, b: number): number =>
  Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

/** What a raised line looks like from its end: across it, and up. */
const rounded = [
  [-1, 0],
  [-0.78, 0.66],
  [0, 1],
  [0.78, 0.66],
  [1, 0],
] as const;
/** Leaning over, on a foot of its own. Every edge is there twice, so that the light breaks on it. */
const sharp = [
  [-1, -0.4],
  [-1, 0.5],
  [-1, 0.5],
  [0.35, 1],
  [0.35, 1],
  [0.8, -0.4],
] as const;

interface Stitch {
  readonly at: Vector3;
  readonly out: Vector3;
  readonly hold: Hold;
}

/** The shape of one limb of the suit, with every corner of it tied to the bones that carry it. */
export class Skin {
  private readonly at: number[] = [];
  private readonly rgb: number[] = [];
  private readonly bones: number[] = [];
  private readonly shares: number[] = [];
  private readonly index: number[] = [];
  /** Corners that lie in one place and only differ in colour. The light goes over them as one. */
  private readonly welds: number[] = [];
  private spots = 0;
  /** The way that the skin faces at a corner, where that is known better than from its faces. */
  private readonly given = new Map<number, Vector3>();
  private static readonly straight = new Matrix4();
  private readonly colour = new Color();
  private readonly point = new Vector3();

  /**
   * `side` is -1 for the left, which is how everything is written, and 1 for the right. `fine` is
   * the share of their faces that hard pieces and raised lines keep, for a suit seen from afar.
   */
  constructor(
    private readonly side: -1 | 1,
    private readonly fine = 1,
  ) {}

  /** So many faces along a piece, or what is left of them from afar. */
  private many(faces: number): number {
    return Math.max(Math.min(2, faces), Math.round(faces * this.fine));
  }

  private vertex(
    place: Matrix4,
    x: number,
    y: number,
    z: number,
    tint: number,
    hold: Hold,
    weld: number,
  ): number {
    const p = this.point.set(x / 1000, y / 1000, z / 1000).applyMatrix4(place);
    this.at.push(p.x * -this.side, p.y, p.z);
    this.colour.set(tint).toArray(this.rgb, this.rgb.length);
    for (let i = 0; i < 4; i++) {
      this.bones.push(hold[i]?.[0] ?? 0);
      this.shares.push(hold[i]?.[1] ?? 0);
    }
    this.welds.push(weld);
    return this.at.length / 3 - 1;
  }
  private face(a: number, b: number, c: number): void {
    if (this.side < 0) this.index.push(a, b, c);
    else this.index.push(a, c, b);
  }

  /** A closed skin over sections in the order of falling z. */
  loft(
    place: Matrix4,
    rings: readonly Ring[],
    { sides, square = 2, panels = [], swell }: Shape,
  ): Surface {
    const power = 2 / square;
    const bent = (n: number) => (Math.abs(n) < 1e-9 ? 0 : Math.sign(n) * Math.abs(n) ** power);
    // What is left between the panels is shared out over the rest of the faces.
    const gaps = Math.max(1, panels.length);
    const spread = Math.max(
      1,
      Math.round((sides - panels.reduce((n, p) => n + p.sides, 0)) / gaps),
    );
    const columns: (Panel | null)[] = panels.length
      ? panels.flatMap((panel) => [
          ...Array<Panel>(panel.sides).fill(panel),
          ...Array<null>(spread).fill(null),
        ])
      : Array<null>(sides).fill(null);
    const many = columns.length;
    /** The angle of every edge between two faces. */
    const angles = (z: number): number[] => {
      if (!panels.length) return columns.map((_, i) => (i / many) * Math.PI * 2);
      const edges = panels.map(({ at }) => {
        const [middle, half] = at(z);
        return [middle - half, middle + half] as const;
      });
      return panels.flatMap((panel, i) => {
        const [from, to] = edges[i] ?? [0, 0];
        const next = edges[i + 1]?.[0] ?? (edges[0]?.[0] ?? 0) + Math.PI * 2;
        return [
          ...Array.from({ length: panel.sides }, (_, n) => from + ((to - from) * n) / panel.sides),
          ...Array.from({ length: spread }, (_, n) => to + ((next - to) * n) / spread),
        ];
      });
    };
    const spots = new Map<string, number>();
    /** One number for every corner that lies in this place. */
    const spot = (x: number, y: number, z: number, lift: number): number => {
      const key = [x, y, z].map((n) => Math.round(n * 20)).join(' ') + (lift ? ' up' : '');
      const old = spots.get(key);
      if (old !== undefined) return old;
      spots.set(key, this.spots);
      return this.spots++;
    };
    const turns = rings.map(({ z }) => angles(z));
    const known = new Map<string, number>();
    const corner = (j: number, i: number, tint: number, lift: number): number => {
      const column = i % many;
      const key = `${String(j)} ${String(column)} ${String(tint)} ${String(lift)}`;
      const made = known.get(key);
      if (made !== undefined) return made;
      const ring = rings[j];
      const a = turns[j]?.[column] ?? 0;
      if (!ring) throw new Error('No such section');
      const { z, rx, ry = rx, x = 0, y = 0, hold } = ring;
      const more = lift + (swell?.(z, a) ?? 0);
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const [px, py] = [x + rx * bent(c) + more * c, y + ry * bent(s) + more * s];
      const one = this.vertex(place, px, py, z, tint, hold, spot(px, py, z, lift));
      known.set(key, one);
      return one;
    };
    for (let j = 0; j + 1 < rings.length; j++) {
      const { tint = 0, z = 0 } = rings[j] ?? {};
      for (let i = 0; i < many; i++) {
        const panel = columns[i];
        const covers = !!panel && !panel.under?.(z);
        const shade = covers ? panel.tint : tint;
        const ends = (n: number) =>
          n < 0 || n + 1 >= rings.length || panel?.under?.(rings[n]?.z ?? 0);
        const full = covers ? (panel.lift ?? 0) : 0;
        const [lift, more] = [ends(j - 1) ? 0 : full, ends(j + 1) ? 0 : full];
        const [a, b, c, d] = [
          corner(j, i, shade, lift),
          corner(j, i + 1, shade, lift),
          corner(j + 1, i, shade, more),
          corner(j + 1, i + 1, shade, more),
        ];
        this.face(a, c, b);
        this.face(b, c, d);
        if (!full || !panel) continue;
        // The sides of a strap.
        for (const [n, turned] of [
          [i, false],
          [i + 1, true],
        ] as const) {
          if (columns[(n - Number(!turned) + many) % many] === panel) continue;
          const [top, under] = [corner(j, n, shade, lift), corner(j, n, shade, 0)];
          const [next, low] = [corner(j + 1, n, shade, more), corner(j + 1, n, shade, 0)];
          this.face(top, turned ? next : under, turned ? under : next);
          this.face(under, turned ? next : low, turned ? low : next);
        }
      }
    }
    for (const { at, pipe } of panels) {
      if (pipe === undefined) continue;
      for (const end of [-1, 1]) {
        let run: Stitch[] = [];
        for (const { z, rx, ry = rx, x = 0, y = 0, hold } of rings) {
          const [middle, half] = at(z);
          if (half < 0.03) {
            this.seam(place, run, pipe);
            run = [];
            continue;
          }
          const a = middle + half * end;
          const more = swell?.(z, a) ?? 0;
          const out = new Vector3(Math.cos(a), Math.sin(a), 0);
          const on = new Vector3(x + rx * bent(out.x), y + ry * bent(out.y), z);
          run.push({ at: on.addScaledVector(out, more), out, hold });
        }
        this.seam(place, run, pipe);
      }
    }
    /** The sections before and after a point, and how far it is from one to the other. */
    const between = (z: number): readonly [Ring, Ring, number] => {
      const next = Math.max(
        1,
        rings.findIndex((ring) => ring.z <= z),
      );
      const [a, b] = [rings[next - 1], rings[next]];
      if (!a || !b) throw new Error('No such section');
      return [a, b, Math.min(1, Math.max(0, (a.z - z) / (a.z - b.z || 1)))];
    };
    return {
      place,
      at: (z, angle, up, point) => {
        const [a, b, t] = between(z);
        const mid = (one: number, other: number) => one + (other - one) * t;
        const [c, s] = [Math.cos(angle), Math.sin(angle)];
        const more = up + (swell?.(z, angle) ?? 0);
        return point.set(
          mid(a.x ?? 0, b.x ?? 0) + mid(a.rx, b.rx) * bent(c) + more * c,
          mid(a.y ?? 0, b.y ?? 0) + mid(a.ry ?? a.rx, b.ry ?? b.rx) * bent(s) + more * s,
          z,
        );
      },
      hold: (z) => {
        const [a, b, t] = between(z);
        const shares = new Map<number, number>();
        for (const [bone, share] of a.hold) shares.set(bone, share * (1 - t));
        for (const [bone, share] of b.hold) shares.set(bone, (shares.get(bone) ?? 0) + share * t);
        return [...shares];
      },
    };
  }

  /** A hard piece over a limb: a top, a slope round it that takes the light, and its sides. */
  plate(on: Surface, plate: Plate): void {
    const { from, to, at, round = 0.4, sweep, lift, tint, bevel = 2.4, faces = [6, 6] } = plate;
    const high = typeof lift === 'number' ? () => lift : lift;
    const shade = typeof tint === 'number' ? () => tint : tint;
    const [middle, long] = [(from + to) / 2, (from - to) / 2];
    const [, half] = at(middle);
    const point = new Vector3();
    const centre = on.at(middle, at(middle)[0], 0, new Vector3());
    const wide = Math.max(1, centre.distanceTo(on.at(middle, at(middle)[0] + half, 0, point)));
    /** How much smaller the top is than the whole. */
    const inner = [Math.max(0.2, 1 - bevel / long), Math.max(0.2, 1 - bevel / wide)] as const;
    const put = (s: number, t: number, up: number, colour: number, weld: number) => {
      const x = s * Math.sqrt(1 - (round * t * t) / 2);
      const y = t * Math.sqrt(1 - (round * s * s) / 2);
      const z = middle - x * long - (sweep?.(y) ?? 0);
      const [mid, reach] = at(z);
      on.at(z, mid + y * reach, up * high(x, y) - (up ? 0 : 1), point);
      return this.vertex(on.place, point.x, point.y, point.z, colour, on.hold(z), weld);
    };
    const [rows, columns] = [this.many(faces[0]), this.many(faces[1])];
    const top: number[][] = [];
    for (let i = 0; i <= rows; i++) {
      const s = ((i / rows) * 2 - 1) * inner[0];
      top.push(
        Array.from({ length: columns + 1 }, (_, j) => {
          const t = ((j / columns) * 2 - 1) * inner[1];
          return put(s, t, 1, shade((i / rows) * 2 - 1, (j / columns) * 2 - 1), this.spots++);
        }),
      );
    }
    for (let i = 0; i < rows; i++)
      for (let j = 0; j < columns; j++) {
        const [a = 0, b = 0] = [top[i]?.[j], top[i]?.[j + 1]];
        const [c = 0, d = 0] = [top[i + 1]?.[j], top[i + 1]?.[j + 1]];
        this.face(a, c, b);
        this.face(b, c, d);
      }
    const rim: (readonly [number, number])[] = [];
    for (let i = 0; i < rows; i++) rim.push([(i / rows) * 2 - 1, -1]);
    for (let j = 0; j < columns; j++) rim.push([1, (j / columns) * 2 - 1]);
    for (let i = rows; i > 0; i--) rim.push([(i / rows) * 2 - 1, 1]);
    for (let j = columns; j > 0; j--) rim.push([-1, (j / columns) * 2 - 1]);
    /** Once round it, between two heights. Each time with corners of its own, for a clean edge. */
    const strip = (up: number, down: number, tight: boolean, colour?: number) => {
      const welds = this.spots;
      this.spots += rim.length * 2;
      const pairs = rim.map(([s, t], i) => {
        const paint = colour ?? shade(s, t);
        const [k, l] = tight ? inner : [1, 1];
        return [
          put(s * k, t * l, up, paint, welds + i * 2),
          put(s, t, down, paint, welds + i * 2 + 1),
        ] as const;
      });
      for (const [i, [a, b]] of pairs.entries()) {
        const [c, d] = pairs[(i + 1) % pairs.length] ?? [a, b];
        this.face(a, b, c);
        this.face(b, d, c);
      }
    };
    strip(1, 0.5, true, plate.edge);
    strip(0.5, 0, false, plate.edge);
  }

  /** A raised line over a limb, round on top. */
  cord(on: Surface, { path, steps: most, wide, high, tint, tapered, blade }: Cord): void {
    const steps = this.many(most);
    const section = blade ? sharp : rounded;
    const shade = typeof tint === 'number' ? () => tint : tint;
    const [at, before, after] = [new Vector3(), new Vector3(), new Vector3()];
    const [out, side, along] = [new Vector3(), new Vector3(), new Vector3()];
    let last: number[] | null = null;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const [z, angle] = path(t);
      const [z0, a0] = path(Math.max(0, t - 0.5 / steps));
      const [z1, a1] = path(Math.min(1, t + 0.5 / steps));
      along.subVectors(on.at(z1, a1, 0, after), on.at(z0, a0, 0, before));
      out.set(Math.cos(angle), Math.sin(angle), 0);
      side.crossVectors(along, out).normalize();
      const full = tapered ? Math.max(0.04, Math.sqrt(1 - Math.abs(2 * t - 1) ** 3)) : 1;
      const weld = this.spots;
      this.spots += section.length;
      const row = section.map(([across, up], n) => {
        on.at(z, angle, up * high * full - 0.8, at);
        at.addScaledVector(side, across * wide * full);
        return this.vertex(on.place, at.x, at.y, at.z, shade(t), on.hold(z), weld + n);
      });
      if (last)
        for (let n = 0; n + 1 < row.length; n++) {
          const [p = 0, q = 0, r = 0, s = 0] = [last[n], last[n + 1], row[n], row[n + 1]];
          this.face(p, q, r);
          this.face(q, s, r);
        }
      last = row;
    }
  }

  /** A thin raised line over points on the skin, each with the way that is out from it there. */
  private seam(place: Matrix4, points: readonly Stitch[], tint: number): void {
    const [wide, high] = [1.7, 1.4];
    const along = new Vector3();
    const side = new Vector3();
    let before: number[] | null = null;
    for (const [i, { at, out, hold }] of points.entries()) {
      const [a, b] = [points[Math.max(0, i - 1)], points[Math.min(points.length - 1, i + 1)]];
      if (!a || !b) continue;
      side.crossVectors(along.subVectors(b.at, a.at), out).normalize();
      const weld = this.spots;
      this.spots += 3;
      const row = [-1, 0, 1].map((s) =>
        this.vertex(
          place,
          at.x + side.x * wide * s + out.x * (s ? -0.8 : high),
          at.y + side.y * wide * s + out.y * (s ? -0.8 : high),
          at.z + side.z * wide * s + out.z * (s ? -0.8 : high),
          tint,
          hold,
          weld + s + 1,
        ),
      );
      if (before)
        for (const n of [0, 1]) {
          const [p = 0, q = 0, r = 0, t = 0] = [before[n], before[n + 1], row[n], row[n + 1]];
          this.face(p, q, r);
          this.face(q, t, r);
        }
      before = row;
    }
  }

  /** A skin that was drawn elsewhere, in millimetres, with a colour for each number on its faces. */
  mesh(
    { points, normals, holds, faces }: Drawn,
    tints: readonly number[],
    place = Skin.straight,
  ): void {
    const corners = new Map<number, number>();
    const welds = this.spots;
    this.spots += points.length;
    const corner = (i: number, colour: number) => {
      const key = i * 8 + colour;
      const old = corners.get(key);
      if (old !== undefined) return old;
      const [at, normal, hold] = [points[i], normals[i], holds[i]];
      if (!at || !normal || !hold) throw new Error('No such corner');
      const one = this.vertex(place, at.x, at.y, at.z, tints[colour] ?? 0, hold, welds + i);
      this.given.set(one, normal);
      corners.set(key, one);
      return one;
    };
    for (const [a, b, c, colour] of faces)
      this.face(corner(a, colour), corner(b, colour), corner(c, colour));
  }

  build(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(this.at, 3));
    geometry.setAttribute('color', new Float32BufferAttribute(this.rgb, 3));
    geometry.setAttribute('skinIndex', new Uint16BufferAttribute(this.bones, 4));
    geometry.setAttribute('skinWeight', new Float32BufferAttribute(this.shares, 4));
    geometry.setIndex(this.index);
    geometry.computeVertexNormals();
    this.smooth(geometry);
    return geometry;
  }

  /** The light must not stop at a line between two colours. */
  private smooth(geometry: BufferGeometry): void {
    const normal = geometry.getAttribute('normal');
    const sums = new Map<number, Vector3>();
    for (const [i, weld] of this.welds.entries()) {
      const sum = sums.get(weld) ?? new Vector3();
      sums.set(weld, sum.add(this.point.fromBufferAttribute(normal, i)));
    }
    for (const sum of sums.values()) sum.normalize();
    for (const [i, weld] of this.welds.entries()) {
      const sum = sums.get(weld);
      if (sum) normal.setXYZ(i, sum.x, sum.y, sum.z);
    }
    for (const [i, one] of this.given) normal.setXYZ(i, one.x * -this.side, one.y, one.z);
  }
}
