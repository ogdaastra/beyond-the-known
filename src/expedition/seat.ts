import { MathUtils, Object3D, Quaternion, Vector3 } from 'three';
import {
  SYSTEM_ORDER,
  type GameServices,
  type GameSystem,
  type Handles,
  type InputAction,
  type Unsubscribe,
  type Vec3,
} from '../contracts';
import { keyName } from '../core';

/** How somebody fits into a chair: metres to either side of their eyes, down from them and ahead. */
export interface Lap {
  readonly palms: Vec3;
  /** The middle of each sole, or of each ankle where the legs are crossed. */
  readonly soles: Vec3;
  readonly folded?: boolean;
}

/** Somewhere to sit down, in the world. */
export interface Chair {
  /** Where the eyes of whoever sits in it are. */
  readonly eye: Vec3;
  /** Radians about the upright from +X to where it faces. */
  readonly angle: number;
  /** Metres from those eyes to the glass that it looks out of, and to either end of that glass. */
  readonly glass?: { readonly ahead: number; readonly aside: number };
  readonly lap: Lap;
  /** Is it still there? */
  readonly stands: () => boolean;
  /** Each frame that somebody sits in it. */
  readonly ease: (dt: number) => void;
  /** Let a few minutes go by. */
  readonly linger: () => void;
}

interface Sitter {
  readonly feet: Vec3 | null;
  setDown(feet: Vec3, yaw: number, pitch?: number): void;
}

/** Seconds to sit down, and to be on their feet again. */
const [DOWN, UP] = [0.85, 0.5];
/** Seconds that the keys are named. After that there is only the view. */
const HELP = 9;
/** Metres that whoever sits can be moved by before they are somewhere else. */
const MOVED = 0.6;
/** How far a stick is pushed before it means to get up. */
const PUSH = 0.35;
const walks: readonly InputAction[] = ['move_forward', 'move_back', 'move_left', 'move_right'];
const rises: readonly InputAction[] = ['jump', 'crouch', 'build'];
const smooth = (t: number) => t * t * (3 - 2 * t);

/**
 * Sitting down, for as long as somebody likes. Their feet stay where they were, so that they always
 * get up where there is room: only the eyes go to the chair, just before the picture is drawn, and
 * they are back after it.
 */
export class Seat implements GameSystem {
  readonly id = 'seat';
  // After the eyes have moved with steps and breath, like the sheet of a fabricator.
  readonly order = SYSTEM_ORDER.render - 0.5;
  private services: GameServices | null = null;
  private chair: Chair | null = null;
  private rising = false;
  /** From 0 on their feet to 1 in the chair. */
  private gone = 0;
  private feet: Vec3 = [0, 0, 0];
  /** A key that was held while they sat down does not make them get up. */
  private held = true;
  private helpFor = 0;
  private moved = false;
  /** How they looked when they sat down. The look turns to the front of the chair from there. */
  private readonly first = new Quaternion();
  private readonly eye = new Vector3();
  private readonly gaze = new Quaternion();
  private readonly spot = new Vector3();
  /** Goes along with the eyes, and faces the way that the chair does. Their body hangs on it. */
  private readonly lap = new Object3D();
  private readonly grips = [new Object3D(), new Object3D()] as const;
  private readonly soles = [new Object3D(), new Object3D()] as const;
  private readonly off: Unsubscribe[] = [];
  private readonly panel = document.createElement('div');
  private readonly key = document.createElement('kbd');
  private readonly help = document.createElement('small');

  constructor(
    private readonly root: HTMLElement,
    private readonly sitter: Sitter,
    private readonly still: () => boolean,
  ) {
    const words = document.createElement('span');
    words.textContent = ' · Let some time go by';
    this.panel.className = 'helm-prompt';
    // Low down, where it is out of the view.
    this.panel.dataset['view'] = 'outside';
    this.panel.dataset['kind'] = 'chair';
    this.panel.setAttribute('role', 'status');
    this.panel.hidden = true;
    this.panel.append(this.key, words, this.help);
    this.lap.name = 'lap';
    this.lap.add(...this.grips, ...this.soles);
  }

  /** Puts the eyes back. It has to run as well, after the frame is drawn. */
  readonly home: GameSystem = {
    id: 'seat-home',
    order: SYSTEM_ORDER.render + 1,
    update: () => {
      this.restore();
    },
  };

  /** Somebody sits, or is about to. */
  get taken(): boolean {
    return !!this.chair && !this.rising;
  }
  /** Where the eyes of somebody who sits are. Everything but the picture finds them where they stood. */
  get eyes(): Vec3 | null {
    return this.taken ? (this.chair?.eye ?? null) : null;
  }
  /** The picture is not from where they stand. */
  get away(): boolean {
    return !!this.chair;
  }

  /** What their hands and feet rest on, until they are on their feet again. */
  get handles(): Handles | null {
    const { chair, lap, grips, soles } = this;
    if (!chair) return null;
    return { seat: lap, grips, soles, rests: chair.lap.folded ? 'folded' : 'chair' };
  }

  init(services: GameServices): void {
    if (this.services) throw new Error('Seat already active');
    this.services = services;
    this.root.append(this.panel);
    services.render.add(this.lap, 'world');
    this.off.push(
      services.bus.on('save:loaded', () => {
        this.leave();
      }),
    );
  }

