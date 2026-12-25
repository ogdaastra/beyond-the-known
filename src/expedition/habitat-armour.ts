import { Color, Matrix3, Matrix4, type BufferGeometry } from 'three';
import { Forge } from './forge';
import { around, Batch, casing, strut, type Parts } from './habitat-models';
import { shapeOf } from './habitat-shapes';

/** What a room wears so that it can stand at the bottom of everything, over its usual shape. */
type Triple = readonly [number, number, number];

const spar = 0x9fc4d4;
const brass = 0xc8a24c;
const dark = 0x1c2731;
const garnet = new Color(0x86253c);
const gilt = new Color(brass);

/** The same shell, cast in garnet: its pale plates turn red, and its orange turns to brass. */
function recast(hull: BufferGeometry): BufferGeometry {
  const cast = hull.clone();
  const colour = cast.getAttribute('color');
  const paint = new Color();
  const tone = { h: 0, s: 0, l: 0 };
  for (let i = 0; i < colour.count; i++) {
    paint.fromBufferAttribute(colour, i).getHSL(tone);
    const { l } = tone;
    const warm = paint.r > paint.b * 3;
    // Whatever shade was baked into a plate stays in it.
    if (warm) paint.copy(gilt).multiplyScalar(Math.min(1.1, paint.r / 0.8));
    else if (l > 0.3) paint.copy(garnet).multiplyScalar(0.5 + l * 0.8);
    colour.setXYZ(i, paint.r, paint.g, paint.b);
  }
  return cast;
}

/** Hoops round a passage, at these places along it. */
function hoops(f: Forge, at: readonly number[]): void {
  for (const x of at)
    f.loft(
      [
        casing(x - 0.1, 0.01),
        casing(x - 0.07, 0.13),
        casing(x + 0.07, 0.13),
        casing(x + 0.1, 0.01),
      ],
      around,
      () => spar,
    );
}

/** Ribs up every corner of a round room, over its shoulder, and bands that hold them in. */
function cage(f: Forge): void {
  // Half the length of a side, and the distance to the middle of one, at each height.
  const rings = [
    [-0.2, 2.94, 1.6],
    [1.2, 2.97, 1.62],
    [2.5, 2.96, 1.61],
    [3.02, 2.52, 1.4],
    [3.12, 0.92, 0.5],
  ] as const;
  const corners = ([y, a, c]: readonly [number, number, number]): Triple[] => [
    [a, y, c],
    [a, y, -c],
    [c, y, -a],
    [-c, y, -a],
    [-a, y, -c],
    [-a, y, c],
    [-c, y, a],
    [c, y, a],
  ];
  const levels = rings.map(corners);
  for (let i = 0; i < 8; i++) {
    for (let row = 0; row + 1 < levels.length; row++) {
      const [from, to] = [levels[row]?.[i], levels[row + 1]?.[i]];
      if (from && to) strut(f, spar, from, to, 0.17);
    }
    // Bands cross the cut corners all the way up, and the open sides only over the doors.
    for (const [row, tint] of [
      [1, brass],
      [2, dark],
      [3, brass],
    ] as const) {
      if (row === 1 && i % 2 === 0) continue;
      const [from, to] = [levels[row]?.[i], levels[row]?.[(i + 1) % 8]];
      if (from && to) strut(f, tint, from, to, 0.12);
    }
  }
}

/** Everything inside, and every lamp, is as it was. Only the outside is new. */
export function armour(shape: string, { hull, ...rest }: Parts): Parts {
  const f = new Forge();
  if (shapeOf(shape).cut) cage(f);
  else hoops(f, shape === 'airlock' ? [-1.05, -0.3, 0.5] : [-1.55, -0.02, 1.55]);
  const extra = f.buildSmooth(0);
  const cast = hull && recast(hull);
  const [still, level] = [new Matrix4(), new Matrix3()];
  const joined = new Batch().add(cast, still, level).add(extra, still, level).build();
  cast?.dispose();
  extra.dispose();
  return { ...rest, hull: joined };
}
