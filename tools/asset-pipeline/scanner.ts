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
import {
  across,
  cut,
  onFace,
  onTop,
  RAIL,
  SCANNER,
  TIP,
  TRACK,
  type Cut,
} from '../../src/player/scanner-parts';

// Millimetres round the grip, like the rest of the field kit. The tool points along −Z.
type Point = readonly [x: number, y: number, z: number];
const rubber = 0x1d2832,
  grip = 0x35464f,
  navy = 0x2b3f4e,
  cream = 0xe9e1c7,
  orange = 0xf47736,
  stud = 0x4b616c,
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

/** A point on a rounded section, from its middle. The angle starts at the right and goes up. */
function rounded(angle: number, rx: number, ry: number, square: number): readonly [number, number] {
  const bent = (n: number) => (Math.abs(n) < 1e-9 ? 0 : Math.sign(n) * Math.abs(n) ** (2 / square));
  return [rx * bent(Math.cos(angle)), ry * bent(Math.sin(angle))];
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
  /** How much further out the skin is there. */
  swell: (angle: number, along: number) => number = () => 0,
): void {
  const laid = rows.map((row) => {
    const { at, x = 0, y = 0, square: own = square } = row;
    return corners(row, own, sides).map((angle) => {
      const [across, up] = rounded(angle, row.rx, row.ry, own);
      const more = 1 + swell(angle, at) / (Math.hypot(across, up) || 1);
      return metres(place(x + across * more, y + up * more, at));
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

/** Where the middle of the handle is along the tool. */
const HANDLE = -62;
/** Down the handle: half of its width, and how far it goes to the front and to the back. */
const waist = [
  [68, 15, 25, 22],
  [56, 17.5, 24.5, 22.5],
  [44, 20, 23.5, 22],
  [32, 21.8, 24.2, 22.4],
  [18, 23, 25.6, 25],
  [2, 23.8, 26.6, 28],
  [-14, 23.6, 26.4, 28.6],
  [-28, 22.4, 25.4, 26.6],
  [-40, 22, 25.6, 25],
  [-49, 23.8, 28.4, 26],
  [-56, 27, 32.4, 29],
  [-61, 30, 35.6, 32],
] as const;
const down = [1, 2, 3].map(
  (of) => new CatmullRomCurve3(waist.map((row) => new Vector3(row[0], row[of], 0))),
);
/** One section of the handle, from 0 at its top to 1 where the foot begins. */
function slice(t: number): Required<Section> {
  const [wide, front, back] = down.map((curve) => curve.getPoint(t)) as [Vector3, Vector3, Vector3];
  const ry = (front.y + back.y) / 2;
  return { at: wide.x, rx: wide.y, ry, x: 0, y: (front.y - back.y) / 2, square: 2.3 };
}
/** How far down the handle that height is, for `slice`. */
function depth(y: number): number {
  let [above, below] = [0, 1];
  for (let i = 0; i < 24; i++) {
    const half = (above + below) / 2;
    if (slice(half).at > y) above = half;
    else below = half;
  }
  return (above + below) / 2;
}
/** 1 in the middle and 0 from `wide` on. */
const hump = (away: number, wide: number) => Math.max(0, 1 - (away / wide) ** 2) ** 2;
/** What the fingers have pressed into it: hollows for three of them, in front and on the left. */
function pressed(angle: number, y: number): number {
  const turn = ((angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  const there = hump(turn - 2, 1.95) ** 0.5;
  const ridge = [20.5, 0.3, -19.5].reduce((sum, at) => sum + hump(y - at, 9.5), 0);
  return there * hump(y + 1, 50) ** 0.3 * (3 * ridge - 1.3);
}

/** A handle shaped by a hand: hollows for the fingers, a full back for the palm, and a wide foot. */
function handle(f: Forge): void {
  const place = (x: number, y: number, along: number): Point => [x, along, HANDLE - y];
  const rows = Array.from({ length: 43 }, (_, i) => slice(i / 42));
  sweep(f, place, rows, 36, 2.3, () => grip, pressed);
  // The foot: a pale band with an orange line over it.
  const foot = (at: number, more: number): Section => ({
    at,
    rx: 30 + more,
    ry: 33.8 + more,
    y: 1.8,
  });
  sweep(
    f,
    place,
    [
      foot(-61, 0),
      foot(-61.2, 0.9),
      foot(-63, 1.1),
      foot(-63.2, 0.7),
      foot(-70, 0.9),
      foot(-70.3, 0.1),
      foot(-73, -0.6),
      foot(-75, -2.6),
      foot(-76, -6),
      { at: -76, rx: 0, ry: 0, y: 1.8 },
    ],
    44,
    2.3,
    (_, y) => (y > -63.1 ? orange : y > -70.2 ? cream : navy),
  );
  // Studs to hold on to, over the back and both cheeks.
  const [out, side, up, over] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
  const skin = (t: number, angle: number, to: Vector3) => {
    const { at, rx, ry, y, square } = slice(t);
    const [x, z] = rounded(angle, rx, ry, square);
    const more = 1 + pressed(angle, at) / Math.hypot(x, z);
    return to.set(...place(x * more, y + z * more, at));
  };
  for (let row = 0; row < 14; row++) {
    const t = depth(27 - row * 5.4);
    for (let k = -6; k <= 6; k++) {
      const angle = -Math.PI / 2 + (k + (row % 2) / 2) * 0.235;
      const at = skin(t, angle, new Vector3());
      // To the right and up over the skin, so that the two of them face outwards.
      side.subVectors(skin(t, angle - 0.02, over), at).normalize();
      up.subVectors(skin(t - 0.004, angle, over), at).normalize();
      out.crossVectors(up, side).normalize();
      const corner = (i: number, r: number, high: number): Point => {
        const a = (i / 6) * Math.PI * 2;
        over
          .copy(at)
          .addScaledVector(side, r * Math.sin(a))
          .addScaledVector(up, r * Math.cos(a));
        return metres(over.addScaledVector(out, high).toArray());
      };
      for (let i = 0; i < 6; i++)
        f.quad(
          corner(i, 2.2, -0.4),
          corner(i + 1, 2.2, -0.4),
          corner(i + 1, 1.5, 0.8),
          corner(i, 1.5, 0.8),
          [stud],
        );
      f.quad(corner(0, 1.5, 0.8), corner(1, 1.5, 0.8), corner(2, 1.5, 0.8), corner(3, 1.5, 0.8), [
        stud,
      ]);
      f.quad(corner(3, 1.5, 0.8), corner(4, 1.5, 0.8), corner(5, 1.5, 0.8), corner(0, 1.5, 0.8), [
        stud,
      ]);
    }
  }
  // The key under the first finger.
  f.part(
    rod(
      [
        [0, 58, -94],
        [0, 47, -91],
        [0, 34, -94],
      ],
      3.8,
    ),
    orange,
    { grain: 0 },
  );
}

/** The two seams, where the end of each arm is fitted on, and the bands at its tip. */
const [SEAM, BAND, NOSE] = [6.3, 8, 8.16];

/** The body: a smooth shell that opens into two arms, with a dark keel all the way round. */
function horseshoe(f: Forge): void {
  const rows: { at: number; paint: 'body' | 'seam' | 'band' | 'nose'; less: number }[] = [];
  const add = (at: number, paint: (typeof rows)[number]['paint'], less = 0) =>
    rows.push({ at, paint, less });
  // Each row paints what lies between it and the next one towards the tip.
  for (let i = 0; i <= 18; i++) add((i / 18) * (SEAM - 0.03), 'body');
  add(SEAM - 0.025, 'seam', 1);
  add(SEAM + 0.025, 'body', 1);
  add(SEAM + 0.03, 'body');
  for (const at of [6.6, 7, 7.4, 7.75]) add(at, 'body');
  add(BAND, 'band');
  add(NOSE, 'nose');
  for (const at of [8.35, 8.6, 8.8, TIP]) add(at, 'nose');
  const line = [-0.3, -0.42].flatMap((up) => [Math.asin(up), Math.PI - Math.asin(up)]);
  const turns = [
    ...Array.from({ length: 36 }, (_, i) => -Math.PI / 2 + (i / 36) * Math.PI * 2),
    ...line,
  ]
    .sort((a, b) => a - b)
    .filter((turn, i, all) => i === 0 || line.includes(turn) || turn - (all[i - 1] ?? 0) > 0.02);
  const point = (one: Cut, less: number, turn: number, ahead = 0): Point => {
    const wide = Math.hypot(one.outer[0] - one.inner[0], one.outer[1] - one.inner[1]) / 2;
    const [out, up] = rounded(turn, 1 - less / wide, 1 - less / one.high, one.square);
    const [x, y, z] = across(one, out, up);
    return metres([x, y, z - ahead]);
  };
  const body = (turn: number) => {
    const up = Math.sin(turn);
    return up > -0.3 ? cream : up > -0.42 ? orange : navy;
  };
  for (const side of [-1, 1]) {
    const skins = rows.map(({ at, less }) =>
      turns.map((turn) => point(cut(side * at), less, turn)),
    );
    // The tip is rounded off to nothing.
    const tip = cut(side * TIP);
    for (const [less, ahead] of [
      [1.8, 2.4],
      [4, 3.6],
      [6, 4],
    ] as const)
      skins.push(turns.map((turn) => point(tip, less, turn, ahead)));
    for (const [j, skin] of skins.entries()) {
      const next = skins[j + 1];
      if (!next) break;
      const { paint } = rows[j] ?? { paint: 'nose' };
      for (const [i, turn] of turns.entries()) {
        const k = (i + 1) % turns.length;
        const after = turns[k] ?? 0;
        const middle = (turn + (after < turn ? after + Math.PI * 2 : after)) / 2;
        const tint = { body: body(middle), seam: rubber, band: orange, nose: navy }[paint];
        const [a, b, c, d] = [skin[i], skin[k], next[k], next[i]];
        if (!a || !b || !c || !d) continue;
        if (side < 0) f.quad(a, b, c, d, [tint]);
        else f.quad(d, c, b, a, [tint]);
      }
    }
  }
}

/** A flat band on the body between two lines on it, let in with a dark lip. */
function band(
  f: Forge,
  from: number,
  to: number,
  steps: number,
  lines: readonly [(at: number) => Point, (at: number) => Point],
  tint: number,
  /** Which way round it is seen from. */
  facing: 1 | -1,
): void {
  const over = 0.45;
  const [a, b, along, wide, out] = Array.from({ length: 5 }, () => new Vector3()) as [
    Vector3,
    Vector3,
    Vector3,
    Vector3,
    Vector3,
  ];
  const rows = Array.from({ length: steps + 1 }, (_, i) => {
    const at = from + ((to - from) * i) / steps;
    a.set(...lines[0](at));
    b.set(...lines[1](at));
    along.set(...lines[0](at + 0.02)).sub(new Vector3(...lines[0](at - 0.02)));
    wide.subVectors(b, a);
    out.crossVectors(along, wide).normalize().multiplyScalar(facing);
    const lift = (p: Vector3, by: number): Point =>
      metres(p.clone().addScaledVector(out, by).toArray());
    return [lift(a, -1.5), lift(a, over), lift(b, over), lift(b, -1.5)] as const;
  });
  for (const [i, row] of rows.entries()) {
    const next = rows[i + 1];
    if (!next) break;
    for (const j of [0, 1, 2] as const) {
      const quad = [row[j], next[j], next[j + 1] ?? next[j], row[j + 1] ?? row[j]] as const;
      const [p, q, r, s] = facing > 0 ? quad : [quad[3], quad[2], quad[1], quad[0]];
      f.quad(p, q, r, s, [tint]);
    }
  }
}

/** A body that opens into two arms with the light between them, and a pane of glass over the hand. */
export function scanner() {
  const f = new Forge(0);
  const { pane } = SCANNER;
  handle(f);
  horseshoe(f);

  // The track on top, round the eye, and the rail inside each arm. Their lights are made in the game.
  const { near, far } = TRACK;
  const ends = TRACK.to + 0.14;
  band(f, -ends, ends, 44, [(at) => onTop(at, near), (at) => onTop(at, far)], navy, -1);
  const { up, down } = RAIL;
  for (const side of [-1, 1] as const)
    band(
      f,
      side * (RAIL.from - 0.1),
      side * (RAIL.to + 0.08),
      20,
      [(at) => onFace(at, down, -1), (at) => onFace(at, up, -1)],
      glass,
      side,
    );

  // The eye, where the arms meet.
  const ring = (from: number, to: number, back: number, front: number, tint: number) => {
    sweep(
      f,
      (x, y, along) => [x, AXIS + y, along],
      [
        { at: back, rx: from, ry: from },
        { at: front, rx: from, ry: from },
        { at: front - 1, rx: to, ry: to },
        { at: front - 1, rx: 0, ry: 0 },
      ],
      32,
      2,
      () => tint,
    );
  };
  ring(17, 16, -118, -134, navy);
  ring(14.4, 13.4, -134, -137, orange);
  ring(12.6, 11.6, -134, -138.4, navy);
  ring(9.4, 7.6, -134, -139.4, glass);
  ring(5, 3.6, -134, -140, aqua);

  // Vents in both cheeks, for whatever gets warm in there.
  for (const side of [-1, 1])
    for (let i = 0; i < 5; i++) {
      const at = 3.55 + i * 0.2;
      const lines = [0.5, 0.2, -0.1].map((high, j) => {
        const [x, y, z] = onFace(side * (at + 0.1 - j * 0.1), high, 1);
        return [x - side * 0.9, y, z] as const;
      });
      f.part(rod(lines, 1.7), rubber, { grain: 0 });
    }

  // The shell runs on up the back of the pane as one fin, so that the two are a single piece.
  sweep(
    f,
    (x, y, along) => [x, along, y],
    [
      { at: 142, rx: 0, ry: 0, y: -29 },
      { at: 142, rx: 27, ry: 2, y: -29 },
      { at: 132, rx: 28, ry: 4, y: -27 },
      { at: 120, rx: 27, ry: 7.5, y: -26 },
      { at: 109, rx: 26, ry: 13, y: -27 },
      { at: 99, rx: 26, ry: 20, y: -32 },
      { at: 88, rx: 27, ry: 28, y: -38 },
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

/** A torch under the edge of the left arm, with a lens of its own. */
export function lampModule() {
  const f = new Forge(0);
  const [x, y] = [-63, AXIS - 11];
  sweep(
    f,
    (across, up, along) => [x + across, y + up, along + 22],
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
    f.part(plate(12, 7, 8, 2), navy, { at: metres([x + 9, y, z + 22]), grain: 0 });
  return finish(f, 'lamp-housing');
}

/** A cell under the edge of the right arm, across from the torch. */
export function reserveModule() {
  const f = new Forge(0);
  const [x, y] = [64, AXIS - 12];
  sweep(
    f,
    (across, up, along) => [x + across, y + up, along - 28],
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
    f.part(plate(14, 7, 6, 2), navy, { at: metres([x - 10, y, z - 28]), grain: 0 });
  return finish(f, 'reserve-cell');
}
