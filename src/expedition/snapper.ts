import {
  MathUtils,
  CanvasTexture,
  CircleGeometry,
  CylinderGeometry,
  Group,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  SphereGeometry,
  SRGBColorSpace,
  Vector3,
  type PerspectiveCamera,
} from 'three';
import {
  SYSTEM_ORDER,
  audioCueId,
  type GameServices,
  type Sight,
  type GameSystem,
  type InputAction,
  type MovementMode,
  type Vec3,
} from '../contracts';
import { MENU, keyName } from '../core';
import { develop, type Rings } from './develop';
import type { Expedition } from './expedition';
import { clock, ROLL, type Photo, type Photos } from './photos';
import type { DrawnName } from './printed/held';
import { DIAL, GRIP, LEVER, VIAL, WIRE } from './printed/snapper';

/** The slope of half the lens that the hands are drawn with: 58 degrees from top to foot. */
const TALL = Math.tan((29 * Math.PI) / 180);
/** Metres from the eyes to the finder, where the window is wide enough for it. */
const NEAR = 0.185;

/** How far off the finder is held in a window of this shape, and how much of its height is in it. */
export function finder(aspect: number): { readonly far: number; readonly share: number } {
  // All of the wire can be seen, with a little beside it, also in an upright window.
  const far = Math.max(NEAR, (WIRE.wide + 0.013) / (TALL * aspect));
  return { far, share: WIRE.high / (TALL * far) };
}

const gripOf = (side: -1 | 1) =>
  new Matrix4().makeRotationY(0.34 * side).setPosition(GRIP.out * side, GRIP.up, GRIP.back);
const GRIPS = [gripOf(-1), gripOf(1)] as const;
const FINDER = [0, WIRE.up, WIRE.z] as const;

/** Seconds from one picture until the next can be taken, and in which the film is wound on. */
export const AGAIN = 1.35;
const WINDS = [0.42, 1.12] as const;
/** Seconds that a press waits for the camera to get to their eyes. */
const WAITS = 0.7;
/** Seconds that a button has to stay down for the camera, where it has another use as well. */
export const HOLD = 0.34;
/** Seconds round a beat in which it gets into the picture. */
const EARLY = 0.12;
const LATE = 0.55;

/** The roll as a clock face: how much is left of it stands at the mark. */
function dialFace(): CanvasTexture | null {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const pen = canvas.getContext('2d');
  if (!pen) return null;
  pen.fillStyle = '#efe3c2';
  pen.fillRect(0, 0, 256, 256);
  pen.translate(128, 128);
  for (let i = 0; i <= ROLL; i++) {
    pen.save();
    pen.rotate((i / (ROLL + 1)) * 2 * Math.PI);
    const tens = i % 4 === 0;
    pen.fillStyle = i ? '#20303c' : '#d8541c';
    pen.fillRect(-2, -118, 4, tens ? 18 : 10);
    if (tens) {
      pen.font = '700 34px sans-serif';
      pen.textAlign = 'center';
      pen.textBaseline = 'middle';
      pen.fillText(String(i), 0, -76);
    }
    pen.restore();
  }
  const face = new CanvasTexture(canvas);
  face.colorSpace = SRGBColorSpace;
  face.anisotropy = 4;
  return face;
}

/** Something on a spring of its own, which goes past where it should be before it comes to rest. */
class Loose {
  value = 0;
  private speed = 0;
  set(value: number): void {
    this.value = value;
    this.speed = 0;
  }
  step(dt: number, to: number, rate: number, damping: number): void {
    this.speed += ((to - this.value) * rate * rate - 2 * damping * rate * this.speed) * dt;
    this.value += this.speed * dt;
  }
}

/** The camera as it is held, with what moves on it. */
class Model {
  readonly root = new Group();
  private readonly lever = new Group();
  private readonly dial = new Group();
  private readonly bubble = new Mesh(
    new SphereGeometry(0.0034, 14, 10).scale(1.5, 0.62, 0.8),
    new MeshBasicMaterial({ color: 0xf4ffe0, transparent: true, opacity: 0.8 }),
  );
  private readonly face: CanvasTexture | null;
  private readonly level = new Loose();
  private readonly turned = new Loose();

