import { Mesh, Quaternion, Vector3, type MeshLambertMaterial, type Object3D } from 'three';
import {
  SYSTEM_ORDER,
  type EntityId,
  type GameServices,
  type GameSystem,
  type InteractionVerb,
  type ItemId,
  type MovementMode,
  type Unsubscribe,
  type Vec3,
} from '../contracts';
import { Body, type BodyMotion } from './body';
import type { Picture } from './bracelet';
import { makeFieldKit } from './field-kit';
import { Hands, type WorkStyle } from './hands';
import { cell, flask, Instruments } from './instruments';
import { Legs } from './legs';
import type { PlayerMotion } from './momentum';
import type { GestureName } from './moves';
import type { Lungs } from './respiration';
import { clamp, smooth, Spring } from './springs';
import { Wrist, type WristServices } from './wrist';

type KitServices = Omit<WristServices, 'render' | 'input'> & {
  render: Pick<GameServices['render'], 'add' | 'remove' | 'camera'>;
  input: Pick<GameServices['input'], 'isDown' | 'wasPressed'> &
    Partial<Pick<GameServices['input'], 'bindings'>>;
} & Partial<Pick<GameServices, 'physics'>>;

/** Hand work in progress. `stroke` runs 0 to 1 for each swing or pull. */
export interface HandWork {
  readonly stroke: number | null;
  /** Shown in the right hand in place of the scanner. Null works with a bare glove. */
  readonly tool: Object3D | null;
  readonly style?: WorkStyle;
  /** The tool stays in the hand between jobs, and is held up while it is in use. */
  readonly keep?: 'carried' | 'used' | null;
  /** Held in both hands in the water. Its grips sit 0.15 either side of its origin. */
  readonly drive?: { readonly model: Object3D; readonly load: number } | null;
}

/** What the instruments are connected to. Each is asked for afresh every frame. */
export interface KitSenses {
  /** How far a recording has got, from 0 to 1. */
  readonly scan: () => number;
  readonly signal: () => { readonly strength: number; readonly direction: Vec3 } | null;
  /** The local time in hours, from 0 to 24. */
  readonly hour: () => number | null;
  /** The breath that lets the bubbles go. Only read under water. */
  readonly lungs: () => Lungs | null;
  /** How an item is used, when it is handled at all. */
  readonly handling: (item: ItemId) => 'supply' | 'slot' | null;
  /** What the bracelet holds in the air over itself, or null while there is nothing. */
  readonly picture?: () => Picture | null;
  /** The picture is not from their own eyes, and no arm of theirs is in it. */
  readonly outside?: () => boolean;
}

export interface KitOptions {
  readonly movement: () => MovementMode;
  readonly reducedMotion: () => boolean;
  readonly createKit?: () => ReturnType<typeof makeFieldKit>;
  /** How they move themselves, and where their feet are. */
  readonly own?: () => { readonly motion: PlayerMotion; readonly feet: Vec3 | null };
  readonly bracing?: () => boolean;
  readonly gliding?: () => boolean;
  readonly scanInFocus?: () => boolean;
  readonly work?: () => HandWork;
  readonly senses?: KitSenses | null;
  /** Where their eyes are in a room that is carrying them, as if it stood still, or null. */
  readonly within?: () => Vec3 | null;
}

const verbs: Partial<Record<InteractionVerb, GestureName>> = {
  use: 'press',
  touch: 'touch',
  read: 'trace',
  take: 'take',
  listen: 'temple',
};
/** Things that a hand can be put on, and how far away they may be, in metres. */
const SOLID = ['terrain', 'static', 'dynamic', 'creature'] as const;
const FAR = 4;
/** Half of the angle of the lens that the hands are seen through. */
const LENS = Math.tan((29 * Math.PI) / 180);
/** Look down further than this, in radians, and there they are. */
const DOWN = -0.42;

const rad = (degrees: number) => (degrees * Math.PI) / 180;

/**
 * The explorer as they see themselves: both arms, whatever is in their hands, and the rest of the
 * suit when they look down. It follows the eyes and the way that they move, and never moves them.
 */
