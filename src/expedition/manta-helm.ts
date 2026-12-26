import { Quaternion, Vector3, type Mesh, type Object3D } from 'three';
import type { Handles } from '../contracts';
import { fixture, footholds, handhold } from './handholds';
import { GRIP, SEAT } from './manta-model';

/** The middle of the handle on a column, from its pivot, and the switches beside the screen. */
const GRASP = [0, 0.142, 0.005] as const;
const PANEL = [-0.36, 0.36, -0.86] as const;
/** Where the pilot's feet are, from their eyes, and how far the toes are up. */
const PEDAL = [0.16, -1.02, -0.72] as const;
const REST = 0.5;

/** What the pilot asks for, each from -1 to 1. */
export interface Asked {
  readonly forward: number;
  readonly right: number;
  readonly rise: number;
}

/** The two columns of a Manta and its pedals. They move alike in the cabin and seen from outside. */
export class MantaHelm {
  readonly columns: readonly [right: Mesh, left: Mesh];
  /** What the pilot has hold of. */
  readonly handles: Handles;

  constructor(root: Object3D, column: (pivot: Vector3) => Mesh) {
    const stand = (side: -1 | 1) => {
      const pivot = new Vector3(GRIP[0] * side, GRIP[1], GRIP[2]);
      const mesh = column(pivot);
      mesh.position.copy(pivot);
      root.add(mesh);
      return mesh;
    };
    const [right, left] = (this.columns = [stand(1), stand(-1)]);
    this.handles = {
      seat: fixture(root, SEAT),
      grips: [handhold(left, -1, GRASP), handhold(right, 1, GRASP)],
      soles: footholds(root, [PEDAL[0], SEAT[1] + PEDAL[1], SEAT[2] + PEDAL[2]], REST),
      panel: fixture(root, PANEL),
    };
  }

  private readonly axis = new Vector3();
  private readonly turned = new Quaternion();
  steer(dt: number, { forward, right, rise }: Asked, still: boolean): void {
    const { axis, turned } = this;
    for (const [i, mesh] of this.columns.entries()) {
      const side = i ? -1 : 1;
      axis.set(-0.24 * forward + side * 0.05 * right, 0, -0.2 * right - side * 0.12 * rise);
      const angle = axis.length();
      turned.setFromAxisAngle(angle ? axis.divideScalar(angle) : axis, angle);
      mesh.quaternion.slerp(turned, still ? 1 : 1 - Math.exp(-9 * dt));
      // The feet turn the tail.
      const sole = this.handles.soles[side > 0 ? 1 : 0];
      const down = REST + 0.22 * side * right;
      sole.rotation.x += (down - sole.rotation.x) * (still ? 1 : 1 - Math.exp(-7 * dt));
    }
  }
}
