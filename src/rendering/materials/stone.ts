import {
  BoxGeometry,
  type BufferGeometry,
  Color,
  InstancedMesh,
  MathUtils,
  Matrix4,
  Mesh,
  MeshLambertMaterial,
  type Object3D,
} from 'three';
import type { RenderService } from '../../contracts';
import type { Finish } from './coast';

const { smoothstep } = MathUtils;
const shale = new Color(0x475b69);
const clay = new Color(0xa16f52);
const lichen = new Color(0x82aca2);
const limestone = new Color(0xefdcb3);

/** Plain landings have no edge samples. Keep the centre of each face and
 * top elevation exact. Subdivided world geometry already has authored cuts. */
export function breakCorners(box: BoxGeometry) {
  if (box.getAttribute('position').count !== 24) return;
  box.computeBoundingBox();
  const bounds = box.boundingBox;
  if (!bounds) return;
  const { x, y, z } = bounds.max;
  const cut = new BoxGeometry(2, 2, 2, 6, 10, 6);
  const pos = cut.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i),
      v = pos.getY(i),
      w = pos.getZ(i);
    const corner = smoothstep(Math.abs(u) + Math.abs(w), 1.3, 2);
    const scar = 0.15 + 0.04 * Math.sin(v * 9 + u * 2 + w) + 0.035 * v;
    const edge = 1 - corner * scar;
    pos.setXYZ(i, x * u * edge, y * v, z * w * edge);
  }
  cut.computeVertexNormals();
  box.copy(cut);
  cut.dispose();
}

/** A compact pale cap, alternating oxide and blue-grey beds, then a shadowed foot. */
export function rockTint(
  x: number,
  y: number,
  z: number,
  height: number,
  up: number,
  target: Color,
) {
  const phase = 6.3 * y + 0.41 * x - 0.67 * z;
  const deposit = smoothstep(Math.cos(phase), 0.36, 0.96);
  target.copy(shale).lerp(clay, 0.12 + 0.45 * deposit);
  const cap = smoothstep(height, 0.68, 1);
  const green = smoothstep(Math.sin(x * 1.2 + z * 0.87 + phase * 0.3), -0.65, 0.84);
  const damp = smoothstep(up, -0.15, 0.86) * smoothstep(height, 0.37, 0.93);
  target.lerp(lichen, green * damp * 0.87);
  return target
    .lerp(limestone, 0.19 * cap + 0.26 * smoothstep(up, 0.15, 1))
    .multiplyScalar((0.48 + 0.96 * smoothstep(height, 0.14, 0.64)) * (1 - 0.35 * deposit));
}

/** The metre-scale landings are already cut and carry six separate UV islands.
 * Keep the photograph vertical through the weathered corners of each wall. */
export function landingTint(
  x: number,
  y: number,
  z: number,
  height: number,
  up: number,
  target: Color,
) {
  const bed = Math.sin(5.1 * y - 0.64 * x + 0.26 * Math.sin(z * 2 + x));
  const ledge = smoothstep(up, 0, 0.65);
  const crest = smoothstep(height, 0.82, 1);
  return target
    .copy(shale)
    .lerp(clay, 0.24 + 0.74 * smoothstep(bed, -0.72, 0.6))
    .lerp(limestone, 0.08 + 0.4 * ledge + 0.32 * crest)
    .multiplyScalar(
      (0.48 + 0.74 * smoothstep(height, 0.22, 0.85)) * (1 - 0.66 * smoothstep(-bed, 0.38, 1)),
    );
}

/** A metre of real cliff spans a whole distant buttress. Project on the
 * existing flat-face islands so the seams follow the silhouette cuts. */
