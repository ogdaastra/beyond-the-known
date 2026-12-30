import { Euler, Quaternion, Vector3 } from 'three';
import {
  SYSTEM_ORDER,
  entityId,
  type DiscoveryId,
  type EntityId,
  type GameServices,
  type GameSystem,
  type Mount,
  type MovementMode,
  type Unsubscribe,
  type Vec3,
} from '../contracts';
import { Back, bearing, find, nearest, spot, type Spot } from './back';
import type { Held } from './first-person-controller';
import { Grasp } from './grasp';
import type { Rest } from './feeler';
import { Patch } from './patch';
import { clamp, drift, ease, Glide, mix, ramp, smooth, turnTo } from './springs';

const { abs, atan2, cos, hypot, max, min, sin } = Math;

/** Metres to its skin from which somebody can throw themselves at it. Its own water holds them off. */
const REACH = 4.4;
/** Metres to any part of it below which its skin is looked at at all. */
const CLOSE = 24;
/** Metres that their eyes are behind their hands, and off its skin. */
const BEHIND = 0.52;
const HIGH = 0.48;
/** The same on one that goes where they look: flat over its neck, with their hands in sight. */
const [BEHIND_IT, HIGH_ON_IT] = [0.68, 0.33] as const;
/** Metres from the middle to each hand, and how far the right one is ahead of the left. */
const APART = 0.2;
const AHEAD = 0.05;
/** Metres a second at which they pull themselves along it, hand over hand. */
const CRAWL = 0.6;
/** A hand takes a new hold when it is that far from where it belongs, in that many seconds. */
const STALE = 0.17;
const REGRIP = 0.36;
/** Metres that they may be behind where it takes them, before their hands are pulled off it. */
const SLIPS = 0.55;
/** Nobody holds on to anything that goes faster than this, in metres a second. */
const TEARS = 14;
/** Metres a second with which they push off, and slide down off a back that is out of the water. */
const PUSH = 1.7;
const SLIDE = 3.4;
/** Seconds for which it says how to let go, and until the view is quite their own again. */
const TELLS = 6;
const LOOSENS = 0.8;
/** Metres before their suit has had enough, from which it says so again. */
const DEEP = 8;
/** Steps without a word from whatever moves them, before it lets go of them. */
const LOST = 6;
/** Of a stick, how far it has to be pushed to count. */
const DEAD = 0.25;

type Phase = 'free' | 'reaches' | 'rides' | 'slides';

export interface HitchOptions {
  readonly mounts: () => readonly Mount[];
  readonly movement: () => MovementMode;
  /** Something else has their hands, so they cannot take hold of anything. */
  readonly busy: () => boolean;
  /** A hand is needed for something else, the left one first. */
  readonly needed: () => readonly [boolean, boolean];
  readonly still: () => boolean;
  /** Metres below the surface that their suit is made for. */
  readonly rated?: () => number;
  /** How much the view may move by itself, from 0 to 1. */
  readonly share: () => number;
  /** Offer it to whoever looks at it. `position` is written to in every frame. */
  readonly offer: (id: EntityId, find: DiscoveryId | null, position: Vec3) => Unsubscribe;
  /** Turn the head, in radians. */
  readonly turn: (yaw: number, pitch: number) => void;
  /** Let them go at this speed. */
  readonly fling: (velocity: Vec3) => void;
}

type HitchServices = Pick<GameServices, 'bus' | 'clock' | 'physics' | 'world'> & {
  readonly input: Pick<GameServices['input'], 'amount' | 'wasPressed'>;
  readonly render: Pick<GameServices['render'], 'camera'>;
};

/** Where one hand has hold of it, on its body at rest, and where it had hold before. */
interface Grip {
  x: number;
  z: number;
  fromX: number;
  fromZ: number;
  /** How far it is on its way there. */
  t: number;
  readonly on: Spot;
  readonly was: Spot;
  readonly bends: number[];
}
const grip = (): Grip => ({
  ...{ x: 0, z: 0, fromX: 0, fromZ: 0, t: 1 },
  ...{ on: spot(), was: spot(), bends: [0, 0, 0, 0] },
});

