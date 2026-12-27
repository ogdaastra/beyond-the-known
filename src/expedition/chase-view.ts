import { Euler, MathUtils, Quaternion, Vector3 } from 'three';
import { SYSTEM_ORDER, type GameServices, type GameSystem } from '../contracts';

/** A camera that is bolted to a craft and sees what its pilot cannot. */
export interface Lookout {
  readonly name: string;
  /** Metres from the middle of the craft, in its own frame, and where it looks from there. */
  readonly at: readonly [number, number, number];
  readonly yaw: number;
  readonly pitch: number;
}

/** A craft with somebody at its controls, for the view from outside. */
export interface Outside {
  /** The middle of its body and how it lies, exactly as this frame draws it. -Z is ahead. */
  readonly position: Vector3;
  readonly turn: Quaternion;
  /** Metres that the camera keeps behind it, and over it, with the pilot looking straight ahead. */
  readonly back: number;
  readonly up: number;
  /** Metres over its middle that the camera looks at. */
  readonly look: number;
  /** Radians that it is seen from one side by, so that something long shows its flank. */
  readonly round?: number;
  /** It is steered by looking, so the camera stays behind the look and not behind the craft. */
  readonly aims?: boolean;
  /**
   * It is flown by hand and can lie any way up. The camera goes behind it wherever its nose points,
   * right over the top as well, and the look counts from straight ahead in the seat.
   */
  readonly flown?: boolean;
  /** The cameras on it, in the order in which the pilot goes through them. */
  readonly cameras?: readonly Lookout[];
  /** It is held up to be looked at, whether or not anybody is at its controls. */
  readonly pose?: Pose;
}
/** How something is looked at that nobody flies. */
export interface Pose {
  /** Radians round it from behind its tail, and how far over it. */
  readonly round: number;
  readonly over: number;
  /** Radians to look past it by, so that it stands to the right of the middle, or above it. */
  readonly right: number;
  readonly above: number;
  /** Metres around its middle that it takes up itself. */
  readonly bulk: number;
}

type Triple = [number, number, number];

/** Seconds to go out of the seat, or back into it. */
const SWITCH = 0.35;
/** And to go out to something that is only looked at. */
const STEP_BACK = 0.8;
/** The craft that all of these were tuned on kept its camera this many metres back. */
const USUAL = 8;
/** How fast the camera catches up with a craft that size, each second: along, and up and down. */
const [FOLLOW, RISE] = [7.5, 4.5];
/** How fast it comes round behind a craft that turns. */
const SWING = 3.6;
/** Degrees that the view widens by at speed, and the share of the craft's lean that it takes on. */
const WIDEN = 9;
const BANK = 0.32;
/**
 * Behind one that is flown by hand: how fast it follows the nose round, how fast the horizon comes
 * level again after that, and the radians below and above the craft that it goes to at most.
 */
const [TRAIL, RIGHTS, STEEP] = [4.6, 1.8, Math.PI / 2];
/** Radians that it lags behind a nose that is on its way round, and seconds without until it is not. */
const [BENDS, STAYS] = [0.06, 0.8];
/** Radians below and above the craft that the camera can be sent to with the mouse. */
const [LOWEST, HIGHEST] = [-0.3, 1.3];
/** Radians to go round and up by, nearest first, when there is hardly any room behind the craft. */
const ways = [
  [0, 0],
  [0, 0.28],
  [0.45, 0.08],
  [-0.45, 0.08],
  [0.45, 0.36],
  [-0.45, 0.36],
  [0, 0.6],
  [1.05, 0.2],
  [-1.05, 0.2],
  [0, 0.95],
] as const;
/**
 * The share of the usual distance that is room enough, and the share that brings the camera back
 * from the side. Coming closer is always calmer than going round.
 */
const [ENOUGH, AGAIN] = [0.42, 0.55];
/** Radians a second that it goes round or up by itself, at most, and how soon it is at that. */
const [STROLL, HEED] = [0.65, 5];
/**
 * Feelers to either side of the camera: radians round from it, and how far out it may stay when
 * one of them is stopped. With these it comes closer before a wall is in the way, and not when.
 */
