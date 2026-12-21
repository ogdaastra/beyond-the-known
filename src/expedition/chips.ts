import {
  Color,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Quaternion,
  TetrahedronGeometry,
  Vector3,
} from 'three';
import type { GameServices, Vec3 } from '../contracts';

const CAPACITY = 72;
const LIFE = 0.85;

interface Chip {
  readonly at: Vector3;
  readonly velocity: Vector3;
  readonly spin: Vector3;
  readonly turn: Quaternion;
  size: number;
  age: number;
  drag: number;
  weight: number;
}

/** Loose fragments thrown off by the pick. One draw, reused, and empty when nothing is worked. */
export class Chips {
  private readonly mesh: InstancedMesh<
    TetrahedronGeometry,
    MeshLambertMaterial | MeshBasicMaterial
  >;
  private readonly live: Chip[] = [];
  private readonly tint = new Color();
  private readonly matrix = new Matrix4();
  private readonly scale = new Vector3();
  private readonly step = new Quaternion();

  constructor(
    private readonly render: Pick<GameServices['render'], 'add' | 'remove'>,
    kind: 'chip' | 'spark' = 'chip',
  ) {
    this.mesh = new InstancedMesh<TetrahedronGeometry, MeshLambertMaterial | MeshBasicMaterial>(
      new TetrahedronGeometry(1),
      kind === 'spark'
        ? new MeshBasicMaterial()
        : new MeshLambertMaterial({ emissive: 0x1a1a1a, flatShading: true }),
      CAPACITY,
    );
    this.mesh.name = kind === 'spark' ? 'cutting-sparks' : 'gathered-chips';
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    for (let i = 0; i < CAPACITY; i++) this.mesh.setColorAt(i, this.tint.set(0xffffff));
    render.add(this.mesh, 'effects');
  }

  burst([x, y, z]: Vec3, colour: number, count: number, wet: boolean, light = false): void {
    for (let i = 0; i < count && this.live.length < CAPACITY; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 0.5 + Math.random() * 1.5;
      const index = this.live.length;
      this.live.push({
        at: new Vector3(x, y, z),
        velocity: new Vector3(
          Math.cos(angle) * speed,
          0.8 + Math.random() * (light ? 1 : 2.1),
          Math.sin(angle) * speed,
        ),
        spin: new Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5)
          .normalize()
          .multiplyScalar(3 + Math.random() * 9),
        turn: new Quaternion().random(),
        size: (light ? 0.014 : 0.018) + Math.random() * (light ? 0.018 : 0.034),
        age: -Math.random() * 0.06,
        drag: wet ? 4.5 : light ? 2.4 : 0.6,
        weight: wet ? 0.9 : light ? 2.2 : 7,
      });
      this.mesh.setColorAt(index, this.tint.set(colour).multiplyScalar(0.72 + Math.random() * 0.5));
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  update(dt: number): void {
    const { live, mesh } = this;
    if (!live.length) {
      mesh.visible = false;
      return;
    }
    for (let i = live.length - 1; i >= 0; i--) {
      const chip = live[i];
      if (!chip) continue;
      chip.age += dt;
      if (chip.age < LIFE) continue;
      // Keep the pool dense: the last chip takes the finished one's place and colour.
      const end = live.length - 1;
      const last = live[end];
      if (last && end !== i) {
        live[i] = last;
        mesh.getColorAt(end, this.tint);
        mesh.setColorAt(i, this.tint);
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
      live.pop();
    }
    for (const [i, chip] of live.entries()) {
      chip.velocity.multiplyScalar(Math.exp(-chip.drag * dt));
      chip.velocity.y -= chip.weight * dt;
      chip.at.addScaledVector(chip.velocity, dt);
      const angle = chip.spin.length() * dt;
      this.step.setFromAxisAngle(this.scale.copy(chip.spin).normalize(), angle);
      chip.turn.premultiply(this.step);
      const fade = Math.min(1, (LIFE - Math.max(0, chip.age)) / 0.3);
      this.scale.setScalar(chip.size * fade);
      mesh.setMatrixAt(i, this.matrix.compose(chip.at, chip.turn, this.scale));
    }
    mesh.count = live.length;
    mesh.visible = live.length > 0;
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