/** What lets go of one that goes its own way, and of one that goes theirs. */
const loose = ['interact', 'swim_up', 'jump'] as const;
const steering = ['interact'] as const;

const SIDES = [-1, 1] as const;
const UP = new Vector3(0, 1, 0);
const AHEAD_OF_IT = new Vector3(0, 0, 1);
/** How much of its lean goes into the view of somebody who steers it. */
const LEANS = 0.55;
const LEVEL = new Quaternion();
const NOWHERE = 1e6;
/** Metres from the middle of a palm to each fingertip, along the hand and towards the thumb. */
const tips = [
  [0.112, 0.036],
  [0.122, 0.012],
  [0.114, -0.012],
  [0.092, -0.036],
] as const;

/**
 * Holding on to something the size of a house that goes about its day. It takes no notice of them, and
 * they do not steer it: all they can do is to look round, pull themselves along its back, and let go.
 */
export class Hitch implements GameSystem {
  readonly id = 'hitch';
  /** Once all of them are where they are in this frame, and before the hands are laid on one. */
  readonly order = SYSTEM_ORDER.gameplay + 1;
  readonly grasps: readonly [Grasp, Grasp] = [new Grasp(-1), new Grasp(1)];
  /** Hands that have come down on one since the start. */
  touches = 0;
  private readonly patch = new Patch();
  /** What is drawn among the hands besides them. */
  readonly among = this.patch.root;
  private readonly presses = [0, 1].map(() => ({ at: new Vector3(), near: 0 }));
  private services: HitchServices | null = null;
  private readonly off: Unsubscribe[] = [];
  private readonly offers = new Map<EntityId, [number, number, number]>();
  private readonly backs = new WeakMap<object, Back>();
  private phase: Phase = 'free';
  private mount: Mount | null = null;
  private back: Back | null = null;
  /** Which one they could take hold of now, and where. */
  private near: Mount | null = null;
  private readonly place = { x: 0, z: 0 };
  private readonly grips: readonly [Grip, Grip] = [grip(), grip()];
  /** Where on it they lie. Between their hands, on its body at rest. */
  private x = 0;
  private z = 0;
  private slid = 0;
  private readonly going = { x: 0, z: 0 };
  private time = 0;
  private readonly lunge = new Glide();
  private readonly from = new Vector3();
  private readonly course = new Vector3();
  /** Where their eyes are, and how fast it carries them. */
  private readonly eye = new Vector3();
  private readonly last = new Vector3();
  readonly velocity = new Vector3();
  private known = false;
  /** How high its skin is under them, and which way it faces, seen from its own body. */
  private high = 0;
  private readonly lies = new Vector3();
  private readonly chest = spot();
  /** How its body is turned, and which way it goes over the ground. */
  private readonly body = new Quaternion();
  private heading = 0;
  /** What that does to their view, over and above its heading. */
  private readonly tilt = new Quaternion();
  /** What is left of it once they have let go, and how far they are still from where they float. */
  private readonly rest = new Quaternion();
  private readonly lag = new Vector3();
  private loosens = 0;
  private lost = 0;
  /** Where the last step was to take them. */
  private readonly asked = new Vector3();
  private asks = false;
  private told = false;
  /** Seconds for which it still says so, and frames since the prompt was asked for. */
  private tells = 0;
  private since = 0;
  private short = false;

  private readonly look = new Vector3();
  private readonly turned = new Quaternion();
  private readonly spin = new Quaternion();
  private readonly angles = new Euler(0, 0, 0, 'YXZ');

  constructor(private readonly options: HitchOptions) {}

