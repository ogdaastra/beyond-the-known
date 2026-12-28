import { Matrix4, Object3D, Vector3, type BufferGeometry, type Mesh } from 'three';
import type { Grasp, InputAction } from '../contracts';
import { riding } from '../core/grasps';
import { Tapped } from './at-hand';
import { keyOf } from './manta-fittings';
import { HOOD, KEY, KEYS, PRESSED, TOGGLES } from './manta-mounts';
import { Stalk, toggle } from './stalk';

/** Metres that a key goes down. */
const DOWN = 0.0045;

/** In the cabin -Z is ahead, and in its model that is +X. */
const AHEAD = new Matrix4().makeRotationY(Math.PI / 2);
const place = (on: Matrix4, x: number, y: number, z: number): Matrix4 =>
  AHEAD.clone()
    .multiply(on)
    .multiply(new Matrix4().makeTranslation(x, y, z));

export interface Switched {
  readonly lights: boolean;
  /** They are on their way out, or into a dock. */
  readonly leaves: boolean;
  readonly still: boolean;
}

/** The switches and keys of a Manta that its pilot really uses. Each moves under their finger. */
export class MantaSwitches {
  readonly grasps: readonly (readonly [action: InputAction, at: Grasp])[];
  readonly meshes: readonly Mesh[];
  private readonly toggles: readonly [lamps: Stalk, canopy: Stalk];
  private readonly keys: Readonly<
    Record<keyof typeof PRESSED, { readonly mesh: Mesh; readonly tapped: Tapped }>
  >;

  constructor(root: Object3D, draw: (geometry: BufferGeometry, pivot: Vector3) => Mesh) {
    const meshes: Mesh[] = [];
    const stand = (geometry: BufferGeometry, on: Matrix4, tip: number) => {
      const mount = new Object3D();
      on.decompose(mount.position, mount.quaternion, mount.scale);
      mount.updateMatrix();
      const mesh = draw(geometry, mount.position);
      const end = new Object3D();
      end.position.z = tip;
      root.add(mount.add(mesh.add(end)));
      meshes.push(mesh);
      return { mesh, end };
    };
    const lever = (at: readonly [number, number]) => {
      const on = place(HOOD, ...at, 0.018);
      const mesh = draw(toggle(), new Vector3().setFromMatrixPosition(on));
      meshes.push(mesh);
      return new Stalk(root, on, mesh);
    };
    const key = (action: keyof typeof PRESSED) => {
      const x = KEY.first + PRESSED[action] * KEY.every;
      const shape = keyOf(action).buildSmooth(0, 0.6, 12);
      const { mesh, end } = stand(shape, place(KEYS, x, KEY.y, 0), KEY.z + 0.007);
      shape.translate(0, 0, KEY.z);
      return { mesh, end, tapped: new Tapped() };
    };
    const [lamps, canopy] = (this.toggles = [lever(TOGGLES.lamps), lever(TOGGLES.canopy)]);
    const { scan, quiet } = (this.keys = { scan: key('scan'), quiet: key('quiet') });
    const press = (end: Object3D): Grasp => ({ way: 'press', at: riding(end) });
    this.meshes = meshes;
    this.grasps = [
      ['lamp', lamps.grasp],
      ['interact', canopy.grasp],
      ['scan', press(scan.end)],
      ['quiet', press(quiet.end)],
    ];
  }

  /** A finger is on that key now. */
  tap(action: keyof typeof PRESSED): void {
    this.keys[action].tapped.tap();
  }

  update(dt: number, { lights, leaves, still }: Switched): void {
    const [lamps, canopy] = this.toggles;
    lamps.update(lights, dt, still);
    canopy.update(leaves, dt, still);
    for (const { mesh, tapped } of Object.values(this.keys))
      mesh.position.z = -DOWN * tapped.step(dt);
  }
  dispose(): void {
    for (const { geometry } of this.meshes) geometry.dispose();
  }
}