export class FirstPersonKit implements GameSystem {
  readonly id = 'first-person-kit';
  readonly order = SYSTEM_ORDER.gameplay + 3;
  private services: KitServices | null = null;
  private kit: ReturnType<typeof makeFieldKit> | null = null;
  private hands: Hands | null = null;
  private legs: Legs | null = null;
  private wrist: Wrist | null = null;
  private instruments: Instruments | null = null;
  private sleeve: MeshLambertMaterial | null = null;
  private props: Readonly<Record<'flask' | 'cell', Mesh>> | null = null;
  private readonly body = new Body();
  private readonly off: Unsubscribe[] = [];

  private aboard = false;
  /** The picture is not from their own eyes. */
  private away = false;
  private drive: Object3D | null = null;
  private queued: { readonly name: GestureName; readonly until: number } | null = null;
  private focus: EntityId | null = null;
  private wet = false;
  private idle = 0;
  private fidgets = 0;
  private wipeDue = Infinity;
  private wiped = -Infinity;
  private loaded = -Infinity;
  private struck = 0;
  /** What they reach for, in the world, and as they see it. */
  private readonly aim = new Vector3();
  private aimed = false;
  private readonly thing = new Vector3();
  private readonly ledge: readonly [Vector3, Vector3] = [new Vector3(), new Vector3()];
  private readonly rim: readonly [Vector3, Vector3] = [new Vector3(), new Vector3()];
  private edge: Vec3 | null = null;
  private wall = 0.5;
  private walled = 0;
  private readonly carried: [number, number, number] = [0, 0, 0];
  private readonly look = new Vector3();
  private readonly level = new Quaternion();
  private readonly lag = { x: new Spring(), y: new Spring(), z: new Spring() };

  constructor(private readonly options: KitOptions) {}

  /** How the body is moving, for the eyes to follow. */
  get motion(): BodyMotion {
    return this.body.motion;
  }
  /** The bracelet is on its way up or down, or it is up. */
  get glancing(): boolean {
    return (this.wrist?.raise ?? 0) > 0;
  }

  private get still(): boolean {
    return this.options.reducedMotion();
  }

  init(services: KitServices): void {
    if (this.kit) throw new Error('Kit already active');
    this.services = services;
    const kit = (this.kit = (this.options.createKit ?? makeFieldKit)());
    const { root, hands, body, scanner, receiver, material } = kit;
    hands.name = 'first-person-hands';
    root.remove(hands);
    services.render.add(root, 'world');
    // The light of the bracelet falls on the arm that wears it.
    const sleeve = (this.sleeve = material.clone());
    this.hands = new Hands(material, sleeve);
    const [left, right] = this.hands.arms;
    hands.add(left.root, right.root);
    this.legs = new Legs(body, material);
    const { senses } = this.options;
    if (senses) {
      this.instruments = new Instruments(scanner, receiver, hands, material);
      this.wrist = new Wrist(
        left.model.cuff,
        services,
        () => senses.picture?.() ?? null,
        () => this.clockFace(),
        material,
        sleeve,
      );
    }
    this.props = { flask: new Mesh(flask(), material), cell: new Mesh(cell(), material) };
    for (const prop of Object.values(this.props)) {
      prop.position.set(0.043, 0.002, -0.032);
      prop.visible = false;
      left.model.palm.add(prop);
    }
    services.render.add(hands, 'viewmodel');
    this.listen(services);
    this.update(0);
  }

