import {
  BufferGeometry,
  CatmullRomCurve3,
  ExtrudeGeometry,
  Float32BufferAttribute,
  LatheGeometry,
  Shape,
  TubeGeometry,
  Vector2,
  Vector3,
} from 'three';
import { Forge } from '../../src/expedition/forge';
import { SCANNER, SPINE, spine } from '../../src/player/scanner-parts';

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
  const bent = (n: number) => (Math.abs(n) < 1e-9 ? 0 : Math.sign(n) * Math.abs(n) ** (2 / square));
  const point = ({ at, rx, ry, x = 0, y = 0 }: Section, i: number): Point => {
    const angle = (i / sides) * Math.PI * 2;
    return metres(place(x + rx * bent(Math.cos(angle)), y + ry * bent(Math.sin(angle)), at));
  };
  // Which way round the corners go, for the outside of it to be the side that is seen.
  const [o, a, b, c] = [place(0, 0, 0), place(1, 0, 0), place(0, 1, 0), place(0, 0, 1)].map(
    (p) => new Vector3(...p),
  ) as [Vector3, Vector3, Vector3, Vector3];
  const mirrored = a.sub(o).cross(b.sub(o)).dot(c.sub(o)) < 0;
  for (const [j, row] of rows.entries()) {
    const next = rows[j + 1];
    if (!next) break;
    for (let i = 0; i < sides; i++) {
      const tint = paint(((i + 0.5) / sides) * Math.PI * 2, (row.at + next.at) / 2);
      const [k, l] = mirrored ? [i, i + 1] : [i + 1, i];
      f.quad(point(row, k), point(row, l), point(next, l), point(next, k), [tint]);
    }
  }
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

