import {
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  Euler,
  Float32BufferAttribute,
  LatheGeometry,
  Matrix4,
  Quaternion,
  Vector2,
  Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Vec3 } from '../contracts';
import { plainSuit } from '../contracts';
import { bump } from './skin';

/** Metres from the eyes to the glass, and half of the width and the height of its window. */
export const GLASS = { away: 0.078, half: [0.0752, 0.0424] } as const;
/**
 * Close to the eyes the rim has no sharp edge. It comes in from the first of these to the second,
 * counted in millimetres out from the window, which is `size` of them from its middle.
 */
export const RIM = { soft: [-1.9, 5.4], size: 46 } as const;
/** Where the hose goes in, on the right cheek, and the way that it comes out of there. */
export const PORT = {
  at: [0.084, -0.044, -0.082],
  out: new Vector3(0.5, -0.42, -0.76).normalize(),
} as const;

const { neoprene, pipe, metal } = plainSuit;
const rubber = 0x33444f;
const cream = 0xe9e1c7;
const seal = 0x566d78;
const ink = 0x10181e;
/** Light that comes through the soft edge of it. */
const lit = 0x6b8791;

const { PI } = Math;
const AROUND = 88;
const bent = (n: number, power: number) =>
  Math.abs(n) < 1e-9 ? 0 : Math.sign(n) * Math.abs(n) ** power;

/** One line round the window. Millimetres out from its edge, and in front of the eyes. */
interface Row {
  readonly out: number;
  readonly z: number;
  /** From here to the next line. */
  readonly tint: number;
  /** The light stops here, as it does at a hard edge. */
  readonly edge?: true;
}

/** From the lip on the inside of the glass, back to the face, and round the outside to the front. */
const rows: readonly Row[] = [
  { out: -0.4, z: -77.4, tint: lit },
  { out: 1.1, z: -77, tint: lit },
  { out: 2.6, z: -76, tint: rubber },
  { out: 4.4, z: -73.5, tint: rubber },
  { out: 7, z: -67, tint: seal },
  { out: 9, z: -56, tint: seal },
  { out: 11, z: -42, tint: seal },
  { out: 12, z: -28, tint: rubber },
  { out: 11, z: -18, tint: rubber },
  { out: 12.5, z: -13.5, tint: rubber },
  { out: 16, z: -13.5, tint: rubber },
  { out: 18, z: -19, tint: rubber },
  { out: 17, z: -32, tint: rubber },
  { out: 15.5, z: -46, tint: rubber },
  { out: 15, z: -54, tint: rubber, edge: true },
  { out: 18.6, z: -54.6, tint: cream },
  { out: 19.6, z: -56.4, tint: cream },
  { out: 19.6, z: -68, tint: cream, edge: true },
  { out: 18.8, z: -68.6, tint: ink },
  { out: 18.8, z: -70, tint: ink, edge: true },
  { out: 19.4, z: -70.6, tint: neoprene },
  { out: 18.6, z: -79, tint: neoprene },
  { out: 16, z: -83, tint: neoprene },
  { out: 11, z: -85.4, tint: neoprene, edge: true },
  { out: 10.4, z: -86.4, tint: pipe },
  { out: 6.6, z: -86.8, tint: pipe, edge: true },
  { out: 6, z: -85.6, tint: neoprene },
  { out: 1.6, z: -82, tint: ink },
  { out: 0, z: -79.4, tint: ink },
];

/** How much further down it goes at the bottom, where it covers the mouth. */
const chin = (out: number, angle: number) =>
  25 * Math.min(1, Math.max(0, (out - 5) / 10)) * bump(angle + PI / 2, 0.62);
function onRim(angle: number, out: number, z: number, to: Vector3): Vector3 {
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  const power = 2 / Math.max(2.6, 4.4 - out * 0.07);
  const [a, b] = [GLASS.half[0] * 1000 + out, GLASS.half[1] * 1000 + out];
  const x = a * bent(c, power);
  // It goes back round the face at the sides.
  const back = 9 * Math.max(0, (Math.abs(x) - 42) / 50) ** 2 * Math.min(1, Math.max(0, out / 9));
  return to.set(x, b * bent(s, power) - chin(out, angle), z + back).multiplyScalar(0.001);
}

class Pile {
  private readonly at: number[] = [];
  private readonly normals: number[] = [];
  private readonly rgb: number[] = [];
  private readonly colour = new Color();

