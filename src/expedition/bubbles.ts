import type { Vector3 } from 'three';
import { IcosahedronGeometry, InstancedMesh, Matrix4, MeshBasicMaterial } from 'three';
import type { GameServices } from '../contracts';

const LIFE = 1.3;

interface Bubble {
  readonly at: Vector3;
  readonly velocity: Vector3;
  readonly size: number;
  age: number;
}

/** Air shed by a motor or a tank. One draw, and nothing at all when the water is still. */
export class Bubbles {
  private readonly live: Bubble[] = [];
  private readonly matrix = new Matrix4();
  private readonly mesh: InstancedMesh<IcosahedronGeometry, MeshBasicMaterial>;

  constructor(
    private readonly render: Pick<GameServices['render'], 'add' | 'remove'>,
    private readonly count: number,
    name: string,
  ) {
    this.mesh = new InstancedMesh(
      new IcosahedronGeometry(1, 1),
      new MeshBasicMaterial({
        color: 0xc9f7f4,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      }),
      count,
    );
    this.mesh.name = name;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.count = 0;
    render.add(this.mesh, 'effects');
  }

  /** Both vectors are copied. The oldest bubble makes room. */
  add(at: Vector3, velocity: Vector3, size: number): void {
    if (this.live.length >= this.count) this.live.shift();
    this.live.push({ at: at.clone(), velocity: velocity.clone(), size, age: 0 });
  }

  update(dt: number): void {
    const { live, mesh } = this;
    for (let i = live.length - 1; i >= 0; i--) {
      const bubble = live[i];
      if (!bubble) continue;
      bubble.age += dt;
      if (bubble.age > LIFE) {
        live.splice(i, 1);
        continue;
      }
      bubble.velocity.multiplyScalar(Math.exp(-2.6 * dt));
      bubble.velocity.y += 1.1 * dt;
      bubble.at.addScaledVector(bubble.velocity, dt);
    }
    mesh.visible = live.length > 0;
    mesh.count = live.length;
    if (!live.length) return;
    for (const [i, { at, size, age }] of live.entries()) {
      const grow = size * Math.min(1, age * 9 + 0.3) * Math.min(1, (LIFE - age) * 4);
      mesh.setMatrixAt(i, this.matrix.makeScale(grow, grow, grow).setPosition(at));
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.render.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.dispose();
    this.live.length = 0;
  }
}
