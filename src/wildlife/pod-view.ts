import {
  BufferGeometry,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedMesh,
  type Color,
  type MeshStandardMaterial,
} from 'three';
import type { GameServices } from '../contracts';
import type { Pod } from './pod';
import { pose } from './sea';
import { enliven, hollow } from './skin';

/** A body made elsewhere, at three levels of detail, with the band round it that lights up. */
export interface Shell {
  /** Finest first. Read again every frame, because a finished model replaces the first one. */
  readonly levels: readonly { readonly body: BufferGeometry; readonly band: BufferGeometry }[];
  readonly skin: MeshStandardMaterial;
  readonly glow: MeshStandardMaterial;
  readonly light: Color;
  dispose(): void;
}

/** Metres at which each simpler body will do. */
const STEPS = [9, 22];

/** Draws a whole pod in two calls: its bodies and its bands. */
export class PodView {
  private readonly meshes: readonly InstancedMesh<BufferGeometry, MeshStandardMaterial>[];
  private readonly live: InstancedBufferAttribute;
  /** What each mesh is showing now. */
  private readonly source: (BufferGeometry | null)[] = [null, null];

  constructor(
    private readonly render: Pick<GameServices['render'], 'add' | 'remove'>,
    private readonly shell: Shell,
    private readonly pod: Pod,
    time: { value: number },
  ) {
    const count = pod.members.length;
    this.live = new InstancedBufferAttribute(new Float32Array(count * 3), 3);
    this.live.setUsage(DynamicDrawUsage);
    this.meshes = [shell.skin, shell.glow].map((material, band) => {
      const mesh = new InstancedMesh(new BufferGeometry(), material, count);
      mesh.name = band ? 'sea-drifter-bands' : 'sea-drifters';
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.visible = false;
      render.add(mesh, 'world');
      const frame = hollow(!!band);
      enliven(
        material,
        { name: mesh.name, frame, marks: 9, depth: band ? 0 : 0.4, glow: shell.light },
        time,
      );
      return mesh;
    });
  }

  /** Show `from` with the pod's own movement added. The borrowed buffers are never changed. */
  private wear(slot: number, from: BufferGeometry): void {
    const mesh = this.meshes[slot];
    if (!mesh || this.source[slot] === from) return;
    this.source[slot] = from;
    const own = new BufferGeometry();
    own.setIndex(from.getIndex());
    for (const [name, attribute] of Object.entries(from.attributes))
      own.setAttribute(name, attribute);
    own.setAttribute('live', this.live);
    mesh.geometry.dispose();
    mesh.geometry = own;
  }

  /** `light` is what every band shows now. `nearest` is how far off the closest of them is. */
  update(light: number, nearest: number): void {
    const { pod, meshes, live, shell } = this;
    for (const mesh of meshes) mesh.visible = pod.awake;
    if (!pod.awake) return;
    const level = shell.levels[STEPS.filter((metres) => nearest > metres).length];
    if (level) {
      this.wear(0, level.body);
      this.wear(1, level.band);
    }
    pod.members.forEach((one, slot) => {
      const { position, nose, roll } = one.rover;
      const lean = roll + one.spin;
      for (const mesh of meshes)
        pose(mesh.instanceMatrix.array, slot, position, 0, nose[0], nose[1], nose[2], 1, lean);
      live.setXYZ(slot, one.squeeze, light * one.light, slot * 2.1);
    });
    live.needsUpdate = true;
    for (const mesh of meshes) mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    for (const mesh of this.meshes) {
      this.render.remove(mesh);
      mesh.geometry.dispose();
      mesh.dispose();
    }
    this.shell.dispose();
  }
}
