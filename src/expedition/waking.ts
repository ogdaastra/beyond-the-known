import { Quaternion, Vector3 } from 'three';
import {
  SYSTEM_ORDER,
  audioCueId,
  type GameServices,
  type GameSystem,
  type InputAction,
  type Unsubscribe,
  type Vec3,
} from '../contracts';

const { atan2, exp, hypot, max, min, sin } = Math;
const ramp = (n: number, from: number, to: number) => {
  const t = max(0, min(1, (n - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** A bed as it stands in the world just now. */
export interface Lie {
  /** Where the eyes are of somebody who lies in it, and who sits up in it. */
  readonly lying: Vec3;
  readonly sitting: Vec3;
  /** Radians to look along it to their own feet, and out into the room. */
  readonly foot: number;
  readonly room: number;
}
export interface Bunk {
  /** Null once it is gone. Asked every frame, because some of them are in something that moves. */
  readonly lie: () => Lie | null;
  /** Turn whoever slept in it round to face the room, where that is not done by moving their feet. */
  readonly turn?: () => void;
  /** They lie on a floor, with nothing under them and nothing over them. */
  readonly bare?: boolean;
}

/** The same in a room of its own frame: both ways are given from its middle. */
export interface Bed {
  readonly lying: Vec3;
  readonly sitting: Vec3;
  readonly foot: Vec3;
  readonly room: Vec3;
}

/** What happens to whoever sleeps, from when they lie down to when they stand. */
export interface Nights {
  fall(): void;
  /** The night is over but for this: a dream that is ready to begin, if there is one. */
  dream(): Promise<(() => Promise<boolean>) | null>;
  /** They open their eyes, after a dream that ended badly or not. Resolves when they are up. */
  rise(bunk: Bunk | null, bad: boolean): Promise<void>;
}

/** Works out a bed in the world from one in a room, by whatever takes a point from there to here. */
export function lieOf(place: (at: Vec3) => Vec3, bed: Bed): Lie {
  const from = place([0, 0, 0]);
  const way = (to: Vec3) => {
    const at = place(to);
    return atan2(from[0] - at[0], from[2] - at[2]);
  };
  return {
    lying: place(bed.lying),
    sitting: place(bed.sitting),
    foot: way(bed.foot),
    room: way(bed.room),
  };
}

/** Seconds from the moment that the world comes back, for each thing that a body does by itself. */
export interface Course {
  readonly hand: number;
  readonly sits: readonly [from: number, to: number];
  readonly stands: readonly [from: number, to: number];
}
export const slowly: Course = { hand: 1.35, sits: [3.7, 5.2], stands: [5.8, 7.1] };
/** Out of a bad dream they are upright before they know where they are. */
export const startled: Course = { hand: 2.2, sits: [0.32, 0.92], stands: [4.5, 5.8] };
/** Whoever wants to be up already is. */
const HURRY = 0.45;
/** Radians above the level that somebody on a pillow looks. */
const LOOKS_UP = 1.12;
/** Metres that they can be moved by before they are somewhere else. */
const MOVED = 1.2;
/** How far a stick is pushed before it means to get up. */
const PUSH = 0.35;
const walks: readonly InputAction[] = ['move_forward', 'move_back', 'move_left', 'move_right'];
const rises: readonly InputAction[] = ['jump', 'crouch', 'interact'];

/** How far they sit, and how far they stand, each from 0 to 1. */
export const postureAt = (time: number, { sits, stands }: Course): readonly [number, number] => [
  ramp(time, ...sits),
  ramp(time, ...stands),
];

interface Sleeper {
  readonly feet: Vec3 | null;
  setDown(feet: Vec3, yaw: number, pitch?: number): void;
}
export interface Rousing {
  readonly still: () => boolean;
  /** How much the view may move by itself, from 0 to 1. */
  readonly share: () => number;
  /** A hand comes up and finds their face. */
  readonly rouse: () => void;
}

/**
 * Coming round: they are on their back in the bed that they lay down in, and it takes them a moment.
 * As with a chair only the eyes are there, just before the picture is drawn. Their feet have been where
 * they will stand all along, so nothing can go wrong with getting up.
 */
export class Waking implements GameSystem {
  readonly id = 'waking';
  readonly order = SYSTEM_ORDER.render - 0.5;
  private services: GameServices | null = null;
  private bunk: Bunk | null = null;
  private course = slowly;
  private time = 0;
  /** From 0 to 1, once they have had enough of it. */
  private hurry = 0;
  private hurried = false;
  /** A key that was held as they woke up does not count. */
  private held = true;
  private told = 0;
  private feet: Vec3 = [0, 0, 0];
  private done: (() => void) | null = null;
  private moved = false;
  /** How they looked when they woke up. Only what the mouse does to it is felt lying down. */
  private known = false;
  private readonly first = new Quaternion();
  private readonly eye = new Vector3();
  private readonly gaze = new Quaternion();
  private readonly at = new Vector3();
  private readonly turn = new Quaternion();
  private readonly nod = new Quaternion();
  private readonly off: Unsubscribe[] = [];

  constructor(
    private readonly sleeper: Sleeper,
    private readonly body: Rousing,
  ) {}

  /** Puts the eyes back. It has to run as well, after the frame is drawn. */
  readonly home: GameSystem = {
    id: 'waking-home',
    order: SYSTEM_ORDER.render + 1,
    update: () => {
      this.restore();
    },
  };

  /** They are not on their feet yet. */
  get down(): boolean {
    return !!this.bunk && !this.hurried;
  }
  /** Their eyes are not where they stand. */
  get away(): boolean {
    return !!this.bunk;
  }
  /** How far their senses still are from the world, from 1 to 0. The ears come back before the eyes. */
  get drowsy(): number {
    return this.bunk ? (1 - this.hurry) * exp(-this.time / 1.1) : 0;
  }
  /** The same for eyes that cannot agree yet on what they see. */
  get blurred(): number {
    return this.bunk ? (1 - this.hurry) * (1 - ramp(this.time, 1.6, 4.2)) : 0;
  }

  init(services: GameServices): void {
    if (this.services) throw new Error('Waking already active');
    this.services = services;
    this.off.push(
      services.bus.on('save:loaded', () => {
        this.leave();
      }),
      services.bus.on('survival:collapsed', () => {
        this.leave();
      }),
    );
  }

  /** The night is over. Resolves when they are on their feet, which is at once if nothing may move. */
  begin(bunk: Bunk, bad: boolean): Promise<void> {
    const { services, sleeper, body } = this;
    const lie = bunk.lie();
    const { feet } = sleeper;
    this.leave();
    // In something that moves it is the room that carries them, and their feet are its business.
    const lost = !feet && !bunk.turn;
    if (!services || !lie || lost || body.still() || body.share() <= 0) return Promise.resolve();
    this.bunk = bunk;
    this.course = bad ? startled : slowly;
    this.time = this.hurry = this.told = 0;
    this.hurried = this.known = false;
    this.held = true;
    if (bunk.turn) bunk.turn();
    else if (feet) sleeper.setDown(feet, lie.room, 0);
    this.feet = [...(sleeper.feet ?? feet ?? [0, 0, 0])];
    return new Promise((done) => {
      this.done = done;
    });
  }

  private leave(): void {
    this.restore();
    this.bunk = null;
    const { done } = this;
    this.done = null;
    done?.();
  }

  private wantsUp({ input }: GameServices): boolean {
    const wants =
      walks.some((action) => input.amount(action) > PUSH) ||
      rises.some((action) => input.isDown(action));
    if (!wants) this.held = false;
    return !this.held && wants;
  }

  /** What the bed and the blanket have to say about each thing that they do. */
  private hear(services: GameServices): void {
    const { hand, sits, stands } = this.course;
    const calls = this.bunk?.bare
      ? ([
          [hand - 0.55, 'suit_rustle'],
          [sits[0], 'suit_shift'],
          [stands[0], 'suit_rustle'],
        ] as const)
      : ([
          [hand - 0.55, 'bunk_turns'],
          [sits[0], 'blanket'],
          [sits[0] + 0.12, 'bunk_creaks'],
          [stands[0], 'bunk_creaks'],
        ] as const);
    const moments = [...calls].sort(([a], [b]) => a - b);
    for (let next = moments[this.told]; next && this.time >= next[0]; next = moments[this.told]) {
      this.told++;
      services.audio.play(audioCueId(next[1]), {});
    }
  }

  update(dt: number): void {
    const { services, bunk, sleeper, course } = this;
    this.restore();
    if (!services || !bunk) return;
    const lie = bunk.lie();
    const { feet } = sleeper;
    const gone =
      !bunk.turn && (!feet || hypot(...feet.map((at, i) => at - (this.feet[i] ?? 0))) > MOVED);
    if (!lie || gone) {
      this.leave();
      return;
    }
    const { clock, render } = services;
    if (!clock.paused) {
      const before = this.time;
      this.time += dt;
      if (!this.hurried && this.wantsUp(services)) {
        this.hurried = true;
        services.audio.play(audioCueId(bunk.bare ? 'suit_rustle' : 'blanket'), {});
      }
      if (this.hurried) this.hurry = min(1, this.hurry + dt / HURRY);
      else {
        this.hear(services);
        if (before < course.hand && this.time >= course.hand) this.body.rouse();
      }
      if (this.hurry >= 1 || this.time >= course.stands[1]) {
        this.leave();
        return;
      }
    }

    const { camera } = render;
    const { eye, gaze, at, turn, nod, first } = this;
    if (!this.known) {
      this.known = true;
      first.copy(camera.quaternion).invert();
    }
    eye.copy(camera.position);
    gaze.copy(camera.quaternion);
    this.moved = true;
    const t = this.time;
    const share = this.body.share();
    const [sat, stood] = postureAt(t, course);
    const up = max(stood, ramp(this.hurry, 0, 1));

    // The head comes up in an arc about the hips, and hangs a little before it is held straight.
    at.fromArray(lie.lying).lerp(eye.clone().fromArray(lie.sitting), sat);
    eye.copy(camera.position);
    at.y += 0.1 * sin(Math.PI * sat);
    const drifts = (1 - sat) * share;
    const pitch =
      LOOKS_UP * (1 - sat) - 0.34 * sin(Math.PI * ramp(t, course.sits[0], course.stands[0])) * sat;
    const yaw = lie.foot + drifts * (0.13 * sin(t * 0.9 + 0.4) + 0.05 * sin(t * 2.1));
    // Nobody lies with their head quite straight on a pillow.
    const roll = drifts * 0.16 * (1 - 0.4 * ramp(t, 1, 3));
    turn.setFromAxisAngle(Y, yaw);
    turn.multiply(nod.setFromAxisAngle(X, pitch + drifts * 0.05 * sin(t * 1.3)));
    turn.multiply(nod.setFromAxisAngle(Z, roll));
    // What the mouse has done since they opened their eyes.
    turn.multiply(nod.copy(first).multiply(gaze));

    camera.position.lerpVectors(at, eye, up);
    camera.position.y -= 0.05 * sin(Math.PI * up);
    camera.quaternion.slerpQuaternions(turn, gaze, up);
    camera.updateMatrixWorld();
  }

  private restore(): void {
    if (!this.moved || !this.services) return;
    this.moved = false;
    const { camera } = this.services.render;
    camera.position.copy(this.eye);
    camera.quaternion.copy(this.gaze);
    camera.updateMatrixWorld();
  }

  dispose(): void {
    this.leave();
    for (const off of this.off.splice(0)) off();
    this.services = null;
  }
}
const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const Z = new Vector3(0, 0, 1);