  corner(at: Vector3, normal: Vector3, tint: number): void {
    this.at.push(at.x, at.y, at.z);
    this.normals.push(normal.x, normal.y, normal.z);
    this.colour.set(tint).toArray(this.rgb, this.rgb.length);
  }
  /** A ready-made shape, in millimetres. */
  part(shape: BufferGeometry, tint: number, at: Vec3, turn: Quaternion | Vec3 = [0, 0, 0]): this {
    const flat = shape.index ? shape.toNonIndexed() : shape;
    const q = turn instanceof Quaternion ? turn : new Quaternion().setFromEuler(new Euler(...turn));
    flat.applyMatrix4(
      new Matrix4().compose(
        new Vector3(...at).multiplyScalar(0.001),
        q,
        new Vector3(0.001, 0.001, 0.001),
      ),
    );
    const [position, normal] = [flat.getAttribute('position'), flat.getAttribute('normal')];
    const [p, n] = [new Vector3(), new Vector3()];
    for (let i = 0; i < position.count; i++)
      this.corner(
        p.fromBufferAttribute(position, i),
        n.fromBufferAttribute(normal, i).normalize(),
        tint,
      );
    flat.dispose();
    shape.dispose();
    return this;
  }
  /** Faces between lines of points. `lines[j][i]`, and it closes up on itself. */
  skin(lines: readonly (readonly Vector3[])[], look: readonly Omit<Row, 'out' | 'z'>[]): this {
    const many = lines[0]?.length ?? 0;
    const at = (j: number, i: number) => lines[j]?.[(i + many) % many] ?? new Vector3();
    const [u, v] = [new Vector3(), new Vector3()];
    // One normal for each corner of each strip, shared with the next strip unless there is an edge.
    const strip = lines.slice(1).map((_, j) =>
      Array.from({ length: many }, (_, i) => {
        u.subVectors(at(j, i + 1), at(j, i - 1));
        v.subVectors(at(j + 1, i), at(j, i));
        return new Vector3().crossVectors(v, u).normalize();
      }),
    );
    const normal = (j: number, i: number, end: 0 | 1): Vector3 => {
      const own = strip[j]?.[(i + many) % many] ?? new Vector3();
      const other = strip[j + (end ? 1 : -1)]?.[(i + many) % many];
      if (!other || look[j + end]?.edge) return own;
      return own.clone().add(other).normalize();
    };
    for (let j = 0; j + 1 < lines.length; j++) {
      const { tint = 0 } = look[j] ?? {};
      for (let i = 0; i < many; i++)
        for (const [row, column] of [
          [0, 0],
          [1, 0],
          [0, 1],
          [1, 0],
          [1, 1],
          [0, 1],
        ] as const)
          this.corner(at(j + row, i + column), normal(j, i + column, row), tint);
    }
    return this;
  }
  build(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(this.at, 3));
    geometry.setAttribute('normal', new Float32BufferAttribute(this.normals, 3));
    geometry.setAttribute('color', new Float32BufferAttribute(this.rgb, 3));
    return geometry;
  }
}

const Y = new Vector3(0, 1, 0);
const turned = (
  profile: readonly (readonly [radius: number, along: number])[],
  sides = 28,
): BufferGeometry =>
  new LatheGeometry(
    profile.map(([r, y]) => new Vector2(r, y)),
    sides,
  );

/**
 * The mask, as it sits in front of eyes that are at the origin and look along -Z. One wide window in
 * a soft skirt, a valve over the mouth, and a socket on the right cheek for the hose.
 */
export function maskShell(): BufferGeometry {
  const pile = new Pile();
  const lines = rows.map(({ out, z }) =>
    Array.from({ length: AROUND }, (_, i) => onRim((i / AROUND) * PI * 2, out, z, new Vector3())),
  );
  pile.skin(lines, rows);

  // What it breathes out through: a round housing at the chin, with slots in it.
  const front = new Quaternion().setFromUnitVectors(Y, new Vector3(0, -0.38, -1).normalize());
  pile.part(
    turned([
      [12, 6],
      [12, 8],
      [10.5, 9],
      [0, 9],
    ]),
    pipe,
    [0, -71, -82],
    front,
  );
  pile.part(
    turned([
      [0, -11],
      [21, -11],
      [21, 0],
      [20.6, 4.6],
      [18.6, 6.4],
      [12, 6.4],
    ]),
    cream,
    [0, -71, -82],
    front,
  );
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * PI * 2;
    const at = new Vector3(Math.cos(a) * 15.6, 6.4, Math.sin(a) * 15.6).applyQuaternion(front);
    pile.part(new CylinderGeometry(1.5, 1.5, 0.7, 10), ink, [at.x, at.y - 71, at.z - 82], front);
  }

  // The socket for the hose.
  const out = new Quaternion().setFromUnitVectors(Y, PORT.out);
  const port = new Vector3(...PORT.at).multiplyScalar(1000);
  pile.part(
    turned([
      [0, -15],
      [13.5, -15],
      [13.5, -5],
      [12.4, -3.6],
      [10.8, -3.2],
    ]),
    neoprene,
    port.toArray(),
    out,
  );
  pile.part(
    turned([
      [10.8, -3.4],
      [9.6, -3.2],
      [9.6, 1.4],
      [8.6, 2],
      [6.2, 2],
      [6.2, -4],
      [0, -4],
    ]),
    metal,
    port.toArray(),
    out,
  );

  for (const side of [-1, 1]) {
    // A clip on each side that holds it to the hood, and the band that goes back from there.
    pile.part(
      new RoundedBoxGeometry(7, 21, 13, 3, 2.4),
      pipe,
      [side * 97, 7, -62],
      [0, side * 0.12, 0],
    );
    pile.part(
      new RoundedBoxGeometry(5, 25, 22, 3, 2.2),
      ink,
      [side * 95.4, 7, -51],
      [0, side * 0.1, 0],
    );
    pile.part(
      new RoundedBoxGeometry(2.6, 17, 46, 2, 1.2),
      rubber,
      [side * 93.6, 7, -24],
      [0, side * -0.06, 0],
    );
    pile.part(
      new RoundedBoxGeometry(4.2, 21, 7, 2, 1.6),
      metal,
      [side * 92.4, 7, -3],
      [0, side * -0.06, 0],
    );
    for (const y of [-3.4, 0, 3.4])
      pile.part(
        new RoundedBoxGeometry(1.2, 1.3, 9, 1, 0.5),
        ink,
        [side * 100.6, 7 + y, -62],
        [0, side * 0.12, 0],
      );
  }
  return pile.build();
}

