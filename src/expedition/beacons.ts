import {
  AdditiveBlending,
  Color,
  DataTexture,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  PlaneGeometry,
  RGBAFormat,
  Vector3,
} from 'three';
import type { GameServices, Vec3 } from '../contracts';
import { FLEET_LIMIT } from './fleet';

const TEAL = 0x79f2dc;
/** Half the width of the glow, for each metre that it is away. */
const SPREAD = 0.045;
/** Metres from which the glow comes in, and over which it is lost in the distance again. */
const NEAR = [7, 26] as const;
const FAR = [170, 260] as const;

const ramp = (value: number, [from, to]: readonly [number, number]) =>
  Math.max(0, Math.min(1, (value - from) / (to - from)));

/** How bright the glow round a lamp is from so far off, from 0 to 1. */
export const glowAt = (metres: number): number => ramp(metres, NEAR) * (1 - ramp(metres, FAR));

/** Light that falls off to nothing before the edge of its square. */
function halo(): DataTexture {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const [x, y] = [(i % size) + 0.5, Math.floor(i / size) + 0.5];
    const out = Math.min(1, Math.hypot((x / size) * 2 - 1, (y / size) * 2 - 1));
    data.fill(Math.round(255 * (1 - out) ** 2.6), i * 4, i * 4 + 3);
    data[i * 4 + 3] = 255;
  }
  const texture = new DataTexture(data, size, size, RGBAFormat);
  texture.needsUpdate = true;
  return texture;
}

/** The glow round each lamp, which is what is seen of it through a lot of water. */
const glowing = () =>
  new InstancedMesh(
    new PlaneGeometry(2, 2),
    new MeshBasicMaterial({
      ...{ map: halo(), color: TEAL, fog: false },
      ...{ transparent: true, depthWrite: false, blending: AdditiveBlending },
    }),
    FLEET_LIMIT,
  );

/** A lamp over each vehicle that is parked, so that it can be found again from far off. */
export class Beacons {
  private readonly mesh = new InstancedMesh(
    new IcosahedronGeometry(1, 1),
    new MeshBasicMaterial({ fog: false, color: TEAL }),
    FLEET_LIMIT,
  );
  private readonly matrix = new Matrix4();
  private readonly tint = new Color();

  private readonly glow: ReturnType<typeof glowing> | null;
  private readonly size = new Vector3();

  constructor(
    private readonly render: Pick<GameServices['render'], 'add' | 'remove' | 'camera'>,
    /** With a glow round it, it is seen from much further off. */
    glows = false,
  ) {
    this.glow = glows ? glowing() : null;
    this.mesh.name = 'vehicle-beacons';
    if (this.glow) this.glow.name = 'vehicle-glow';
    for (const mesh of this.meshes) {
      mesh.frustumCulled = false;
      mesh.visible = false;
      render.add(mesh, 'effects');
    }
  }

  private get meshes(): InstancedMesh[] {
    return this.glow ? [this.mesh, this.glow] : [this.mesh];
  }

  show(spots: Iterable<Vec3>, elapsed: number, still: boolean): void {
    const { mesh, glow } = this;
    const { position, quaternion } = this.render.camera;
    const beat = still ? 0.6 : Math.max(0, Math.sin(elapsed * 2.3)) ** 6;
    let n = 0;
    for (const [x, y, z] of spots) {
      if (n >= FLEET_LIMIT) break;
      const distance = Math.hypot(x - position.x, y - position.y, z - position.z);
      const size = Math.max(0.035, distance * 0.0028);
      mesh.setMatrixAt(n, this.matrix.makeScale(size, size, size).setPosition(x, y, z));
      mesh.setColorAt(n, this.tint.setScalar(0.3 + beat));
      if (glow) {
        const wide = distance * SPREAD;
        this.matrix.makeRotationFromQuaternion(quaternion).scale(this.size.setScalar(wide));
        glow.setMatrixAt(n, this.matrix.setPosition(x, y, z));
        glow.setColorAt(n, this.tint.setScalar(glowAt(distance) * (0.2 + 0.8 * beat)));
      }
      n++;
    }
    for (const each of this.meshes) {
      each.count = n;
      each.visible = n > 0;
      if (!n) continue;
      each.instanceMatrix.needsUpdate = true;
      if (each.instanceColor) each.instanceColor.needsUpdate = true;
    }
  }

  dispose(): void {
    for (const mesh of this.meshes) {
      this.render.remove(mesh);
      mesh.geometry.dispose();
      mesh.dispose();
    }
    this.mesh.material.dispose();
    this.glow?.material.map?.dispose();
    this.glow?.material.dispose();
  }
}
