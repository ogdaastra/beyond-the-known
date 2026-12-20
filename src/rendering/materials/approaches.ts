import { type BufferGeometry, Color, MathUtils } from 'three';
import type { Vec3 } from '../../contracts';

const patina = new Color(0x415c60);
const salt = new Color(0xf1dab2);
const { smoothstep } = MathUtils;

/** At each base the shaded side extends towards the north-east and
 * a wind-scoured apron extends back towards the walked approach. */
export function weatherAprons(
  anchors: readonly { id: string; position: Vec3; yawDegrees: number }[],
) {
  const marks = anchors
    .filter((a) => a.id.startsWith('basin_site_') && a.position[1] >= 0)
    .map((site) => {
      const t = (site.yawDegrees * Math.PI) / 180;
      const [x, y, z] = site.position;
      return { x, y, z, dx: Math.sin(t), dz: Math.cos(t), width: y > 9 ? 1.65 : 1 };
    });
  return (x: number, y: number, z: number, up: number, tint: Color) => {
    if (up < 0.56 || y < 0.03 || z < -100) return;
    for (const mark of marks) {
      const u = (x - mark.x) / mark.width,
        v = (z - mark.z) / mark.width;
      if (Math.abs(u) > 9 || Math.abs(v) > 9 || Math.abs(y - mark.y) > 5) continue;
      const across = u * mark.dz - v * mark.dx;
      const along = u * mark.dx + v * mark.dz;
      const slip = 0.37 * Math.sin(v * 1.25 + u * 0.71);
      const apron = 1 - smoothstep((across + slip) ** 2 * 1.5 + (along - 1.9) ** 2 * 0.54, 5, 24);
      const contact = 1 - smoothstep((u - 0.62) ** 2 * 0.67 + (v - 0.31) ** 2, 1.4, 9);
      const amount = smoothstep(up, 0.56, 0.96) * smoothstep(y, 0, 0.6);
      tint.lerp(salt, amount * apron * 0.8).lerp(patina, amount * contact * 0.85);
    }
  };
}

// The cross-slope drops 1.7 m beneath the outer end. Extend just the buried
// skirt and preserve the content pivot, stone tops and opening. The incoming
// geometry is leased and must not be edited.
export function seatOverlook(source: BufferGeometry) {
  const body = source.clone();
  const points = body.getAttribute('position');
  const normal = body.getAttribute('normal');
  const uv = body.getAttribute('uv');
  const depth = 2.25;
  for (let i = 0; i < points.count; i++) {
    if (points.getY(i) !== 0) continue;
    points.setY(i, -depth);
    if (Math.abs(normal.getY(i)) < 0.8) uv.setY(i, uv.getY(i) - depth / 2.6);
  }
  body.computeVertexNormals();
  body.computeBoundingBox();
  body.computeBoundingSphere();
  return body;
}
