import {
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  LOD,
  Matrix4,
  MathUtils,
  MeshLambertMaterial,
  Vector3,
  type BufferGeometry,
  type Mesh,
} from 'three';
import type { Finish } from './coast';
import { plantGeometry } from './coastal';

const blue = new Color(0x1d4053);
const salt = new Color(0x8fd6bd);
const { smoothstep } = MathUtils;

// The tunnel has its mouth at local z = 0 and the open end at -10 m.
// Unwrap in the plane of each facet to avoid smearing the folded ceiling.
// Keep the original arrays intact for the physics service.
export function coatTunnel(shell: BufferGeometry) {
  const flat = shell.toNonIndexed();
  flat.computeVertexNormals();
  const pos = flat.getAttribute('position');
  const normal = flat.getAttribute('normal');
  const uv = new Float32BufferAttribute(new Float32Array(pos.count * 2), 2);
  const color = new Float32BufferAttribute(new Float32Array(pos.count * 3), 3);
  const tint = new Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i),
      z = pos.getZ(i);
    const nx = Math.abs(normal.getX(i)),
      ny = Math.abs(normal.getY(i)),
      nz = Math.abs(normal.getZ(i));
    const u = nx > Math.max(ny, nz) ? z : x;
    const v = ny >= Math.max(nx, nz) ? z : y;
    uv.setXY(i, u / 3.8, (v + 0.12 * u) / 3.2);
    const stripe = Math.sin(2.8 * y + 0.57 * z - 0.35 * x);
    const lip = smoothstep(Math.abs(z + 5), 1.5, 5);
    const exposure = 0.15 + 0.21 * stripe + 0.47 * lip + 0.14 * normal.getY(i);
    tint
      .copy(blue)
      .lerp(salt, MathUtils.clamp(exposure, 0, 1))
      .multiplyScalar(0.35 + 0.65 * smoothstep(y, -0.6, 1.8));
    color.setXYZ(i, tint.r, tint.g, tint.b);
  }
  flat.setAttribute('uv', uv);
  flat.setAttribute('color', color);
  shell.copy(flat);
  flat.dispose();
}

// Compact growth rooted in the two wall toes. Keep the central swim clear.
const roots = [
  [-2.28, -0.24, 1.95],
  [-2.45, 0.12, 0.88],
  [2.24, -0.45, 1.15],
  [2, 0.23, 0.62],
  [-2.3, -2.85, 1.6],
  [1.66, -3.09, 1.17],
  [1.52, -2.71, 0.57],
  [-2.13, -6.92, 1.5],
  [2.53, -7.28, 2.14],
  [2.35, -7, 0.89],
  [-2.35, -9.6, 1.7],
  [2.27, -9.88, 0.96],
] as const;

export function dressPassage(mesh: Mesh, finish?: Finish) {
  coatTunnel(mesh.geometry);
  const wall = new MeshLambertMaterial({ vertexColors: true, emissive: 0x092b39 });
  const deep = smoothstep(-mesh.position.y, 10, 20);
  wall.color.setRGB(1.3, 2.45 + deep * 3, 2.2 + deep * 1.6);
  finish?.(wall, 'cliff');
  mesh.material = wall;
  const leaf = new MeshLambertMaterial({ side: DoubleSide, vertexColors: true });
  leaf.color.setRGB(1.1, 6 + 5 * deep, 6 + 4 * deep);
  finish?.(leaf, 'vane');
  const garden = new LOD();
  garden.name = 'passage-growth';
  garden.position.z = -5;
  const transform = new Matrix4(),
    scale = new Vector3();
  const groups = [false, true].map((far) => {
    const flowers = new InstancedMesh(plantGeometry('sail', far), leaf, roots.length);
    flowers.name = far ? 'passage-reeds-far' : 'passage-reeds';
    for (const [i, [x, z, h]] of roots.entries()) {
      transform
        .makeRotationY(3.74 * i)
        .scale(scale.setScalar(h))
        .setPosition(x, -0.08, 5 + z);
      flowers.setMatrixAt(i, transform);
    }
    flowers.visible = !far;
    garden.addLevel(flowers, far ? 17 : 0, 0.12);
    return flowers;
  });
  garden.addLevel(new Group(), 38, 0.1);
  mesh.add(garden);
  return () => {
    mesh.remove(garden);
    for (const batch of groups) {
      batch.dispose();
      batch.geometry.dispose();
    }
    leaf.dispose();
    wall.dispose();
  };
}
