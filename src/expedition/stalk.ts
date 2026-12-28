import { Matrix4, Object3D, Vector3, type BufferGeometry, type Mesh } from 'three';
import type { Grasp } from '../contracts';
import { tipOf } from '../core/grasps';
import { thrown } from './at-hand';
import { Forge } from './forge';

/** Metres from the foot of a toggle to its tip, and radians that it leans either way. */
export const TOGGLE = 0.044;
export const LEANS = 0.42;

/** The stalk of a toggle, with a knob on its end. It stands along +Z, on its pivot. */
export const toggle = (stalk = 0xd9d0b8, knob = 0xf47736): BufferGeometry =>
  new Forge(0)
    .tube(stalk, 0.0072, 0.0042, TOGGLE - 0.006, 10, {
      at: [0, 0, TOGGLE / 2 - 0.003],
      turn: [1.571, 0, 0],
      grain: 0,
    })
    .rock(knob, 0.0085, { at: [0, 0, TOGGLE - 0.0085], grain: 0 }, 1)
    .buildSmooth(0, 0.6, 12);

/** A toggle that somebody throws with a fingertip. */
export class Stalk {
  readonly grasp: Grasp;
  private at = 0;

  /** `on` is where its foot is: +Y is up on what it stands on, and +Z comes out of that. */
  constructor(
    root: Object3D,
    on: Matrix4,
    readonly mesh: Mesh,
  ) {
    const mount = new Object3D();
    on.decompose(mount.position, mount.quaternion, mount.scale);
    root.add(mount.add(mesh));
    // The finger comes from the same side, whichever way it leans.
    const from = new Matrix4().makeRotationX(LEANS);
    this.grasp = { way: 'press', at: tipOf(mesh, new Vector3(0, 0, TOGGLE), from) };
  }
  /** It is up when what it is for is `on`. */
  update(on: boolean, dt: number, still: boolean): void {
    this.at = thrown(this.at, Number(on), dt, still);
    this.mesh.rotation.x = LEANS * (1 - 2 * this.at);
  }
}