  /** False when they cannot sit down just now. */
  take(chair: Chair): boolean {
    const { services, sitter } = this;
    const { feet } = sitter;
    if (!services || !feet || this.chair) return false;
    this.chair = chair;
    this.rising = false;
    this.gone = 0;
    this.held = true;
    this.helpFor = HELP;
    this.first.copy(services.render.camera.quaternion);
    // Their body turns at once and the picture follows, so the mouse works from the first moment.
    sitter.setDown(feet, Math.atan2(-Math.cos(chair.angle), Math.sin(chair.angle)), 0);
    this.feet = [...(sitter.feet ?? feet)];
    this.fit(chair, services.render.camera.position, 0);
    return true;
  }

  /** Put their body under the eyes, as far on the way from standing to sitting as those are. */
  private fit(
    { eye, angle, lap: { palms, soles, folded } }: Chair,
    eyes: Vector3,
    t: number,
  ): void {
    const { lap, feet } = this;
    lap.position.copy(eyes);
    lap.rotation.y = angle - Math.PI / 2;
    for (const i of [0, 1] as const) {
      const side = i ? 1 : -1;
      this.grips[i].position.set(side * palms[0], -palms[1], -palms[2]);
      const sole = this.soles[i];
      if (folded) {
        // Each foot lies on its outer edge under the other leg, and one is in front of the other.
        sole.rotation.set(0, side * 1.25 * t, side * 1.1 * t, 'YXZ');
        sole.position.set(0, -0.1, -0.044).applyEuler(sole.rotation);
        sole.position.x -= side * soles[0];
        sole.position.y -= soles[1];
        sole.position.z -= soles[2] + (i ? 0 : 0.1);
      } else {
        sole.rotation.set(0, -side * 0.12, 0);
        sole.position.set(side * soles[0], -soles[1], -soles[2]);
      }
      // They stay on the floor, whatever the eyes do over them.
      const height = MathUtils.lerp(feet[1], eye[1] + sole.position.y, t);
      sole.position.lerp(this.spot.set(side * 0.12, 0, 0.05), 1 - t).y = height - eyes.y;
    }
    lap.updateMatrixWorld(true);
  }

  /**
   * What is looked at from the chair, for whoever asks along a look from where they stand. The
   * glass in front of it is solid, so a look out of it begins on the far side.
   */
  aim(): ((origin: [number, number, number], direction: [number, number, number]) => void) | null {
    const { chair } = this;
    if (!chair || !this.taken) return null;
    return (origin, direction) => {
      const { eye, angle, glass } = chair;
      let far = 0;
      if (glass) {
        const [c, s] = [Math.cos(angle), Math.sin(angle)];
        const ahead = direction[0] * c - direction[2] * s;
        const aside = Math.abs(direction[0] * s + direction[2] * c);
        if (ahead > 0.2) far = Math.min(glass.ahead / ahead, glass.aside / Math.max(aside, 1e-3));
      }
      for (const axis of [0, 1, 2] as const) origin[axis] = eye[axis] + direction[axis] * far;
    };
  }

  /** Off the chair at once, because they are somewhere else. */
  private leave(): void {
    this.restore();
    this.chair = null;
    this.gone = 0;
    this.panel.hidden = true;
  }

  private wantsUp({ input }: GameServices): boolean {
    const walking = walks.some((action) => input.amount(action) > PUSH);
    const rising = rises.some((action) => input.isDown(action));
    if (!walking && !rising) this.held = false;
    return !this.held && (walking || rising);
  }

  update(dt: number): void {
    const { services, chair, sitter } = this;
    this.restore();
    if (!services || !chair) return;
    const { clock, input, render } = services;
    const { feet } = sitter;
    if (!feet || Math.hypot(...feet.map((at, i) => at - (this.feet[i] ?? 0))) > MOVED) {
      // Whoever gets up walks off while the picture is still coming after them.
      if (!this.rising) {
        this.leave();
        return;
      }
    }
    if (!clock.paused) {
      if (!this.rising && (!chair.stands() || this.wantsUp(services))) this.rising = true;
      const step = this.still() ? 1 : dt / (this.rising ? UP : DOWN);
      this.gone = MathUtils.clamp(this.gone + (this.rising ? -step : step), 0, 1);
      if (this.rising && this.gone === 0) {
        this.leave();
        return;
      }
      if (this.gone === 1) {
        chair.ease(dt);
        this.helpFor -= dt;
        if (input.wasPressed('interact')) {
          this.helpFor = HELP;
          chair.linger();
        }
      }
    }
    this.tell(services);

    const { camera } = render;
    const { eye, gaze, first, spot } = this;
    eye.copy(camera.position);
    gaze.copy(camera.quaternion);
    this.moved = true;
    const t = smooth(this.gone);
    camera.position.lerp(spot.fromArray(chair.eye), t);
    this.fit(chair, camera.position, t);
    if (!this.rising && this.gone < 1) camera.quaternion.slerpQuaternions(first, gaze, t);
    camera.updateMatrixWorld();
  }

  private tell({ input, clock }: GameServices): void {
    const { panel, key, help } = this;
    panel.hidden = clock.paused || this.rising || this.gone < 1 || this.helpFor <= 0;
    if (panel.hidden) return;
    const name = keyName(input, 'interact');
    if (key.textContent !== name) key.textContent = name;
    const words = input.device === 'pad' ? 'Move the left stick to get up' : 'Walk to get up';
    if (help.textContent !== words) help.textContent = words;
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
    this.panel.remove();
    this.services?.render.remove(this.lap);
    this.services = null;
  }
}
