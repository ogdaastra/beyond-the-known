import {
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Quaternion,
  Vector3,
  type Camera,
  type Object3D,
  type SkinnedMesh,
} from 'three';
import type { Handles, Likeness } from '../../contracts';
import type { BodyMotion } from '../body';
import { Bearing, type Given } from './bearing';
import { Joints, makePosture } from './joints';
import type { Wardrobe } from './wardrobe';

/** Whoever is to be seen, as they are at this moment. */
export interface Self {
  camera(): Camera;
  now(): number;
  still(): boolean;
  /** Whether they have nothing before their face. */
  bare(): boolean;
  body(): BodyMotion;
  /** How high the ground is that they stand on. */
  ground(): number;
  /** What they sit on. */
  chair(): Handles | null;
  /** The hand of theirs that has a tool in it, and that. */
  tool(): { readonly palm: Object3D; readonly tool: Object3D } | null;
  /** What a hand is at, in the world. Nothing, if it only hangs. */
  given(side: 0 | 1, out: Given): void;
}

const empty = (): Given => ({ hand: makePosture().hands[0], doing: 0, carries: 0 });

/** The player themselves, seen from outside: they do there what they do here. */
export class SelfLikeness implements Likeness {
  readonly mesh: SkinnedMesh;
  readonly held: { mesh: Mesh; at: Matrix4 }[] = [];
  private readonly joints = new Joints();
  private readonly bearing = new Bearing(this.joints);
  private readonly given = [empty(), empty()] as const;
  private readonly eyes = new Vector3();
  private readonly gaze = new Quaternion();
  private readonly size = new Vector3();
  private readonly over = new Matrix4();
  /** Nothing is drawn with this. Whoever shows them has a material of their own. */
  private readonly material = new MeshBasicMaterial();

  constructor(
    private readonly self: Self,
    private readonly wardrobe: Wardrobe,
  ) {
    this.mesh = this.joints.skin(wardrobe.shape(self.bare()), this.material);
  }

  update(dt: number): void {
    const { self, eyes, gaze, given, joints } = this;
    this.mesh.geometry = this.wardrobe.shape(self.bare());
    self.camera().matrixWorld.decompose(eyes, gaze, this.size);
    for (const i of [0, 1] as const) {
      given[i].doing = given[i].carries = 0;
      self.given(i, given[i]);
    }
    this.bearing.update({
      ...{ dt, now: self.now(), still: self.still(), body: self.body() },
      ...{ eyes, gaze, ground: self.ground(), chair: self.chair(), given },
    });
    joints.root.updateMatrixWorld(true);
    this.carry();
  }

  /** What is in their hand here is in that hand there. */
  private carry(): void {
    const { held, over, self } = this;
    let n = 0;
    const { palm, tool } = self.tool() ?? {};
    if (palm && tool) {
      tool.updateWorldMatrix(true, true);
      over.copy(palm.matrixWorld).invert().premultiply(this.joints.palm(1).matrixWorld);
      tool.traverseVisible((child) => {
        if (!(child instanceof Mesh)) return;
        const mesh = child as Mesh;
        if (!mesh.geometry.hasAttribute('color')) return;
        const one = (held[n++] ??= { mesh, at: new Matrix4() });
        one.mesh = mesh;
        one.at.multiplyMatrices(over, mesh.matrixWorld);
      });
    }
    held.length = n;
  }

  forget(): void {
    this.bearing.forget();
  }

  dispose(): void {
    this.joints.dispose();
    this.wardrobe.dispose();
    this.material.dispose();
  }
}
