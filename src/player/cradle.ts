import { Group, Mesh, MeshBasicMaterial, SphereGeometry, Vector3, type Camera } from 'three';
import type { Vec3 } from '../contracts';
import { spot, type Spot } from './back';
import type { Rest } from './feeler';
import type { Clinging } from './first-person-kit';
import { Grasp } from './grasp';
import { clamp, drift, ease, Glide, mix, smooth } from './springs';

const { hypot, sqrt } = Math;

/** Metres from their eyes to the middle of what they hold, and how far that is under their look. */
const OUT = 0.47;
const UNDER = 0.115;
/** Seconds that it takes to lift it there, and to set it down again. */
const LIFTS = 1.15;
const SETS = 0.75;
/** How far they look down at it, in radians. */
const LOOKS = -0.62;
/** Where each palm is against it: out to its own side, up, and away from them. */
const PALMS: Vec3 = [0.78, -0.6, 0.1];
/** The same under something no larger than `SMALL` across, which lies in them like water. */
const UNDER_IT: Vec3 = [0.5, -0.86, 0.02];
const [SMALL, LARGE] = [0.07, 0.13] as const;

/** Half of what is held, across and upright, in metres. */
export type Girth = readonly [across: number, up: number];

export interface CradleOptions {
  readonly camera: () => Camera;
  readonly elapsed: () => number;
  /** Turn the head, in radians. */
  readonly turn: (yaw: number, pitch: number) => void;
  readonly still: () => boolean;
}

/**
 * Two hands round something small and alive, held where it can be looked at. It lies on them, so they
 * never close, and it is put back where it came from unless it goes somewhere by itself.
 */
export class Cradle implements Clinging {
  readonly grasps: readonly [Grasp, Grasp] = [new Grasp(-1), new Grasp(1)];
  readonly among = new Group();
  touches = 0;
  /** The middle of it now, and the way that they face, level. */
  readonly at: [number, number, number] = [0, 0, 0];
  readonly front: [number, number, number] = [0, 0, -1];
  private readonly way = new Glide();
  private readonly spots: readonly [Spot, Spot] = [spot(), spot()];
  private readonly from = new Vector3();
  private readonly held = new Vector3();
  private readonly look = new Vector3();
  private readonly over = new Vector3();
  private readonly beside = new Vector3();
  private size: Girth = [0.1, 0.1];
  private wants: Girth = [0.1, 0.1];
  private holds = false;
  private fresh = true;
  /** What they hold, once more among the hands, so that it hides the fingers behind it. */
  private readonly ball = new SphereGeometry(1, 18, 12);
  private readonly rest: Float32Array;
  private readonly hides = new MeshBasicMaterial({ colorWrite: false });

  constructor(private readonly options: CradleOptions) {
    const { ball, among, hides } = this;
    this.rest = Float32Array.from(ball.getAttribute('position').array);
    const mesh = new Mesh(ball, hides);
    mesh.renderOrder = -1;
    mesh.frustumCulled = false;
    among.add(mesh);
    among.name = 'cradle';
    among.visible = false;
  }

  /** They have something in their hands, or are on their way to it. */
  get on(): boolean {
    return this.holds;
  }
  /** How far it is from where it lay to where they hold it, from 0 to 1. */
  get amount(): number {
    return smooth(this.way.value);
  }
  get rests(): readonly [Rest, Rest] | null {
    return this.holds || this.grasps.some(({ amount }) => amount > 0) ? this.grasps : null;
  }

  /** Take up whatever lies there. */
  take(from: Vec3, size: Girth): void {
    if (this.holds) return;
    this.holds = this.fresh = true;
    this.from.fromArray(from);
    this.size = this.wants = size;
    this.way.set(0);
    this.way.to(1, LIFTS);
    for (const grasp of this.grasps) grasp.reach(0.55);
  }
  /** What they hold is that large from now on. */
  shape(size: Girth): void {
    this.wants = size;
  }
  /** Set it down where it came from, or let it go where it likes. */
  leave(): void {
    if (!this.holds) return;
    this.holds = false;
    this.way.to(0, SETS);
    for (const grasp of this.grasps) grasp.leave();
  }
  forget(): void {
    this.holds = false;
    this.way.set(0);
    for (const grasp of this.grasps) grasp.forget();
  }