  private listen({ bus, clock }: KitServices): void {
    if (!bus) return;
    this.off.push(
      bus.on('interaction:performed', ({ verb }) => {
        const name = verbs[verb];
        if (name) this.reach(name);
      }),
      bus.on('interaction:focus-changed', ({ target }) => {
        this.focus = target;
      }),
      bus.on('scanner:scan-completed', ({ target, discovery }) => {
        this.instruments?.scanned(target, discovery ? 'recorded' : 'known', clock.elapsed);
        // A small kick in the hand to say that it has it.
        this.lag.z.speed += 0.16;
      }),
      bus.on('inventory:changed', ({ item, reason }) => {
        if (reason === 'gathered') this.queue('stow');
        else if (reason === 'used') {
          const name = this.options.senses?.handling(item);
          if (name) this.queue(name);
        }
      }),
      bus.on('player:medium-changed', ({ medium, around }) => {
        const wet = medium === 'water' && around === undefined;
        const { motion } = this.body;
        if (wet && !this.wet && motion.mode !== 'piloting' && motion.rise < -2.2)
          this.play('plunge', true);
        if (!wet && this.wet) this.wipeDue = clock.elapsed + 2.2;
        this.wet = wet;
      }),
      bus.on('player:movement-mode-changed', ({ mode }) => {
        // Loading a save can put somebody straight into a seat.
        if (mode === 'piloting' && clock.elapsed - this.loaded > 1.5) this.play('board', true);
      }),
      bus.on('vehicle:changed', ({ change }) => {
        if (change === 'left' || change === 'docked') this.play('alight', true);
      }),
      bus.on('save:loaded', () => {
        this.loaded = clock.elapsed;
        this.body.forget();
        this.hands?.forget();
        this.instruments?.forget();
        this.queued = null;
        this.wipeDue = Infinity;
      }),
    );
  }

  /** Start a small job. One that is `urgent` cuts short whatever the hands were doing. */
  private play(name: GestureName, urgent = false): boolean {
    if (this.still || !this.hands?.play(name, urgent)) return false;
    this.queued = null;
    this.idle = 0;
    return true;
  }
  private queue(name: GestureName): void {
    this.queued = { name, until: (this.services?.clock.elapsed ?? 0) + 0.7 };
  }

  /** Put a hand on whatever is in the middle of the view. */
  private reach(name: GestureName): void {
    const { services, aim, look } = this;
    if (!services || !this.play(name)) return;
    const { camera } = services.render;
    camera.getWorldDirection(look);
    const { x, y, z } = camera.position;
    const hit = services.physics?.raycast([x, y, z], [look.x, look.y, look.z], FAR, SOLID);
    this.aimed = !!hit;
    if (hit) aim.fromArray(hit.point);
  }

  /**
   * A point of the world, moved to where it shows in the same place next to the hands. They are
   * seen through a longer lens than the world is.
   */
  private toView(point: Vector3, out: Vector3): Vector3 {
    const { camera } = this.services?.render ?? {};
    if (!camera) return out;
    out
      .copy(point)
      .sub(camera.position)
      .applyQuaternion(this.level.copy(camera.quaternion).invert());
    const lens = 'fov' in camera ? LENS / Math.tan(rad(camera.fov) / 2) : 1;
    out.x *= lens;
    out.y *= lens;
    return out;
  }

  /** The thing they reach for, no further off than an arm is long. */
  private spot(): Vector3 | null {
    if (!this.aimed || !this.hands?.job) return null;
    const { thing } = this;
    this.toView(this.aim, thing);
    if (thing.z > -0.2) return null;
    const far = clamp(-thing.z, 0.44, 0.72);
    thing.multiplyScalar(far / -thing.z);
    thing.x = clamp(thing.x, -0.32, 0.3);
    thing.y = clamp(thing.y, -0.24, 0.24);
    return thing;
  }

  /** Where the two hands lie on a ledge that they pull themselves over. */
  private grip(edge: Vec3 | null, feet: Vec3 | null): readonly [Vector3, Vector3] | null {
    const { rim, ledge, look } = this;
    const { camera } = this.services?.render ?? {};
    if (!edge || !feet || !camera) {
      this.edge = null;
      return null;
    }
    if (this.edge !== edge) {
      this.edge = edge;
      // The way there is over the lip, which is nearer than where they will stand.
      look.set(edge[0] - feet[0], 0, edge[2] - feet[2]);
      const far = look.length() || 1;
      look.divideScalar(far);
      for (const [i, at] of rim.entries()) {
        const aside = i ? 0.2 : -0.2;
        at.fromArray(feet).addScaledVector(look, Math.min(0.5, Math.max(0.34, far - 0.3)));
        at.x -= look.z * aside;
        at.z += look.x * aside;
        at.y = edge[1];
      }
    }
    const yaw = camera.rotation.y;
    const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
    for (const [i, at] of rim.entries()) {
      look.subVectors(at, camera.position);
      ledge[i]?.set(look.x * cos - look.z * sin, look.y, look.x * sin + look.z * cos);
    }
    return ledge;
  }