  /** They have hold of one, or are on their way to it. */
  get on(): boolean {
    return this.phase !== 'free';
  }
  /** How much they have given themselves up to it, from 0 to 1. */
  get given(): number {
    if (this.phase === 'reaches') return smooth(this.lunge.value);
    return this.on ? 1 : smooth(this.loosens);
  }
  /** The one that they have hold of, or are on their way to. */
  get holds(): Mount | null {
    return this.on ? this.mount : null;
  }
  /** The one that carries them. */
  get carrier(): Mount | null {
    return this.phase === 'rides' ? this.mount : null;
  }
  /** Both hands, for as long as either of them has anything to do with it. */
  get rests(): readonly [Rest, Rest] | null {
    const { grasps } = this;
    return this.on || grasps.some(({ amount }) => amount > 0) ? grasps : null;
  }

  init(services: HitchServices): void {
    this.services = services;
    const { bus } = services;
    this.off.push(
      bus.on('interaction:performed', ({ verb }) => {
        if (verb === 'cling' && this.near) this.grab(this.near);
      }),
      bus.on('player:dive-changed', ({ phase }) => {
        const short = phase === 'low';
        if (short && !this.short) this.tells = TELLS;
        this.short = short;
        // Nothing keeps them down there without air.
        if (phase === 'ascending') this.release();
      }),
      bus.on('save:loaded', () => {
        this.forget();
      }),
    );
  }

  private forget(): void {
    this.phase = 'free';
    this.mount = this.near = null;
    this.loosens = 0;
    this.known = this.asks = false;
    this.lag.set(0, 0, 0);
    this.rest.identity();
    for (const grasp of this.grasps) grasp.forget();
    this.tell(false);
  }

  /** What is under them, made ready once for each kind. */
  private backOf(mount: Mount): Back {
    const skin = mount.skin();
    let back = this.backs.get(skin);
    if (!back) this.backs.set(skin, (back = new Back(skin, mount.back)));
    return back;
  }

  /** Whichever is within reach, and looked at. */
  private seek(services: HitchServices): void {
    const { options, offers, look, place } = this;
    const { camera } = services.render;
    this.near = null;
    for (const position of offers.values()) position.fill(NOWHERE);
    const mode = options.movement();
    if (this.on || this.loosens > 0 || (mode !== 'swimming' && mode !== 'diving')) return;
    if (options.busy()) return;
    let least = REACH;
    const at = { x: 0, z: 0 };
    for (const mount of options.mounts()) {
      let position = offers.get(mount.kind);
      if (!position) {
        offers.set(mount.kind, (position = [NOWHERE, NOWHERE, NOWHERE]));
        this.off.push(options.offer(entityId(`${mount.kind}_back`), mount.find, position));
      }
      if (mount.far > CLOSE) continue;
      const far = nearest(mount, this.backOf(mount), camera.position, at);
      if (far > least) continue;
      find(mount, this.backOf(mount), at.x, at.z, this.chest);
      camera.getWorldDirection(look);
      const { at: skin } = this.chest;
      const ahead = this.last.subVectors(skin, camera.position).dot(look);
      // It fills half of what they see, so there is no need to look right at the nearest part.
      if (ahead < 0.35 * far) continue;
      least = far;
      this.near = mount;
      Object.assign(place, at);
      // On the way that they look, so that the prompt for it does not depend on the angle.
      look.multiplyScalar(max(0.3, far)).add(camera.position).toArray(position);
    }
  }

