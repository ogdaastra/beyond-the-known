import { MathUtils, Quaternion, Vector3 } from 'three';
import { SYSTEM_ORDER, type GameServices, type GameSystem, type Vec3 } from '../contracts';

const { exp, hypot, sin } = Math;

interface Shot {
  /** Where the camera stands and what it looks at, when the page opens and once it has settled. */
  readonly from: readonly [eye: Vec3, aim: Vec3];
  readonly to: readonly [eye: Vec3, aim: Vec3];
  readonly fov: number;
  /** Seconds that the ground takes to be struck, on the page that says so. */
  readonly struck?: number;
}

/** One for each page. The words are on the left, so what they speak of is on the right. */
export const shots: readonly Shot[] = [
  // The pen by the lockers, which writes down what the ship followed here.
  {
    from: [
      [28.86, 9.56, 85.98],
      [29.02, 9.5, 86.36],
    ],
    to: [
      [28.76, 9.66, 85.62],
      [29.08, 9.48, 86.36],
    ],
    fov: 50,
  },
  // The sea, and where it ends.
  {
    from: [
      [8, 9.1, 58],
      [2, 9.6, 0],
    ],
    to: [
      [10, 9.5, 57],
      [2, 9.7, 0],
    ],
    fov: 46,
  },
  // The points of stone on the headland.
  {
    from: [
      [16, 9.7, 80],
      [66, 20, 48],
    ],
    to: [
      [17, 9.8, 78.4],
      [67, 21.5, 48],
    ],
    fov: 34,
    struck: 0.35,
  },
  // The craft with its doors open, and the bay in front of it.
  {
    from: [
      [40, 11.6, 97],
      [24, 9.6, 76],
    ],
    to: [
      [39, 11.2, 98],
      [23, 9.6, 76],
    ],
    fov: 52,
  },
];

/** Seconds in which a shot goes most of its way. It never quite stands still. */
const DRIFTS = 5;
/** Seconds into the first page at which the pen is kicked. */
const KICKED = 1.8;
/** Metres from the landing in which the land round it is there to be looked at. */
const REACH = 70;

interface Stage {
  readonly landing: Vec3;
  /** Seconds from one beat of the ground to the next. */
  readonly beat: number;
  readonly still: () => boolean;
  /** They look through something else already. */
  readonly taken: () => boolean;
  /** Lets the sea go on while the game stands still. */
  readonly flow: (dt: number) => void;
  /** What time it is for the pen recorder, or null for the time that it is. */
  readonly pen: (seconds: number | null) => void;
}

/**
 * What is seen behind the words of the opening: the real landing, from four places. As with a chair
 * only the picture is taken from there. The explorer stands where they will wake up all along.
 */
export class Arrival implements GameSystem {
  readonly id = 'arrival';
  readonly order = SYSTEM_ORDER.render - 0.25;
  private services: GameServices | null = null;
  private shot: Shot | null = null;
  private time = 0;
  private moved = false;
  private readonly eye = new Vector3();
  private readonly gaze = new Quaternion();
  private fov = 0;
  private readonly at = new Vector3();
  private readonly aim = new Vector3();
  private readonly end = new Vector3();

  constructor(private readonly stage: Stage) {}

  /** Puts the eyes back, once the frame is drawn. */
  readonly home: GameSystem = {
    id: 'arrival-home',
    order: SYSTEM_ORDER.render + 1,
    update: () => {
      this.restore();
    },
  };

  get on(): boolean {
    return !!this.shot;
  }

  init(services: GameServices): void {
    this.services = services;
  }

  /** Whether there is anything to show. Shown again from far away, the landing is not there. */
  get ready(): boolean {
    const { services, stage } = this;
    if (!services || stage.taken()) return false;
    const { x, z } = services.render.camera.position;
    return hypot(x - stage.landing[0], z - stage.landing[2]) < REACH;
  }

  show(page: number): void {
    this.shot = shots[page] ?? this.shot;
    this.time = 0;
  }

  leave(): void {
    this.restore();
    if (!this.shot) return;
    this.shot = null;
    this.stage.pen(null);
    this.services?.render.setOutside?.(null);
  }

  update(dt: number): void {
    const { services, shot, stage, at, aim, end } = this;
    this.restore();
    if (!services || !shot) return;
    const { render, clock } = services;
    const { camera } = render;
    const still = stage.still();
    this.time += dt;
    if (clock.paused) stage.flow(dt);
    stage.pen(stage.beat - KICKED + this.time);

    this.eye.copy(camera.position);
    this.gaze.copy(camera.quaternion);
    this.fov = camera.fov;
    this.moved = true;
    const t = still ? 1 : 1 - exp(-this.time / DRIFTS);
    at.fromArray(shot.from[0]).lerp(end.fromArray(shot.to[0]), t);
    aim.fromArray(shot.from[1]).lerp(end.fromArray(shot.to[1]), t);
    camera.position.copy(at);
    camera.lookAt(aim);
    // It comes up through the ground, and through whatever stands on it.
    const since = this.time - (shot.struck ?? Infinity);
    if (since > 0 && !still) camera.rotateX(0.0035 * exp(-since * 3.2) * sin(since * 34));
    // A narrow window sees as much from side to side, up to a point.
    camera.fov = shot.fov * MathUtils.clamp(1.6 / camera.aspect, 1, 1.35);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    render.setOutside?.(0);
  }

  private restore(): void {
    if (!this.moved || !this.services) return;
    this.moved = false;
    const { camera } = this.services.render;
    camera.position.copy(this.eye);
    camera.quaternion.copy(this.gaze);
    camera.fov = this.fov;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }

  dispose(): void {
    this.leave();
    this.services = null;
  }
}
