import type { Vec3 } from '../contracts';

/** An upright piece of glass in the wall of a home, as somebody outside finds it. */
export interface Pane {
  /** The middle of it. */
  readonly at: Vec3;
  /** Unit vector out of the room. */
  readonly out: readonly [x: number, z: number];
  /** Half of how wide and how tall it is. */
  readonly half: readonly [across: number, up: number];
  readonly round?: boolean;
  /** It lets light in from above. Nobody comes to look in there. */
  readonly high?: boolean;
}

const met: [across: number, up: number] = [0, 0];

/**
 * Where a look from `eye` to something outside goes through the plane of a pane: metres across from
 * its middle, and up. Null if it does not.
 */
export function crossing(
  { at, out }: Pane,
  eye: Vec3,
  p: Vec3,
): readonly [across: number, up: number] | null {
  const near = (at[0] - eye[0]) * out[0] + (at[2] - eye[2]) * out[1];
  const far = (p[0] - eye[0]) * out[0] + (p[2] - eye[2]) * out[1];
  if (near < 0 || far <= near) return null;
  const t = near / far;
  const [x, z] = [eye[0] + (p[0] - eye[0]) * t - at[0], eye[2] + (p[2] - eye[2]) * t - at[2]];
  met[0] = z * out[0] - x * out[1];
  met[1] = eye[1] + (p[1] - eye[1]) * t - at[1];
  return met;
}

/** Whether somebody in the room can see that point through one of these. */
export function through(panes: readonly Pane[], eye: Vec3, p: Vec3): boolean {
  return panes.some((pane) => {
    const on = crossing(pane, eye, p);
    if (!on) return false;
    const [across, up] = [Math.abs(on[0]) / pane.half[0], Math.abs(on[1]) / pane.half[1]];
    return pane.round ? Math.hypot(across, up) < 1 : across < 1 && up < 1;
  });
}
