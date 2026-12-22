import { BufferGeometry, Color, Float32BufferAttribute } from 'three';

// The profile turns back down inside the bell. Each lip is a pale rolled
// edge above a dark throat, with narrow veins following the folds inside.
export function seaBells(deep: boolean) {
  const xyz: number[] = [],
    rgb: number[] = [],
    faces: number[] = [];
  const tint = new Color();
  const sides = 48;
  const profile = [
    [0, 0.048, 0x09162c],
    [0.18, 0.092, 0x19334a],
    [0.33, 0.074, 0x102638],
    [0.54, 0.118, 0x166077],
    [0.64, 0.194, 0x1b5967],
    [0.8, 0.31, 0x30959c],
    [0.93, 0.38, 0x50be9f],
    [0.982, 0.362, 0x96efca],
    [1, 0.336, deep ? 0xc9fff4 : 0xffe294],
    [0.977, 0.31, deep ? 0x75dbe9 : 0xf4966e],
    [0.92, 0.322, 0x267278],
    [0.8, 0.276, 0x1d475e],
    [0.68, 0.16, 0x14193c],
    [0.5, 0.065, 0x0b1624],
  ] as const;
  const stems = deep
    ? ([
        [-0.95, 0.68, 0.25],
        [0.95, 0.76, -0.2],
        [0, 1, 0],
      ] as const)
    : ([
        [-1, 0.58, -0.15],
        [1, 0.75, 0.15],
        [0, 1, 0],
      ] as const);
  for (const [x, h, z] of stems)
    for (const [level, [y, r, c]] of profile.entries()) {
      const first = xyz.length / 3;
      for (let i = 0; i < sides; i++) {
        const theta = (i * Math.PI * 2) / sides,
          a = theta + (deep ? -0.48 : 0.57) * y;
        const fold = Math.cos(theta * (deep ? 4 : 6));
        const radius = r * h * (0.89 + 0.12 * fold + 0.05 * Math.cos(3 * a + 0.84 * h));
        xyz.push(
          x * (0.074 + (deep ? 0.28 : 0.37) * y) + radius * Math.cos(a),
          h * y * (0.946 + 0.045 * fold + 0.028 * Math.sin(3 * a)),
          z * y + radius * Math.sin(a),
        );
        tint.setHex(c).multiplyScalar((0.76 + 0.24 * fold) * (0.87 + 0.13 * Math.cos(a)));
        if (fold > 0.99) tint.lerp(new Color(deep ? 0x9ffff1 : 0xffc277), 0.36 * y);
        rgb.push(tint.r, tint.g, tint.b);
        if (level) {
          const j = first + i,
            k = first + ((i + 1) % sides);
          faces.push(j - sides, j, k, j - sides, k, k - sides);
        }
      }
    }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(xyz, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(rgb, 3));
  geometry.setIndex(faces);
  return geometry;
}