  /** Throw themselves at it. */
  private grab(mount: Mount): void {
    const { services, options, place, grasps, eye } = this;
    if (!services || this.on || options.busy()) return;
    const { camera } = services.render;
    const back = this.backOf(mount);
    const { fore, aft } = mount.back;
    this.mount = mount;
    this.back = back;
    this.x = place.x;
    this.z = clamp(place.z + 0.5 * BEHIND, aft, fore);
    this.phase = 'reaches';
    this.time = this.slid = this.lost = 0;
    this.going.x = this.going.z = 0;
    this.asks = false;
    this.from.copy(camera.position);
    this.course.copy(this.known ? this.velocity : this.course.set(0, 0, 0));
    eye.copy(camera.position);
    for (const i of [0, 1] as const) this.hold(i, true);
    this.settle(1);
    bearing(mount, this.z, this.body);
    this.look.set(0, 0, 1).applyQuaternion(this.body);
    this.heading = atan2(this.look.x, this.look.z);
    this.tilt.identity();
    const far = this.aim(this.look).distanceTo(eye);
    const seconds = clamp(0.55 + 0.2 * far, 0.7, 1.25);
    this.lunge.set(0);
    this.lunge.to(1, seconds);
    grasps[0].reach(seconds * 0.92);
    grasps[1].reach(seconds * 0.8);
    this.known = false;
  }

  /** Let go of it. Whoever lies on a back that is out of the water slides down it first. */
  release(): void {
    const { services, mount, options, eye, velocity } = this;
    if (!services || !mount || !this.on) return;
    for (const grasp of this.grasps) grasp.leave();
    this.tell(false);
    if (this.phase === 'rides') {
      const { submerged } = services.world.sampleWater([eye.x, eye.y - HIGH, eye.z]);
      if (!submerged) {
        this.phase = 'slides';
        this.slid = this.time = 0;
        return;
      }
    }
    const slides = this.phase === 'slides';
    this.phase = 'free';
    this.mount = null;
    const { camera } = services.render;
    // They look where they looked, and only their head comes upright.
    const { look, turned, rest, angles, chest } = this;
    camera.getWorldDirection(look);
    const flat = hypot(look.x, look.z);
    const yaw = flat > 0.05 ? atan2(-look.x, -look.z) : this.yaw;
    const pitch = clamp(atan2(look.y, flat), -1.5, 1.5);
    options.turn(turnTo(this.yaw, yaw), pitch - this.pitch);
    turned.setFromEuler(angles.set(pitch, yaw, 0));
    rest.copy(camera.quaternion).multiply(turned.invert());
    this.loosens = 1;
    this.asks = false;
    // It goes on without them, and they push off it.
    look.copy(chest.off).multiplyScalar(PUSH);
    if (slides) {
      look.y = 0.4;
      look.setLength(SLIDE);
    }
    look.addScaledVector(velocity, 0.75);
    options.fling([look.x, look.y, look.z]);
  }

  private get yaw(): number {
    return this.seen.yaw;
  }
  private get pitch(): number {
    return this.seen.pitch;
  }
  /** Which way their head is turned, by their own doing. */
  private readonly seen = { yaw: 0, pitch: 0 };

  /** Where the steps that move them are to take them, or null for somebody who goes where they like. */
  readonly drawn = (now: Held): Held | null => {
    const { phase, asked, eye } = this;
    if (phase === 'free') return null;
    const [x, y, z] = now.eye;
    // Rock, or a hull, stands between them and where it goes.
    if (this.asks && hypot(x - asked.x, y - asked.y, z - asked.z) > SLIPS) {
      this.release();
      if (!this.on) return null;
      // Nobody slides anywhere either, then.
      this.phase = 'slides';
      this.release();
      return null;
    }
    this.lost = 0;
    asked.copy(eye);
    this.asks = true;
    return { eye: [eye.x, eye.y, eye.z], yaw: now.yaw, pitch: now.pitch, roll: 0 };
  };

  fixedUpdate(): void {
    // They have been put down somewhere else, or sit in something.
    if (this.on && ++this.lost > LOST) this.forget();
  }

  /** Where their eyes belong, with their hands where they are. */
  private aim(into: Vector3): Vector3 {
    const { mount, chest, lies, body, x, z } = this;
    if (!mount) return into;
    const at: [number, number, number] = [0, 0, 0];
    const [behind, high] = mount.rein ? [BEHIND_IT, HIGH_ON_IT] : [BEHIND, HIGH];
    mount.place(x, this.high, z - behind, at);
    chest.off.copy(lies).applyQuaternion(body);
    return into.fromArray(at).addScaledVector(chest.off, high);
  }

