import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Matrix4,
  Mesh,
  MeshLambertMaterial,
  Object3D,
  Vector3,
} from 'three';
import type { Arm } from './arm';
import { chance } from './springs';

/** Half of its width, its height and half of its length, in metres. */
const [WIDE, HIGH, LONG] = [0.07, 0.034, 0.078];
const SHADES = [0xe2c88e, 0xc9a868, 0xf6e6b8] as const;

const [SEA, AIR] = [new Color(0.42, 0.62, 0.52), new Color(1, 1, 1)];

/** Grains round it and from side to side. */
const [ROUND, ACROSS] = [104, 60];

/** A ball with its poles at the two sides, where the palms are. */
function ball(): BufferGeometry {
  const points: number[] = [];
  const faces: number[] = [];
  for (let i = 0; i <= ACROSS; i++) {
    const tilt = (Math.PI * i) / ACROSS;
    for (let k = 0; k < ROUND; k++) {
      const turn = (2 * Math.PI * (k + (i % 2) / 2)) / ROUND;
      const wide = Math.sin(tilt);
      points.push(-Math.cos(tilt), wide * Math.sin(turn), wide * Math.cos(turn));
      if (i === ACROSS) continue;
      const [a, b] = [i * ROUND + k, i * ROUND + ((k + 1) % ROUND)];
      faces.push(a, a + ROUND, b, b, a + ROUND, b + ROUND);
    }
  }
  const shape = new BufferGeometry();
  shape.setAttribute('position', new Float32BufferAttribute(points, 3));
  shape.setIndex(faces);
  return shape;
}

/** A heap that lies as it was let go of, and is a little higher on one side. */
function heaped() {
  const shape = ball();
  const position = shape.getAttribute('position');
  const tints: number[] = [];
  const tint = new Color();
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    const flat = Math.hypot(x, z);
    const lump =
      0.09 * Math.sin(x * 4.1 + 1.3) * Math.cos(z * 3.3) + 0.05 * Math.sin(7 * z + 5 * x);
    const [a, b, c] = [chance(i, 3), chance(i, 11), chance(i, 7)];
    // Round below, where the hands are, and a blunt cone on top.
    const top = y > 0 ? (1 - flat ** 1.5) * (0.95 + 2 * lump) + 0.05 * (c - 0.5) : 0.62 * y;
    position.setXYZ(i, x * WIDE * (1 + lump), top * HIGH, z * LONG * (1 - 1.4 * lump));
    tint.set(SHADES[a > 0.95 ? 2 : b > 0.72 ? 1 : 0]).multiplyScalar(0.94 + 0.12 * c);
    tints.push(tint.r, tint.g, tint.b);
  }
  shape.setAttribute('color', new Float32BufferAttribute(tints, 3));
  shape.computeVertexNormals();
  return shape;
}

/** As much sand as two hands can carry. It lies in the palms, wherever those are. */
export class SandHeap {
  readonly root = new Object3D();
  private readonly mesh = new Mesh(heaped(), new MeshLambertMaterial({ vertexColors: true }));
  private readonly palms = [new Vector3(), new Vector3()] as const;
  private readonly back = new Matrix4();
  private readonly frame = new Matrix4();
  private readonly out = new Vector3();
  private readonly up = new Vector3();
  private readonly front = new Vector3();

  constructor() {
    this.root.name = 'sand-heap';
    this.mesh.frustumCulled = false;
    this.root.add(this.mesh);
  }

  /** Between the palms of those two arms, and this much of it. The sea takes the warmth out of it. */
  lay(arms: readonly [Arm, Arm], much: number, wet = false): void {
    const { root, frame, out, up, front } = this;
    root.visible = much > 0.02 && !!root.parent;
    if (!root.visible) return;
    this.mesh.material.color.copy(wet ? SEA : AIR);
    const [left, right] = this.between(arms);
    out.subVectors(right, left);
    const apart = out.length();
    out.divideScalar(apart || 1);
    // The way that both palms face.
    up.set(0, 0, 0);
    for (const i of [0, 1] as const) {
      const { palm } = arms[i].model;
      up.add(front.setFromMatrixColumn(palm.matrixWorld, 0).multiplyScalar(i ? -1 : 1));
    }
    up.transformDirection(this.back);
    up.addScaledVector(out, -up.dot(out)).normalize();
    frame.makeBasis(out, up, front.crossVectors(out, up));
    root.quaternion.setFromRotationMatrix(frame);
    root.position.addVectors(left, right).multiplyScalar(0.5).addScaledVector(up, 0.022);
    // It spreads when they part, and sinks as it runs out.
    const wide = Math.max(0.6, Math.min(1.25, apart / 0.088));
    root.scale.set((0.55 + 0.45 * much) * wide, much / wide, 0.55 + 0.45 * much);
  }

  /** Where it runs out from, under the hands. */
  under(arms: readonly [Arm, Arm], out: Vector3): Vector3 {
    const [left, right] = this.between(arms);
    const share = Math.random();
    out.copy(left).lerp(right, share);
    out.y -= 0.02;
    return out;
  }

  private between(arms: readonly [Arm, Arm]): readonly [Vector3, Vector3] {
    const { palms, root } = this;
    root.parent?.updateWorldMatrix(true, false);
    this.back.identity();
    if (root.parent) this.back.copy(root.parent.matrixWorld).invert();
    for (const i of [0, 1] as const) {
      const { palm } = arms[i].model;
      palm.updateWorldMatrix(true, false);
      palms[i].setFromMatrixPosition(palm.matrixWorld).applyMatrix4(this.back);
    }
    return palms;
  }

  dispose(): void {
    this.root.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
