import type { Vec3 } from '../contracts';
import { SCAN_REACH } from './scan-reach';

type Point = [x: number, y: number, z: number];

/** What the eye sees from: where it is, and which way it is looking. */
export interface View {
  readonly eye: Vec3;
  readonly gaze: Vec3;
}

/**
 * One species as the scanner finds it: whichever of them is nearest to the middle of the view.
 * Aiming anywhere at a body counts, not only at the middle of it.
 */
export class Sighting {
  readonly position: Point = [Infinity, 0, 0];
  /** The one that was found: the middle of its body, and half as wide as that is. */
  readonly body = { at: [Infinity, 0, 0] as Point, radius: 0 };
  private least = Infinity;

  constructor(
    private readonly view: View,
    private readonly reach = SCAN_REACH,
  ) {}

  /** `lift` is from its place to the middle of its body, and `girth` is half as wide as it is. */
  consider(at: Vec3, girth: number, lift = 0): void {
    const { eye, gaze } = this.view;
    const dx = at[0] - eye[0];
    const dy = at[1] + lift - eye[1];
    const dz = at[2] - eye[2];
    const along = dx * gaze[0] + dy * gaze[1] + dz * gaze[2];
    if (along <= 0) return;
    const ox = dx - along * gaze[0];
    const oy = dy - along * gaze[1];
    const oz = dz - along * gaze[2];
    const wide = Math.hypot(ox, oy, oz);
    // The part of it nearest to the line of sight.
    const keep = wide > girth ? 1 - girth / wide : 0;
    // The skin of it, because its own bones would be in the way of the middle.
    const near = Math.max(
      Math.min(along, 0.1),
      along - Math.sqrt(Math.max(0, girth ** 2 - wide ** 2)),
    );
    if (Math.hypot(near, wide * keep) > this.reach) return;
    // Of two that are both in line, the closer one.
    const score = (wide * keep) / along + along * 1e-4;
    if (score >= this.least) return;
    this.least = score;
    this.body.at[0] = at[0];
    this.body.at[1] = at[1] + lift;
    this.body.at[2] = at[2];
    this.body.radius = girth;
    this.position[0] = eye[0] + near * gaze[0] + ox * keep;
    this.position[1] = eye[1] + near * gaze[1] + oy * keep;
    this.position[2] = eye[2] + near * gaze[2] + oz * keep;
  }

  reset(): void {
    this.least = Infinity;
    this.position[0] = this.body.at[0] = Infinity;
  }
}