  /** How they lie there: on the skin under their chest, but not in every hollow of it. */
  private settle(share: number): void {
    const { mount, back, lies, chest, x, z, look } = this;
    if (!mount || !back) return;
    let high = -Infinity;
    let sum = 0;
    let count = 0;
    for (const dz of [-0.75, -BEHIND, -0.25, 0]) {
      const y = back.height(x, z + dz);
      if (y === null) continue;
      high = max(high, y);
      sum += y;
      count++;
    }
    if (count) this.high = mix(this.high, 0.5 * (high + sum / count), share);
    bearing(mount, z, this.body);
    find(mount, back, x, z - 0.4, chest);
    look.copy(chest.off).applyQuaternion(this.turned.copy(this.body).invert());
    lies.lerp(look, share).normalize();
  }

  /** The best thing to hold on to near where that hand belongs: something that stands up a little. */
  private hold(i: 0 | 1, now = false): void {
    const { mount, back } = this;
    if (!mount || !back) return;
    const one = this.grips[i];
    // On its body at rest, left is +X.
    const x = this.x - SIDES[i] * APART + 0.5 * this.going.x;
    const z = this.z + (i ? AHEAD : -AHEAD) + 0.5 * this.going.z;
    let best = -Infinity;
    let [bx, bz] = [x, z];
    for (const dx of [-0.08, 0, 0.08])
      for (const dz of [-0.09, 0, 0.09]) {
        const y = back.height(x + dx, z + dz);
        const ahead = back.height(x + dx, z + dz + 0.13);
        const heel = back.height(x + dx, z + dz - 0.1);
        if (y === null || ahead === null || heel === null) continue;
        // A palm that lies flat, and fingers that go over the far side of it.
        const good = min(0.05, y - ahead) - 0.6 * abs(y - heel) - 0.4 * hypot(dx, dz);
        if (good <= best) continue;
        best = good;
        [bx, bz] = [x + dx, z + dz];
      }
    one.fromX = one.x;
    one.fromZ = one.z;
    one.x = bx;
    one.z = bz;
    one.t = now ? 1 : 0;
    const y = back.height(bx, bz) ?? 0;
    const [slope] = back.slope(bx, bz);
    for (const [f, [long, wide]] of tips.entries()) {
      // How far the skin falls away under each fingertip.
      const under = back.height(bx + SIDES[i] * wide, bz + long);
      const deep = under === null ? 0.05 : y + slope * long - under;
      one.bends[f] = clamp(atan2(deep, 0.08) / 1.9, -0.22, 0.3);
    }
  }

  /** How far they lean ahead, and to the left. */
  private leans(input: HitchServices['input']): readonly [ahead: number, left: number] {
    const ahead = input.amount('move_forward') - input.amount('move_back');
    const left = input.amount('move_left') - input.amount('move_right');
    const long = hypot(ahead, left);
    if (long < DEAD) return [0, 0];
    return long > 1 ? [ahead / long, left / long] : [ahead, left];
  }

  /** One that knows them takes them where they look. */
  private guide(dt: number, input: HitchServices['input']): void {
    const { mount, look, eye, angles, seen, x, z } = this;
    if (!mount?.rein) return;
    look.set(0, 0, -1).applyEuler(angles.set(seen.pitch, seen.yaw, 0));
    look.y += 0.7 * (input.amount('swim_up') - input.amount('swim_down'));
    look.normalize();
    const [ahead, left] = this.leans(input);
    mount.rein(eye.toArray(), look.toArray(), ahead, left, dt);
    // It has grown under them, or they came down on it too far to one side.
    const { fore, aft, wide } = mount.back;
    this.x = clamp(x - x * ease(dt, 1.2), -wide, wide);
    this.z = clamp(z, aft, fore);
    this.regrip();
  }

