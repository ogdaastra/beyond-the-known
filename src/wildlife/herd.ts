import {
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedMesh,
  type BufferGeometry,
  type MeshStandardMaterial,
} from 'three';
import type { GameServices, Vec3 } from '../contracts';
import { drawn, drawnFrom } from '../core/fewer';
import { fewerLater } from '../core/fewer-later';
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
/** How far the bodies from fewer triangles stray, as shares of half of its length. */
const STRAYS = [0.006, 0.014, 0.03, 0.06, 0.12, 0.25] as const;
/** Pixels that a body may stray without anybody seeing it. */
const UNSEEN = 0.7;
/** Metres that one of them, or the eye, moves at most until it is drawn. */
const SLACK = 1;
/** Bodies with fewer triangles than this in all cost less to draw than to think about. */
const FEW = 600;
/** Lines of a picture whose size is not known. */
const LINES = 1080;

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
  /** The same body from ever fewer triangles, and how far each strays from it, in metres. */
  private readonly bodies: { readonly body: BufferGeometry; readonly error: number }[] = [];
  private asked = false;

  constructor(
    private readonly render: Pick<GameServices['render'], 'add' | 'camera' | 'lines'>,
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
    this.bodies.push({ body: geometry, error: 0 });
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

  /** Have the body drawn from fewer triangles as well. */
  private simplify(): void {
    this.asked = true;
    const [whole] = this.bodies;
    const known = whole && drawn(whole.body);
    if (!known || (this.most * known.index.length) / 3 < FEW) return;
    whole.body.computeBoundingSphere();
    const half = whole.body.boundingSphere?.radius ?? 0;
    const errors = STRAYS.map((share) => share * half);
    void fewerLater(known, errors).then((found) => {
      if (!this.bodies.length) return;
      for (const { index, error } of found)
        this.bodies.push({ body: drawnFrom(whole.body, index), error });
    });
  }

  /** The body from the fewest triangles that nobody can tell from the real one on any of them. */
  private bodyFor(count: number): BufferGeometry {
    const { bodies, matrices, render, mesh } = this;
    if (bodies.length < 2) return mesh.geometry;
    const { matrixWorld, projectionMatrix } = render.camera;
    const [ex = 0, ey = 0, ez = 0] = matrixWorld.elements.slice(12, 15);
    // Metres to the nearest of them, for each time that it is as large as its shape.
    let near = Infinity;
    for (let o = 0; o < count * 16; o += 16) {
      const size = Math.hypot(matrices[o] ?? 0, matrices[o + 1] ?? 0, matrices[o + 2] ?? 0);
      if (!(size > 0)) continue;
      const far = Math.hypot(
        (matrices[o + 12] ?? 0) - ex,
        (matrices[o + 13] ?? 0) - ey,
        (matrices[o + 14] ?? 0) - ez,
      );
      near = Math.min(near, (far - SLACK) / size - (bodies[0]?.body.boundingSphere?.radius ?? 0));
    }
    const pixels = ((render.lines ?? LINES) / 2) * (projectionMatrix.elements[5] || 1);
    const allowed = (UNSEEN * near) / pixels;
    let at = 0;
    while (at + 1 < bodies.length && (bodies[at + 1]?.error ?? Infinity) <= allowed) at++;
    return bodies[at]?.body ?? mesh.geometry;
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
    if (!this.asked) this.simplify();
    mesh.geometry = this.bodyFor(count);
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
    for (const { body } of this.bodies.splice(0)) body.dispose();
    this.mesh.material.dispose();
    this.mesh.dispose();
  }
}
