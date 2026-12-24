import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Uint16BufferAttribute,
  Vector3,
  type Matrix4,
} from 'three';

/** The colours of the dive suit. */
export const suit = {
  /** Smooth black rubber: soles, straps and the inside of the hand. */
  rubber: 0x202b34,
  /** What most of it is made of, and the panels let into that. */
  neoprene: 0x374b59,
  panel: 0x467f95,
  /** Printed on where it wears: knees, knuckles and fingertips. */
  print: 0x485d69,
  pipe: 0xf08a45,
  metal: 0x9fb0b6,
} as const;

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

/** A hump round a point, 1 at its top, for shapes that have no edges. */
export const bump = (off: number, wide: number): number => Math.exp(-((off / wide) ** 2));
/** The way round from one angle to another, without its sign. */
export const apart = (a: number, b: number): number =>
  Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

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
  private readonly colour = new Color();
  private readonly point = new Vector3();

  /** `side` is -1 for the left, which is how everything is written, and 1 for the right. */
  constructor(private readonly side: -1 | 1) {}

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
  ): void {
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
  }
}