  constructor(part: (name: DrawnName) => Mesh) {
    this.root.name = 'snapper';
    this.lever.position.set(...LEVER);
    this.lever.add(part('snapper-lever'));
    const vial = new Group();
    vial.position.set(...VIAL);
    this.bubble.position.y = 0.0016;
    this.bubble.renderOrder = 2;
    vial.add(part('snapper-vial'), this.bubble);
    this.face = dialFace();
    const plate = new Mesh(
      new CircleGeometry(0.0131, 36),
      new MeshBasicMaterial({ map: this.face, color: 0xb9b4a8 }),
    );
    plate.rotation.x = -Math.PI / 2;
    this.dial.position.set(DIAL[0], DIAL[1] - 0.0004, DIAL[2]);
    const under = new Mesh(
      new CylinderGeometry(0.0134, 0.0134, 0.0034, 36, 1, true),
      new MeshBasicMaterial({ color: 0x8f897a }),
    );
    under.position.y = -0.0018;
    this.dial.add(plate, under);
    this.root.add(part('snapper'), this.lever, vial, this.dial);
  }

  /** `tilt` is how far it is off level, or is swung round, from -1 to 1. */
  move(dt: number, still: boolean, wind: number, left: number, tilt: number, now: number): void {
    this.lever.rotation.y = -0.6 - 1.9 * MathUtils.smoothstep(wind, 0, 1);
    const to = (left / (ROLL + 1)) * 2 * Math.PI;
    if (still) {
      this.turned.set(to);
      this.level.set(0);
    } else {
      this.turned.step(dt, to, 14, 0.6);
      this.level.step(dt, MathUtils.clamp(tilt, -1, 1), 9, 0.35);
    }
    this.dial.rotation.y = this.turned.value;
    this.bubble.position.x =
      0.011 * MathUtils.clamp(this.level.value, -1, 1) +
      (still ? 0 : 0.0004 * (Math.sin(now * 0.9) + Math.sin(now * 1.46 + 2)));
  }

  dispose(): void {
    this.root.traverse((one) => {
      if (!(one instanceof Mesh) || !(one.material instanceof MeshBasicMaterial)) return;
      (one.geometry as SphereGeometry).dispose();
      one.material.dispose();
    });
    this.face?.dispose();
  }
}

/** What it is told about the world that a picture is taken of. */
export interface Scenery {
  readonly movement: () => MovementMode;
  /** Something else has their hands or their eyes: a vehicle, a bodger, a clam. */
  readonly barred: () => boolean;
  /** How far it is up at their eyes now, from 0 to 1. */
  readonly sighted: () => number;
  readonly when: () => { readonly day: number; readonly hour: number };
  /** Too dark for a picture without a flash. */
  readonly dark: () => boolean;
  readonly flash: (strength: number) => void;
  /** The find that the picture is of, going by so much of the view round its middle. */
  readonly subject: (share: number) => string | null;
  /** Seconds since the last beat and until the next one, and where it comes from. */
  readonly beat: (eye: Vec3) => { since: number; until: number; from: Vec3 } | null;
  /** Listen along while it is in their hands, and what was heard round this moment. */
  readonly listen: (on: boolean) => void;
  readonly heard: () => Promise<Blob | null>;
  readonly still: () => boolean;
  readonly part: (name: DrawnName) => Mesh;
}

/** Rays over the picture, from side to side and from top to foot, and how far they go. */
const RAYS = [9, 7] as const;
const SEES = 60;

/**
 * What a picture is of: whatever `name` knows by the name of its body, and of several the one that
 * takes up most of it, those in the middle first.
 */
export function subjectOf(
  camera: PerspectiveCamera,
  physics: Pick<GameServices['physics'], 'raycast'>,
  share: number,
  name: (body: string) => string | null,
): string | null {
  const tall = Math.tan((camera.fov * Math.PI) / 360) * share;
  const eye = camera.getWorldPosition(new Vector3()).toArray();
  const way = new Vector3();
  const found = new Map<string, number>();
  for (let i = 0; i < RAYS[0]; i++)
    for (let j = 0; j < RAYS[1]; j++) {
      const x = (2 * (i + 0.5)) / RAYS[0] - 1;
      const y = (2 * (j + 0.5)) / RAYS[1] - 1;
      way.set((x * tall * 4) / 3, y * tall, -1).transformDirection(camera.matrixWorld);
      const hit = physics.raycast(eye, way.toArray(), SEES, ['terrain', 'static', 'creature']);
      const find = hit?.userData ? name(hit.userData) : null;
      if (find) found.set(find, (found.get(find) ?? 0) + 1.6 - Math.hypot(x, y));
    }
  let best: string | null = null;
  for (const [find, much] of found) if (much > (found.get(best ?? '') ?? 0)) best = find;
  return best;
}

type Services = Pick<GameServices, 'bus' | 'clock' | 'input' | 'render' | 'world'>;

