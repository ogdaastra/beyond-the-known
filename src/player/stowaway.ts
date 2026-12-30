import {
  BufferAttribute,
  BufferGeometry,
  Color,
  Mesh,
  MeshBasicMaterial,
  Raycaster,
  Vector3,
} from 'three';
import type { Vec3 } from '../contracts';
import { chance, ease } from './springs';
import { uneven } from '../core/uneven';

/** Spots, and the corners of each. They are never quite round. */
const [SPOTS, CORNERS] = [19, 9];
/** Metres that they lie over the glove, so that the two never flicker. */
const OVER = 0.0006;
/** The middle of the patch on the back of the hand, and how far it goes: towards the thumb, and along. */
const middle = [-0.004, 0.006] as const;
const wide = [0.02, 0.03] as const;

/** Spots on the glove of that shape, each lying on it as it curves there. */
function spots(glove: BufferGeometry): BufferGeometry {
  const hand = new Mesh(glove);
  const ray = new Raycaster();
  const [at, normal, up, across, corner] = Array.from({ length: 5 }, () => new Vector3()) as [
    Vector3,
    Vector3,
    Vector3,
    Vector3,
    Vector3,
  ];
  const points: number[] = [];
  for (let n = 0; n < SPOTS; n++) {
    // Close together in the middle, and fewer and smaller further out.
    const turn = 2.4 * n + 0.8 * chance(n, 3);
    const far = Math.sqrt((n + 0.4) / SPOTS);
    at.set(
      -0.09,
      middle[0] + wide[0] * far * Math.sin(turn),
      middle[1] + wide[1] * far * Math.cos(turn),
    );
    ray.set(at, up.set(1, 0, 0));
    const [hit] = ray.intersectObject(hand, false);
    if (!hit?.face) continue;
    normal.copy(hit.face.normal);
    at.copy(hit.point).addScaledVector(normal, OVER);
    across.set(0, 0, 1).cross(normal).normalize();
    up.crossVectors(normal, across);
    const size = (0.0007 + 0.0019 * chance(n, 5) ** 2) * (1.25 - 0.6 * far);
    const rim = Array.from({ length: CORNERS }, (_, i) => {
      const angle = (2 * Math.PI * i) / CORNERS;
      const out = size * (0.86 + 0.28 * chance(n * CORNERS + i, 7));
      corner.copy(at).addScaledVector(across, out * Math.cos(angle));
      return corner.addScaledVector(up, 1.25 * out * Math.sin(angle)).toArray();
    });
    for (const [i, one] of rim.entries())
      points.push(...at.toArray(), ...one, ...(rim[(i + 1) % CORNERS] ?? one));
  }
  const shape = new BufferGeometry();
  shape.setAttribute('position', new BufferAttribute(new Float32Array(points), 3));
  (hand.material as MeshBasicMaterial).dispose();
  return shape;
}

/** What is left of something that lost the hull it lived in, on the back of a glove. */
export class Stowaway {
  private readonly paint = new MeshBasicMaterial({
    ...{ transparent: true, opacity: 0, depthWrite: false, fog: false, side: 2 },
  });
  readonly mesh = new Mesh(new BufferGeometry(), this.paint);
  private readonly hue = new Color();
  private lies: BufferGeometry | null = null;
  private shown = 0;

  constructor() {
    this.mesh.name = 'stowaway';
    this.mesh.visible = false;
    this.mesh.frustumCulled = false;
  }

  /** `hue` is its colour, or null while there is none. `glove` is the shape that it lies on. */
  update(dt: number, now: number, still: boolean, hue: Vec3 | null, glove: BufferGeometry): void {
    const { mesh, paint } = this;
    // It comes and goes so slowly that nobody sees it do either.
    this.shown += (Number(!!hue) - this.shown) * ease(dt, hue ? 0.25 : 0.9);
    mesh.visible = this.shown > 0.01;
    if (!mesh.visible) return;
    if (this.lies !== glove) {
      this.lies = glove;
      mesh.geometry.dispose();
      mesh.geometry = spots(glove);
    }
    if (hue) this.hue.setRGB(...hue);
    paint.color.copy(this.hue);
    const breath = still ? 0.5 : 0.5 + 0.5 * uneven(now * 1.15);
    paint.opacity = this.shown * (0.3 + 0.14 * breath);
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.paint.dispose();
  }
}