const feelers = [
  [0.16, 0.2],
  [-0.16, 0.2],
  [0.36, 0.55],
  [-0.36, 0.55],
] as const;
/** Up close it looks past the craft: by this share of its usual distance to one side, and up. */
const [PAST, OVERHEAD] = [0.17, 0.07];
/** Metres kept free around the camera, and over the ground. */
const [ELBOW, GROUND] = [0.45, 0.7];
/** Metres that the camera keeps off the surface of the sea, on either side of it. */
const SKIN = 0.45;
/** Metres of sea over what it looks at before the camera goes under too, and comes up again. */
const [UNDER, OVER] = [0.55, 0.15];
/** And how much more for something that is only looked at, since its deck is what counts. */
const AWASH = 0.9;
/** Further than this in one frame is no journey. */
const LEAP = 12;
/** Radians that a camera on the craft turns after the pilot's look: round, and up and down. */
const [PAN, TILT] = [1.1, 0.6];

const solid = ['terrain', 'static'] as const;
const DOWN = [0, -1, 0] as const;
const Y = new Vector3(0, 1, 0);
const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
const smooth = (t: number) => t * t * (3 - 2 * t);
/** The share of a gap that is left to close after `dt` seconds. */
const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);

/**
 * The view of a craft from outside it. The pilot stays where they are, and so does all that is
 * asked about what they see, reach, breathe and hear. Only the picture is taken from somewhere
 * else: the camera goes out just before the frame is drawn and is back in the pilot's eyes after.
 */
export class ChaseView implements GameSystem {
  readonly id = 'chase-view';
  // After everything that aims along the pilot's eyes, and before all that draws for the camera.
  readonly order = SYSTEM_ORDER.render - 3;
  private services: GameServices | null = null;

  /** What the pilot last chose. It holds for whatever they fly next, until the game is closed. */
  private wanted = false;
  /** Which of the cameras on the craft they look through, or none for the one that follows it. */
  private through: Lookout | null = null;
  /** From 0 in the pilot's eyes to 1 all the way out. */
  private gone = 0;
  private far = 0;
  private craft: Outside | null = null;

  /** Where the pilot's eyes are while the camera is out of them. */
  private readonly eye = new Vector3();
  private readonly gaze = new Quaternion();
  private fov = 0;
  private moved = false;

  private readonly was = new Vector3();
  /** How far the camera's idea of where the craft is lags behind it. */
  private readonly lag = new Vector3();
  private readonly drift = new Vector3();
  private heading = 0;
  private bank = 0;
  private wide = 0;
  private chosen: (typeof ways)[number] = ways[0];
  private dodge = 0;
  private hoist = 0;
  /** Radians a second that both of those change by. */
  private readonly stroll = { round: 0, up: 0 };
  /** Metres that it looks past the craft, to the right of it. */
  private past = 0;
  private side: 1 | -1 = 1;
  /** The share of the way out that nothing stands in. */
  private clear = 1;
  private lift = 0;
  private bulk = 0;
  private under = false;

  private readonly at = new Vector3();
  private readonly focus = new Vector3();
  private readonly way = new Vector3();
  private readonly aside = new Vector3();
  private readonly spot = new Vector3();
  private readonly turn = new Quaternion();
  /** How the camera lies behind a craft that is flown by hand, before the pilot looks round. */
  private readonly trail = new Quaternion();
  private readonly spin = new Quaternion();
  private readonly up = new Vector3(0, 1, 0);
  private flown = false;
  private readonly angles = new Euler(0, 0, 0, 'YXZ');
  private readonly from: Triple = [0, 0, 0];
  private readonly along: Triple = [0, 0, 0];

  /** Each of `crafts` answers with its craft while somebody is at the controls, or with null. */
  constructor(
    private readonly crafts: readonly (() => Outside | null)[],
    private readonly still: () => boolean,
  ) {}

  /** Puts the camera back into the pilot's eyes. It has to run as well, after the frame is drawn. */
  readonly home: GameSystem = {
    id: 'chase-view-home',
    order: SYSTEM_ORDER.render + 1,
    update: () => {
      this.restore();
    },
  };

  /**
   * Metres between the pilot's eyes and the camera. It is 0 for as long as they look out of their
   * own, and a craft then shows them its cabin. Otherwise it shows its hull, with them in it.
   */
  get away(): number {
    return this.far;
  }

  /** The name of the camera on the craft that the picture comes from, or null. */
  get watching(): string | null {
    return (this.far > 0 && this.through?.name) || null;
  }

