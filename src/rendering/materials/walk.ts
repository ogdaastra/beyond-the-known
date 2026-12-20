import { BufferAttribute, Color, MathUtils, type BufferGeometry } from 'three';

const chalk = new Color(0xffde9c);
const oxide = new Color(0x87482f);
const { smoothstep } = MathUtils;

// Trace A2's outer walk survey in FOCUS.md, in metres. Clip each segment
// to a narrow brush so most samples can skip the distance calculation.
const route = [
  [-58, 70],
  [-40, 76],
  [-26, 80],
  [16, 80],
  [54, 80],
  [64, 64],
  [62, 48],
  [55, 32],
  [58, 14],
  [58, 4],
  [60, -56],
  [62, -78],
  [16, -80],
  [16, 12],
] as const;
const cuts = route.slice(1).map(([x, z], i) => {
  const a = route[i];
  if (!a) throw new Error('Broken walk survey');
  const dx = x - a[0],
    dz = z - a[1];
  return {
    x,
    z,
    dx,
    dz,
    inv: 1 / (dx * dx + dz * dz),
    minX: Math.min(a[0], x) - 4,
    maxX: Math.max(a[0], x) + 4,
    minZ: Math.min(a[1], z) - 4,
    maxZ: Math.max(a[1], z) + 4,
  };
});

/** Only the upper, dry surface holds a warm scuff between darker banks.
 * Compute from absolute XZ so crossing a streamed seam does not restart the stroke. */
export function outerWear(x: number, y: number, z: number, up: number, tint: Color) {
  if (y < 0.5 || up < 0.75 || x < -62 || x > 68 || z < -84 || z > 84) return;
  let d2 = 16;
  for (const s of cuts) {
    if (x < s.minX || x > s.maxX || z < s.minZ || z > s.maxZ) continue;
    const u = x - s.x,
      v = z - s.z;
    const t = MathUtils.clamp(-(u * s.dx + v * s.dz) * s.inv, 0, 1);
    d2 = Math.min(d2, (u + t * s.dx) ** 2 + (v + t * s.dz) ** 2);
  }
  if (d2 >= 16) return;
  const sweep = Math.sin(x * 0.33 + z * 0.24) * Math.cos(z * 0.9 - x * 0.18);
  const width = 1.75 + 0.38 * sweep;
  const distance = Math.sqrt(d2) / width;
  const wear = smoothstep(y, 0.5, 2.5) * smoothstep(up, 0.75, 0.98) * (0.76 + 0.22 * sweep);
  tint
    .lerp(oxide, wear * 0.68 * (1 - smoothstep(distance, 1.08, 1.8)))
    .lerp(chalk, wear * 0.84 * (1 - smoothstep(distance, 0.28, 1.08)));
}

/** A single oblique photograph follows the existing translucent survey ribbon.
 * Keep its original edge fade and metre-accurate ground fit. */
export function trailWear(geometry: BufferGeometry) {
  const pos = geometry.getAttribute('position');
  const rgba = geometry.getAttribute('color');
  const uv = new BufferAttribute(new Float32Array(pos.count * 2), 2);
  const pigment = new Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      z = pos.getZ(i);
    const u = (x - 0.34 * z) / 2.7,
      v = (z + 0.34 * x) / 2.7;
    uv.setXY(i, u, v);
    const scuff = 0.5 + 0.5 * Math.sin(5.3 * x - 1.14 * z + Math.sin(0.8 * z));
    pigment.fromBufferAttribute(rgba, i).lerp(chalk, 0.22 * scuff);
    rgba.setXYZW(
      i,
      pigment.r,
      pigment.g,
      pigment.b,
      Math.min(0.91, rgba.getW(i) * (1.28 + 0.31 * scuff)),
    );
  }
  geometry.setAttribute('uv', uv);
}