/**
 * The camera. It is held up in both hands, what stands in the wire is what is in the picture, and
 * nothing else is ever on the screen for it.
 */
export class Snapper implements GameSystem {
  readonly id = 'snapper';
  readonly order = SYSTEM_ORDER.gameplay - 3;
  /** The key of the habitat builder, once it is sure that it was not meant for this. */
  builds = false;
  private services: Services | null = null;
  private off: () => void = () => undefined;
  private model: Model | null = null;
  private lift = 0;
  /** Seconds since the last picture, and since a press that could not be answered yet. */
  private since = AGAIN;
  private asked = Infinity;
  /** Seconds that the shared button is down for, or null. */
  private held: number | null = null;
  private wound = true;
  private told = new Set<string>();
  private yaw = 0;
  private readonly at = new Vector3();

  constructor(
    private readonly root: HTMLElement,
    private readonly kit: Expedition,
    readonly photos: Photos,
    private readonly scenery: Scenery,
    /** A picture came out. */
    private readonly taken: (photo: Photo) => void = () => undefined,
    private readonly item = 'itm_snapper',
  ) {}

  init(services: Services): void {
    this.services = services;
    // It takes both hands to get hold of anything alive. Once they have it, the camera can come out.
    this.off = services.bus.on('interaction:performed', ({ verb }) => {
      if (verb === 'cling' && this.out) this.kit.holdBoth(null);
    });
  }

  get carried(): boolean {
    return this.kit.pack.count(this.item) > 0;
  }
  private get out(): boolean {
    return this.kit.inBoth === 'snapper';
  }

  /** For the hands. Null while it is not in them. */
  get view(): { model: Group; load: number; charge: number; sight: Sight } | null {
    const { services, model } = this;
    if (!services || !model || !this.shown) return null;
    const { far } = finder(services.render.camera.aspect);
    const [from, to] = WINDS;
    return {
      ...{ model: model.root, load: 0, charge: 1 },
      sight: {
        ...{ lift: this.lift, finder: FINDER, far, grips: GRIPS, thick: GRIP.thick },
        press: this.since < 0.2 ? 1 : 0,
        wind: MathUtils.clamp((this.since - from) / (to - from), 0, 1) % 1,
      },
    };
  }
  private get shown(): boolean {
    if (!this.out || this.scenery.barred() || this.root.querySelector(MENU)) return false;
    const mode = this.scenery.movement();
    return mode !== 'piloting' && mode !== 'climbing';
  }

  /** Take it in hand, or put it away. Says why not, if it cannot be done. */
  toggle(): string | null {
    const { kit, services } = this;
    if (!services) return 'That cannot be used here.';
    if (!this.out && !this.carried) return 'You have no Snapper on you.';
    if (!this.out && this.scenery.barred()) return 'Not from in here.';
    kit.holdBoth(this.out ? null : 'snapper');
    this.play('kit_move');
    if (this.out) {
      this.model ??= new Model(this.scenery.part);
      this.lift = 0;
      this.since = AGAIN;
      this.asked = Infinity;
      this.once(
        'aim',
        `Aim through the wire. ${this.key('shutter')} takes the picture, ${this.away} puts it away.`,
      );
    }
    return null;
  }

  private key(action: InputAction): string {
    const { input } = this.services ?? {};
    // On the screen the shutter is the button of whatever is in the hand.
    if (input?.device === 'touch' && action === 'shutter') return keyName(input, 'use_equipment');
    return input ? keyName(input, action) : '';
  }
  /** What puts it away, and takes it out again. */
  private get away(): string {
    return this.services?.input.device === 'pad'
      ? `holding ${this.key('build')}`
      : this.key('camera');
  }
  private once(what: string, text: string): void {
    if (this.told.has(what)) return;
    this.told.add(what);
    this.services?.bus.emit('ui:notification', { kind: 'system', text });
  }
  private play(cue: string, where: Vec3 | null = null): void {
    this.services?.bus.emit('audio:cue', { cue: audioCueId(cue), position: where });
  }

  /** On a controller it shares a button: a press is for the builder, and holding it is for this. */
  private keys(input: Services['input'], dt: number, menu: boolean): boolean {
    this.builds = false;
    const shared = input.device === 'pad' && (this.carried || this.out);
    if (!shared) {
      this.held = null;
      this.builds = input.wasPressed('build');
      return input.wasPressed('camera');
    }
    if (menu) this.held = null;
    else if (input.wasPressed('build')) this.held = 0;
    else if (this.held !== null) {
      this.held += dt;
      if (this.held >= HOLD) {
        this.held = null;
        return true;
      }
      if (!input.isDown('build')) {
        this.held = null;
        this.builds = true;
      }
    }
    return false;
  }