  /** Metres to the wall that they climb. Asked for a few times a second. */
  private feel(dt: number): number {
    const { services, look } = this;
    this.walled -= dt;
    if (!services?.physics || this.walled > 0) return this.wall;
    this.walled = 0.2;
    const { position, rotation } = services.render.camera;
    look.set(-Math.sin(rotation.y), 0, -Math.cos(rotation.y));
    const hit = services.physics.raycast(
      [position.x, position.y - 0.2, position.z],
      [look.x, 0, look.z],
      1,
      SOLID,
    );
    this.wall = hit?.distance ?? 0.5;
    return this.wall;
  }

  private clockFace(): string | null {
    const hour = this.options.senses?.hour() ?? null;
    if (hour === null) return null;
    // Ten minutes at a time. A shorter step would tick over too fast to be read as a clock.
    const minutes = (Math.floor((hour * 60) / 10) * 10) % 1440;
    const two = (n: number) => String(n).padStart(2, '0');
    return `${two(Math.floor(minutes / 60))}:${two(minutes % 60)}`;
  }

  update(dt: number): void {
    const { services: s, kit, hands, wrist, body, options } = this;
    if (!s || !kit || !hands) return;
    const { clock, input, render } = s;
    const { camera } = render;
    const mode = options.movement();
    const still = this.still;
    const spread = Math.min(1, camera.aspect / 1.4);
    const swims = mode === 'swimming' || mode === 'diving';
    const step = clock.paused ? 0 : dt;

    // A vehicle has the pilot's hands on its own controls, once they have climbed in.
    const { job } = hands;
    const boarding = job?.name === 'board' && job.time < 0.46;
    const aboard = mode === 'piloting' && !boarding;
    const away = !!options.senses?.outside?.();
    if (aboard !== this.aboard || away !== this.away) {
      this.aboard = aboard;
      this.away = away;
      if (aboard) kit.body.visible = false;
      kit.hands.visible = !aboard && !away;
    }
    if (aboard) {
      this.sit(dt, spread, still);
      return;
    }
    hands.arms[1].root.visible = true;

    const {
      stroke,
      tool,
      style,
      drive = null,
      keep = null,
    } = options.work?.() ?? {
      stroke: null,
      tool: null,
    };
    const own = options.own?.() ?? null;
    const within = options.within?.() ?? null;
    const at = within ?? camera.position.toArray(this.carried);
    body.update({
      dt: step,
      still,
      mode,
      at,
      foot: own?.feet?.[1] ?? at[1] - 1.62,
      yaw: camera.rotation.y,
      pitch: camera.rotation.x,
      labour: hands.working,
      towed: hands.towing,
      own: own?.motion ?? null,
      lungs: this.wet ? (options.senses?.lungs() ?? null) : null,
    });
    const { motion } = body;
    motion.struck = stroke !== null && style === 'swing' && stroke < this.struck - 0.5;
    this.struck = stroke ?? 0;

    const climbing = mode === 'climbing';
    const listening = input.isDown('use_equipment');
    const scans = input.isDown('scan');
    const ready = !climbing && !!options.scanInFocus?.();
    const used = keep === 'used';
    // It gives way to the scanner for as long as that has something to do.
    const kept = used || (keep === 'carried' && !scans && !ready);
    const using = listening || used || scans;
    const working = stroke !== null && !listening;
    const free = !using && !working && hands.towing < 0.05;
    if (step > 0 && !still) this.errands(step, free && !climbing, swims);

    wrist?.update(dt, free && !climbing, still);
    hands.update({
      dt: step,
      real: dt,
      now: clock.elapsed,
      still,
      mode,
      spread,
      pitch: camera.rotation.x,
      body: motion,
      using,
      ready,
      tool: listening ? kit.receiver : tool && (kept || working) ? tool : kit.scanner,
      kept: kept && !!tool,
      work: working ? stroke : null,
      style: style ?? (tool ? 'swing' : 'pull'),
      drive,
      gliding: !!options.gliding?.(),
      bracing: !!options.bracing?.(),
      wall: climbing ? this.feel(step) : 0.5,
      ledge: this.grip(own?.motion.edge ?? null, own?.feet ?? null),
      thing: this.spot(),
      look: smooth(wrist?.raise ?? 0),
      level: smooth(wrist?.level ?? 0),
    });
    this.pull(drive?.model ?? null, hands.towing);
    this.carry();
    this.wiping();
    this.sway(
      step,
      still,
      using,
      1 - smooth(wrist?.raise ?? 0) * (0.4 + 0.35 * (wrist?.level ?? 0)),
    );
    this.instruments?.update(
      {
        dt: step,
        now: clock.elapsed,
        still,
        progress: options.senses?.scan() ?? 0,
        focus: this.focus,
        readable: ready,
        temperature: s.survival ? Math.round(s.survival.temperature) : null,
        hour: this.clockFace(),
        range: () => this.range(),
        signal: () => options.senses?.signal() ?? null,
      },
      hands.inHand,
      (point) => hands.toolPoint(point),
    );
    this.stand(step, own?.feet ?? null, within !== null);
  }

