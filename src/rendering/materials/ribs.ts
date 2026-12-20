import { BufferGeometry, Color, ExtrudeGeometry, Float32BufferAttribute, Shape } from 'three';

// A single batch of folded sections. All measurements from ART_DIRECTION.md,
// looking into the bay down -Z. The front edges are a little brighter than
// the reverse so the opening stays legible on approach from either side.
export function ribGeometry(far: boolean) {
  const xyz: number[] = [],
    rgb: number[] = [],
    uv: number[] = [];
  const tint = new Color();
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
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(xyz, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geometry.setAttribute('color', new Float32BufferAttribute(rgb, 3));
  geometry.computeVertexNormals();
  return geometry;
}