  update(dt: number): void {
    const { services, kit, scenery } = this;
    if (!services || services.clock.paused) return;
    const { input, clock, render, bus } = services;
    const menu = !!this.root.querySelector(MENU);
    const toggles = this.keys(input, dt, menu);
    if (toggles && !menu && (this.carried || this.out)) {
      const refusal = this.toggle();
      if (refusal) bus.emit('ui:notification', { kind: 'answer', text: refusal });
    }
    // It may have gone into a locker, or be lost with the rest of a pack.
    if (this.out && !this.carried) kit.holdBoth(null);

    scenery.listen(this.out);

    const still = scenery.still();
    const runs = input.isDown('sprint') && input.amount('move_forward') > 0.2;
    const up = this.shown && !runs;
    this.lift = still
      ? Number(up)
      : MathUtils.clamp(this.lift + (up ? dt / 0.42 : -dt / 0.34), 0, 1);

    const before = this.since;
    this.since += dt;
    if (!this.wound && before < WINDS[0] && this.since >= WINDS[0]) {
      this.wound = true;
      this.play('photo_wind');
    }
    this.asked += dt;
    if (up && (input.wasPressed('shutter') || input.wasPressed('use_equipment'))) this.asked = 0;
    if (up && this.asked < WAITS && this.since >= AGAIN && scenery.sighted() > 0.97) {
      this.asked = Infinity;
      this.shoot(services);
    }

    const { y } = render.camera.rotation;
    const spin = dt > 0 ? Math.atan2(Math.sin(y - this.yaw), Math.cos(y - this.yaw)) / dt : 0;
    this.yaw = y;
    const wind = MathUtils.clamp((this.since - WINDS[0]) / (WINDS[1] - WINDS[0]), 0, 1) % 1;
    this.model?.move(dt, still, wind, this.photos.left, -spin * 0.35, clock.elapsed);
  }

  private shoot({ render, world, bus }: Services): void {
    const { photos, scenery } = this;
    if (!photos.left) {
      this.since = AGAIN - 0.4;
      this.play('denied');
      const text = 'The film is full. A bodger prints what is on it.';
      bus.emit('ui:notification', { kind: 'answer', text });
      return;
    }
    if (!render.photograph) return;
    this.since = 0;
    this.wound = false;
    const { camera } = render;
    const { share } = finder(camera.aspect);
    const flash = scenery.dark();
    if (flash) scenery.flash(scenery.still() ? 0.6 : 1);
    this.play(flash ? 'photo_flash' : 'photo_snap');
    const eye = camera.getWorldPosition(this.at).toArray();
    bus.emit('player:photographed', { position: eye });
    const { surfaceY, submerged } = world.sampleWater(eye);
    const depth = submerged && surfaceY !== null ? Math.max(0, surfaceY - eye[1]) : 0;
    const facts = { ...scenery.when(), depth };
    const find = scenery.subject(share);
    const rings = this.rings(camera, eye, share);
    const heard = scenery.heard();
    void render.photograph(share).then(async (picture) => {
      const blob = picture && (await develop(picture, rings, dateOf(facts)));
      if (!blob) return;
      const photo = photos.add({ ...facts, ...(find && { find }) }, blob);
      if (photo) {
        void photos.hear(photo, heard);
        this.taken(photo);
      }
      if (photos.left === ROLL - 1)
        this.once('film', 'That is on the film now. Any bodger prints it.');
    });
  }

  private rings(camera: PerspectiveCamera, eye: Vec3, share: number): Rings | null {
    const beat = this.scenery.beat(eye);
    if (!beat || (beat.since > LATE && beat.until > EARLY)) return null;
    const from = camera.worldToLocal(this.at.fromArray(beat.from)).normalize().toArray();
    const tall = Math.tan((camera.fov * Math.PI) / 360) * share;
    return { from, tall, since: beat.since > LATE ? 0 : beat.since };
  }

  dispose(): void {
    this.model?.dispose();
    this.model = null;
    this.off();
    this.services = null;
  }
}

/** Day, time and depth, as the back of the camera has them. */
export function dateOf({ day, hour, depth }: Pick<Photo, 'day' | 'hour' | 'depth'>): string {
  const deep = Math.round(depth);
  return `${String(day)}  ${clock(hour)}${deep > 0 ? `  -${String(deep)}` : ''}`;
}
