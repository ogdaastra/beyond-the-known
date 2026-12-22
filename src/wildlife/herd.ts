import {
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedMesh,
  type BufferGeometry,
  type MeshStandardMaterial,
} from 'three';
import type { GameServices, Vec3 } from '../contracts';
import { pose } from './sea';
import { enliven, hide, type Hide } from './skin';

/** Anything that can be drawn as one of a herd. */
export interface Drawn {
  readonly position: Vec3;
  readonly nose: Vec3;
  readonly roll: number;
  readonly beat: number;
}

/** Everything about how a kind looks. */
export interface Look {
  readonly name: string;
  readonly body: () => BufferGeometry;
  readonly hide: Hide;
  readonly material?: () => MeshStandardMaterial;
}

/** A draw for every one of a kind, however many there are. */
export class Herd {
  readonly mesh: InstancedMesh<BufferGeometry, MeshStandardMaterial>;
  readonly live: InstancedBufferAttribute;
  readonly matrices: Float32Array;
  private readonly more: InstancedBufferAttribute[] = [];

  constructor(
    render: Pick<GameServices['render'], 'add'>,
    { name, body, hide: coat, material = hide }: Look,
    readonly most: number,
    time: { value: number },
  ) {
    const geometry = body();
    this.live = new InstancedBufferAttribute(new Float32Array(most * 3), 3);
    this.live.setUsage(DynamicDrawUsage);
    geometry.setAttribute('live', this.live);
    this.mesh = new InstancedMesh(geometry, material(), most);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.matrices = this.mesh.instanceMatrix.array as Float32Array;
    this.mesh.name = name;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    render.add(this.mesh, 'world');
    enliven(this.mesh.material, coat, time);
  }

  /** Three more numbers for each of them. Ask for these before the first is shown. */
  extra(name: string): InstancedBufferAttribute {
    const own = new InstancedBufferAttribute(new Float32Array(this.most * 3), 3);
    own.setUsage(DynamicDrawUsage);
    this.mesh.geometry.setAttribute(name, own);
    this.more.push(own);
    return own;
  }

  /** `count` of them were written this frame. */
  show(count: number): void {
    const { mesh, live } = this;
    mesh.count = count;
    mesh.visible = count > 0;
    if (!count) return;
    mesh.instanceMatrix.clearUpdateRanges();
    mesh.instanceMatrix.addUpdateRange(0, count * 16);
    mesh.instanceMatrix.needsUpdate = true;
    for (const own of [live, ...this.more]) {
      own.clearUpdateRanges();
      own.addUpdateRange(0, count * 3);
      own.needsUpdate = true;
    }
  }

  put(
    slot: number,
    { position, nose, roll, beat }: Drawn,
    light: number,
    spread = 0,
    size = 1,
  ): void {
    pose(this.matrices, slot, position, 0, nose[0], nose[1], nose[2], size, roll);
    this.live.setXYZ(slot, beat, light, spread);
  }

  dispose(render: Pick<GameServices['render'], 'remove'>): void {
    render.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.dispose();
  }
}
