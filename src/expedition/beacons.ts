import { Color, IcosahedronGeometry, InstancedMesh, Matrix4, MeshBasicMaterial } from 'three';
import type { GameServices, Vec3 } from '../contracts';
import { FLEET_LIMIT } from './fleet';

/** A lamp over each vehicle that is parked, so that it can be found again from far off. */
export class Beacons {
  private readonly mesh = new InstancedMesh(
    new IcosahedronGeometry(1, 1),
    new MeshBasicMaterial({ fog: false, color: 0x79f2dc }),
    FLEET_LIMIT,
  );
  private readonly matrix = new Matrix4();
  private readonly tint = new Color();

  constructor(private readonly render: Pick<GameServices['render'], 'add' | 'remove' | 'camera'>) {
    const { mesh } = this;
    mesh.name = 'vehicle-beacons';
    mesh.frustumCulled = false;
    mesh.visible = false;
    render.add(mesh, 'effects');
  }

  show(spots: Iterable<Vec3>, elapsed: number, still: boolean): void {
    const { mesh } = this;
    const { position } = this.render.camera;
    const beat = still ? 0.6 : Math.max(0, Math.sin(elapsed * 2.3)) ** 6;
    let n = 0;
    for (const [x, y, z] of spots) {
      if (n >= FLEET_LIMIT) break;
      const distance = Math.hypot(x - position.x, y - position.y, z - position.z);
      const size = Math.max(0.035, distance * 0.0028);
      mesh.setMatrixAt(n, this.matrix.makeScale(size, size, size).setPosition(x, y, z));
      mesh.setColorAt(n, this.tint.setScalar(0.3 + beat));
      n++;
    }
    mesh.count = n;
    mesh.visible = n > 0;
    if (!n) return;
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