  /** Hand over hand along its back. */
  private crawl(dt: number, input: HitchServices['input']): void {
    const { mount, back, going } = this;
    if (!mount || !back) return;
    const [ahead, left] = this.leans(input);
    // The way that they look, on it.
    const to = turnTo(this.heading, this.yaw + Math.PI);
    const x = left * cos(to) + ahead * sin(to);
    const z = ahead * cos(to) - left * sin(to);
    const k = ease(dt, 6);
    going.x += (x * CRAWL - going.x) * k;
    going.z += (z * CRAWL - going.z) * k;
    const { fore, aft, wide } = mount.back;
    const free = (dx: number, dz: number) =>
      this.z + dz <= fore &&
      this.z + dz >= aft &&
      abs(this.x + dx) <= wide &&
      back.flat(this.x + dx, this.z + dz);
    const [dx, dz] = [going.x * dt, going.z * dt];
    if (free(dx, 0)) this.x += dx;
    else going.x = 0;
    if (free(0, dz)) this.z += dz;
    else going.z = 0;
    // One hand after the other, and never both at once.
    this.regrip();
  }
  private regrip(): void {
    const { options } = this;
    const needed = options.needed();
    const [a, b] = this.grips;
    if (a.t < 1 || b.t < 1) return;
    const stale = ([0, 1] as const).map((i) => {
      const one = this.grips[i];
      return needed[i]
        ? 0
        : hypot(one.x - (this.x - SIDES[i] * APART), one.z - (this.z + (i ? AHEAD : -AHEAD)));
    });
    const i = (stale[0] ?? 0) > (stale[1] ?? 0) ? 0 : 1;
    if ((stale[i] ?? 0) > STALE) this.hold(i);
  }

  /** Down over its side. Returns whether they are at the end of it, and in the sea. */
  private slide(dt: number): boolean {
    const { back } = this;
    if (!back) return true;
    this.slid = min(SLIDE, this.slid + 5 * dt);
    const way = this.x < 0 ? -1 : 1;
    const next = this.x + way * this.slid * dt;
    if (back.height(next, this.z - BEHIND) === null || this.time > 2.5) return true;
    this.x = next;
    return false;
  }

  update(dt: number): void {
    const { services, mount, options, eye, last, velocity } = this;
    if (!services || services.clock.paused) return;
    const { camera } = services.render;
    this.seek(services);
    const { input } = services;
    if (!mount || !this.on) {
      this.loosen(dt, services);
      if (dt > 0) {
        // How they go by themselves, for the moment that they take hold of something.
        if (this.known) velocity.subVectors(camera.position, this.asked).divideScalar(dt);
        if (velocity.length() > 9) velocity.set(0, 0, 0);
        this.asked.copy(camera.position);
        this.known = true;
      }
      return;
    }
    this.time += dt;
    this.angles.setFromQuaternion(camera.quaternion);
    this.seen.yaw = this.angles.y;
    this.seen.pitch = this.angles.x;
    // It has gone where nobody can go with it.
    let ends = mount.far === Infinity;
    let leaves = false;
    const share = this.phase === 'reaches' ? this.reach(dt) : 1;
    if (this.phase === 'rides') {
      if (mount.rein) this.guide(dt, input);
      else this.crawl(dt, input);
      // On one that they steer, the key to go up is for that.
      const keys = mount.rein ? steering : loose;
      leaves = keys.some((key) => input.wasPressed(key));
    } else if (this.phase === 'slides') ends ||= this.slide(dt);
    this.settle(ease(dt, 7));
    this.face(dt, share);
    this.aim(eye);
    if (this.phase === 'reaches') eye.lerpVectors(this.from, eye, share);
    else if (!options.still()) {
      // Its strokes go through them, and the water pulls at them.
      const much = 0.022 * options.share();
      const { now, beat } = { now: this.time, beat: mount.beat };
      const { off, fore } = this.chest;
      eye.addScaledVector(fore, much * (drift(now * 1.3, 4) + 0.7 * sin(beat)));
      eye.addScaledVector(off, much * (0.6 * drift(now * 1.7, 9) + 0.5 * sin(beat + 1)));
    }
    if (dt > 0) {
      if (this.phase === 'rides' && this.known) {
        this.look.subVectors(eye, last).divideScalar(dt);
        ends ||= this.look.length() > TEARS;
        velocity.lerp(this.look, ease(dt, 6));
      }
      last.copy(eye);
      this.known = true;
    }
    camera.position.copy(eye);
    this.lay(dt);
    this.speak(dt);
    // Only now, with their eyes where they were to be, so that nothing jumps.
    if (ends) this.phase = 'slides';
    if (ends || leaves) this.release();
  }

