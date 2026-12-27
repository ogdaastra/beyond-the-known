import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  Vector3,
} from 'three';
import type { Mount } from '../contracts';
import type { Back } from './back';

const { exp, round } = Math;

/** Metres from one point of it to the next, and how many of them there are across and along. */
const STEP = 0.055;
const ACROSS = 17;
const ALONG = 14;
/** How many of those are behind their hands. */
const BEHIND = 5;
/** How dark it is right under a palm, and metres over which that fades. */
const DARK = 0.62;
const FADES = 0.085;

/** What a hand does to the skin that it lies on: where, and how near it is, from 0 to 1. */
export interface Press {
  readonly at: Vector3;
  readonly near: number;
}

/**
 * The skin round both hands, once more, among the hands themselves. Those are drawn after the world and
 * over it, so without this a finger that has dug itself in would lie on top of what it is in. Nobody
 * sees the patch: it only hides what is under it, and takes the shade that the hands throw.
 */
export class Patch {
  readonly root = new Group();
  private readonly shape = new BufferGeometry();
  private readonly at = new BufferAttribute(new Float32Array(ACROSS * ALONG * 3), 3);
  private readonly shade = new BufferAttribute(new Float32Array(ACROSS * ALONG * 4), 4);
  private readonly highs = new Float32Array(ACROSS * ALONG);
  private readonly hides = new MeshBasicMaterial({ colorWrite: false, side: DoubleSide });
  private readonly darkens = new MeshBasicMaterial({
    ...{ color: 0x000000, vertexColors: true, transparent: true, depthWrite: false },
    ...{ side: DoubleSide, fog: false, polygonOffset: true, polygonOffsetFactor: -1 },
  });
  private back: Back | null = null;
  private column = NaN;
  private row = NaN;
  private readonly point = new Vector3();
  private readonly seen = new Vector3();

  constructor() {
    const { root, shape, at, shade } = this;
    const index: number[] = [];
    for (let j = 0; j + 1 < ALONG; j++)
      for (let i = 0; i + 1 < ACROSS; i++) {
        const n = j * ACROSS + i;
        index.push(n, n + 1, n + ACROSS, n + 1, n + ACROSS + 1, n + ACROSS);
      }
    shape.setIndex(index);
    shape.setAttribute('position', at);
    shape.setAttribute('color', shade);
    const hides = new Mesh(shape, this.hides);
    hides.renderOrder = -1;
    const darkens = new Mesh(shape, this.darkens);
    for (const mesh of [hides, darkens]) {
      mesh.frustumCulled = false;
      root.add(mesh);
    }
    root.name = 'patch';
    root.visible = false;
  }

  /** Lay it round `x`, `z` on the body at rest. */
  lay(
    mount: Mount,
    back: Back,
    [x, z]: readonly [number, number],
    presses: readonly Press[],
    toView: (point: Vector3, out: Vector3) => Vector3,
  ): void {
    const { at, shade, highs, point, seen } = this;
    const column = round(x / STEP) - (ACROSS - 1) / 2;
    const row = round(z / STEP) - BEHIND;
    // At rest it never changes, so how high it is only has to be looked up as they move along it.
    if (back !== this.back || column !== this.column || row !== this.row) {
      Object.assign(this, { back, column, row });
      const level = (back.height(x, z) ?? 0) - 0.3;
      for (let n = 0; n < highs.length; n++)
        highs[n] =
          back.height((column + (n % ACROSS)) * STEP, (row + Math.floor(n / ACROSS)) * STEP) ??
          level;
    }
    const out: [number, number, number] = [0, 0, 0];
    for (let n = 0; n < highs.length; n++) {
      const along = Math.floor(n / ACROSS);
      mount.place((column + (n % ACROSS)) * STEP, highs[n] ?? 0, (row + along) * STEP, out);
      toView(point.fromArray(out), seen);
      at.setXYZ(n, seen.x, seen.y, seen.z);
      let light = 1;
      for (const { at: palm, near } of presses)
        light *= 1 - DARK * near * exp(-point.distanceToSquared(palm) / (FADES * FADES));
      shade.setXYZW(n, 0, 0, 0, 1 - light);
    }
    at.needsUpdate = shade.needsUpdate = true;
    this.root.visible = true;
  }

  hide(): void {
    this.root.visible = false;
  }

  dispose(): void {
    this.root.removeFromParent();
    this.shape.dispose();
    this.hides.dispose();
    this.darkens.dispose();
  }
}