  /** Once a frame, after their eyes are where they are. Whoever draws what they hold calls it. */
  step(dt: number): void {
    const { options, way, held, look, over, front, from, at } = this;
    way.step(dt);
    if (!this.holds && way.value <= 0) return;
    const camera = options.camera();
    camera.getWorldDirection(look);
    if (this.holds && dt > 0) {
      const pitch = Math.asin(clamp(look.y, -1, 1));
      options.turn(0, (LOOKS - pitch) * ease(dt, 2.6));
    }
    const flat = hypot(look.x, look.z);
    if (flat > 0.05) {
      front[0] = look.x / flat;
      front[2] = look.z / flat;
    }
    over.set(0, 1, 0).applyQuaternion(camera.quaternion);
    over.multiplyScalar(-UNDER).addScaledVector(look, OUT).add(camera.position);
    if (!options.still()) over.y += 0.004 * drift(options.elapsed() * 0.9, 3);
    if (this.fresh) held.copy(over);
    else held.lerp(over, ease(dt, 9));
    this.fresh = false;
    const share = this.amount;
    // Up first, over the rim of whatever it lies in, and only then towards them.
    look.lerpVectors(from, held, share * share);
    look.y = mix(from.y, held.y, 1 - (1 - share) ** 2);
    look.toArray(at);
    const k = ease(dt, 2.4);
    const [a, b] = this.size;
    this.size = [mix(a, this.wants[0], k), mix(b, this.wants[1], k)];
  }

  /** The two hands as they are seen, for whoever draws them. */
  pose(dt: number, toView: (point: Vector3, out: Vector3) => Vector3): void {
    const { grasps, spots, options, at, front, size, beside, among, ball, rest, over } = this;
    among.visible = this.rests !== null;
    if (dt <= 0 || !among.visible) return;
    const [w, h] = size;
    const large = clamp((w - SMALL) / (LARGE - SMALL), 0, 1);
    const [out, down, away] = [
      mix(UNDER_IT[0], PALMS[0], large),
      mix(UNDER_IT[1], PALMS[1], large),
      mix(UNDER_IT[2], PALMS[2], large),
    ];
    const who = { dt, now: options.elapsed(), toView, turn: options.camera().quaternion };
    for (const i of [0, 1] as const) {
      const side = i ? 1 : -1;
      const { at: on, off, fore } = spots[i];
      // To their right, level.
      beside.set(-front[2], 0, front[0]);
      off
        .copy(beside)
        .multiplyScalar(side * out)
        .addScaledVector(over.fromArray(front), away);
      off.y += down;
      off.normalize();
      const long = sqrt(w * w * (off.x * off.x + off.z * off.z) + h * h * off.y * off.y);
      on.set((off.x * w * w) / long, (off.y * h * h) / long, (off.z * w * w) / long);
      on.add(over.fromArray(at));
      // The fingers go away from them, and round under it.
      fore.fromArray(front).addScaledVector(beside, -0.28 * side);
      fore.y += 0.06;
      fore.addScaledVector(off, -fore.dot(off)).normalize();
      if (grasps[i].update(who, spots[i], 0, BENDS)) this.touches++;
    }
    const place = ball.getAttribute('position');
    for (let n = 0; n < place.count; n++) {
      over.set(
        at[0] + (rest[n * 3] ?? 0) * w * 0.96,
        at[1] + (rest[n * 3 + 1] ?? 0) * h * 0.96,
        at[2] + (rest[n * 3 + 2] ?? 0) * w * 0.96,
      );
      toView(over, beside);
      place.setXYZ(n, beside.x, beside.y, beside.z);
    }
    place.needsUpdate = true;
  }

  dispose(): void {
    this.among.removeFromParent();
    this.ball.dispose();
    this.hides.dispose();
  }
}

/** It is round, so the fingers lie a little flatter than on a back. */
const BENDS = [-0.06, -0.05, -0.04, -0.03] as const;