  /** On the way to it. Returns how far they are, from 0 to 1. */
  private reach(dt: number): number {
    const { lunge, from, course } = this;
    const before = lunge.value;
    const share = lunge.step(dt);
    from.addScaledVector(course, dt * (1 - share));
    if (this.mount) {
      // Round to where it goes, but as they please while they are at it.
      const { look } = this;
      look.set(0, 0, 1).applyQuaternion(this.body);
      const part = before < 1 ? (share - before) / (1 - before) : 1;
      const yaw = atan2(-look.x, -look.z);
      this.nod(turnTo(this.yaw, yaw) * part, (-0.16 - this.pitch) * part);
    }
    if (share < 1) return share;
    this.phase = 'rides';
    this.time = 0;
    this.tells = TELLS;
    this.known = false;
    return 1;
  }

  private nod(yaw: number, pitch: number): void {
    this.options.turn(yaw, pitch);
    this.seen.yaw += yaw;
    this.seen.pitch += pitch;
  }

  /** Their view goes round with it. It leans a little when it does, and goes right over with it. */
  private face(dt: number, share: number): void {
    const { body, tilt, turned, spin, look, options, services, angles } = this;
    if (!services) return;
    look.set(0, 1, 0).applyQuaternion(body);
    if (look.y > 0.5) {
      look.set(0, 0, 1).applyQuaternion(body);
      const off = turnTo(this.heading, atan2(look.x, look.z));
      const most = this.mount?.rein ? Infinity : 0.6 * dt + abs(off) * ease(dt, 3);
      const by = clamp(off, -most, most);
      this.heading += by;
      // Whoever steers has a view of their own, and it follows that.
      if (this.phase !== 'reaches' && !this.mount?.rein) this.nod(by, 0);
    }
    spin.setFromAxisAngle(UP, this.heading);
    turned.copy(spin).invert().multiply(body);
    const angle = 2 * Math.acos(min(1, abs(turned.w)));
    const much = options.still() ? 0 : mix(0.3 * options.share(), 1, ramp(angle, 0.5, 1.15));
    if (this.mount?.rein) {
      // They look where they want it to go, so only its leaning over in a turn is news to them.
      const leans = Math.asin(clamp(look.set(1, 0, 0).applyQuaternion(body).y, -1, 1));
      const felt = options.still() ? 0 : LEANS * options.share() * smooth(share);
      tilt.setFromAxisAngle(AHEAD_OF_IT, felt * leans);
    } else tilt.copy(LEVEL).slerp(turned, much * smooth(share));
    // From its heading to the world and back.
    turned.copy(spin).multiply(tilt).multiply(spin.invert());
    const { camera } = services.render;
    camera.quaternion
      .setFromEuler(angles.set(this.seen.pitch, this.seen.yaw, 0))
      .premultiply(turned);
  }