export function horizonView(
  render: Pick<RenderService, 'add' | 'remove'>,
  finish?: Finish,
): Pick<RenderService, 'add' | 'remove'> {
  const coated = new Set<MeshLambertMaterial>();
  return {
    add(object, layer) {
      if (object instanceof Mesh && object.material instanceof MeshLambertMaterial) {
        const { geometry, material } = object as Mesh<BufferGeometry, MeshLambertMaterial>;
        if (!coated.has(material)) {
          coated.add(material);
          finish?.(material, 'cliff');
        }
        const uv = geometry.getAttribute('uv');
        const pos = geometry.getAttribute('position');
        const normal = geometry.getAttribute('normal');
        const colors = geometry.getAttribute('color');
        const shade = new Color();
        const west = object.name === 'basin-horizon-fins';
        for (let i = 0; i < pos.count; i++) {
          const y = pos.getY(i);
          const u = uv.getX(i),
            v = uv.getY(i);
          uv.setXY(i, u * 0.15, v * 0.21 + 0.025 * u);
          const sunward = smoothstep(-normal.getX(i), -0.38, 0.97);
          const exposure = smoothstep(y, 10, 52);
          shade
            .fromBufferAttribute(colors, i)
            .lerp(limestone, (0.012 + 0.68 * sunward ** 2) * exposure)
            .multiplyScalar(0.47 + exposure * 1.7);
          if (west) {
            // Keep a blue shadow on the broad face. Pick out the narrow
            // sunward cut strongly enough to survive the long fog path.
            const rim = smoothstep(-normal.getX(i), 0.33, 0.86);
            shade.lerp(shale, 0.42).multiplyScalar(0.22);
            shade.lerp(lichen, exposure * 0.16);
            shade.lerp(limestone, exposure * rim).multiplyScalar(1 + 5.4 * rim);
          }
          colors.setXYZ(i, shade.r, shade.g, shade.b);
        }
      }
      render.add(object, layer);
    },
    remove(object) {
      render.remove(object);
    },
  };
}

interface Contact {
  x: number;
  z: number;
  rx: number;
  rz: number;
}
function footprints(mesh: Mesh) {
  const contacts: Contact[] = [];
  mesh.geometry.computeBoundingBox();
  const box = mesh.geometry.boundingBox;
  if (!box) return contacts;
  const matrix = new Matrix4();
  const instances = mesh instanceof InstancedMesh ? mesh : null;
  for (let i = 0; i < (instances?.count ?? 1); i++) {
    instances?.getMatrixAt(i, matrix);
    const m = matrix.elements;
    const w = (box.max.x - box.min.x) * 0.5;
    const d = (box.max.z - box.min.z) * 0.5;
    // Project half axes into XZ. The penumbra is at least one terrain sample wide.
    const rx = Math.hypot(m[0] * w, m[8] * d) + 1.65;
    const rz = Math.hypot(m[2] * w, m[10] * d) + 1.65;
    contacts.push({
      x: mesh.position.x + m[12] + 0.25 * rx,
      z: mesh.position.z + m[14] + 0.125 * rz,
      rx,
      rz,
    });
  }
  return contacts;
}

// Bake broad contact shade into the existing terrain colour attribute on load.
// All resident tiles use the same world-space spots, including both sides of a seam.
export function createRockShade() {
  const ground = new Map<Object3D, () => void>();
  const stones = new Map<Object3D, Contact[]>();
  function refresh() {
    for (const paint of ground.values()) paint();
  }
  return {
    add(mesh: Mesh, rock: boolean) {
      if (rock) {
        stones.set(mesh, footprints(mesh));
        refresh();
        return;
      }
      const pos = mesh.geometry.getAttribute('position');
      const color = mesh.geometry.getAttribute('color');
      const original = color.array.slice();
      const encode = color.normalized ? Math.round : (value: number) => value;
      const shade = new Float32Array(pos.count);
      mesh.geometry.computeBoundingBox();
      const bounds = mesh.geometry.boundingBox;
      if (!bounds) return;
      const ox = mesh.position.x,
        oz = mesh.position.z;
      function paint() {
        if (!bounds) return;
        shade.fill(0);
        for (const spots of stones.values())
          for (const spot of spots) {
            const x = spot.x - ox,
              z = spot.z - oz;
            if (
              x + spot.rx < bounds.min.x ||
              x - spot.rx > bounds.max.x ||
              z + spot.rz < bounds.min.z ||
              z - spot.rz > bounds.max.z
            )
              continue;
            for (let i = 0; i < pos.count; i++) {
              const dx = (pos.getX(i) - x) / spot.rx;
              if (Math.abs(dx) >= 1) continue;
              const dz = (pos.getZ(i) - z) / spot.rz;
              const falloff = 1 - dx * dx - dz * dz;
              if (falloff > 0) shade[i] = Math.max(shade[i] ?? 0, falloff * falloff);
            }
          }
        for (let i = 0; i < pos.count; i++) {
          const s = shade[i] ?? 0;
          // Bake from the unshaded sample every time so replacement never compounds the shade.
          const j = i * 3;
          color.array[j] = encode((original[j] ?? 0) * (1 - 0.76 * s));
          color.array[j + 1] = encode((original[j + 1] ?? 0) * (1 - 0.68 * s));
          color.array[j + 2] = encode((original[j + 2] ?? 0) * (1 - 0.5 * s));
        }
        color.needsUpdate = true;
      }
      ground.set(mesh, paint);
      if (stones.size) paint();
    },
    remove(mesh: Object3D) {
      ground.delete(mesh);
      if (stones.delete(mesh)) refresh();
    },
  };
}