/** The hose, from where it goes into the mask. It hangs down past the shoulder. */
export function maskHose(): BufferGeometry {
  const pile = new Pile();
  const out = new Quaternion().setFromUnitVectors(Y, PORT.out);
  const port = new Vector3(...PORT.at).multiplyScalar(1000);
  // The ring that is turned to let go, with ribs for the fingers.
  pile.part(
    turned([
      [6.4, -2.4],
      [12.6, -2.4],
      [13.6, -1.4],
      [13.6, 9],
      [12.4, 10.4],
      [10, 10.6],
    ]),
    metal,
    port.toArray(),
    out,
  );
  pile.part(
    turned([
      [13.9, 1.6],
      [13.9, 4.4],
    ]),
    pipe,
    port.toArray(),
    out,
  );
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * PI * 2;
    const at = new Vector3(Math.cos(a) * 13.6, 6.8, Math.sin(a) * 13.6)
      .applyQuaternion(out)
      .add(port);
    const turn = out.clone().multiply(new Quaternion().setFromAxisAngle(Y, -a));
    pile.part(new RoundedBoxGeometry(1.7, 3.6, 2.4, 1, 0.5), ink, at.toArray(), turn);
  }
  const start = port.clone().addScaledVector(PORT.out, 9);
  const curve = new CatmullRomCurve3([
    start,
    start.clone().addScaledVector(PORT.out, 26),
    new Vector3(142, -150, -96),
    new Vector3(150, -230, -50),
    new Vector3(140, -330, 10),
  ]);
  // It is ribbed, so that it bends and does not kink.
  const many = 132;
  const { tangents, normals, binormals } = curve.computeFrenetFrames(many);
  const lines = Array.from({ length: many + 1 }, (_, j) => {
    const at = curve.getPointAt(j / many);
    const r = j < 6 ? 10 : 8.6 + 1.5 * (j % 3 === 1 ? 1 : 0);
    const [n, b] = [normals[j] ?? tangents[0] ?? Y, binormals[j] ?? Y];
    return Array.from({ length: 18 }, (_, i) => {
      const a = -(i / 18) * PI * 2;
      return at
        .clone()
        .addScaledVector(n, r * Math.cos(a))
        .addScaledVector(b, r * Math.sin(a))
        .multiplyScalar(0.001);
    });
  });
  pile.skin(
    lines,
    lines.map((_, j) => ({ tint: j < 6 ? ink : j % 3 === 1 ? neoprene : rubber })),
  );
  return pile.build();
}

/** How far the glass goes on behind the soft edge of the rim, for as long as anything shows through it. */
const REACH = 1.02 * (1 + RIM.soft[1] / RIM.size);

/**
 * The glass. `uv` goes from -1 to 1 over the window, whatever its shape is, and a little further
 * behind the rim, so that what is on the glass never ends before the view does.
 */
export function maskLens(): BufferGeometry {
  const [across, down] = [20, 12];
  const at: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  const [a, b] = [GLASS.half[0] + 0.0016, GLASS.half[1] + 0.0016];
  for (let j = 0; j <= down; j++)
    for (let i = 0; i <= across; i++) {
      const [x, y] = [(i / across) * 2 - 1, (j / down) * 2 - 1];
      // Pull a square in to the shape of the window.
      const most = Math.max(Math.abs(x), Math.abs(y), 1e-6);
      const long = (Math.abs(x / most) ** 4.4 + Math.abs(y / most) ** 4.4) ** (1 / 4.4) || 1;
      const [px, py] = [x / long, y / long];
      const [gx, gy] = [px * GLASS.half[0] * REACH, py * GLASS.half[1] * REACH];
      at.push(gx, gy, -GLASS.away - 0.0008);
      uv.push(gx / a, gy / b);
      if (i < across && j < down) {
        const n = j * (across + 1) + i;
        index.push(n, n + 1, n + across + 1, n + 1, n + across + 2, n + across + 1);
      }
    }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(at, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  return geometry;
}
