import type { BufferGeometry } from 'three';
import { bump, dye, Flesh, flowing, soft, threaded, type Ring } from './flesh';

type Triple = readonly [number, number, number];
const { abs, cos, floor, max, PI, sign, sin } = Math;
const TURN = PI * 2;
const ring = (z: number, half: number, low: number, high: number): Ring => ({
  ...{ z, half, low, high },
});

/** Metres from the edge of one plate to the edge of the next, and how far back its sides are swept. */
const PLATE = 0.066;
const SWEPT = 0.055;
/** The front edge of the first plate behind its head. */
const NAPE = 0.172;

const IRON = 0x4b3a3a;
const RUST = 0x8a5a40;

/** Grates at plating: an iron-coloured shell of plates, 62 cm long, with a file underneath. */
export function rasp(): BufferGeometry {
  const rings = flowing(
    [
      ring(0.274, 0.001, -0.002, -0.001),
      ring(0.273, 0.018, -0.014, 0.012),
      ring(0.268, 0.052, -0.026, 0.028),
      ring(0.248, 0.107, -0.036, 0.062),
      ring(0.2, 0.152, -0.044, 0.095),
      ring(0.12, 0.18, -0.048, 0.122),
      ring(0.02, 0.187, -0.05, 0.132),
      ring(-0.08, 0.166, -0.046, 0.118),
      ring(-0.18, 0.118, -0.036, 0.084),
      ring(-0.27, 0.064, -0.022, 0.046),
      ring(-0.33, 0.026, -0.01, 0.02),
      ring(-0.35, 0.001, 0.001, 0.002),
    ],
    PLATE / 9,
  );
  const last = rings.length - 1;
  /** Which plate a place on its back belongs to, and how far down that plate it is. */
  const plate = (z: number): readonly [number, number] => {
    const at = (NAPE - z) / PLATE;
    return at < 0 ? [-1, 0.5] : [floor(at), at - floor(at)];
  };
  const flesh = new Flesh().patch(
    last,
    44,
    (u, v) => {
      const { z, half, low, high } = rings[Math.round(u * last)] ?? ring(0, 0, 0, 0);
      const a = v * TURN;
      const [c, s] = [cos(a), sin(a)];
      const [n, t] = plate(z);
      // Each plate stands out furthest at its back edge, where it lies over the one behind it.
      const lift = n < 0 ? 0 : 0.0125 * t ** 1.6 * soft(z, -0.34, -0.24) * soft(s, -0.25, 0.1);
      // A low keel, one worn knuckle to a plate.
      const keel = n < 0 ? 0 : 0.016 * sin(PI * t) ** 0.8 * bump(c, 0, 0.17) * soft(s, 0, 0.5);
      const teeth = s < -0.3 ? 0.005 * (0.5 + 0.5 * cos(z * 190)) * soft(z, 0.25, 0.2) : 0;
      // Its sides are drawn out into a rim, as on a tile.
      const rim = 0.016 * bump(s, -0.1, 0.2) * soft(abs(z), 0.26, 0.18);
      // Its head is one shield, with a brow over the pits and a lip turned down in front.
      const brow = 0.009 * bump(z, 0.2, 0.013) * soft(s, 0.05, 0.4);
      const nose = 0.012 * soft(z, 0.232, 0.262) * bump(s, 0.15, 0.4) * soft(half, 0, 0.05);
      const back = SWEPT * c * c * soft(z, 0.27, 0.12) * soft(z, -0.35, -0.2);
      return [
        c * (half + lift + rim + nose),
        (low + high) / 2 + ((high - low) / 2) * s + lift * max(0, s) + keel + brow - teeth * s,
        z - back + nose,
      ];
    },
    (u, v) => {
      const { z } = rings[Math.round(u * last)] ?? ring(0, 0, 0, 0);
      const s = sin(v * TURN);
      const c = cos(v * TURN);
      if (s < -0.22) {
        const tooth = soft(cos(z * 190), -0.2, 0.7) * soft(abs(c), 0.9, 0.6);
        return [dye(0x3a2826, 0xd6c4a6, tooth * soft(z, 0.25, 0.2)), 0.04];
      }
      const [n, t] = plate(z);
      const worn = dye(IRON, 0x6d4a3d, soft(s, 0.1, 0.9));
      if (n < 0) {
        const under = bump(z, 0.222, 0.01) * soft(s, 0, 0.4);
        const over = bump(z, 0.2, 0.011) * soft(s, 0, 0.4);
        const lip = bump(z, 0.262, 0.012);
        return [dye(dye(worn, 0x241a1c, 0.8 * under), 0xb08a68, max(0.6 * over, 0.45 * lip)), 0];
      }
      const years = 0.5 + 0.5 * sin(t * 31 + 2 * sin(c * 5 + n));
      const edge = soft(t, 0.8, 0.95) * (0.65 + 0.35 * sin(c * 7 + n * 2));
      const knuckle = bump(c, 0, 0.13) * sin(PI * t);
      const tint = dye(dye(worn, 0x33282b, 0.35 * years), 0xb08a68, max(0.75 * edge, knuckle));
      // It is hot inside, and that shows in the cracks between its plates and nowhere else.
      const crack = soft(t, 0.13, 0.02) * soft(s, -0.2, 0.05) * soft(z, -0.24, -0.1);
      return [dye(tint, 0x1c1013, crack), 0.9 * crack * soft(abs(c), 0.12, 0.75)];
    },
    { closed: true },
  );
  flesh.grows(0.012);
  let limb = 1;
  for (const [z, long] of [
    [0.13, 1],
    [0.0, 1.08],
    [-0.12, 0.92],
  ] as const)
    for (const side of [-1, 1]) {
      const at = (x: number, y: number, on: number): Triple => [side * x * long, y, z + on];
      flesh.tube(
        threaded(
          [
            at(0.09, 0.022, -0.014),
            at(0.172, 0.018, 0.006),
            at(0.235, 0.03, 0.02),
            at(0.285, 0.008, 0.026),
            at(0.306, -0.045, 0.018),
            at(0.292, -0.092, 0.004),
            at(0.262, -0.112, -0.008),
          ],
          4,
        ),
        // Two swollen joints, and a hook that is drawn out to a point.
        (t) =>
          0.0205 * (1 - t) ** 0.75 +
          0.0008 +
          0.005 * bump(t, 0.36, 0.06) +
          0.0045 * bump(t, 0.62, 0.05),
        ...[10, limb++],
        (t) => [
          dye(
            dye(0x5d4540, 0x3a2b2c, bump(t, 0.42, 0.04) + bump(t, 0.68, 0.04)),
            0xe3cfaa,
            soft(t, 0.7, 0.85),
          ),
          0.03,
        ],
      );
    }
  // It has no eyes to speak of. Two pits feel the hum of a motor instead.
  const pit: readonly (readonly [out: number, up: number, tint: number, glow: number])[] = [
    [2.1, -0.4, RUST, 0],
    [1.6, 0.5, RUST, 0],
    [1.22, 1.0, 0xa07858, 0],
    [0.95, 0.98, 0x3c2526, 0],
    [0.76, 0.74, 0x120809, 0],
    [0.4, 0.62, 0x0c0708, 0.12],
    [0, 0.6, 0x0c0708, 0.5],
  ];
  for (const side of [-1, 1]) {
    const [ox, oy, oz] = [side * 0.5, 0.52, 0.69];
    const flat = Math.hypot(ox, oz);
    const [fx, fz] = [oz / flat, -ox / flat];
    const [ux, uy, uz] = [oy * fz, oz * fx - ox * fz, -oy * fx];
    const size = 0.0165;
    flesh.patch(
      pit.length - 1,
      16,
      (u, v) => {
        const [out, up] = pit[Math.round(u * (pit.length - 1))] ?? [0, 0];
        const [h, w] = [sin(v * TURN) * out * size * 0.85, cos(v * TURN) * out * size * 1.25];
        const e = up * size;
        const way = -sign(uy);
        return [
          side * 0.062 + ox * e + ux * h * way + fx * w,
          0.052 + oy * e + uy * h * way,
          0.245 + oz * e + uz * h * way + fz * w,
        ];
      },
      (u) => {
        const [, , tint, glow] = pit[Math.round(u * (pit.length - 1))] ?? [0, 0, 0, 0];
        return [tint, glow];
      },
      { closed: true },
    );
  }
  return flesh.build();
}
