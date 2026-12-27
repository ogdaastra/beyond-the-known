import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  SkinnedMesh,
  Uint16BufferAttribute,
  type Material,
} from 'three';
import type { SuitLook } from '../contracts';
import type { Arm } from './arm';
import { armShape, carried } from './arm-model';
import { HANDOVER, pulled, suiting } from './deeds';
import type { Hands } from './hands';
import { outline, type Felt } from './outline';

const { cos, PI, sin } = Math;
/** The furthest fingertip, in millimetres along the arm. */
const TIP = -190;
/** From here on the sleeve is round enough to have a hem. */
const ROUND_FROM = 40;
const SIDES = 28;

/** The faces in the order of how far up the arm they are, from the fingertips. */
function sorted(shape: BufferGeometry): Float32Array {
  const at = shape.getAttribute('position');
  const { index } = shape;
  const many = (index?.count ?? at.count) / 3;
  const corner = (i: number) => index?.getX(i) ?? i;
  const height = (f: number) =>
    ((at.getZ(corner(f * 3)) + at.getZ(corner(f * 3 + 1)) + at.getZ(corner(f * 3 + 2))) / 3) * 1000;
  const faces = Array.from({ length: many }, (_, f) => [height(f), f] as const);
  faces.sort((a, b) => a[0] - b[0]);
  shape.setIndex(faces.flatMap(([, f]) => [corner(f * 3), corner(f * 3 + 1), corner(f * 3 + 2)]));
  return Float32Array.from(faces, ([z]) => z);
}
function below(heights: Float32Array, z: number): number {
  let [low, high] = [0, heights.length];
  while (low < high) {
    const middle = (low + high) >> 1;
    if ((heights[middle] ?? 0) < z) low = middle + 1;
    else high = middle;
  }
  return low;
}

/** One new sleeve on its way up over the old one. */
class Sleeve {
  private readonly next: SkinnedMesh;
  private readonly hem: SkinnedMesh;
  private readonly old: Float32Array;
  private readonly fresh: Float32Array;
  private readonly felt: Felt;

  constructor(
    private readonly arm: Arm,
    look: SuitLook,
    material: Material,
  ) {
    const { mesh } = arm.model;
    this.old = sorted(mesh.geometry);
    const shape = armShape(arm.side, look);
    this.fresh = sorted(shape);
    this.next = new SkinnedMesh(shape, material);
    this.hem = new SkinnedMesh(new BufferGeometry(), material);
    this.felt = outline(shape, ROUND_FROM, 400);
    const ring = this.hem.geometry;
    const many = SIDES * 5;
    for (const [name, size] of [
      ['position', 3],
      ['color', 3],
      ['skinWeight', 4],
    ] as const)
      ring.setAttribute(name, new Float32BufferAttribute(new Float32Array(many * size), size));
    ring.setAttribute('skinIndex', new Uint16BufferAttribute(new Uint16Array(many * 4), 4));
    const tint = new Color(look.neoprene).multiplyScalar(0.8);
    const colours = ring.getAttribute('color');
    for (let i = 0; i < many; i++) colours.setXYZ(i, tint.r, tint.g, tint.b);
    const faces: number[] = [];
    for (let i = 0; i < SIDES; i++)
      for (let k = 0; k < 4; k++) {
        const [a, b] = [i * 5 + k, ((i + 1) % SIDES) * 5 + k];
        faces.push(a, b, a + 1, b, b + 1, a + 1);
      }
    ring.setIndex(faces);
    for (const one of [this.next, this.hem]) {
      one.frustumCulled = false;
      one.bind(mesh.skeleton, mesh.bindMatrix);
      mesh.parent?.add(one);
    }
    this.next.name = 'next-sleeve';
    this.reach(TIP);
  }

  /** The new one covers the arm up to there. */
  reach(z: number): void {
    const { mesh } = this.arm.model;
    const from = below(this.old, z) * 3;
    mesh.geometry.setDrawRange(from, Infinity);
    this.next.geometry.setDrawRange(0, below(this.fresh, z) * 3);
    this.next.visible = z > TIP;
    this.hem.visible = z > ROUND_FROM && z < 390;
    if (this.hem.visible) this.roll(z);
  }

  /** The edge of it, rolled up on itself. */
  private roll(z: number): void {
    const shape = this.hem.geometry;
    const at = shape.getAttribute('position');
    const index = shape.getAttribute('skinIndex');
    const weight = shape.getAttribute('skinWeight');
    const hold = carried(z);
    for (let i = 0; i < SIDES; i++) {
      const angle = (i / SIDES) * 2 * PI;
      const skin = this.felt(z - 6, angle);
      for (let k = 0; k < 5; k++) {
        const turn = -0.3 + (k / 4) * (PI + 0.6);
        const r = skin + 0.4 + 4.6 * sin(turn) + 0.7 * sin(angle * 9 + z * 0.12);
        const n = i * 5 + k;
        at.setXYZ(n, (cos(angle) * r) / 1000, (sin(angle) * r) / 1000, (z - 7 * cos(turn)) / 1000);
        for (let h = 0; h < 2; h++) {
          index.setComponent(n, h, hold[h]?.[0] ?? 0);
          weight.setComponent(n, h, hold[h]?.[1] ?? 0);
        }
      }
    }
    for (const one of [at, index, weight]) one.needsUpdate = true;
    shape.computeVertexNormals();
  }

  /** It is all the way on. */
  finish(): void {
    const { mesh } = this.arm.model;
    mesh.geometry.dispose();
    mesh.geometry = this.next.geometry;
    mesh.geometry.setDrawRange(0, Infinity);
    this.next.removeFromParent();
    this.hem.removeFromParent();
    this.hem.geometry.dispose();
  }
}

/** Another suit, pulled on over one hand and then over the other, and shut up to the chin. */
export class Change {
  /** The first one is made at once, and the second one a moment later. That keeps each frame short. */
  private readonly sleeves: Sleeve[] = [];
  private cues = 0;
  private dressed = false;

  constructor(
    private readonly hands: Hands,
    private readonly look: SuitLook,
    /** What the new sleeves are made of, the left one first. */
    private readonly cloth: readonly [Material, Material],
    /** Puts the rest of the suit on. */
    private readonly rest: () => void,
    private readonly sound: (cue: string) => void,
  ) {
    this.sew();
    hands.perform(suiting.gesture, 1);
  }

  private sew(): void {
    const { hands, sleeves, cloth, look } = this;
    const i = sleeves.length;
    const [arm, material] = [hands.arms[i], cloth[i]];
    if (arm && material) sleeves.push(new Sleeve(arm, look, material));
  }

  /** Returns whether they are still at it. Whatever comes between leaves them dressed. */
  update(): boolean {
    const { hands, sleeves } = this;
    const time = hands.does(suiting.gesture) ? (hands.job?.time ?? Infinity) : Infinity;
    if (time > 0) this.sew();
    if (time < Infinity)
      for (let next = suiting.cues[this.cues]; next && next[0] <= time;) {
        this.sound(next[1]);
        next = suiting.cues[++this.cues];
      }
    if (time >= suiting.shuts) this.finish();
    else
      for (const [i, sleeve] of sleeves.entries()) sleeve.reach(pulled(time - i * HANDOVER) * 1000);
    return time < Infinity;
  }

  /** All of it is on. */
  finish(): void {
    if (this.dressed) return;
    this.dressed = true;
    while (this.sleeves.length < 2) this.sew();
    for (const sleeve of this.sleeves) sleeve.finish();
    this.rest();
  }
}
