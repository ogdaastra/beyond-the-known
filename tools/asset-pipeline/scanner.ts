import {
  BufferGeometry,
  CatmullRomCurve3,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Shape,
  TubeGeometry,
  Vector3,
} from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { Forge } from '../../src/expedition/forge';
import { rounded, SCANNER, SPINE, spine } from '../../src/player/scanner-parts';

// Millimetres round the grip, like the rest of the field kit. The tool points along −Z.
type Point = readonly [x: number, y: number, z: number];
const rubber = 0x1d2832,
  navy = 0x2b3f4e,
  cream = 0xe9e1c7,
  orange = 0xf47736,
  steel = 0x8fa1a8,
  glass = 0x062a35,
  aqua = 0x8dffe4;

const m = (millimetres: number) => millimetres / 1000;
const AXIS = SCANNER.axis * 1000;
const metres = ([x, y, z]: Point): Point => [m(x), m(y), m(z)];

/** One section: how far along, half of its width and height, and its middle. */
interface Section {
  readonly at: number;
  readonly rx: number;
  readonly ry: number;
  readonly x?: number;
  readonly y?: number;
  /** Where it is not as square as the rest. */
  readonly square?: number;
}

/** The angles of corners that lie the same way apart round a section, so that light runs over it evenly. */
function corners({ rx, ry }: Section, square: number, sides: number): number[] {
  const steps = 720;
  const turn = (i: number) => (i / steps) * Math.PI * 2;
  const gone = [0];
  for (let i = 1; i <= steps; i++) {
    const [a, b] = [rounded(turn(i - 1), rx, ry, square), rounded(turn(i), rx, ry, square)];
    gone.push((gone[i - 1] ?? 0) + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const whole = gone[steps] ?? 0;
  return Array.from({ length: sides + 1 }, (_, k) => {
    if (!whole) return (k / sides) * Math.PI * 2;
    const next = Math.max(
      1,
      gone.findIndex((long) => long >= (k / sides) * whole - 1e-9),
    );
    const [from = 0, to = 0] = [gone[next - 1], gone[next]];
    return turn(next - 1 + ((k / sides) * whole - from) / (to - from));
  });
}

/** A closed skin over rounded sections, in the order of falling `at`. */
function sweep(
  f: Forge,
  place: (across: number, up: number, along: number) => Point,
  rows: readonly Section[],
  sides: number,
  square: number,
  paint: (angle: number, along: number) => number,
): void {
  const laid = rows.map((row) => {
    const { at, x = 0, y = 0, square: own = square } = row;
    return corners(row, own, sides).map((angle) => {
      const [across, up] = rounded(angle, row.rx, row.ry, own);
      return metres(place(x + across, y + up, at));
    });
  });
  const point = (j: number, i: number): Point => laid[j]?.[i] ?? [0, 0, 0];
  // Colours are laid out on the widest section, and run along the skin from there.
  const widest = rows.reduce((a, b) => (b.rx > a.rx ? b : a));
  const turns = corners(widest, widest.square ?? square, sides * 2);
  // Which way round the corners go, for the outside of it to be the side that is seen.
  const [o, a, b, c] = [place(0, 0, 0), place(1, 0, 0), place(0, 1, 0), place(0, 0, 1)].map(
    (p) => new Vector3(...p),
  ) as [Vector3, Vector3, Vector3, Vector3];
  const mirrored = a.sub(o).cross(b.sub(o)).dot(c.sub(o)) < 0;
  for (const [j, row] of rows.entries()) {
    const next = rows[j + 1];
    if (!next) break;
    for (let i = 0; i < sides; i++) {
      const tint = paint(turns[i * 2 + 1] ?? 0, (row.at + next.at) / 2);
      const [k, l] = mirrored ? [i, i + 1] : [i + 1, i];
      f.quad(point(j, k), point(j, l), point(j + 1, l), point(j + 1, k), [tint]);
    }
  }
}

/** More sections between those that are given, on one even curve through all of them. */
function eased(rows: readonly Required<Omit<Section, 'x' | 'y'>>[], between: number): Section[] {
  const curve = (of: 'rx' | 'ry' | 'square') =>
    new CatmullRomCurve3(rows.map((row) => new Vector3(row.at, row[of], 0)));
  const [rx, ry, square] = [curve('rx'), curve('ry'), curve('square')];
  const count = (rows.length - 1) * between;
  return Array.from({ length: count + 1 }, (_, i) => {
    const t = i / count;
    const { x: at, y } = rx.getPoint(t);
    return { at, rx: y, ry: ry.getPoint(t).y, square: square.getPoint(t).y };
  });
}

/** A flat plate with round corners and a fine bevel. Its middle is its origin and it faces +Z. */
function plate(wide: number, high: number, thick: number, corner: number, bevel = 0.6) {
  const [x, y, r] = [wide / 2 - bevel, high / 2 - bevel, Math.max(0.1, corner - bevel)];
  const shape = new Shape();
  shape.absarc(x - r, y - r, r, 0, Math.PI / 2);
  shape.absarc(r - x, y - r, r, Math.PI / 2, Math.PI);
  shape.absarc(r - x, r - y, r, Math.PI, Math.PI * 1.5);
  shape.absarc(x - r, r - y, r, Math.PI * 1.5, Math.PI * 2);
  const geometry = new ExtrudeGeometry(shape, {
    depth: thick - 2 * bevel,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 1,
    curveSegments: 6,
  });
  return geometry.translate(0, 0, bevel - thick / 2).scale(0.001, 0.001, 0.001);
}

function rod(points: readonly Point[], radius: number, flat = 1) {
  const curve = new CatmullRomCurve3(points.map((p) => new Vector3(p[0], p[1] / flat, p[2])));
  return new TubeGeometry(curve, 14, radius, 10).scale(0.001, 0.001 * flat, 0.001);
}

/** Something on the pane, from the middle of it: right, up and towards the eyes. */
function upon(f: Forge, shape: BufferGeometry, tint: number, [x, y, z]: Point): void {
  const { pane } = SCANNER;
  const [sin, cos] = [Math.sin(pane.lean), Math.cos(pane.lean)];
  f.part(shape, tint, {
    at: [m(x), pane.y + m(y * cos - z * sin), pane.z + m(y * sin + z * cos)],
    turn: [pane.lean, 0, 0],
    grain: 0,
  });
}

/** Smooth over the bends, and without the faces that closed up to nothing at the end of a sweep. */
function finish(f: Forge, node: string) {
  // three.js takes corners within a hundredth of a unit for one, so this has to be in millimetres.
  const whole = toCreasedNormals(f.buildSmooth(0).scale(1000, 1000, 1000), 0.6);
  whole.scale(0.001, 0.001, 0.001);
  const normal = whole.getAttribute('normal');
  const kept = Array.from({ length: normal.count }, (_, i) => i).filter((i) => {
    const face = i - (i % 3);
    return normal.getX(face) || normal.getY(face) || normal.getZ(face);
  });
  const geometry = new BufferGeometry();
  for (const name of ['position', 'normal', 'color']) {
    const from = whole.getAttribute(name);
    const to = kept.flatMap((i) => [from.getX(i), from.getY(i), from.getZ(i)]);
    geometry.setAttribute(name, new Float32BufferAttribute(to, 3));
  }
  whole.dispose();
  return { node, geometry, tint: '#ffffff' };
}

/** A sleek body with a pane of glass over the hand, which opens out into a wide scanning head. */
export function scanner() {
  const f = new Forge(0);

  // The grip: an oval that narrows under the body, with a thin cap below.
  sweep(
    f,
    (x, y, along) => [x, along, -62 - y],
    [
      { at: 64, rx: 10, ry: 25 },
      { at: 50, rx: 13, ry: 21 },
      { at: 34, rx: 16.5, ry: 19.5 },
      { at: 6, rx: 18.5, ry: 21.5 },
      { at: -24, rx: 18, ry: 21.5 },
      { at: -46, rx: 16, ry: 19.5 },
      { at: -53, rx: 16, ry: 19.5 },
      { at: -54.6, rx: 16.6, ry: 20.1 },
      { at: -57, rx: 16.6, ry: 20.1 },
      { at: -58, rx: 15.8, ry: 19.3 },
      { at: -62.5, rx: 14.6, ry: 18 },
      { at: -64, rx: 12, ry: 15.5 },
      { at: -64, rx: 0, ry: 0 },
    ],
    32,
    2.5,
    (_, y) => (y < -57.5 ? navy : y < -54 ? cream : rubber),
  );
  // The key under the first finger.
  f.part(
    rod(
      [
        [0, 58, -92],
        [0, 47, -89],
        [0, 35, -91],
      ],
      3.4,
    ),
    orange,
    { grain: 0 },
  );

  // One skin from end to end: a full pale shell over a dark keel, which draws in to a neck and then
  // opens out into the hood. A window runs over that from side to side, and its face is dark.
  const { lamps, pane, window } = SCANNER;
  const [ww, wh, wz] = [window.rx * 1000, window.ry * 1000, window.z * 1000];
  sweep(
    f,
    (x, y, along) => [x, AXIS + y, along],
    [
      { at: -8, rx: 0, ry: 0, square: 2.4 },
      { at: -8, rx: 14, ry: 11, square: 2.4 },
      { at: -9, rx: 17.5, ry: 14, square: 2.4 },
      { at: -12, rx: 20.5, ry: 16.8, square: 2.5 },
      ...eased(
        [
          { at: -18, rx: 23, ry: 19.2, square: 2.6 },
          { at: -34, rx: 25.8, ry: 21.8, square: 2.7 },
          { at: -62, rx: 26.5, ry: 22.5, square: 2.7 },
          { at: -100, rx: 25, ry: 20.8, square: 2.7 },
          { at: -134, rx: 22.6, ry: 19.2, square: 2.7 },
          { at: -156, rx: 23.4, ry: 19, square: 2.8 },
          { at: -170, rx: 29.4, ry: 21.2, square: 2.9 },
          { at: -180, rx: 38, ry: 25.2, square: 3.1 },
          { at: -189, rx: 44.4, ry: 28.8, square: window.square },
        ],
        3,
      ),
      { at: wz + 6.2, rx: 46, ry: 30 },
      { at: wz + 5.6, rx: ww, ry: wh },
      { at: wz - 5.6, rx: ww, ry: wh },
      { at: wz - 6.2, rx: 46.4, ry: 30.3 },
      { at: -213, rx: 46.4, ry: 30.3 },
      { at: -213.6, rx: 45.4, ry: 29.3 },
      { at: -215.4, rx: 45.4, ry: 29.3 },
      { at: -216, rx: 46.8, ry: 30.7 },
      { at: -230, rx: 46, ry: 30 },
      { at: -235, rx: 42.5, ry: 26.5 },
      { at: -235, rx: 39, ry: 23 },
      { at: -230, rx: 37.5, ry: 21.5 },
      { at: -230, rx: 0, ry: 0 },
    ],
    56,
    window.square,
    (angle, z) => {
      const up = Math.sin(angle);
      if (z < wz + 6 && z > wz - 6) return up > -0.3 ? glass : navy;
      if (z > -213.4) return up > -0.3 ? cream : up > -0.42 ? orange : navy;
      if (z > -215.6) return orange;
      return Math.abs(z + 230) < 0.01 ? glass : navy;
    },
  );
  // Behind the front glass: one large eye between two small ones, and a bar of light under them.
  const eye = (x: number, y: number, r: number) => {
    const ring = (from: number, to: number, z: number, tint: number) => {
      sweep(
        f,
        (across, up, along) => [x + across, AXIS + y + up, along],
        [
          { at: -229, rx: from, ry: from },
          { at: z, rx: from, ry: from },
          { at: z - 0.8, rx: to, ry: to },
          { at: z - 0.8, rx: 0, ry: 0 },
        ],
        28,
        2,
        () => tint,
      );
    };
    ring(r, r - 1, -233, steel);
    ring(r - 2.4, r - 4, -233.6, navy);
    ring(r * 0.45, r * 0.3, -234, aqua);
  };
  eye(0, 3, 14);
  eye(-25, 4, 7);
  eye(25, 4, 7);
  f.part(plate(58, 3, 2, 1.5, 0.4), aqua, { at: metres([0, AXIS - 15.5, -231]), grain: 0 });

  // A dark channel along its back for the lamps.
  const [front, back] = [lamps.from * 1000 - 7, lamps.to * 1000 + 7];
  f.part(plate(11, back - front, 2.4, 5), rubber, {
    at: metres([0, spine(m((front + back) / 2)) * 1000 - 0.2, (front + back) / 2]),
    turn: [-Math.PI / 2 - SPINE, 0, 0],
    grain: 0,
  });

  // The shell runs on up the back of the pane as one fin, so that the two are a single piece.
  sweep(
    f,
    (x, y, along) => [x, along, y],
    [
      { at: 142, rx: 0, ry: 0, y: -29 },
      { at: 142, rx: 19, ry: 2, y: -29 },
      { at: 132, rx: 20, ry: 4, y: -27 },
      { at: 120, rx: 19, ry: 7.5, y: -26 },
      { at: 109, rx: 17.5, ry: 13, y: -27 },
      { at: 99, rx: 17.5, ry: 20, y: -32 },
      { at: 88, rx: 18, ry: 28, y: -38 },
    ],
    32,
    2.6,
    () => cream,
  );
  const [wide, high] = [pane.wide * 1000, pane.high * 1000];
  // The glass goes on under the picture, down to the key.
  const chin = 5;
  upon(f, plate(wide + 4.4, high + 4.4 + chin, 2.4, 6.6, 0.9), cream, [0, -chin / 2, -0.9]);
  upon(f, plate(wide + 3, high + 3 + chin, 1.6, 6, 0.5), glass, [0, -chin / 2, 1]);
  // The key under the glass, with a small light on either side of it.
  upon(f, plate(22, 2, 1.4, 1, 0.3), orange, [0, -high / 2 - 2.8, 1.5]);
  for (const side of [-1, 1])
    upon(f, plate(5, 1.4, 1.4, 0.7, 0.2), aqua, [side * 17, -high / 2 - 2.8, 1.5]);
  return finish(f, 'held-scanner');
}

/** A torch on the left cheek of the head, with a lens of its own. */
export function lampModule() {
  const f = new Forge(0);
  const [x, y] = [-56, AXIS + 1];
  sweep(
    f,
    (across, up, along) => [x + across, y + up, along],
    [
      { at: -172, rx: 0, ry: 0 },
      { at: -172, rx: 4, ry: 4 },
      { at: -175, rx: 7, ry: 7 },
      { at: -184, rx: 8.6, ry: 8.6 },
      { at: -212, rx: 9.2, ry: 9.2 },
      { at: -213, rx: 8.6, ry: 8.6 },
      { at: -216, rx: 8.6, ry: 8.6 },
      { at: -217, rx: 9.6, ry: 9.6 },
      { at: -234, rx: 10.6, ry: 10.6 },
      { at: -238, rx: 10.4, ry: 10.4 },
      { at: -239, rx: 9, ry: 9 },
      { at: -237, rx: 8, ry: 8 },
      { at: -237, rx: 0, ry: 0 },
    ],
    22,
    2,
    (_, z) => {
      if (Math.abs(z + 237) < 0.01) return aqua;
      if (z < -216.4) return navy;
      return z < -212.4 ? orange : z < -174 ? cream : navy;
    },
  );
  for (const z of [-192, -224])
    f.part(plate(12, 7, 8, 2), navy, { at: metres([x + 9, y, z]), grain: 0 });
  return finish(f, 'lamp-housing');
}

/** A cell slung under the neck, clear of the fingers. */
export function reserveModule() {
  const f = new Forge(0);
  const y = AXIS - 29;
  sweep(
    f,
    (across, up, along) => [across, y + up, along],
    [
      { at: -118, rx: 0, ry: 0 },
      { at: -118, rx: 6, ry: 5 },
      { at: -120, rx: 9.6, ry: 7.6 },
      { at: -125, rx: 11, ry: 8.6 },
      { at: -129, rx: 11, ry: 8.6 },
      { at: -130, rx: 10, ry: 7.8 },
      { at: -168, rx: 10, ry: 7.8 },
      { at: -169, rx: 11, ry: 8.6 },
      { at: -175, rx: 11, ry: 8.6 },
      { at: -181, rx: 8, ry: 6.4 },
      { at: -183, rx: 5, ry: 4 },
      { at: -183, rx: 0, ry: 0 },
    ],
    22,
    2.2,
    (_, z) => (z < -168.5 ? cream : z < -129.5 ? 0x36b4b6 : z < -124 ? orange : navy),
  );
  for (const z of [-138, -160])
    f.part(plate(10, 14, 6, 2), navy, { at: metres([0, y + 10, z]), grain: 0 });
  return finish(f, 'reserve-cell');
}
