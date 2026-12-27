import type { Vec3 } from '../contracts';
import { chance, settle } from './land';
import type { Point } from './round';
import { clamp, veer, type Rover, type Sea } from './sea';

const { asin, atan2, hypot, max, PI, sin } = Math;

/** How it means to look. See `burble-body` for what the numbers are. */
export interface Mien {
  readonly plumes: number;
  readonly paws: number;
  readonly shut: number;
  readonly tilt: number;
  /** It turns its head to somebody. */
  readonly watches: boolean;
  /** It blinks slowly, at somebody that it likes. */
  readonly fond?: boolean;
}

/** All that the face of the soft one does, which never goes from one look to the next at once. */
export class Countenance {
  /** Eyes shut, plumes, and flippers. */
  readonly mien: Point = [0, 0.2, 0];
  /** Which way its head is: to the side, up, and leaning. */
  readonly face: Point = [0, 0, 0];
  private blink = 2;
  private lids = 0;

  hold(
    { time }: Sea,
    dt: number,
    { position: p, nose }: Pick<Rover, 'position' | 'nose'>,
    eye: Vec3,
    want: Mien,
  ): void {
    const { mien, face } = this;
    this.blink -= dt;
    if (this.blink < 0) this.blink = 2.2 + 4 * chance(time);
    const long = want.fond ? 0.55 : 0.2;
    const wink = this.blink < long ? sin((this.blink / long) * PI) : 0;
    this.lids = settle(this.lids, want.shut, 9, dt);
    mien[0] = clamp(max(this.lids, wink));
    mien[1] = settle(mien[1], want.plumes, 5, dt);
    mien[2] = settle(mien[2], want.paws, 6, dt);

    let [yaw, pitch] = [0, 0];
    if (want.watches) {
      const [dx, dy, dz] = [eye[0] - p[0], eye[1] - p[1] - 0.05, eye[2] - p[2]];
      yaw = clamp(veer(atan2(nose[0], nose[2]), atan2(dx, dz)), -0.95, 0.95);
      pitch = clamp(atan2(dy, hypot(dx, dz)) - asin(clamp(nose[1], -1, 1)), -0.85, 0.7);
    }
    face[0] = settle(face[0], yaw, 6, dt);
    face[1] = settle(face[1], pitch, 6, dt);
    face[2] = settle(face[2], want.tilt, 4, dt);
  }
}
