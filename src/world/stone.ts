import { BoxGeometry, Color, InstancedMesh, Matrix4, Vector3, type Material } from 'three';
import type { Vec3 } from '../contracts';

// Ground pivot, full dimensions in metres and yaw in radians. The lower
// fifth is buried, even on a flat surface.
export type Stone = readonly [foot: Vec3, size: Vec3, yaw: number];

// Weathered bedding planes. Deep seams alternate with shallow shelves. Keep the
// centre of each wall flush with its box and the middle of the crown flat.
function landingStone(full: boolean) {
  const n = full ? 24 : 6;
  const layers = full ? 48 : 6;
  const geometry = new BoxGeometry(2, 2, 2, n, layers, n);
  const pos = geometry.getAttribute('position');
  const cuts = [0, 0.01, 0.075, 0.02, 0.005, 0.105, 0.045, 0.01, 0.125, 0.035, 0.015, 0.09, 0];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i),
      z = pos.getZ(i);
    const bed = (1 + y) * 6;
    const row = Math.floor(bed);
    const lip = (cuts[row] ?? 0) * (1 - bed + row) + (cuts[row + 1] ?? 0) * (bed - row);
    const corner = Math.max(0, Math.abs(x) + Math.abs(z) - 1.5);
    const r = Math.max(Math.abs(x), Math.abs(z));
    const rim = Math.max(0, (r - 0.75) * 4);
    const flank = Math.max(
      0,
      Math.min(1, (Math.min(Math.abs(x), Math.abs(z)) - (full ? 0.25 : 0.334)) * 2.3),
    );
    const inset = flank * (lip + 0.015 * (x - z + 2)) + corner * (0.28 + 0.065 * x + 0.05 * y);
    const cleave = full
      ? 0.036 * Math.sin(y * 32 + 1.4 * x + 2 * z) * Math.cos(5 * x - 7 * z) -
        0.048 * Math.max(0, Math.cos(11 * x + 3 * y - 9 * z)) ** 8
      : 0;
    const shelf = 1 - inset + cleave * flank * rim * Math.min(1, (1 - Math.abs(y)) * 4);
    const tilt = (0.085 * x - 0.065 * z) * Math.min(1, (1 - Math.abs(y)) * 2);
    const bevel = Math.max(0, 4 * y - 3) * rim * (0.03 + 0.045 * flank + 0.06 * corner);
    pos.setXYZ(i, x * shelf, y + tilt - bevel, z * shelf);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** Cut a subdivided block along its bedding planes. Shared edge vertices
 * receive identical cuts. Climbable faces retain a level crown and a flush
 * centre strip on all four sides for the controller's box sweep. */
export function cutStone(landing: boolean, full: boolean) {
  if (landing) return landingStone(full);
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
    const edge = (1 - corner * 0.42) * (1 - t * t * 0.36 - lip);
    const lean = 0.32 * t;
    const crown = y - t * (0.25 + 0.19 * x - 0.11 * z + 0.21 * corner);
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
