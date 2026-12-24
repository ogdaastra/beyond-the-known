import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Uint16BufferAttribute,
  Vector3,
  type Matrix4,
} from 'three';

/** The colours of the suit. */
export const suit = {
  gasket: 0x192533,
  liner: 0x2b3a46,
  weave: 0x3f6176,
  deep: 0x2f4b5d,
  enamel: 0xe9e1c7,
  lip: 0xb4b39c,
  copper: 0xc46b44,
  orange: 0xf8944b,
} as const;

/** What each vertex is carried by, and how much of it. */
export type Hold = readonly (readonly [bone: number, share: number])[];

/** One section of a sleeve. Millimetres, along the bone, with its middle off to one side. */
export interface Ring {
  readonly z: number;
  readonly rx: number;
  readonly ry?: number;
  readonly x?: number;
  readonly y?: number;
  readonly tint: number;
  readonly hold: Hold;
}

/** The shape of one limb of the suit, with every corner of it tied to the bones that carry it. */
export class Skin {
  private readonly at: number[] = [];
  private readonly rgb: number[] = [];
  private readonly bones: number[] = [];
  private readonly shares: number[] = [];
  private readonly index: number[] = [];
  private readonly colour = new Color();
  private readonly point = new Vector3();

  /** `side` is -1 for the left arm, which is how everything is written, and 1 for the right. */
  constructor(private readonly side: -1 | 1) {}

  private vertex(
    place: Matrix4,
    x: number,
    y: number,
    z: number,
    tint: number,
    hold: Hold,
  ): number {
    const p = this.point.set(x / 1000, y / 1000, z / 1000).applyMatrix4(place);
    this.at.push(p.x * -this.side, p.y, p.z);
    this.colour.set(tint).toArray(this.rgb, this.rgb.length);
    for (let i = 0; i < 4; i++) {
      this.bones.push(hold[i]?.[0] ?? 0);
      this.shares.push(hold[i]?.[1] ?? 0);
    }
    return this.at.length / 3 - 1;
  }
  private face(a: number, b: number, c: number): void {
    if (this.side < 0) this.index.push(a, b, c);
    else this.index.push(a, c, b);
  }

  /** A closed sleeve through rings in the order of falling z. `square` above 2 flattens its sides. */
  loft(place: Matrix4, rings: readonly Ring[], sides: number, square = 2): void {
    const power = 2 / square;
    const bent = (n: number) => Math.sign(n) * Math.abs(n) ** power;
    let before: number[] | null = null;
    for (const { z, rx, ry = rx, x = 0, y = 0, tint, hold } of rings) {
      const row: number[] = [];
      for (let i = 0; i < sides; i++) {
        const a = (i / sides) * Math.PI * 2;
        row.push(
          this.vertex(place, x + rx * bent(Math.cos(a)), y + ry * bent(Math.sin(a)), z, tint, hold),
        );
      }
      if (before)
        for (let i = 0; i < sides; i++) {
          const n = (i + 1) % sides;
          const [a = 0, b = 0, c = 0, d = 0] = [before[i], before[n], row[i], row[n]];
          this.face(a, c, b);
          this.face(b, c, d);
        }
      before = row;
    }
  }

  /** A hard plate with its edges taken off, facing away from the palm. */
  plate(
    place: Matrix4,
    [x, y, z]: readonly [number, number, number],
    [deepness, high, long]: readonly [number, number, number],
    tint: number,
    hold: Hold,
    edge = 1.6,
  ): void {
    const top = x - deepness;
    const corners = (inset: number, up: number) =>
      [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ].map(
        ([v = 0, w = 0]) => [up, y + v * (high / 2 - inset), z + w * (long / 2 - inset)] as const,
      );
    const rows = [corners(0, x), corners(0, top + edge), corners(edge, top)];
    const quad = (points: readonly (readonly [number, number, number])[]) => {
      const [a = 0, b = 0, c = 0, d = 0] = points.map(([px, py, pz]) =>
        this.vertex(place, px, py, pz, tint, hold),
      );
      this.face(a, c, b);
      this.face(a, d, c);
    };
    // Every side has corners of its own, so that the light breaks at the edges.
    for (const [low, high] of [
      [rows[0], rows[1]],
      [rows[1], rows[2]],
    ]) {
      if (!low || !high) continue;
      for (let i = 0; i < 4; i++) {
        const n = (i + 1) % 4;
        const [a, b, c, d] = [low[i], low[n], high[n], high[i]];
        if (a && b && c && d) quad([a, b, c, d]);
      }
    }
    if (rows[2]) quad(rows[2]);
  }

  build(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(this.at, 3));
    geometry.setAttribute('color', new Float32BufferAttribute(this.rgb, 3));
    geometry.setAttribute('skinIndex', new Uint16BufferAttribute(this.bones, 4));
    geometry.setAttribute('skinWeight', new Float32BufferAttribute(this.shares, 4));
    geometry.setIndex(this.index);
    geometry.computeVertexNormals();
    return geometry;
  }
}