/** A band that is turned on a lathe round the line of the tool. */
function band(profile: readonly (readonly [radius: number, along: number])[], sides: number) {
  const points = profile.map(([r, z]) => new Vector2(m(r), m(z)));
  return new LatheGeometry(points, sides).rotateX(Math.PI / 2);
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
const plain = { grain: 0 } as const;

/** Smooth over the bends, and without the faces that closed up to nothing at the end of a sweep. */
function finish(f: Forge, node: string) {
  const whole = f.buildSmooth(0);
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

/** A wand with a pane of glass over the hand, and a ring at its tip for the light to go through. */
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

  // The body is no thicker than a torch: a pale shell over a dark keel, and one fine line between.
  sweep(
    f,
    (x, y, along) => [x, AXIS + y, along],
    [
      { at: -9, rx: 0, ry: 0 },
      { at: -9, rx: 9, ry: 8 },
      { at: -11, rx: 12, ry: 11 },
      { at: -17, rx: 14.4, ry: 13.4 },
      { at: -34, rx: 16.6, ry: 15.6 },
      { at: -62, rx: 17, ry: 16 },
      { at: -110, rx: 14.8, ry: 14 },
      { at: -160, rx: 12, ry: 11.5 },
      { at: -186, rx: 10.8, ry: 10.5 },
      { at: -188, rx: 9.6, ry: 9.3 },
      { at: -190, rx: 9.6, ry: 9.3 },
      { at: -192, rx: 10.4, ry: 10.1 },
      { at: -203, rx: 9.6, ry: 9.4 },
      { at: -206, rx: 7.6, ry: 7.4 },
      { at: -204, rx: 6.6, ry: 6.4 },
      { at: -204, rx: 0, ry: 0 },
    ],
    40,
    2.4,
    (angle, z) => {
      if (z < -203.5) return z > -204.5 ? aqua : steel;
      if (z < -186) return z > -191 ? orange : navy;
      const up = Math.sin(angle);
      return up > -0.1 ? cream : up > -0.24 ? orange : navy;
    },
  );

  // A dark channel along its back for the lamps.
  const { lamps, ring, pane } = SCANNER;
  const [front, back] = [lamps.from * 1000 - 7, lamps.to * 1000 + 7];
  f.part(plate(7.4, back - front, 2.2, 3.6), rubber, {
    at: metres([0, spine(m((front + back) / 2)) * 1000 - 0.2, (front + back) / 2]),
    turn: [-Math.PI / 2 - SPINE, 0, 0],
    grain: 0,
  });

  // The ring: a thin hoop, dark inside, that two slim arms carry in front of the lens.
  const [r, z] = [ring.radius * 1000, ring.z * 1000];
  f.part(
    band(
      [
        [r + 1.2, z + 5],
        [r + 3.4, z + 5],
        [r + 4.4, z + 4],
        [r + 4.4, z - 4],
        [r + 3.4, z - 5],
        [r + 1.2, z - 5],
      ],
      64,
    ).translate(0, m(AXIS), 0),
    cream,
    plain,
  );
  f.part(
    band(
      [
        [r + 1.2, z - 5],
        [r + 0.4, z - 4],
        [r + 0.4, z + 4],
        [r + 1.2, z + 5],
      ],
      64,
    ).translate(0, m(AXIS), 0),
    navy,
    plain,
  );
  for (const side of [-1, 1])
    f.part(
      rod(
        [
          [side * 7, AXIS + 1, -126],
          [side * 11.2, AXIS + 1, -164],
          [side * 14.5, AXIS + 1, -190],
          [side * 22, AXIS + 1, -208],
          [side * (r + 2), AXIS + 1, z + 1],
        ],
        1.9,
        2.1,
      ),
      cream,
      plain,
    );

  // The shell runs on up the back of the pane as one fin, so that the two are a single piece.
  sweep(
    f,
    (x, y, along) => [x, along, y],
    [
      { at: 134, rx: 0, ry: 0, y: -30 },
      { at: 134, rx: 13, ry: 2, y: -30 },
      { at: 124, rx: 14, ry: 4, y: -28 },
      { at: 112, rx: 13, ry: 7, y: -26 },
      { at: 100, rx: 11.5, ry: 12, y: -27 },
      { at: 90, rx: 11.5, ry: 18, y: -32 },
      { at: 80, rx: 12, ry: 25, y: -37 },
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

/** A slim torch along the left of the body. Its light has a lens of its own. */
export function lampModule() {
  const f = new Forge(0);
  const [x, y] = [-24.5, AXIS - 1];
  sweep(
    f,
    (across, up, along) => [x + across, y + up, along],
    [
      { at: -92, rx: 0, ry: 0 },
      { at: -92, rx: 3.4, ry: 3.4 },
      { at: -95, rx: 5.4, ry: 5.4 },
      { at: -104, rx: 6.4, ry: 6.4 },
      { at: -150, rx: 7, ry: 7 },
      { at: -152, rx: 7.6, ry: 7.6 },
      { at: -155, rx: 7.6, ry: 7.6 },
      { at: -157, rx: 7.2, ry: 7.2 },
      { at: -172, rx: 8.6, ry: 8.6 },
      { at: -180, rx: 8.8, ry: 8.8 },
      { at: -181, rx: 7.6, ry: 7.6 },
      { at: -179, rx: 6.8, ry: 6.8 },
      { at: -179, rx: 0, ry: 0 },
    ],
    20,
    2,
    (_, z) =>
      z < -178.9 && z > -179.1
        ? aqua
        : z < -156
          ? navy
          : z < -151
            ? orange
            : z < -95
              ? cream
              : navy,
  );
  for (const z of [-112, -140])
    f.part(plate(16, 5, 7, 2), navy, { at: metres([x + 9, y, z]), grain: 0 });
  return finish(f, 'lamp-housing');
}

/** A thin cell slung under the front of the body, clear of the fingers. */
export function reserveModule() {
  const f = new Forge(0);
  const y = AXIS - 25;
  sweep(
    f,
    (across, up, along) => [across, y + up, along],
    [
      { at: -116, rx: 0, ry: 0 },
      { at: -116, rx: 4, ry: 4 },
      { at: -118, rx: 6.6, ry: 6.6 },
      { at: -122, rx: 7.6, ry: 7.6 },
      { at: -126, rx: 7.6, ry: 7.6 },
      { at: -127, rx: 7, ry: 7 },
      { at: -166, rx: 7, ry: 7 },
      { at: -167, rx: 7.6, ry: 7.6 },
      { at: -172, rx: 7.6, ry: 7.6 },
      { at: -178, rx: 5.4, ry: 5.4 },
      { at: -180, rx: 3, ry: 3 },
      { at: -180, rx: 0, ry: 0 },
    ],
    20,
    2,
    (_, z) => (z < -166.5 ? cream : z < -126.5 ? 0x36b4b6 : z < -121 ? orange : navy),
  );
  for (const z of [-134, -159])
    f.part(plate(7, 15, 6, 2), navy, { at: metres([0, y + 11, z]), grain: 0 });
  return finish(f, 'reserve-cell');
}
