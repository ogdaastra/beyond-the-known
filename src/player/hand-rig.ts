import {
  BoxGeometry,
  BufferAttribute,
  Color,
  CylinderGeometry,
  Group,
  InstancedMesh,
  MathUtils,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Quaternion,
  SphereGeometry,
  TorusGeometry,
  Vector3,
  type BufferGeometry,
  type MeshLambertMaterial,
  type Object3D,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type {
  EntityId,
  GameServices,
  InteractionVerb,
  ItemId,
  MovementMode,
  Strain,
  Unsubscribe,
  Vec2,
  Vec3,
} from '../contracts';
import type { makeFieldKit } from './field-kit';
import { bendable } from './fingers';
import {
  gestures,
  HandState,
  holdPose,
  lengthOf,
  readGesture,
  readStroke,
  strokePush,
  type Curl,
  type Gesture,
  type GestureName,
} from './hand-poses';
import { Respiration, type Lungs } from './respiration';
import { scanBeam } from './scan-beam';
import { receiverScope, scannerScreen, wristScreen } from './tool-screens';

/** What the instruments are connected to. Each is asked for afresh every frame. */
export interface KitSenses {
  /** How far a recording has got, from 0 to 1. */
  readonly scan: () => number;
  readonly signal: () => { readonly strength: number; readonly direction: Vec3 } | null;
  /** Whether the receiver can tell where a signal comes from. */
  readonly calibrated: () => boolean;
  /** The local time in hours, from 0 to 24. */
  readonly hour: () => number | null;
  /** The breath that lets the bubbles go. Only read under water. */
  readonly lungs: () => Lungs | null;
  /** How an item is used, when it is handled at all. */
  readonly handling: (item: ItemId) => 'supply' | 'slot' | null;
}

export type RigServices = {
  render: Pick<GameServices['render'], 'camera'>;
  clock: Pick<GameServices['clock'], 'paused' | 'elapsed'>;
  input: Pick<GameServices['input'], 'isDown' | 'wasPressed'>;
} & Partial<Pick<GameServices, 'bus' | 'sky' | 'survival' | 'physics'>>;

/** How the body is moving. The eyes and the glass in front of them follow it. */
export interface BodyMotion {
  mode: MovementMode;
  /** The walking cycle in radians, two steps to a turn, and how much of it to show. */
  gait: number;
  pace: number;
  /** Metres a second, and the part of that which is upward. */
  speed: number;
  rise: number;
  /** Fullness of the chest and air on its way out, from 0 to 1. */
  fill: number;
  out: number;
  effort: number;
  /** A whole stroke for each turn, how much of it to show, and how hard it pushes now. */
  turn: number;
  stroke: number;
  push: number;
  /** Speed of the last landing, in metres a second, for the frame it happens in. */
  landed: number;
  /** A tool striking home, for the frame it happens in. */
  struck: boolean;
  /** Where a glove is on the glass, in screen units from -1 to 1. */
  wipe: Vec2 | null;
  /** Set by the glass when it can no longer be seen through. */
  fogged: boolean;
}

export interface RigPose {
  readonly dt: number;
  readonly mode: MovementMode;
  readonly still: boolean;
  /** Metres since the last frame, and whether that was travel. */
  readonly distance: number;
  readonly moving: boolean;
  /** Tools raised, or about to be. */
  readonly using: boolean;
  readonly ready: boolean;
  readonly labour: number;
  readonly stroke: number | null;
  readonly towed: number;
  readonly spread: number;
  readonly gliding: boolean;
  readonly gait: number;
  readonly pace: number;
}

type Kit = ReturnType<typeof makeFieldKit>;

const strains: Record<Strain, string> = {
  cold: 'TOO COLD',
  heat: 'TOO HOT',
  pressure: 'PRESSURE',
  air: 'NO AIR',
  hunger: 'NO FOOD',
  thirst: 'NO WATER',
};
const fronts = { overcast: 'CLOUD', rain: 'RAIN', storm: 'STORM', mist: 'MIST', clear: 'CLEAR' };
const points = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;

const curls = {
  rest: [0.3, 0.38, 0.46, 0.54],
  run: [1.25, 1.35, 1.4, 1.45],
  open: [0.05, 0.04, 0.06, 0.1],
  grasp: [1.15, 1.25, 1.3, 1.35],
} as const satisfies Record<string, Curl>;
/** The sleeve of the glove ends here, at the elbow, and the rest of the arm goes on to a shoulder. */
const ELBOW = new Vector3(0, 0, 0.283);
const SHOULDER = new Vector3(0.2, -0.36, 0.14);
/** Where a free right hand waits, out of sight below. */
const WAITING = new Vector3(0.3, -0.62, -0.36);
/** How far the climber rises for each hand moved. */
const HOLD = 0.95;
/** Metres of water covered by one stroke. */
const STROKE = 3.3;

const ease = (dt: number, rate: number) => 1 - Math.exp(-rate * dt);
const smooth = (t: number) => {
  const k = Math.max(0, Math.min(1, t));
  return k * k * (3 - 2 * k);
};

function tint(shape: BufferGeometry, colour: number): BufferGeometry {
  const geometry = shape.index ? shape.toNonIndexed() : shape;
  if (geometry !== shape) shape.dispose();
  geometry.deleteAttribute('uv');
  const { count } = geometry.getAttribute('position');
  const rgb = new Float32Array(count * 3);
  const c = new Color(colour);
  for (let i = 0; i < count; i++) c.toArray(rgb, i * 3);
  geometry.setAttribute('color', new BufferAttribute(rgb, 3));
  return geometry;
}
function weld(parts: BufferGeometry[]): BufferGeometry {
  const whole = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return whole;
}

const dark = 0x202b31;
const sleeve = 0x2a4a5c;
const cream = 0xe7dec3;
const orange = 0xf47736;
const cyan = 0x5fd0ff;

const flask = () =>
  weld([
    tint(new CylinderGeometry(0.021, 0.021, 0.082, 14), cream),
    tint(new CylinderGeometry(0.0216, 0.0216, 0.012, 14).translate(0, 0.012, 0), orange),
    tint(new CylinderGeometry(0.012, 0.018, 0.012, 14).translate(0, 0.047, 0), dark),
    tint(new CylinderGeometry(0.008, 0.008, 0.016, 10).translate(0, 0.06, 0), 0x9fb1b8),
  ]);
const cell = () =>
  weld([
    tint(new RoundedBoxGeometry(0.034, 0.078, 0.034, 2, 0.006), dark),
    tint(new RoundedBoxGeometry(0.036, 0.02, 0.036, 2, 0.004).translate(0, 0.012, 0), cyan),
    tint(new CylinderGeometry(0.009, 0.009, 0.01, 10).translate(0, 0.043, 0), 0xffd08a),
  ]);

/** Teeth round the barrel, which turn while something is being read. */
function collar(): BufferGeometry {
  const parts = [tint(new TorusGeometry(0.058, 0.0035, 6, 28), dark)];
  for (let i = 0; i < 12; i++)
    parts.push(
      tint(
        new BoxGeometry(0.009, 0.007, 0.012).translate(0, 0.061, 0).rotateZ((i / 12) * Math.PI * 2),
        i % 4 ? 0x7f929b : orange,
      ),
    );
  return weld(parts);
}

function upperArm(): BufferGeometry {
  return weld([
    tint(new SphereGeometry(0.0695, 18, 12), sleeve),
    tint(
      new CylinderGeometry(0.086, 0.0695, 0.5, 18, 1, true)
        .rotateX(Math.PI / 2)
        .translate(0, 0, 0.25),
      sleeve,
    ),
    tint(new TorusGeometry(0.0765, 0.006, 6, 24).translate(0, 0, 0.12), dark),
  ]);
}

function housing(): BufferGeometry {
  return weld([
    tint(new RoundedBoxGeometry(0.074, 0.056, 0.014, 2, 0.006), dark),
    tint(new RoundedBoxGeometry(0.08, 0.012, 0.01, 2, 0.004).translate(0, 0.026, -0.003), orange),
    tint(new RoundedBoxGeometry(0.012, 0.062, 0.018, 2, 0.004).translate(0.036, 0, -0.004), cream),
    tint(new RoundedBoxGeometry(0.012, 0.062, 0.018, 2, 0.004).translate(-0.036, 0, -0.004), cream),
  ]);
}

const LAMPS = 6;
const BACK = new Vector3(0, 0, 1);

/**
 * Everything the hands do beyond being carried along: strokes and holds, small jobs done with one
 * hand, fingers, and the displays on the tools. It poses on top of the kit's own stance, and with
 * reduced motion it leaves that stance alone.
 */
export class HandRig {
  readonly motion: BodyMotion = {
    mode: 'walking',
    gait: 0,
    pace: 0,
    speed: 0,
    rise: 0,
    fill: 0.5,
    out: 0,
    effort: 0,
    turn: 0,
    stroke: 0,
    push: 0,
    landed: 0,
    struck: false,
    wipe: null,
    fogged: false,
  };
  private readonly glove: MeshLambertMaterial;
  private readonly mitt: MeshLambertMaterial;
  private readonly shared: MeshLambertMaterial;
  private readonly leftFingers: ReturnType<typeof bendable>;
  private readonly rightFingers: ReturnType<typeof bendable>;
  private readonly open: Mesh<BufferGeometry, MeshLambertMaterial>;
  private readonly arms: readonly [Mesh, Mesh];
  private readonly wrist = new Group();
  private readonly ring: Mesh;
  private readonly lamps: InstancedMesh<BoxGeometry, MeshBasicMaterial>;
  private readonly props: Readonly<Record<'flask' | 'cell', Mesh>>;
  private readonly display = scannerScreen();
  private readonly scope = receiverScope();
  private readonly unit = wristScreen();
  private readonly beam = scanBeam();
  private readonly breathing = new Respiration();
  private readonly off: Unsubscribe[] = [];

  private readonly strokes = [new HandState(false), new HandState(true)] as const;
  private readonly holds = [new HandState(false), new HandState(true)] as const;
  private readonly job = [new HandState(false), new HandState(true)] as const;
  private playing: { readonly gesture: Gesture; readonly name: GestureName; time: number } | null =
    null;
  private queued: { readonly name: GestureName; readonly until: number } | null = null;
  /** Where the hands were when one job cut another short, and how much of that is left. */
  private readonly heldAt = [new Vector3(), new Vector3()] as const;
  private readonly heldTurn = [new Quaternion(), new Quaternion()] as const;
  private blend = 0;

  private readonly curl: [number, number, number, number] = [...curls.rest];
  private readonly bent: [number, number, number, number] = [0, 0, 0, 0];
  private thumb = 0.2;
  private travelled = 0;
  private swim = 0;
  private climb = 0;
  private rung = 0;
  private stow = 0;

  private readonly eye = new Vector3();
  private yaw = 0;
  private pitch = 0;
  private known = false;
  private fall = 0;
  private readonly lag = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 };

  private wet = false;
  private depth = 0;
  private air = 1;
  private alert: { text: string; until: number } | null = null;
  private strain: Strain | null = null;
  private focus: EntityId | null = null;
  private result: { target: EntityId; kind: 'recorded' | 'known'; until: number } | null = null;
  private range: number | null = null;
  private polled = -1;
  private beat = 0;
  private idle = 0;
  /** The thing in view can be recorded. */
  private readable = false;
  private wipeDue = Infinity;
  private wiped = -Infinity;
  private heaved = -Infinity;
  private loaded = -Infinity;
  private lampsLit = -1;
  private lastStroke = 0;
  private readonly lens = new Vector3();
  private readonly along = new Vector3();

  constructor(
    private readonly kit: Kit,
    private readonly services: RigServices,
    private readonly senses: KitSenses,
    private readonly still: () => boolean,
  ) {
    const { left, scanner, receiver, hands } = kit;
    this.shared = left.material;
    this.glove = this.shared.clone();
    this.mitt = this.shared.clone();
    this.leftFingers = bendable(this.glove);
    this.rightFingers = bendable(this.mitt);
    left.material = this.glove;
    this.open = new Mesh(left.geometry, this.mitt);
    this.open.name = 'free-right-glove';
    this.open.scale.x = -left.scale.x;
    this.open.visible = false;

    // On the back of the cuff, square to the arm, so that a turned wrist can be read.
    this.wrist.name = 'wrist-unit';
    this.wrist.position.set(-0.062, 0, 0.098);
    this.wrist.quaternion.setFromRotationMatrix(
      new Matrix4().makeBasis(new Vector3(0, 0, -1), new Vector3(0, -1, 0), new Vector3(-1, 0, 0)),
    );
    this.unit.mesh.position.z = 0.0076;
    this.wrist.add(new Mesh(housing(), this.shared), this.unit.mesh);
    left.add(this.wrist);

    this.ring = new Mesh(collar(), this.shared);
    this.ring.name = 'scanner-collar';
    this.ring.position.set(0, 0.118, -0.176);
    this.lamps = new InstancedMesh(
      new BoxGeometry(0.0125, 0.0035, 0.004),
      new MeshBasicMaterial({ toneMapped: false }),
      LAMPS,
    );
    this.lamps.name = 'scanner-lamps';
    const place = new Matrix4();
    for (let i = 0; i < LAMPS; i++)
      this.lamps.setMatrixAt(
        i,
        place.makeTranslation((i - (LAMPS - 1) / 2) * 0.017, 0.1655, -0.0105),
      );
    this.lamps.frustumCulled = false;
    scanner.add(this.display.mesh, this.ring, this.lamps);
    receiver.add(this.scope.mesh);

    this.props = {
      flask: new Mesh(flask(), this.shared),
      cell: new Mesh(cell(), this.shared),
    };
    for (const prop of Object.values(this.props)) {
      prop.position.set(0.034, 0.004, -0.066);
      prop.visible = false;
      left.add(prop);
    }
    const arm = upperArm();
    this.arms = [new Mesh(arm, this.shared), new Mesh(arm, this.shared)];
    hands.add(this.open, ...this.arms, this.beam.mesh);
    this.listen();
  }

  private listen(): void {
    const { bus, clock } = this.services;
    if (!bus) return;
    const verbs: Partial<Record<InteractionVerb, GestureName>> = {
      use: 'press',
      touch: 'touch',
      read: 'trace',
      take: 'take',
      listen: 'temple',
    };
    this.off.push(
      bus.on('interaction:performed', ({ verb }) => {
        const name = verbs[verb];
        if (name) this.play(name);
      }),
      bus.on('interaction:focus-changed', ({ target }) => {
        this.focus = target;
      }),
      bus.on('scanner:scan-completed', ({ target, discovery }) => {
        this.result = {
          target,
          kind: discovery ? 'recorded' : 'known',
          until: clock.elapsed + 2.6,
        };
        // A small kick in the hand to say that it has it.
        this.lag.vz += 0.22;
      }),
      bus.on('inventory:changed', ({ item, reason }) => {
        if (reason === 'gathered') this.queue('stow', 0.7);
        else if (reason === 'used') {
          const name = this.senses.handling(item);
          if (name) this.queue(name, 0.7);
        }
      }),
      bus.on('player:medium-changed', ({ medium, depth, around }) => {
        const wet = medium === 'water' && around === undefined;
        if (wet && !this.wet && this.motion.mode !== 'piloting' && this.motion.rise < -2.2)
          this.play('plunge', true);
        if (!wet && this.wet) this.wipeDue = clock.elapsed + 2.2;
        this.wet = wet;
        this.depth = wet ? depth : 0;
      }),
      bus.on('player:dive-changed', ({ depth, breath, phase }) => {
        this.depth = depth;
        this.air = breath;
        if (phase === 'low') this.glance();
      }),
      bus.on('player:movement-mode-changed', ({ mode, previous }) => {
        const now = clock.elapsed;
        if (mode === 'piloting') {
          // Loading a save can put somebody straight into a seat.
          if (now - this.loaded > 1.5) this.play('board', true);
        } else if (
          (previous === 'swimming' || previous === 'diving') &&
          (mode === 'walking' || mode === 'running') &&
          now - this.heaved > 5 &&
          now - this.loaded > 1.5
        ) {
          this.heaved = now;
          this.play('heave');
        }
      }),
      bus.on('vehicle:changed', ({ change }) => {
        if (change === 'left' || change === 'docked') this.play('alight', true);
      }),
      bus.on('survival:changed', ({ strain }) => {
        if (strain && strain !== this.strain) this.glance();
        this.strain = strain;
      }),
      bus.on('weather:changed', ({ weather, stage, from: [x, z] }) => {
        if (stage === 'arrived') {
          this.alert = null;
          return;
        }
        const turn = Math.round((Math.atan2(x, -z) / (2 * Math.PI)) * 8 + 8) % 8;
        this.alert = {
          text: `${fronts[weather]} ${points[turn] ?? 'N'}`,
          until: clock.elapsed + 160,
        };
        this.glance();
      }),
      bus.on('save:loaded', () => {
        this.loaded = clock.elapsed;
        this.known = false;
        this.playing = this.queued = this.result = this.alert = null;
        this.wipeDue = Infinity;
        this.blend = 0;
      }),
    );
  }

  /** The hands stay in view for the first moment of getting into something. */
  get boarding(): boolean {
    const { playing } = this;
    return playing?.name === 'board' && playing.time < 0.46;
  }

  /** Nothing to pose while the hands are on the controls of a vehicle. */
  ride(): void {
    const { motion } = this;
    motion.mode = 'piloting';
    motion.speed = motion.rise = motion.landed = motion.stroke = motion.push = 0;
    motion.struck = false;
    motion.wipe = null;
    this.known = false;
    this.swim = this.climb = this.fall = 0;
    if (this.playing?.name === 'board') this.playing = null;
  }

  /** Start a small job. One that is `urgent` cuts short whatever the hands were doing. */
  play(name: GestureName, urgent = false): boolean {
    if (this.still() || (this.playing && !urgent)) return false;
    if (this.playing) this.blend = 1;
    this.playing = { name, gesture: gestures[name], time: 0 };
    this.queued = null;
    this.idle = 0;
    return true;
  }
  private queue(name: GestureName, seconds: number): void {
    this.queued = { name, until: this.services.clock.elapsed + seconds };
  }
  private glance(): void {
    this.queue('glance', 6);
  }

  /** Called every frame once the kit has taken its stance. */
  update(pose: RigPose): void {
    const { kit, motion, services } = this;
    const { camera } = services.render;
    const { dt, mode, still, distance, moving, labour, towed, spread } = pose;
    const { left, right, hands } = kit;
    this.readable = pose.ready;
    const swimming = mode === 'swimming' || mode === 'diving';
    const climbing = mode === 'climbing';

    // How the body has moved since the last frame.
    const rise = dt > 0 && this.known && distance < 1 ? (camera.position.y - this.eye.y) / dt : 0;
    this.eye.copy(camera.position);
    if (dt > 0) {
      motion.landed = 0;
      if (motion.mode === 'airborne' && mode !== 'airborne' && !swimming && !climbing)
        motion.landed = -this.fall;
      this.fall = mode === 'airborne' ? Math.min(this.fall, rise) : 0;
      motion.mode = mode;
      motion.speed = distance < 1 ? distance / dt : 0;
      motion.rise += (rise - motion.rise) * ease(dt, 18);
      motion.gait = pose.gait;
      motion.pace = pose.pace;
      motion.struck =
        pose.stroke !== null && this.lastStroke < 0.94 && pose.stroke >= 0.94 && labour > 0.5;
      this.lastStroke = pose.stroke ?? 0;
    }

    const work =
      mode === 'running'
        ? 1
        : climbing
          ? 0.85
          : swimming
            ? Math.min(1, motion.speed / 4)
            : 0.55 * labour + (moving ? 0.12 : 0);
    this.breathing.advance(dt, work, this.wet ? this.senses.lungs() : null);
    motion.fill = this.breathing.fill;
    motion.out = this.breathing.out;
    motion.effort = this.breathing.effort;

    // A tool in use keeps its hand. Everything else gives way to swimming and climbing.
    const free = !pose.using && labour < 0.05 && towed < 0.05;
    this.travelled = swimming && moving ? this.travelled + dt : 0;
    const strokes = !still && free && !pose.ready && !pose.gliding && this.travelled > 0.45;
    if (this.swim < 0.02) motion.turn = 0.8;
    this.swim += (Number(strokes) - this.swim) * (still ? 1 : ease(dt, strokes ? 5 : 3.6));
    if (moving) motion.turn += distance / STROKE;
    motion.stroke = this.swim;
    motion.push = this.swim * strokePush(motion.turn);
    this.climb += (Number(climbing && !still) - this.climb) * (still ? 1 : ease(dt, 9));
    if (climbing && moving) this.rung += distance / HOLD;

    this.advance(dt, free, still, swimming || climbing, moving);
    const { playing } = this;
    const both = !!playing?.gesture.both;

    // The right hand puts its tool away before it is needed.
    const away = Math.max(this.swim, this.climb, Number(both && !pose.using));
    this.stow += (away - this.stow) * (still ? 1 : ease(dt, both ? 22 : 9));
    const put = smooth(this.stow);
    right.position.y -= 0.44 * put;
    right.position.z += 0.12 * put;
    right.rotation.x -= 0.6 * put;
    right.visible = put < 0.985;

    if (!still) {
      const breath = (motion.fill - 0.5) * (0.009 + 0.012 * motion.effort);
      left.position.y += breath;
      right.position.y += breath * (pose.using ? 0.35 : 1);
    }

    this.flex(dt, pose, swimming);
    const { open } = this;
    open.position.copy(WAITING);
    open.position.x *= spread;
    open.quaternion.identity();
    let shown = 0;
    let rightThumb = 0;
    for (const i of [0, 1, 2, 3] as const) this.bent[i] = curls.open[i];
    const leftCurl = [...this.curl] as [number, number, number, number];
    let leftThumb = this.thumb;
    const lay = (side: 0 | 1, state: HandState, weight: number) => {
      if (weight < 0.002) return;
      const hand = side ? open : left;
      this.along.copy(state.at);
      this.along.x *= spread;
      hand.position.lerp(this.along, weight);
      hand.quaternion.slerp(state.turn, weight);
      const curl = side ? this.bent : leftCurl;
      for (const i of [0, 1, 2, 3] as const) curl[i] += (state.curl[i] - curl[i]) * weight;
      if (side) {
        rightThumb += (state.thumb - rightThumb) * weight;
        shown = Math.max(shown, weight);
      } else leftThumb += (state.thumb - leftThumb) * weight;
    };
    for (const side of [0, 1] as const) {
      if (this.climb > 0.002) {
        const step = (((this.rung + side * 0.5) % 1) + 1) % 1;
        const lift = step < 0.34 ? step / 0.34 : 0;
        const reach = lift ? -1 + 2 * smooth(lift) : 1 - (2 * (step - 0.34)) / 0.66;
        const state = this.holds[side];
        state.set(holdPose(reach));
        // Off the rock on the way up, and flat to it on the way down.
        state.at.z += 0.05 * Math.sin(lift * Math.PI);
        lay(side, state, smooth(this.climb));
      }
      if (this.swim > 0.002) {
        const state = this.strokes[side];
        readStroke(motion.turn, state);
        lay(side, state, smooth(this.swim));
      }
      if (playing) {
        const state = this.job[side];
        readGesture(playing.gesture, playing.time, state);
        lay(side, state, state.weight);
      }
      // Ease out of whatever was cut short.
      const hand = side ? open : left;
      if (this.blend > 0) {
        const k = smooth(this.blend);
        hand.position.lerp(this.heldAt[side], k);
        hand.quaternion.slerp(this.heldTurn[side], k);
      } else {
        this.heldAt[side].copy(hand.position);
        this.heldTurn[side].copy(hand.quaternion);
      }
    }
    open.visible = shown > 0.01;
    if (open.geometry !== left.geometry) open.geometry = left.geometry;
    for (const side of [0, 1] as const) {
      const arm = this.arms[side];
      const hand = side ? open : left;
      arm.visible = side ? open.visible : 'position' in left.geometry.attributes;
      arm.position.copy(ELBOW).applyQuaternion(hand.quaternion).add(hand.position);
      this.along.copy(SHOULDER);
      if (!side) this.along.x *= -1;
      this.along.sub(arm.position).normalize();
      arm.quaternion.setFromUnitVectors(BACK, this.along);
    }
    const spreading = mode === 'airborne' ? 0.14 : swimming ? 0.05 : 0;
    this.leftFingers.set(leftCurl, leftThumb, spreading);
    this.rightFingers.set(this.bent, rightThumb, swimming ? 0.05 : 0);

    motion.wipe = null;
    if (playing?.name === 'wipe' && playing.time > 0.2 && playing.time < 0.66) {
      const { x, y, z } = left.position;
      const high = -z * Math.tan(MathUtils.degToRad(29));
      motion.wipe = [x / (high * camera.aspect), (y + 0.05) / high];
    }

    this.sway(dt, pose, hands);
    this.instruments(dt, still);
    this.known = true;
  }

  private advance(dt: number, free: boolean, still: boolean, busy: boolean, moving: boolean): void {
    const { motion, props } = this;
    const now = this.services.clock.elapsed;
    const { input } = this.services;
    this.blend = Math.max(0, this.blend - dt / 0.2);
    if (still) this.playing = this.queued = null;
    if (dt > 0 && !still) {
      if (this.playing) {
        this.playing.time += dt;
        if (this.playing.time >= lengthOf(this.playing.gesture)) this.playing = null;
      }
      const { queued } = this;
      if (queued && now > queued.until) this.queued = null;
      else if (queued && free && !busy && !this.playing) this.play(queued.name);
      else if (queued && free && this.motion.mode === 'diving' && queued.name !== 'glance')
        this.play(queued.name);

      const standing = !busy && motion.mode === 'walking' && !moving;
      this.idle = standing && free && !this.playing ? this.idle + dt : 0;
      // Somebody with nothing to do looks at the time.
      if (this.idle > 38) this.play('glance');
      if (input.wasPressed('lamp')) this.play('temple');
      if (motion.fogged && now - this.wiped > 26) this.wipeDue = Math.min(this.wipeDue, now);
      if (now >= this.wipeDue && !this.wet && !busy && free && motion.mode !== 'piloting') {
        if (this.play('wipe')) {
          this.wipeDue = Infinity;
          this.wiped = now;
        } else if (now > this.wipeDue + 8) this.wipeDue = Infinity;
      }
    }
    const holds = this.playing?.gesture.holds;
    const time = this.playing?.time ?? 0;
    // A cell stays where it was put.
    props.flask.visible = holds === 'flask' && time > 0.08 && time < 1.4;
    props.cell.visible = holds === 'cell' && time > 0.08 && time < 0.47;
  }

  /** What the fingers of the left hand do when nothing in particular is asked of them. */
  private flex(dt: number, pose: RigPose, swimming: boolean): void {
    const { labour, stroke, towed, mode } = pose;
    let target: Curl = curls.rest;
    let thumb = 0.2;
    if (towed > 0.4) {
      target = curls.grasp;
      thumb = 0.9;
    } else if (labour > 0.3) {
      target = (stroke ?? 0) < 0.4 ? curls.rest : curls.grasp;
      thumb = 0.8;
    } else if (mode === 'running') {
      target = curls.run;
      thumb = 0.9;
    } else if (swimming || mode === 'airborne') {
      target = curls.open;
      thumb = 0;
    }
    const k = pose.still ? 1 : ease(dt, 9);
    const idle = pose.still ? 0 : this.services.clock.elapsed;
    for (const i of [0, 1, 2, 3] as const) {
      const drift = idle ? 0.05 * Math.sin(idle * 0.7 + i * 1.3) * Math.sin(idle * 0.23 + i) : 0;
      this.curl[i] += (target[i] + drift - this.curl[i]) * k;
    }
    this.thumb += (thumb - this.thumb) * k;
  }

  /** Arms have weight. They trail behind a turn, float in a fall and sink on landing. */
  private sway(dt: number, pose: RigPose, hands: Object3D): void {
    const { lag, motion } = this;
    const { camera } = this.services.render;
    const { x: pitch, y: yaw } = camera.rotation;
    if (pose.still) {
      lag.x = lag.y = lag.z = lag.vx = lag.vy = lag.vz = 0;
    } else if (dt > 0) {
      const turn = this.known
        ? MathUtils.euclideanModulo(yaw - this.yaw + Math.PI, 2 * Math.PI) - Math.PI
        : 0;
      const nod = this.known ? pitch - this.pitch : 0;
      const hold = pose.using ? 0.4 : 1;
      const limit = (value: number, most: number) => Math.max(-most, Math.min(most, value));
      const airborne = motion.mode === 'airborne' || motion.mode === 'diving';
      const tx = limit((-turn / dt) * 0.016, 0.06) * hold;
      const ty = limit((-nod / dt) * 0.014, 0.05) * hold;
      const tz = limit(-motion.rise * (airborne ? 0.009 : 0.004), 0.05) * hold;
      if (motion.landed > 1.5) lag.vz -= Math.min(0.75, motion.landed * 0.075);
      // Stiff enough to arrive with the view, and a little loose at the end of it.
      const steps = Math.max(1, Math.ceil(dt * 120));
      const h = Math.min(dt, 0.1) / steps;
      for (let i = 0; i < steps; i++) {
        lag.vx += ((tx - lag.x) * 150 - lag.vx * 17) * h;
        lag.vy += ((ty - lag.y) * 150 - lag.vy * 17) * h;
        lag.vz += ((tz - lag.z) * 130 - lag.vz * 14) * h;
        lag.x += lag.vx * h;
        lag.y += lag.vy * h;
        lag.z += lag.vz * h;
      }
    }
    this.yaw = yaw;
    this.pitch = pitch;
    hands.rotation.set(lag.y, lag.x, lag.x * 0.35);
    hands.position.set(0, lag.z, 0);
  }

  private clockFace(): string | null {
    const hour = this.senses.hour();
    if (hour === null) return null;
    // Ten minutes at a time. A shorter step would tick over too fast to be read as a clock.
    const minutes = (Math.floor((hour * 60) / 10) * 10) % 1440;
    const two = (n: number) => String(n).padStart(2, '0');
    return `${two(Math.floor(minutes / 60))}:${two(minutes % 60)}`;
  }

  private instruments(dt: number, still: boolean): void {
    const { kit, services, senses, ring } = this;
    const { clock, survival, physics } = services;
    const { camera } = services.render;
    const now = clock.elapsed;
    const { scanner, receiver, left } = kit;
    const progress = senses.scan();
    const reading = scanner.visible && progress > 0 && progress < 1;
    if (this.result && (now > this.result.until || (reading && this.focus !== this.result.target)))
      this.result = null;

    // The face of a tool arrives with the tool.
    const built = (part: Mesh) => 'position' in part.geometry.attributes;
    this.display.mesh.visible = this.lamps.visible = ring.visible = built(scanner);
    this.scope.mesh.visible = built(receiver);
    this.wrist.visible = built(left);

    if (reading && !still) ring.rotation.z -= dt * 5.5;
    if (this.result && !still && now > this.result.until - 0.3) ring.rotation.z += dt * 1.5;
    const lit = this.result ? LAMPS : reading ? Math.ceil(progress * LAMPS) : 0;
    if (lit !== this.lampsLit) {
      this.lampsLit = lit;
      const colour = new Color();
      for (let i = 0; i < LAMPS; i++)
        this.lamps.setColorAt(i, colour.set(i < lit ? 0x7dffe4 : 0x0e3238));
      if (this.lamps.instanceColor) this.lamps.instanceColor.needsUpdate = true;
    }

    // The beam starts at the glass and goes where the eyes are looking.
    this.lens.set(0, 0.118, -0.24).applyEuler(kit.right.rotation).add(kit.right.position);
    this.beam.update(dt, reading, this.lens, still);

    // Ten pictures a second while something moves, and four of the rest.
    const quick = reading || receiver.visible;
    const due = this.polled + (quick ? 0.1 : 0.25);
    if (now < due && this.polled <= now && this.polled >= 0) return;
    this.polled = now;
    if (!still) this.beat++;
    const temperature = survival ? Math.round(survival.temperature) : null;
    const hour = this.clockFace();
    if (scanner.visible) {
      if (physics && !reading) {
        camera.getWorldDirection(this.along);
        const { x, y, z } = camera.position;
        this.range =
          physics.raycast([x, y, z], [this.along.x, this.along.y, this.along.z], 99, [
            'terrain',
            'static',
          ])?.distance ?? null;
      }
      this.display.show({
        range: this.range,
        temperature,
        hour,
        ready: this.focus !== null && this.readable,
        progress,
        target: this.result?.target ?? this.focus,
        result: this.result?.kind ?? null,
        beat: reading ? this.beat : 0,
      });
    }
    if (receiver.visible) {
      const signal = senses.signal();
      let bearing: { x: number; y: number } | null = null;
      if (signal && senses.calibrated()) {
        const [x, y, z] = signal.direction;
        // Behind counts as all the way round, on whichever side is nearer.
        const off = Math.hypot(x, y) || 1;
        bearing = z > 0 ? { x: x / off, y: y / off } : { x, y };
      }
      this.scope.show({ strength: signal?.strength ?? null, bearing, beat: this.beat });
    }
    const { strain } = this;
    if (this.alert && now > this.alert.until) this.alert = null;
    this.unit.show({
      wet: this.wet,
      depth: Math.max(0, this.depth),
      rated: survival && Number.isFinite(survival.rated) ? survival.rated : null,
      air: this.air,
      temperature,
      warmth: survival?.warmth ?? 1,
      condition: survival?.condition ?? 1,
      hour,
      alert: strain ? strains[strain] : (this.alert?.text ?? null),
    });
  }

  dispose(): void {
    for (const stop of this.off.splice(0)) stop();
    const { left, right, hands } = this.kit;
    left.material = this.shared;
    right.visible = true;
    hands.position.set(0, 0, 0);
    hands.rotation.set(0, 0, 0);
    for (const root of [this.wrist, this.ring, this.lamps, ...Object.values(this.props)]) {
      root.removeFromParent();
      root.traverse((part) => {
        if (part instanceof Mesh && part !== this.unit.mesh) (part as Mesh).geometry.dispose();
      });
    }
    this.open.removeFromParent();
    this.arms[0].geometry.dispose();
    for (const arm of this.arms) arm.removeFromParent();
    this.lamps.material.dispose();
    this.lamps.dispose();
    this.display.dispose();
    this.scope.dispose();
    this.unit.dispose();
    this.beam.dispose();
    this.glove.dispose();
    this.mitt.dispose();
  }
}