  private range(): number | null {
    const { services, look } = this;
    if (!services?.physics) return null;
    const { camera } = services.render;
    camera.getWorldDirection(look);
    const { x, y, z } = camera.position;
    const hit = services.physics.raycast([x, y, z], [look.x, look.y, look.z], 99, [
      'terrain',
      'static',
    ]);
    return hit?.distance ?? null;
  }

  /** The bracelet by itself, over the controls of a vehicle. */
  private sit(dt: number, spread: number, still: boolean): void {
    const { kit, hands, wrist, body } = this;
    body.ride();
    if (!kit || !hands || !wrist) return;
    if (hands.job) hands.drop();
    wrist.update(dt, true, still);
    kit.hands.visible = wrist.raise > 0 && !this.away;
    if (!kit.hands.visible) return;
    const [, right] = hands.arms;
    right.root.visible = false;
    kit.hands.position.set(0, 0, 0);
    kit.hands.rotation.set(0, 0, 0);
    hands.aboard(dt, smooth(wrist.raise), smooth(wrist.level), spread, still);
  }

  /** Small jobs that nobody asked for: stowing, wiping the glass, and what idle hands do. */
  private errands(dt: number, free: boolean, swims: boolean): void {
    const { services, queued, hands, wrist } = this;
    if (!services || !hands) return;
    const { motion } = this.body;
    const now = services.clock.elapsed;
    if (queued && now > queued.until) this.queued = null;
    else if (queued && free) this.play(queued.name);

    const standing = !swims && motion.mode === 'walking' && motion.pace < 0.05;
    this.idle = standing && free && !hands.job && !wrist?.raise ? this.idle + dt : 0;
    // Somebody with nothing to do stretches a hand, and then looks at the time.
    if (this.idle > 19) {
      if (this.fidgets++ % 2) wrist?.glance();
      else this.play('stretch');
      this.idle = 0;
    }
    if (services.input.wasPressed('lamp')) this.play('temple');
    if (motion.fogged && now - this.wiped > 26) this.wipeDue = Math.min(this.wipeDue, now);
    if (now >= this.wipeDue && !this.wet && !swims && free) {
      if (this.play('wipe')) {
        this.wipeDue = Infinity;
        this.wiped = now;
      } else if (now > this.wipeDue + 8) this.wipeDue = Infinity;
    }
  }

  private pull(model: Object3D | null, towing: number): void {
    if (model && model !== this.drive) {
      this.drive?.removeFromParent();
      this.drive = model;
      this.kit?.hands.add(model);
    }
    if (!model && this.drive) {
      this.drive.visible = towing > 0.02;
      if (towing < 0.01) {
        this.drive.removeFromParent();
        this.drive = null;
      }
    }
  }

