import { Color, ExtrudeGeometry, Shape } from 'three';
import { filigree } from './filigree';

// A single batch of folded sections. All measurements from ART_DIRECTION.md,
// looking into the bay down -Z. The front edges are a little brighter than
// the reverse so the opening stays legible on approach from either side.
export function ribGeometry(far: boolean) {
  const xyz: number[] = [],
    rgb: number[] = [],
    uv: number[] = [];
  const tint = new Color();
  const detail = filigree(xyz, rgb, uv);
  function plate(side: number, profile: [number, number][], depth: number, z: number, hex: number) {
    const path = new Shape();
    for (const [i, [x, y]] of profile.entries()) {
      if (i === 0) path.moveTo(side * x, y);
      else path.lineTo(side * x, y);
    }
    path.closePath();
    const slab = new ExtrudeGeometry(path, { depth, bevelEnabled: false });
    const points = slab.getAttribute('position'),
      normal = slab.getAttribute('normal');
    for (let i = 0; i < points.count; i++) {
      const x = points.getX(i),
        y = points.getY(i),
        w = points.getZ(i) + z;
      xyz.push(x, y, w);
      tint
        .setHex(hex)
        .multiplyScalar((0.62 + 0.38 * Math.min(1, y / 1.2)) * (normal.getZ(i) < -0.5 ? 0.72 : 1));
      rgb.push(tint.r, tint.g, tint.b);
      const a = Math.abs(normal.getX(i)),
        b = Math.abs(normal.getY(i)),
        c = Math.abs(normal.getZ(i));
      uv.push((a > Math.max(b, c) ? w : x) / 2.8, (b > Math.max(a, c) ? w : y) / 2.8);
    }
    slab.dispose();
  }
  for (const side of [-1, 1]) {
    const rise = side === 1 ? 8 : 7.36;
    plate(
      side,
      [
        [3, 0],
        [4, 0],
        [3.88, rise],
        [0.5, rise - 1.13],
        [0.83, 5.81],
        [2.2, 5.22],
        [3, 3.04],
      ],
      0.72,
      -0.36,
      0x427785,
    );
    plate(
      side,
      [
        [3.04, 0],
        [3.96, 0],
        [3.89, 1.42],
        [3.06, 0.92],
      ],
      1,
      -0.5,
      0x213a49,
    );
    plate(
      side,
      [
        [3.11, 1.07],
        [3.35, 1.2],
        [3.11, 5.51],
        [0.71, rise - 1.12],
        [1.12, 5.96],
        [2.82, 5.18],
      ],
      0.12,
      0.36,
      0xb78962,
    );
    if (!far) {
      // Follow the sweep of the elbow on both faces. Return the ends of the
      // fluting before the crown so there is still daylight between the ribs.
      for (const face of [-1, 1]) {
        const z = face === 1 ? 0.446 : -0.362;
        for (let j = 0; j < 5; j++) {
          const d = j * 0.084;
          detail.sweep(
            [
              [side * (3.42 + d), 1.48 + d * 0.54, z],
              [side * (3.28 + d), 5.47 + d, z],
              [side * (2.88 + d), 5.84 + d, z],
              [side * 1.14, rise - 1.24 + d * 0.5, face * 0.36],
            ],
            0.03,
            j % 2 === 0 ? 0x9bcfc2 : 0xd18855,
            0.4,
          );
        }
        const x = 3.38 * side;
        for (let i = 0; i < 3; i++)
          detail.arc(
            x,
            4.13,
            z + face * 0.017,
            0.16 + i * 0.059,
            0.022,
            i === 1 ? 0xd18855 : 0x142f3a,
            0,
            Math.PI * 2,
            1.34,
          );
        detail.stud(x, 4.13, z - face * 0.008, 0.108, 0x82c4b2, face);
        for (let i = 0; i < 14; i++) {
          const t = (i * Math.PI) / 7;
          detail.stud(
            x + 0.214 * Math.cos(t),
            4.13 + 0.29 * Math.sin(t),
            z + 0.029 * face,
            0.024,
            0xffcd8b,
            face,
          );
        }
        for (let i = 0; i < 7; i++) {
          const y = 1.65 + 0.246 * i;
          detail.sweep(
            [
              [3.09 * side, y, face * 0.381],
              [3.39 * side, y + 0.181, z],
              [3.81 * side, y + 0.25, z],
            ],
            0.031,
            i % 3 === 0 ? 0xf2cb90 : 0x183046,
            0.35,
          );
        }
      }
      plate(
        side,
        [
          [3.46, 1.32],
          [3.84, 1.53],
          [3.78, rise - 0.12],
          [3.26, rise - 0.33],
        ],
        0.09,
        0.36,
        0x264052,
      );
      plate(
        side,
        [
          [3, 0.92],
          [3.92, 1.41],
          [3.92, 1.54],
          [3, 1.05],
        ],
        0.92,
        -0.46,
        0x9bcfc2,
      );
      plate(
        side,
        [
          [0.5, rise - 1.13],
          [3.88, rise],
          [3.86, rise - 0.2],
          [0.59, rise - 1.28],
        ],
        0.13,
        0.36,
        0xb0daca,
      );
    }
  }
  return detail.build();
}
