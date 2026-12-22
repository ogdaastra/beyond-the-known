import {
  DynamicDrawUsage,
  InstancedMesh,
  Matrix4,
  Quaternion,
  Vector3,
  type BufferGeometry,
  type Group,
  type Material,
} from 'three';
import { hub, rotor } from './habitat-outposts';
import type { Habitats, Home, Piece } from './habitats';

const X = new Vector3(1, 0, 0);

/** Shapes that every habitat shares. Each is made the first time something needs it. */
export class DressingShapes {
  private readonly made = new Map<string, BufferGeometry>();
  get(name: string, make: () => BufferGeometry): BufferGeometry {
    let shape = this.made.get(name);
    if (!shape) this.made.set(name, (shape = make()));
    return shape;
  }
  dispose(): void {
    for (const shape of this.made.values()) shape.dispose();
    this.made.clear();
  }
}

export interface Paints {
  /** Lit by the sky and the sea. */
  readonly outside: Material;
  /** Baked, and dimmed with the rest of the room. */
  readonly inside: Material;
}

/** Whatever moves, grows or changes in a home, drawn apart from its merged walls. */
export class Dressing {
  private readonly batches: InstancedMesh[] = [];
  private rotors: InstancedMesh | null = null;
  private turbines: readonly Matrix4[] = [];
  private turned = 0;

  constructor(
    private readonly root: Group,
    private readonly shapes: DressingShapes,
    private readonly paints: Paints,
    private readonly habitats: Habitats,
    private readonly home: Home,
  ) {}

  clear(): void {
    for (const batch of this.batches.splice(0)) {
      this.root.remove(batch);
      batch.dispose();
    }
    this.rotors = null;
  }

  private many(
    name: string,
    geometry: BufferGeometry,
    material: Material,
    count: number,
  ): InstancedMesh | null {
    if (!count) return null;
    const mesh = new InstancedMesh(geometry, material, count);
    mesh.name = name;
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.frustumCulled = false;
    this.root.add(mesh);
    this.batches.push(mesh);
    return mesh;
  }

  private stand(piece: Piece): Matrix4 {
    const { x, y, z, angle } = this.habitats.pose(this.home, piece);
    return new Matrix4().makeRotationY(angle).setPosition(x, y, z);
  }

  rebuild(pieces: readonly Piece[]): void {
    this.clear();
    const of = (shape: string) =>
      pieces.filter((piece) => this.habitats.module(piece.module).shape === shape);
    this.turbines = of('turbine').map((piece) => this.stand(piece));
    this.rotors = this.many(
      'habitat-rotors',
      this.shapes.get('rotor', rotor),
      this.paints.outside,
      this.turbines.length,
    );
    this.spin(0);
  }

  private readonly work = new Matrix4();
  private readonly local = new Matrix4();
  private readonly spot = new Vector3();
  private readonly size = new Vector3(1, 1, 1);
  private readonly face = new Quaternion();

  private spin(dt: number): void {
    const { rotors } = this;
    if (!rotors) return;
    this.turned = (this.turned + dt * 1.6) % (Math.PI * 2);
    for (const [i, base] of this.turbines.entries()) {
      this.local.compose(
        this.spot.set(...hub),
        // No two of them keep step.
        this.face.setFromAxisAngle(X, this.turned + i * 0.9),
        this.size.set(1, 1, 1),
      );
      rotors.setMatrixAt(i, this.work.multiplyMatrices(base, this.local));
    }
    rotors.instanceMatrix.needsUpdate = true;
  }

  update(dt: number, { still }: { readonly still: boolean }): void {
    if (!still) this.spin(dt);
  }
}
