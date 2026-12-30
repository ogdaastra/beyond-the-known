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
  /** How far round its body is bent, to the side and up, in radians from end to end. */
  readonly bend?: number;
  readonly rise?: number;
  /** How hard it is working, from 0 to 1. */
  readonly push?: number;
}

/** Everything about how a kind looks. */
export interface Look {
  readonly name: string;
  readonly body: () => BufferGeometry;
  readonly hide: Hide;
  readonly material?: () => MeshStandardMaterial;
  /** For kinds that come in hundreds: the body for all that are further off than `from` metres. */
  readonly far?: { readonly body: () => BufferGeometry; readonly from: number };
}

/** The most of a kind that are drawn with their full body, where they have one for further off. */
const CLOSE = 72;

/** A draw for every one of a kind, however many there are. */
export class Herd {
  readonly mesh: InstancedMesh<BufferGeometry, MeshStandardMaterial>;
  readonly live: InstancedBufferAttribute;
  /** The bend of each body to the side and up, and how hard it works. Straight, and hard, if unset. */
  readonly move: InstancedBufferAttribute;
  readonly matrices: Float32Array;
  private readonly more: InstancedBufferAttribute[] = [];
  /** Those that somebody can see the eyes of, for a kind that has another body for the rest. */
  private readonly close: Herd | null = null;
  private readonly from: number = 0;

  constructor(
    render: Pick<GameServices['render'], 'add'>,
    { name, body, hide: coat, material = hide, far }: Look,
    readonly most: number,
    time: { value: number },
  ) {
    const geometry = (far?.body ?? body)();
    this.live = new InstancedBufferAttribute(new Float32Array(most * 3), 3);
    this.live.setUsage(DynamicDrawUsage);
    geometry.setAttribute('live', this.live);
    this.move = new InstancedBufferAttribute(new Float32Array(most * 3), 3);
    this.move.setUsage(DynamicDrawUsage);
    for (let i = 0; i < most; i++) this.move.setZ(i, 1);
    geometry.setAttribute('move', this.move);
    this.mesh = new InstancedMesh(geometry, material(), most);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.matrices = this.mesh.instanceMatrix.array as Float32Array;
    this.mesh.name = name;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    render.add(this.mesh, 'world');
    enliven(this.mesh.material, coat, time, true);
    if (!far) return;
    this.from = far.from;
    const near = { name: `${name}-near`, body, hide: coat, material };
    this.close = new Herd(render, near, Math.min(most, CLOSE), time);
  }

  /** Hand the nearest of them over to the full body. The last of the rest takes the empty place. */
  private part(count: number, [x, y, z]: Vec3, close: Herd): number {
    const { matrices, live, move, from } = this;
    const near = from * from;
    let taken = 0;
    let left = count;
    for (let i = 0; i < left && taken < close.most;) {
      const o = i * 16;
      const dx = (matrices[o + 12] ?? 0) - x;
      const dy = (matrices[o + 13] ?? 0) - y;
      const dz = (matrices[o + 14] ?? 0) - z;
      if (dx * dx + dy * dy + dz * dz > near) {
        i++;
        continue;
      }
      const last = --left;
      for (let k = 0; k < 16; k++) close.matrices[taken * 16 + k] = matrices[o + k] ?? 0;
      matrices.copyWithin(o, last * 16, last * 16 + 16);
      for (const [all, own] of [
        [live, close.live],
        [move, close.move],
      ] as const) {
        own.setXYZ(taken, all.getX(i), all.getY(i), all.getZ(i));
        all.setXYZ(i, all.getX(last), all.getY(last), all.getZ(last));
      }
      taken++;
    }
    close.show(taken);
    return left;
  }

  /** Three more numbers for each of them. Ask for these before the first is shown. */
  extra(name: string): InstancedBufferAttribute {
    const own = new InstancedBufferAttribute(new Float32Array(this.most * 3), 3);
    own.setUsage(DynamicDrawUsage);
    this.mesh.geometry.setAttribute(name, own);
    this.more.push(own);
    return own;
  }

  /**
   * `written` of them were written this frame. Those that there was no room for are not drawn. A kind
   * that has two bodies has to know where it is seen from.
   */
  show(written: number, eye?: Vec3): void {
    const { mesh, live, move, most } = this;
    const all = Math.min(written, most);
    const count = this.close && eye ? this.part(all, eye, this.close) : all;
    mesh.count = count;
    mesh.visible = count > 0;
    if (!count) return;
    mesh.instanceMatrix.clearUpdateRanges();
    mesh.instanceMatrix.addUpdateRange(0, count * 16);
    mesh.instanceMatrix.needsUpdate = true;
    for (const own of [live, move, ...this.more]) {
      own.clearUpdateRanges();
      own.addUpdateRange(0, count * 3);
      own.needsUpdate = true;
    }
  }

  put(
    slot: number,
    { position, nose, roll, beat, bend = 0, rise = 0, push = 1 }: Drawn,
    light: number,
    spread = 0,
    size = 1,
  ): void {
    pose(this.matrices, slot, position, 0, nose[0], nose[1], nose[2], size, roll);
    this.live.setXYZ(slot, beat, light, spread);
    this.move.setXYZ(slot, bend, rise, push);
  }

  dispose(render: Pick<GameServices['render'], 'remove'>): void {
    this.close?.dispose(render);
    render.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.dispose();
  }
}