  /** Put both hands on it. */
  private lay(dt: number): void {
    const { mount, back, grips, grasps, options } = this;
    if (!mount || !back) return;
    const needed = options.needed();
    for (const i of [0, 1] as const) {
      const [one, grasp] = [grips[i], grasps[i]];
      if (this.phase !== 'slides') {
        if (needed[i]) grasp.leave();
        else if (!grasp.held) {
          this.hold(i, true);
          grasp.reach(0.5);
        }
      }
      if (one.t < 1) one.t = min(1, one.t + dt / REGRIP);
      find(mount, back, one.x, one.z, one.on);
      if (one.t >= 1) continue;
      const s = smooth(one.t);
      find(mount, back, one.fromX, one.fromZ, one.was);
      one.on.at.lerpVectors(one.was.at, one.on.at, s);
      one.on.off.lerpVectors(one.was.off, one.on.off, s).normalize();
      one.on.fore.lerpVectors(one.was.fore, one.on.fore, s).normalize();
    }
  }

  /** The two hands as they are seen, for whoever draws them. */
  pose(dt: number, toView: (point: Vector3, out: Vector3) => Vector3): void {
    const { services, grasps, grips, patch, presses, mount, back } = this;
    if (!services || dt <= 0) return;
    const who = {
      ...{ dt, now: services.clock.elapsed, toView },
      turn: services.render.camera.quaternion,
    };
    for (const i of [0, 1] as const) {
      const { on, t, bends } = grips[i];
      const lifts = t < 1 ? sin(Math.PI * smooth(t)) : 0;
      if (grasps[i].update(who, on, lifts, bends)) this.touches++;
      const press = presses[i];
      if (!press) continue;
      press.at.copy(on.at).addScaledVector(on.fore, 0.035);
      press.near = this.on ? ramp(grasps[i].amount, 0.86, 1) * (1 - 0.7 * lifts) : 0;
    }
    // Before they are near it, its skin has nothing to hide.
    if (!mount || !back || presses.every(({ near }) => near <= 0)) patch.hide();
    else patch.lay(mount, back, [this.x, this.z], presses, toView);
  }

  /** They have let go. What is left of its movement goes out of their view. */
  private loosen(dt: number, { render: { camera } }: HitchServices): void {
    if (this.loosens <= 0) return;
    const { rest, lag, eye, turned, spin } = this;
    if (this.loosens === 1) lag.subVectors(eye, camera.position);
    if (lag.length() > 1.2) lag.set(0, 0, 0);
    this.loosens = max(0, this.loosens - dt / LOOSENS);
    const share = this.options.still() ? 0 : smooth(this.loosens);
    camera.position.addScaledVector(lag, share);
    turned.copy(LEVEL).slerp(rest, share);
    camera.quaternion.copy(spin.copy(turned).multiply(camera.quaternion));
  }

  /** How to let go, for the first moments and whenever it may matter. */
  private speak(dt: number): void {
    if (this.phase !== 'rides') return;
    this.tells -= dt;
    // It may dive deeper than they can, or stay down for longer.
    const { depth } = this.services?.world.sampleWater(this.eye.toArray()) ?? { depth: 0 };
    this.tell(this.tells > 0 || this.short || depth > (this.options.rated?.() ?? Infinity) - DEEP);
  }
  private tell(go: boolean): void {
    this.since = go ? this.since + 1 : 0;
    // Whatever else had the prompt has given it up by the frame after it was asked to.
    const next = this.since > 2;
    if (this.told === next) return;
    this.told = next;
    this.services?.bus.emit('interaction:focus-changed', {
      target: null,
      ...(next ? { verb: 'cling', label: 'Let go' } : { verb: null }),
    });
  }
  /** It says how to let go, so nothing else has room in the prompt. */
  get telling(): boolean {
    return this.since > 0;
  }

  dispose(): void {
    for (const off of this.off.splice(0)) off();
    this.patch.dispose();
    this.phase = 'free';
    this.mount = this.services = null;
  }
}
