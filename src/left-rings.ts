import {
  Color,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  Vector3,
  type BufferGeometry,
} from 'three';
import type { GameServices } from './contracts';

const { cos, hypot, PI, sin } = Math;

/** A place where the sea has stood open, on XZ. */
export type Ringed = readonly [x: number, z: number];

/** The most of them that are kept, and stones in each. */
export const KEPT = 12;
const EACH = 236;
/** Metres from the middle, stones, how wide those are, and how far out of line. */
const rows = [
  [3.1, 30, 0.085, 0.05],
  [5.2, 48, 0.11, 0.07],
  [7.9, 66, 0.15, 0.1],
  [11.4, 92, 0.2, 0.16],
] as const;
/** Shell, bone, slate and rust: whatever lies about down here. */
const tints = [0xe9e0cf, 0xd8cdbb, 0xb9b7ac, 0x8d8f8c, 0xb58a72, 0xf1ece2] as const;

/** From 0 to 1, and always the same for the same place and stone. */
function lot(x: number, z: number, i: number): number {
  const v = sin(x * 12.9898 + z * 78.233 + i * 37.719) * 43758.5453;
  return v - Math.floor(v);
}

/** A stone that the sea has rolled for a long time. */
function pebble(): BufferGeometry {
  const stone = new IcosahedronGeometry(1, 2);
  const at = stone.getAttribute('position');
  const point = new Vector3();
  for (let i = 0; i < at.count; i++) {
    point.fromBufferAttribute(at, i);
    const lump = 1 + 0.1 * sin(point.x * 3 + 1) + 0.08 * sin(point.z * 4 + point.x * 2);
    at.setXYZ(i, point.x * lump * 1.15, point.y * 0.5 * lump, point.z * lump * 0.86);
  }
  stone.computeVertexNormals();
  return stone;
}

/**
 * What the sea leaves where it has stood open: every loose stone and shell for metres round lies in
 * rings, the small ones inside, as sand does on a plate that somebody sounds. They stay for good.
 */
export class LeftRings {
  readonly places: Ringed[] = [];
  private readonly mesh: InstancedMesh<BufferGeometry, MeshStandardMaterial>;

  constructor(
    private readonly render: GameServices['render'],
    /** How high the bed is under a place, or null where there is none. */
    private readonly bed: (x: number, z: number) => number | null,
  ) {
    this.mesh = new InstancedMesh(
      pebble(),
      new MeshStandardMaterial({ roughness: 0.62 }),
      KEPT * EACH,
    );
    this.mesh.name = 'left-rings';
    this.mesh.count = 0;
    this.mesh.visible = false;
    this.mesh.frustumCulled = false;
    this.mesh.setColorAt(0, new Color());
    render.add(this.mesh, 'world');
  }

  /** One more. The oldest goes when there are too many. Those that lie there already are enough. */
  leave(x: number, z: number): void {
    if (this.places.some(([a, b]) => hypot(a - x, b - z) < 2 * rows[3][0])) return;
    const round = (value: number) => Math.round(value * 10) / 10;
    this.places.push([round(x), round(z)]);
    if (this.places.length > KEPT) this.places.shift();
    this.lay();
  }

  restore(places: readonly Ringed[]): void {
    this.places.splice(0, Infinity, ...places.slice(-KEPT));
    this.lay();
  }

  private lay(): void {
    const { mesh, bed, places } = this;
    const [matrix, turn, size, at] = [
      new Matrix4(),
      new Quaternion(),
      new Vector3(),
      new Vector3(),
    ];
    const [up, tint] = [new Vector3(), new Color()];
    let count = 0;
    for (const [x, z] of places) {
      let i = 0;
      for (const [far, stones, wide, loose] of rows)
        for (let n = 0; n < stones; n++, i++) {
          const luck = (k: number) => lot(x, z, i * 7 + k);
          // Now and then there is one missing.
          if (luck(0) < 0.07) continue;
          const angle = ((n + 0.5 * (luck(1) - 0.5)) / stones) * 2 * PI + far;
          const off = far + loose * (luck(2) - 0.5) * 2;
          const [px, pz] = [x + off * cos(angle), z + off * sin(angle)];
          const y = bed(px, pz);
          if (y === null || y > -1) continue;
          const slope = (dx: number, dz: number) => (bed(px + dx, pz + dz) ?? y) - y;
          const [sx, sz] = [slope(0.3, 0) / 0.3, slope(0, 0.3) / 0.3];
          // Nothing lies still on a cliff.
          if (hypot(sx, sz) > 1.1) continue;
          const s = wide * (0.62 + 0.76 * luck(3));
          up.set(-sx, 1, -sz).normalize();
          turn.setFromUnitVectors(at.set(0, 1, 0), up);
          turn.multiply(new Quaternion().setFromAxisAngle(at, luck(4) * 2 * PI));
          size.set(s, s * (0.7 + 0.5 * luck(5)), s);
          at.set(px, y + s * 0.22, pz);
          mesh.setMatrixAt(count, matrix.compose(at, turn, size));
          tint.set(tints[Math.floor(luck(6) * tints.length)] ?? tints[0]);
          mesh.setColorAt(count++, tint);
        }
    }
    mesh.count = count;
    mesh.visible = count > 0;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  dispose(): void {
    this.render.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.dispose();
  }
}