  /** What the left hand has in it, from when it takes it to when it lets go. */
  private carry(): void {
    const { props, hands } = this;
    if (!props || !hands) return;
    const [held, from, to] = hands.holds ?? [null, 0, 0];
    const time = hands.job?.time ?? 0;
    for (const name of ['flask', 'cell'] as const)
      props[name].visible = held === name && time > from && time < to;
  }

  private wiping(): void {
    const { motion } = this.body;
    motion.wipe = null;
    const { hands, services } = this;
    const job = hands?.job;
    if (!services || !hands || job?.name !== 'wipe' || job.time < 0.22 || job.time > 0.78) return;
    const { x, y, z } = hands.arms[0].model.bones[3]?.position ?? new Vector3(0, 0, -1);
    const high = -z * LENS;
    motion.wipe = [x / (high * services.render.camera.aspect), (y + 0.05) / high];
  }

  /** Arms have weight. They trail behind a turn, float in a fall and sink on landing. */
  private sway(dt: number, still: boolean, using: boolean, amount: number): void {
    const { lag, kit } = this;
    const { motion } = this.body;
    if (!kit) return;
    if (still) for (const one of [lag.x, lag.y, lag.z]) one.set(0);
    else if (dt > 0) {
      const { wet } = motion;
      const hold = using ? 0.4 : 1;
      const loose = 1 + 0.5 * wet;
      const falls = motion.mode === 'airborne' || motion.mode === 'diving';
      if (motion.landed > 1.5) lag.z.speed -= Math.min(0.7, motion.landed * 0.07);
      const rate = 12.5 - 4.5 * wet;
      lag.x.step(dt, clamp(-motion.spin * 0.016 * loose, -0.075, 0.075) * hold, rate, 0.7);
      lag.y.step(dt, clamp(-motion.nod * 0.014 * loose, -0.06, 0.06) * hold, rate, 0.7);
      lag.z.step(
        dt,
        clamp(-motion.rise * (falls ? 0.009 : 0.004), -0.05, 0.05) * hold,
        rate - 1,
        0.62,
      );
    }
    const [x, y, z] = [lag.x.value, lag.y.value, lag.z.value];
    kit.hands.rotation.set(y * amount, x * amount, x * 0.4 * amount);
    kit.hands.position.set(0, z * amount, 0);
  }

  /** The rest of the suit, for somebody who looks down. */
  private stand(dt: number, feet: Vec3 | null, within: boolean): void {
    const { kit, legs, services, body } = this;
    if (!kit || !legs || !services) return;
    const { camera } = services.render;
    const { motion } = body;
    kit.body.visible = camera.rotation.x < DOWN && motion.mode !== 'piloting' && kit.hands.visible;
    if (!kit.body.visible) return;
    legs.course.copy(body.course);
    legs.update({
      dt,
      now: services.clock.elapsed,
      still: this.still,
      body: motion,
      height: feet && !within ? clamp(camera.position.y - feet[1], 0.7, 1.75) : 1.62,
      yaw: camera.rotation.y,
    });
    kit.body.position.copy(camera.position);
    // In the water the body trails behind.
    const { wet, stroke, way } = motion;
    const lies = (0.08 + 0.75 * stroke * clamp(way[2] + 0.2, 0, 1)) * smooth(wet);
    kit.body.rotation.set(-lies, legs.yaw, 0, 'YXZ');
  }

  dispose(): void {
    for (const stop of this.off.splice(0)) stop();
    this.drive?.removeFromParent();
    this.drive = null;
    this.instruments?.dispose();
    this.wrist?.dispose();
    this.hands?.dispose();
    this.legs?.dispose();
    for (const prop of Object.values(this.props ?? {})) {
      prop.removeFromParent();
      prop.geometry.dispose();
    }
    this.sleeve?.dispose();
    this.instruments = this.wrist = this.hands = this.legs = this.props = this.sleeve = null;
    if (this.kit) {
      this.services?.render.remove(this.kit.hands);
      this.services?.render.remove(this.kit.root);
      // Restore the factory's ownership tree before releasing shared resources.
      this.kit.root.add(this.kit.hands);
      this.kit.dispose();
    }
    this.services = this.kit = null;
  }
}
