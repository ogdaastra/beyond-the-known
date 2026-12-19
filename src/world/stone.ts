import { BoxGeometry, Color, InstancedMesh, Matrix4, Vector3, type Material } from 'three';
import type { Vec3 } from '../contracts';

// Ground pivot, full dimensions in metres and yaw in radians. The lower
// fifth is buried, even on a flat surface.
export type Stone = readonly [foot: Vec3, size: Vec3, yaw: number];

/** Cut a subdivided block along its bedding planes. Shared edge vertices
 * receive identical cuts. Climbable faces retain a level crown and a flush
 * centre strip on all four sides for the controller's box sweep. */
export function cutStone(landing: boolean, full: boolean) {
  const n = full ? 4 : 2;
  const geometry = new BoxGeometry(2, 2, 2, n, 4, n);
  const positions = geometry.getAttribute('position');
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i),
      y = positions.getY(i),
      z = positions.getZ(i);
    const t = (y + 1) / 2;
    const corner = Math.max(0, Math.abs(x) + Math.abs(z) - 1.35);
    const lip = y === 0 ? 0.06 : y === 0.5 ? -0.025 : 0;
    // Undercut the upper band and bevel the crown. Keep the centre
    // flush to the climb collider and break up the exposed shoulders.
    const recess = Math.max(0, Math.abs(x) + Math.abs(z) - 1.45);
    const edge = landing
      ? 1 - recess * (0.4 + 1.4 * lip + 0.12 * t + 0.05 * x)
      : (1 - corner * 0.42) * (1 - t * t * 0.36 - lip);
    const lean = landing ? 0 : 0.32 * t;
    const crown = landing ? y : y - t * (0.25 + 0.19 * x - 0.11 * z + 0.21 * corner);
    positions.setXYZ(i, x * edge + lean, crown, z * edge);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** One draw per occupied tile. Expand only the near instances into a
 * single static collision surface, using exactly the displayed transforms. */
export function stoneBatch(sites: readonly Stone[], material: Material, full: boolean) {
  const geometry = cutStone(false, full);
  const mesh = new InstancedMesh(geometry, material, sites.length);
  mesh.name = 'basin-outcrops';
  mesh.receiveShadow = true;
  const pos = geometry.getAttribute('position');
  const index = geometry.getIndex();
  if (!index) throw new Error('Stone geometry needs indexed faces');
  const shape = full
    ? {
        kind: 'trimesh' as const,
        vertices: new Float32Array(pos.count * 3 * sites.length),
        indices: new Uint32Array(index.count * sites.length),
      }
    : undefined;
  const transform = new Matrix4();
  const point = new Vector3();
  const tint = new Color();
  for (const [i, [[x, y, z], [w, h, d], yaw]] of sites.entries()) {
    transform
      .makeRotationY(yaw)
      .scale(point.set(w / 2, h / 2, d / 2))
      .setPosition(x, y + 0.3 * h, z);
    mesh.setMatrixAt(i, transform);
    mesh.setColorAt(i, tint.setHex(y < 0 ? 0x86b2bb : 0xc6b5aa));
    if (!shape) continue;
    for (let k = 0; k < pos.count; k++)
      point
        .fromBufferAttribute(pos, k)
        .applyMatrix4(transform)
        .toArray(shape.vertices, 3 * (i * pos.count + k));
    for (let k = 0; k < index.count; k++)
      shape.indices[i * index.count + k] = index.getX(k) + i * pos.count;
  }
  return { mesh, shape };
}