  init(services: GameServices): void {
    this.services = services;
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

  update(frame: number): void {
    const { services } = this;
    if (!services) return;
    this.restore();
    const { render, input, clock } = services;
    const dt = clock.paused ? 0 : frame;
    const still = this.still();
    let manned: Outside | null = null;
    for (const craft of this.crafts) manned ??= craft();
    const fresh = !!manned && manned !== this.craft;
    if (manned) this.craft = manned;
    const { craft } = this;
    if (!craft) return;
    if (this.through && !craft.cameras?.includes(this.through)) this.through = null;

    const { pose } = craft;
    const out = !!manned && (this.wanted || !!pose);
    // Whoever gets up is back in their own eyes at once. So is whoever is at another craft by now.
    if (this.through && (!out || fresh)) {
      this.through = null;
      this.gone = 0;
    }
    const pace = still ? 1 : dt / (pose ? STEP_BACK : SWITCH);
    const first = this.gone === 0;
    this.gone = MathUtils.clamp(this.gone + (out ? pace : -pace), 0, 1);
    // A save was read, or something else took them far away from it.
    if (!manned && craft.position.distanceTo(render.camera.position) > craft.back) this.gone = 0;
    if (this.gone > 0) {
      if (this.through && !pose) this.look(services, craft, this.through);
      else {
        this.follow(services, craft, dt, still, fresh || first);
        this.place(services, craft, dt);
      }
    } else if (this.far > 0) {
      this.far = 0;
      render.setOutside?.(null);
    }

    // Read last, so that a craft has a frame to change what it shows before the camera leaves.
    if (manned && !pose && !clock.paused && input.wasPressed('outside_view')) this.next(manned);
    if (out && this.far === 0) this.far = 1e-3;
  }

  /** From the seat to the view of the craft, through the cameras on it, and back to the seat. */
  private next({ cameras = [] }: Outside): void {
    const { through } = this;
    const at = through ? cameras.indexOf(through) + 1 : 0;
    this.through = this.wanted ? (cameras[at] ?? null) : null;
    this.wanted = !this.wanted || this.through !== null;
    // Between a camera and anything else the picture cuts. There is nowhere to fly.
    if (through && !this.wanted) this.gone = 0;
  }
  /** Take the camera out of the pilot's eyes, to be put back once the frame is drawn. */
  private leave({ position, quaternion, fov }: GameServices['render']['camera']): void {
    this.eye.copy(position);
    this.gaze.copy(quaternion);
    this.fov = fov;
    this.moved = true;
  }
  /** One of the cameras on the craft, which goes wherever it does and turns a little for the pilot. */
  private look({ render, world }: GameServices, { position, turn }: Outside, from: Lookout): void {
    const { camera } = render;
    const { angles, from: spot } = this;
    this.leave(camera);
    this.gone = 1;
    angles.setFromQuaternion(this.turn.copy(turn).invert().multiply(camera.quaternion), 'YXZ');
    const round = MathUtils.clamp(angles.y, -PAN, PAN);
    const rise = MathUtils.clamp(angles.x, -TILT, TILT);
    camera.position
      .set(...from.at)
      .applyQuaternion(turn)
      .add(position);
    angles.set(from.pitch + rise, from.yaw + round, 0, 'YXZ');
    camera.quaternion.copy(turn).multiply(this.turn.setFromEuler(angles));
    camera.updateMatrixWorld();
    this.far = Math.max(1e-3, camera.position.distanceTo(this.eye));
    camera.position.toArray(spot);
    const water = world.sampleWater(spot);
    render.setOutside?.(water.around ?? (water.submerged ? water.depth : 0));
  }

  /** Everything about the camera that takes a moment to catch up with the craft. */
  private follow(
    { physics }: GameServices,
    craft: Outside,
    dt: number,
    still: boolean,
    fresh: boolean,
  ): void {
    const { was, lag, drift, way, angles, focus } = this;
    const { position, turn, back } = craft;
    const size = Math.sqrt(USUAL / back);
    way.set(0, 0, -1).applyQuaternion(turn);
    // On its nose or its tail a craft points nowhere.
    const heading = Math.hypot(way.x, way.z) > 0.3 ? Math.atan2(-way.x, -way.z) : this.heading;
    if (fresh || still || position.distanceTo(was) > LEAP) {
      lag.set(0, 0, 0);
      drift.set(0, 0, 0);
      this.heading = heading;
      this.bank = this.wide = 0;
      if (fresh) {
        this.dodge = this.hoist = this.lift = this.past = 0;
        this.stroll.round = this.stroll.up = 0;
        this.chosen = ways[0];
        this.clear = 1;
      }
    } else if (dt > 0) {
      // Exact for a craft at a steady pace, so that uneven frames do not shake it about.
      drift.subVectors(position, was).divideScalar(dt);
      const fall = Math.exp(-FOLLOW * size * dt);
      const rise = Math.exp(-RISE * size * dt);
      const trail = (gap: number, speed: number, rate: number, left: number) =>
        (gap + speed / rate) * left - speed / rate;
      lag.set(
        trail(lag.x, drift.x, FOLLOW * size, fall),
        trail(lag.y, drift.y, RISE * size, rise),
        trail(lag.z, drift.z, FOLLOW * size, fall),
      );
      lag.clampLength(0, back * 0.3);
      this.heading += wrap(heading - this.heading) * ease(SWING * size, dt);
      const lean = Math.asin(
        MathUtils.clamp(this.aside.set(1, 0, 0).applyQuaternion(turn).y, -0.4, 0.4),
      );
      this.bank += (lean * BANK - this.bank) * ease(3.5 * size, dt);
      const rush = 1 - Math.exp((-0.9 * drift.length()) / back);
      this.wide += (rush * WIDEN - this.wide) * ease(2.2, dt);
    }
    was.copy(position);
    focus.copy(position).add(lag);

    // The pilot's look goes round the craft, from wherever its own heading has brought the camera.
    const { pose } = craft;
    const eyes = this.services?.render.camera.quaternion ?? turn;
    const base = Math.atan2(craft.up - craft.look, back);
    const flown = !!craft.flown && !pose;
    if (flown) this.astern(turn, eyes, base, still || fresh || !this.flown ? null : dt);
    else {
      this.up.copy(Y);
      angles.setFromQuaternion(eyes, 'YXZ');
    }
    this.flown = flown;
    focus.addScaledVector(this.up, craft.look);
    this.bulk = pose?.bulk ?? 0;
    const yaw = pose
      ? this.heading + pose.round
      : craft.aims || flown
        ? angles.y
        : this.heading + (craft.round ?? 0) + wrap(angles.y - heading);
    const reach = Math.hypot(back, craft.up - craft.look);
    const slope = pose?.over ?? base - angles.x;
    const [aside, above] = this.choose(physics, yaw, slope, reach);
    if (fresh) {
      this.dodge = aside;
      this.hoist = above;
    } else {
      const { stroll } = this;
      const pace = (gap: number) => MathUtils.clamp(gap * 2.6, -STROLL, STROLL);
      stroll.round += (pace(aside - this.dodge) - stroll.round) * ease(HEED, dt);
      stroll.up += (pace(above - this.hoist) - stroll.up) * ease(HEED, dt);
      this.dodge += stroll.round * dt;
      this.hoist += stroll.up * dt;
    }
    const round = yaw + this.dodge;
    const rise = slope + this.hoist;
    if (!pose) this.shoulder(physics, round, back, fresh ? 1 : ease(2.4, dt));

    // Nothing may ever stand between the two. What only comes close is kept off more gently.
    const straight = this.open(physics, round, rise, reach);
    const elbow = ELBOW / size;
    let free = straight;
    for (const [x, y] of corners)
      free = Math.min(free, this.open(physics, round, rise, reach, x * elbow, y * elbow));
    for (const [turn_, spare] of feelers) {
      const beside = this.open(physics, round + turn_, rise, reach);
      free = Math.min(free, beside + (1 - beside) * spare);
    }
    const rate = free < this.clear ? 7 : 1.5;
    this.clear += (free - this.clear) * (fresh ? 1 : ease(rate, dt));
    this.clear = Math.min(this.clear, straight);
    this.reach(round, rise, reach * this.clear);
  }

  /** Seconds for which the nose has not gone round. */
  private steady = 0;

  /**
   * Behind a craft that is flown by hand, wherever its nose points. The horizon stays level while
   * it rolls, and goes over the top with it in a loop. Leaves the way round in `angles`, as a look
   * over the ground would, and which way is up in `up`. Without a time it is there at once.
   */
  private astern(hull: Quaternion, eyes: Quaternion, base: number, dt: number | null): void {
    const { angles, aside, spin, trail, turn, up, way } = this;
    if (dt === null) {
      angles.setFromQuaternion(hull, 'YXZ').z = 0;
      trail.setFromEuler(angles);
    } else {
      way.set(0, 0, -1).applyQuaternion(hull);
      spin.setFromUnitVectors(aside.set(0, 0, -1).applyQuaternion(trail), way);
      trail.premultiply(turn.identity().slerp(spin, ease(TRAIL, dt)));
      // On its back it may be half way round a loop, so nothing is righted until it is not, or until
      // the nose has kept still for so long that somebody means to go on like that.
      const bends = 2 * Math.acos(Math.min(1, Math.abs(spin.w))) > BENDS;
      this.steady = bends ? 0 : this.steady + dt;
      const stays = MathUtils.smoothstep(this.steady, STAYS, STAYS + 1);
      const upright = MathUtils.clamp(2 * up.set(0, 1, 0).applyQuaternion(hull).y, stays, 1);
      // Straight up from its back, had it no lean, as the camera sees that.
      const level = aside.copy(Y).addScaledVector(way, -way.y);
      const steep = level.length();
      level.applyQuaternion(turn.copy(trail).invert());
      const share = ease(RIGHTS * upright * steep, dt);
      trail.multiply(turn.setFromAxisAngle(up.set(0, 0, 1), -Math.atan2(level.x, level.y) * share));
    }
    // From there the pilot looks round, as far as they do in the seat.
    angles.setFromQuaternion(turn.copy(hull).invert().multiply(eyes), 'YXZ').z = 0;
    spin.setFromEuler(angles).premultiply(trail);
    up.set(0, 1, 0).applyQuaternion(spin);
    way.set(0, Math.sin(base), Math.cos(base)).applyQuaternion(spin);
    angles.set(base - Math.asin(MathUtils.clamp(way.y, -1, 1)), Math.atan2(way.x, way.z), 0);
  }

  /** Up close the craft would hide all that lies ahead, so the camera looks past its shoulder. */
  private shoulder(
    physics: GameServices['physics'],
    yaw: number,
    back: number,
    swift: number,
  ): void {
    const { focus, aside, from, along } = this;
    const near = 1 - MathUtils.smoothstep(this.clear, 0.45, 0.85);
    // Right behind its back even that would show little else.
    const nearer = 1 - MathUtils.smoothstep(this.clear, 0.2, 0.42);
    const wanted = near * (1 + 0.7 * nearer) * PAST * back;
    let room = 0;
    if (wanted > 0.05) {
      focus.toArray(from);
      const free = (side: number) => {
        aside.set(Math.cos(yaw) * side, 0, -Math.sin(yaw) * side).toArray(along);
        const hit = physics.raycast(from, along, wanted + ELBOW, solid);
        return hit ? Math.max(0, hit.distance - ELBOW) : wanted;
      };
      room = free(this.side);
      if (room < wanted * 0.6 && free(-this.side) > room + 0.2) {
        this.side = this.side > 0 ? -1 : 1;
        room = free(this.side);
      }
    }
    this.past += (room * this.side - this.past) * swift;
    focus.x += Math.cos(yaw) * this.past;
    focus.z -= Math.sin(yaw) * this.past;
    focus.y += Math.abs(this.past) * (OVERHEAD / PAST);
  }

  /**
   * How far round and up to go from where the pilot looks, to have the craft in view. That is
   * nowhere at all, unless there is hardly any room behind it.
   */
  private choose(
    physics: GameServices['physics'],
    yaw: number,
    slope: number,
    metres: number,
  ): (typeof ways)[number] {
    let best: (typeof ways)[number] = ways[0];
    let least = Infinity;
    for (const way of ways) {
      const free = this.open(physics, yaw + way[0], slope + way[1], metres);
      if (way === ways[0] && free > (this.chosen === way ? ENOUGH : AGAIN)) break;
      const cost =
        (2.4 * Math.max(0, ENOUGH - free)) / ENOUGH +
        0.5 * Math.abs(way[0]) +
        0.7 * way[1] -
        (way === this.chosen ? 0.2 : 0);
      if (cost >= least) continue;
      least = cost;
      best = way;
    }
    this.chosen = best;
    return best;
  }

  /** From the craft to where the camera would be, into `at` and `way`. */
  private reach(yaw: number, slope: number, metres: number): void {
    const [low, high] = this.flown ? [-STEEP, STEEP] : [LOWEST, HIGHEST];
    const rise = MathUtils.clamp(slope, low, high);
    this.way.set(Math.sin(yaw) * Math.cos(rise), Math.sin(rise), Math.cos(yaw) * Math.cos(rise));
    this.at.copy(this.focus).addScaledVector(this.way, metres);
  }

  /** The share of the way to there that is free, a little to one side of it if need be. */
  private open(
    physics: GameServices['physics'],
    yaw: number,
    slope: number,
    metres: number,
    right = 0,
    up = 0,
  ): number {
    const { at, way, focus, aside, from, along } = this;
    this.reach(yaw, slope, metres);
    if (right || up) {
      at.add(aside.set(Math.cos(yaw), 0, -Math.sin(yaw)).multiplyScalar(right));
      at.y += up;
      way.subVectors(at, focus).normalize();
    }
    // What is only looked at is still solid, so the way starts where it ends.
    const { bulk } = this;
    aside.copy(focus).addScaledVector(way, bulk).toArray(from);
    way.toArray(along);
    const hit = physics.raycast(from, along, metres - bulk + ELBOW, solid);
    return hit ? Math.max(0.12, (bulk + hit.distance - ELBOW) / metres) : 1;
  }

  /** The camera itself, for as long as it takes to draw one frame. */
  private place({ render, world, physics }: GameServices, craft: Outside, dt: number): void {
    const { camera } = render;
    const { at, focus, spot, eye, gaze, turn, from } = this;
    const size = Math.max(1, craft.back / USUAL);

    // Off the ground, by a foot that feels for it.
    const level = at.y;
    at.toArray(from);
    const gap = GROUND * Math.sqrt(size);
    const floor = physics.raycast(from, DOWN, gap, solid);
    const lift = floor ? gap - floor.distance : 0;
    this.lift += (lift - this.lift) * ease(lift > this.lift ? 16 : 3, dt);
    this.lift = Math.max(this.lift, lift - gap / 2);
    at.y += this.lift;

    // On the same side of the sea as the craft, and never in between: the surface would cut the
    // picture in two.
    focus.toArray(from);
    const sunk = world.sampleWater(from);
    const over = sunk.around ?? (sunk.submerged ? sunk.depth : 0);
    // The deck of something that is only looked at can be seen from over the water as well.
    const { pose } = craft;
    this.under = over > (this.under ? OVER : UNDER) * size + (pose ? AWASH : 0);
    at.toArray(from);
    const { surfaceY } = world.sampleWater(from);
    if (surfaceY !== null) {
      const height = at.y - surfaceY;
      const skin = SKIN * Math.sqrt(size);
      if (this.under) at.y = surfaceY + Math.min(height, -skin);
      else if (height > -craft.back) {
        // It comes down to the water as the craft starts to go under.
        const down = pose ? 0 : MathUtils.smoothstep(over, 0, UNDER * size);
        at.y = surfaceY + Math.max(skin, height + (skin - height) * down);
      }
    }

    this.leave(camera);
    const t = smooth(this.gone);
    camera.position.copy(at);
    camera.up.copy(this.up);
    // From close by, looking down at the craft after every such step would throw the view about.
    const nod = pose ? 0 : (at.y - level) * (1 - MathUtils.smoothstep(this.clear, 0.25, 0.7));
    camera.lookAt(spot.copy(focus).setY(focus.y + nod));
    camera.up.copy(Y);
    turn.setFromAxisAngle(spot.set(0, 0, 1), this.bank);
    camera.quaternion.multiply(turn);
    if (pose) {
      camera.quaternion.multiply(turn.setFromAxisAngle(spot.set(1, 0, 0), -pose.above));
      camera.quaternion.multiply(turn.setFromAxisAngle(spot.set(0, 1, 0), pose.right));
      // That tips the horizon over, where there is one to be seen.
      const lie = this.angles.setFromQuaternion(camera.quaternion, 'YXZ');
      lie.z *= MathUtils.smoothstep(pose.over, 0.6, 1);
      camera.quaternion.setFromEuler(lie);
    }
    if (t < 1) {
      at.copy(camera.position);
      turn.copy(camera.quaternion);
      camera.position.lerpVectors(eye, at, t);
      camera.quaternion.slerpQuaternions(gaze, turn, t);
    }
    camera.fov = this.fov + this.wide * t;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    this.far = Math.max(1e-3, camera.position.distanceTo(eye));

    camera.position.toArray(from);
    const water = world.sampleWater(from);
    render.setOutside?.(water.around ?? (water.submerged ? water.depth : 0));
  }

  dispose(): void {
    this.restore();
    this.services?.render.setOutside?.(null);
    this.services = null;
  }
}

/** Where to feel for walls around the straight way out. */
const corners = [
  [-1, 0],
  [1, 0],
  [0, 1],
  [0, -1],
] as const;
