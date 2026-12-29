import { Euler, Quaternion } from 'three';
import {
  PITCH_LIMIT,
  SYSTEM_ORDER,
  type CharacterBody,
  type GameServices,
  type GameSystem,
  type Medium,
  type MovementMode,
  type Ride,
  type SaveSectionProvider,
  type Unsubscribe,
  type Vec2,
  type Vec3,
  type WaterSample,
} from '../contracts';
import { haul, Momentum, type PlayerMotion } from './momentum';
import { feetPosition, LAND, playerMigrations, playerSave, type PlayerSave } from './player-save';
import { ease, Spring } from './springs';
import { Tow, type HandDrive } from './tow';

interface PlayerServices {
  clock: Pick<GameServices['clock'], 'frame' | 'paused'>;
  input: Pick<GameServices['input'], 'lookDelta' | 'isDown' | 'amount' | 'wasPressed'>;
  world: Pick<GameServices['world'], 'spawnPoint' | 'setFocus' | 'heightAt' | 'sampleWater'>;
  physics: Pick<GameServices['physics'], 'createCharacter'> &
    Partial<Pick<GameServices['physics'], 'raycast'>>;
  render: Pick<GameServices['render'], 'camera'>;
  bus: Pick<GameServices['bus'], 'emit' | 'on'>;
}

export interface ControllerOptions {
  /** Radians per pixel. */
  readonly sensitivity?: number;
  readonly invertY?: boolean;
  readonly toggleSprint?: boolean;
  readonly toggleCrouch?: boolean;
  readonly risingCurrent?: (feet: Vec3) => boolean;
  /**
   * What is left of a current that works against them, and of storm waves, from 0 to 1. One that goes
   * their way still carries them as fast as ever.
   */
  readonly calmed?: () => number;
  /** How many times faster than usual they come up. */
  readonly buoyant?: () => number;
  readonly hasReserve?: () => boolean;
  /** They hold their breath, which spends no air until they breathe again. */
  readonly holdsBreath?: () => boolean;
  readonly inAirStream?: (feet: Vec3) => boolean;
  /** The part of their pace on foot that is left under something heavy. 1 is all of it. */
  readonly burden?: () => number;
  /** How much faster they get on where the ground is trodden. 1 is no faster. */
  readonly trodden?: () => number;
  /** Something heavy is on both of their arms. */
  readonly laden?: () => boolean;
  /** Multipliers from worn equipment. 1 is the bare suit. */
  readonly suit?: () => {
    readonly airCapacity: number;
    readonly swimSpeed: number;
    readonly runSpeed: number;
  };
  /** Wind that leans on anybody walking in the open, in metres a second on XZ, or null. */
  readonly gust?: () => Vec2 | null;
  /**
   * Storm waves that throw a swimmer about, in metres a second. Fills in `out`, and returns how hard
   * a crest breaks over them, from 0 to 1, or null where the water is calm. Nobody can hold still
   * against them, and `depth` is the water over the eye.
   */
  readonly toss?: (at: Vec3, depth: number, out: [number, number, number]) => number | null;
  /** Something heavy moving them aside, in metres a second on XZ, or null. Nobody stands firm. */
  readonly shove?: () => Vec2 | null;
  /**
   * Something that floats, and takes whoever stands on it along or washes off whoever it rolls
   * against. Fills in the metres of this step, or returns false.
   */
  readonly borne?: (feet: Vec3, out: [number, number, number]) => boolean;
  /** The shortest way out of an animal that something `room` metres thick has got into, or false. */
  readonly fends?: (at: Vec3, room: number, out: [number, number, number]) => boolean;
  /** How still they hold for something that they have a hand on, from 0 to 1. */
  readonly still?: () => number;
  /** Something in the water has hold of them, and moves them to where their eyes should be next. */
  readonly drawn?: (now: Held) => Held | null;
  /** They bend down to something on dry ground, for eyes that are here and feet that are there. */
  readonly leans?: (now: Held, feet: Vec3) => Lean | null;
  /** They hold on to something that goes its own way, in the water and out of it. */
  readonly clings?: (now: Held) => Held | null;
  /** Handheld propulsion fitted now, or null. */
  readonly drive?: () => HandDrive | null;
  /** The vehicle carrying the player, or null on foot and in the water. */
  readonly ride?: () => Ride | null;
  /** A hand on the rungs of a ladder. Falling there is slow. */
  readonly onLadder?: (feet: Vec3) => boolean;
  /** What an open sail does here, or null with none to open. Asked only of somebody in the air. */
  readonly sail?: (feet: Vec3) => Sail | null;
  /** Supplied at boot for streamed worlds. Resolves when the destination collider is live. */
  readonly prepareGround?: (feet: Vec3) => Promise<number>;
}

/** Where somebody's eyes are, and which way they look. */
export interface Held {
  readonly eye: Vec3;
  readonly yaw: number;
  readonly pitch: number;
  readonly roll: number;
}

/** What somebody who stands does about something before their feet. */
export interface Lean {
  /** Metres a second on XZ, or null for somebody who goes where they like. */
  readonly way: Vec2 | null;
  /** Metres from their feet to their eyes, or null. */
  readonly eye: number | null;
  readonly yaw: number;
  readonly pitch: number;
}

/** A sail held open in this air. */
export interface Sail {
  /** Metres a second over the ground. */
  readonly speed: number;
  /** Metres a second that the air itself is rising. */
  readonly rise: number;
}

/** How close to the end of the charted ground anybody gets, in metres. */
const MAP_MARGIN = 1.2;
const STANDING_HEIGHT = 1.8;
const CROUCH_HEIGHT = 1.2;
const STANDING_EYE = 1.62;
const CROUCH_EYE = 1.05;
/** A swimmer lies in the water, with the same room over the eye as somebody on their feet. */
const LOW_HEIGHT = 0.66;
const LOW_EYE = 0.48;
/** Metres that the skin of a large animal stays away from the middle of them. */
const GIRTH = 0.45;
/** Metres a second at which they are put out of one, at most. */
const FENDS = 20;
/** How much higher the underside of a swimmer is than the feet of somebody who sees as far. */
const LIFT = STANDING_EYE - LOW_EYE;
// Start floating at waist depth. Leave enough clearance above the surface to see.
const SWIM_DEPTH = 0.85;
const FLOAT_DEPTH = STANDING_EYE - 0.22;
/** They get up again in water a little shallower than that, so that they do not go to and fro. */
const STAND_DEPTH = 0.75;
/**
 * In water this deep they can still get down flat, to go back under whatever they came in by. The
 * ground cannot rise by more than the difference within an arm's length of water to swim in.
 */
const DUCK_DEPTH = 0.4;
const SWIM_SPEED = 2.4;
const RISE_SPEED = 2.6;
/** Nobody can tread water in a current that goes up or down faster than this. */
const HOLD_SPEED = 2;
/** How soon a calmed current is weaker once they turn against it. */
const CALMS = 4;
/** Radians that the head leans over for each metre a second that a wave carries it sideways, */
const ROCKING = 0.045;
/** as a wave breaks over it, and at most. */
const TUMBLE = 0.2;
const MOST_ROCK = 0.34;
/** Metres of water over the eye from which nobody floats up by themselves among waves. */
const BUOYED = 0.6;
/** How quickly somebody crouches or gets up, and how quickly they lie down in the water. */
const STOOP = 15;
const LIE = 5.5;
/** Of the breath of a swimmer, what somebody needs who only holds on. */
const IDLE = 0.35;
const CLIMB_SOLIDS = ['terrain', 'static', 'dynamic'] as const;
const UP: Vec3 = [0, 1, 0];
const DOWN: Vec3 = [0, -1, 0];
/** How fast somebody comes to rest in the water once they stop pushing up or down. */
const COAST = 5;
/** Seconds after touching the bed for which a drive leads along it, and not into it. */
const SCRAPE = 0.4;
/** Slower than this, for so many seconds, a drive is up against the shore: they get up early. */
const STALLED = 1;
const STUCK = 0.3;
/** As deep as they can stand without lying down again at once. */
const EARLY_DEPTH = SWIM_DEPTH - 0.02;
/** Whoever falls in faster than this goes under, and comes up again by themselves. */
const DUNK = 2;
/** A rise of the ground in one step that is a step and not a slope. The eye takes its time over it. */
const LEDGE = 0.06;
const LEVEL = 11;
const GRAVITY = 18;
const JUMP_SPEED = 6;
const CLIMB_SPEED = 1.7;
/** The fastest that anybody goes down a ladder, in metres a second. */
const LADDER_SPEED = 2.6;
/** The highest edge of rock that anybody can pull themselves over: from the ground, and from the sea. */
const PULL_UP = 2.3;
const PULL_OUT = 1.2;
/** How far behind them there can be rock to brace against, on the way up a narrow cleft. */
const BRACE = 2.2;

export class FirstPersonController implements GameSystem {
  readonly id = 'player';
  readonly order = SYSTEM_ORDER.player;
  private services: PlayerServices | null = null;
  private body: CharacterBody | null = null;
  private mode: MovementMode = 'walking';
  private medium: Medium = 'air';
  private sheltered = false;
  private readonly viewPosition: [number, number, number] = [0, 0, 0];
  private sampledFrame = -1;
  private yaw = 0;
  private pitch = 0;
  /** Lean of the vehicle that the pilot's head follows, and what it was a step ago. */
  private roll = 0;
  /** Storm waves lean them over: what is wanted, and what there is now and a step before. */
  private readonly tossed: [number, number, number] = [0, 0, 0];
  private rock = 0;
  private rocked = 0;
  private previousRock = 0;
  private previousRoll = 0;
  /** How far the vehicle turned the pilot's head on the last step. It is shown bit by bit. */
  private readonly swung = { yaw: 0, pitch: 0 };
  /** How the seat lies that they look out from, after the last step and the one before it. */
  private readonly mount = new Quaternion();
  private readonly mounted = new Quaternion();
  private strapped = false;
  private readonly angles = new Euler(0, 0, 0, 'YXZ');
  private verticalSpeed = 0;
  private breath = 1;
  private plunge = false;
  /** Seconds for which the bed still counts as touched. */
  private scraped = 0;
  /** Seconds that a shore has held up a running drive. */
  private stuck = 0;
  get gliding() {
    return this.plunge;
  }
  private reaching = false;
  get bracing() {
    return this.reaching;
  }
  /** Speed over the ground under an open sail, or 0 with it furled. */
  private soaring = 0;
  /** How far a sail is open and pulling, 0 to 1. */
  get sailing() {
    return Math.min(1, this.soaring / 6);
  }
  get feet(): Vec3 | null {
    return this.body?.position ?? null;
  }
  private readonly tow = new Tow();
  private readonly own = new Momentum();
  /** How much of the last step they got, from 0 to 1. */
  private got = 1;
  private shown = 1;
  private readonly heading: [number, number, number] = [0, 0, 0];
  /** Motor load of the handheld drive, 0 to 1. */
  get towing(): number {
    return this.tow.load;
  }
  private forcedRise = false;
  /** Air in the hand, in lungfuls. It is breathed before what is in the lungs. */
  private spare = 0;
  /** There is rock overhead, or more water than anybody could rise through. Up is no way out. */
  private under = false;
  /** The body takes itself up. It does so only where that would help. */
  private get lifted(): boolean {
    return this.forcedRise && !this.under;
  }
  /** They fell in, and have not come up yet. */
  private dunked = false;
  private releaseDive = false;
  private lastBand = 10;
  private lastPhase = 'ready';
  private jumpBuffer = 0;
  private relocation: 'preparing' | 'missing-ground' | null = null;
  private offTeleport: Unsubscribe | null = null;
  private debugDestination: Vec3 | null = null;
  private wantsCrouch = false;
  private crouch = false;
  private sprint = false;
  /** Lying flat: always in the water, and out of it only where there is no room to get up. */
  private low = false;
  /** Lying where there is neither water to swim in nor room to crouch, as when a room drains. */
  private cramped = false;
  /** How quickly the eye goes to where it belongs. */
  private settling = STOOP;
  private readonly height = new Spring(STANDING_EYE);
  private previousEye = STANDING_EYE;
  /** How far the eye is still behind the feet after a step up or down, and was a step ago. */
  private readonly behind = { now: 0, before: 0 };
  /** Seconds since the edge of the charted ground last held the player back. */
  private sinceEdge = Infinity;
  /** An edge of rock that they are pulling themselves over, and seconds without getting further. */
  private readonly hold: { edge: Vec3 | null; stuck: number; pace: number } = {
    edge: null,
    stuck: 0,
    pace: 0,
  };
  /** Level that they last stood on. */
  private footing = 0;
  private readonly probe: [number, number, number] = [0, 0, 0];
  private readonly facing: [number, number, number] = [0, 0, 0];
  private readonly previous: [number, number, number] = [0, 0, 0];
  private readonly delta: [number, number, number] = [0, 0, 0];
  /** How much of a current they feel, along and up. */
  private readonly felt: [number, number] = [1, 1];
  /** What this step asks for without the current. */
  private readonly through: [number, number, number] = [0, 0, 0];

  constructor(private readonly options: ControllerOptions = {}) {}

  private get eye(): number {
    return this.height.value;
  }

  /** Metres a second that they take themselves up through the water, or down below 0. No current counts. */
  climb = 0;

  /** How they move themselves now, for everything that shows it. */
  readonly motion: PlayerMotion = (({ own, hold }, shown: () => number) => ({
    velocity: own.velocity,
    wish: own.wish,
    get turn() {
      return own.turn(shown());
    },
    get crawl() {
      return own.crawl;
    },
    get edge() {
      return hold.edge;
    },
  }))(this, () => this.shown);

  get crouched(): boolean {
    return this.crouch;
  }
  get movementMode(): MovementMode {
    return this.mode;
  }

  init(services: PlayerServices): void {
    if (this.body) throw new Error('Player already active');
    const position = services.world.spawnPoint();
    if (services.world.heightAt(position[0], position[2]) === null)
      throw new Error('Spawn terrain is not loaded');
    this.services = services;
    this.body = services.physics.createCharacter({
      position,
      radius: 0.32,
      height: STANDING_HEIGHT,
      stepHeight: 0.35,
      maxSlope: Math.PI / 4,
    });
    this.mode = 'walking';
    this.medium = 'air';
    this.sheltered = false;
    this.breath = 1;
    this.plunge = false;
    this.reaching = false;
    this.tow.stop();
    this.forcedRise = this.under = false;
    this.spare = 0;
    this.releaseDive = false;
    this.lastPhase = 'ready';
    this.lastBand = 10;
    this.yaw = this.pitch = this.roll = this.previousRoll = 0;
    this.verticalSpeed = this.jumpBuffer = 0;
    this.hold.edge = null;
    this.wantsCrouch = this.crouch = this.sprint = this.low = this.cramped = false;
    this.height.set((this.previousEye = STANDING_EYE));
    this.stop();
    this.sampledFrame = -1;
    const [x, y, z] = this.body.position;
    this.previous[0] = x;
    this.previous[1] = y;
    this.previous[2] = z;
    this.placeCamera(services, this.body, 1);
    this.offTeleport = services.bus.on('debug:teleport-requested', ({ position }) => {
      void this.teleport(position);
    });
    services.bus.emit('player:spawned', { position: [x, y, z] });
  }

  private canClimb({ physics }: PlayerServices, feet: Vec3, sin: number, cos: number): boolean {
    if (!physics.raycast) return false;
    // Probe near the feet so the capsule clears the lip before regular travel resumes.
    this.probe[0] = feet[0];
    this.probe[1] = feet[1] + 0.12;
    this.probe[2] = feet[2];
    this.facing[0] = -sin;
    this.facing[2] = -cos;
    const hit = physics.raycast(this.probe, this.facing, 0.5, CLIMB_SOLIDS);
    return (
      hit?.group === 'static' &&
      !!hit.userData?.startsWith('climb_') &&
      Math.abs(hit.normal[1]) < 0.25 &&
      hit.normal[0] * sin + hit.normal[2] * cos > 0.75
    );
  }

  /** Rock close ahead and close behind: a cleft that can be climbed, so that nobody is caught in one. */
  private canBrace({ physics }: PlayerServices, feet: Vec3, sin: number, cos: number): boolean {
    const rock = (way: number, far: number) => {
      this.probe[0] = feet[0];
      this.probe[1] = feet[1] + 0.7;
      this.probe[2] = feet[2];
      this.facing[0] = -sin * way;
      this.facing[2] = -cos * way;
      const hit = physics.raycast?.(this.probe, this.facing, far, CLIMB_SOLIDS);
      return hit?.group === 'terrain' && hit.normal[1] < 0.68;
    };
    return rock(1, 0.8) && rock(-1, BRACE);
  }

  /** Rock ahead with somewhere flat on top, no higher than `limit`. */
  private findEdge({ physics }: PlayerServices, feet: Vec3, limit: number): Vec3 | null {
    if (!physics.raycast) return null;
    const { probe, facing } = this;
    const [x, , z] = feet;
    const y = this.low ? feet[1] - LIFT : feet[1];
    const [fx, , fz] = facing;
    const cast = (ahead: number, up: number, way: Vec3, far: number) => {
      probe[0] = x + fx * ahead;
      probe[1] = up;
      probe[2] = z + fz * ahead;
      return physics.raycast?.(probe, way, far, CLIMB_SOLIDS) ?? null;
    };
    // A slope that can be walked is not a wall, whatever it leads up to.
    const wall = [0.12, 0.7, 1.3].some((up) => {
      const hit = cast(0, y + up, facing, 0.8);
      return hit?.group === 'terrain' && hit.normal[1] < 0.68;
    });
    if (!wall) return null;
    for (const ahead of [0.62, 0.95]) {
      const flat = cast(ahead, limit + 0.05, DOWN, limit - y - 0.4);
      if (flat?.group !== 'terrain' || flat.normal[1] < 0.72) continue;
      const top = flat.point[1];
      if (cast(ahead, top + 0.1, UP, STANDING_HEIGHT)) continue;
      if (cast(0, y + STANDING_HEIGHT - 0.1, UP, top - y + 0.2)) continue;
      if (cast(0, top + 0.9, facing, ahead + 0.2)) continue;
      return [x + fx * ahead, top, z + fz * ahead];
    }
    return null;
  }

  /** The edge that they already have hold of, or one they could take hold of now. */
  private edgeAhead(
    services: PlayerServices,
    feet: Vec3,
    water: WaterSample,
    sin: number,
    cos: number,
  ): Vec3 | null {
    const { hold } = this;
    if (hold.stuck < 0) {
      // They slipped off it a moment ago.
      hold.stuck = Math.min(0, hold.stuck + 1 / 60);
      return null;
    }
    if (hold.edge) {
      const [x, y, z] = hold.edge;
      const there = Math.hypot(x - feet[0], z - feet[2]) < 0.14 && feet[1] > y - 0.1;
      return there ? null : hold.edge;
    }
    this.facing[0] = -sin;
    this.facing[2] = -cos;
    hold.stuck = hold.pace = 0;
    if (water.surfaceY === null || feet[1] > water.surfaceY)
      return this.findEdge(services, feet, this.footing + PULL_UP);
    // Out of the water, but only with their head already above it.
    if (water.depth > (this.low ? LOW_EYE : STANDING_EYE)) return null;
    return this.findEdge(services, feet, water.surfaceY + PULL_OUT);
  }

  /** Lets go of an edge that something is keeping them away from. */
  private gain(applied: Vec3, dt: number): void {
    const { hold } = this;
    const asked = Math.hypot(...this.delta),
      got = Math.hypot(...applied);
    hold.stuck = got < 0.3 * asked ? hold.stuck + dt : 0;
    if (hold.stuck > 0.25) {
      hold.edge = null;
      hold.stuck = -0.5;
    }
  }

  /** One step of pulling themselves up, then over. */
  private pullUp(feet: Vec3, [tx, top, tz]: Vec3, dt: number): void {
    const dx = tx - feet[0],
      dz = tz - feet[2];
    const far = Math.hypot(dx, dz) || 1;
    const over = feet[1] > top + 0.02;
    const left = Math.max(0, top + 0.05 - feet[1]);
    const { hold } = this;
    // A pull, a slower push down past the shoulders, and then a step onto it.
    hold.pace += ((over ? 2.6 : Math.min(3, 1.5 + 2.4 * left)) - hold.pace) * ease(dt, 11);
    const pace = Math.min(over ? hold.pace : 0.35, far / dt);
    this.jumpBuffer = this.verticalSpeed = this.soaring = 0;
    this.delta[0] = (dx / far) * pace * dt;
    this.delta[1] = over ? 0 : Math.min(hold.pace * dt, left);
    this.delta[2] = (dz / far) * pace * dt;
  }

  /**
   * Lie down in the water, and get up where there is no longer enough of it to swim in. The eye
   * stays where it is, and nobody gets up into rock: they crouch or crawl until there is room.
   */
  private settle(services: PlayerServices, body: CharacterBody): void {
    if (!body.trySetHeight || this.hold.edge) return;
    const ducks = services.input.isDown('swim_down');
    if (!this.low) {
      const { submerged, depth } = services.world.sampleWater(body.position);
      if (!submerged || depth < (ducks ? DUCK_DEPTH : SWIM_DEPTH)) return;
      const lift = Math.max(0, Math.min(LIFT, depth - (FLOAT_DEPTH - LIFT)));
      if (!this.reshape(body, LOW_HEIGHT, lift)) return;
      this.low = true;
      this.crouch = this.wantsCrouch = this.cramped = false;
      body.setAfloat?.(true);
      return;
    }
    const under = this.depthUnder(services, body);
    const afloat = under >= (ducks ? DUCK_DEPTH : this.stuck > STUCK ? EARLY_DEPTH : STAND_DEPTH);
    if (!afloat)
      for (const height of [STANDING_HEIGHT, CROUCH_HEIGHT])
        if (this.reshape(body, height, LOW_HEIGHT - height)) {
          this.low = false;
          this.stuck = this.scraped = 0;
          this.crouch = height === CROUCH_HEIGHT;
          body.setAfloat?.(false);
          return;
        }
    this.cramped = under < STAND_DEPTH && (this.cramped || !afloat);
    const { submerged } = services.world.sampleWater(body.position);
    this.crouch = !submerged;
    body.setAfloat?.(submerged);
  }

  /** Metres of water there would be over the feet of a swimmer who got up here. */
  private depthUnder({ world, physics }: PlayerServices, body: CharacterBody): number {
    const [x, y, z] = body.position;
    const here = world.sampleWater(body.position);
    if (here.submerged && here.depth >= STAND_DEPTH) return here.depth;
    const middle = LOW_HEIGHT / 2;
    this.probe[0] = x;
    this.probe[1] = y + middle;
    this.probe[2] = z;
    const bed = physics.raycast?.(this.probe, DOWN, middle + LIFT, CLIMB_SOLIDS);
    this.probe[1] = y - (bed ? Math.max(0, bed.distance - middle) : LIFT);
    const under = world.sampleWater(this.probe);
    return under.submerged ? under.depth : 0;
  }

  /**
   * Whether a swimmer may be here. Out of the water nobody can get through anything lower than
   * they are when they crouch, so if they swam into such a place they might never get back.
   */
  private welcome(services: PlayerServices, body: CharacterBody): boolean {
    if (this.depthUnder(services, body) >= STAND_DEPTH) return true;
    const y = body.position[1];
    if (body.trySetHeight?.(CROUCH_HEIGHT, LOW_HEIGHT - CROUCH_HEIGHT) === false) return false;
    body.trySetHeight?.(LOW_HEIGHT, y - body.position[1]);
    return true;
  }

  /** Near a shore, over a bed that they can nearly stand on. */
  private wades({ world, physics }: PlayerServices, body: CharacterBody): boolean {
    const { submerged, depth } = world.sampleWater(body.position);
    if (!submerged || depth > FLOAT_DEPTH) return false;
    const [x, y, z] = body.position;
    this.probe[0] = x;
    this.probe[1] = y + LOW_HEIGHT / 2;
    this.probe[2] = z;
    const reach = FLOAT_DEPTH - depth + LOW_HEIGHT / 2;
    return !!physics.raycast?.(this.probe, DOWN, reach, CLIMB_SOLIDS);
  }

  /** Forget every movement, for somebody who is put down somewhere else. */
  private stop(): void {
    this.own.reset();
    this.got = 1;
    this.dunked = false;
    this.behind.now = this.behind.before = 0;
  }

  /** Changes the height of the body, and leaves the eye where it was to begin with. */
  private reshape(body: CharacterBody, height: number, shift: number): boolean {
    const y = body.position[1];
    if (body.trySetHeight?.(height, shift) === false) return false;
    this.height.value += y - body.position[1];
    this.settling = LIE;
    return true;
  }

  // Fixed steps precede update, but a high-refresh frame may have no fixed step at all.
  private sample({ clock, input }: PlayerServices): void {
    if (this.sampledFrame === clock.frame) return;
    this.sampledFrame = clock.frame;
    if (clock.paused) {
      this.jumpBuffer = 0;
      return;
    }
    const [dx, dy] = input.lookDelta();
    const sensitivity = (this.options.sensitivity ?? 0.002) * this.loose;
    if (!this.options.ride?.()?.steer?.(dx * sensitivity, dy * sensitivity)) {
      this.yaw = (this.yaw - dx * sensitivity) % (2 * Math.PI);
      const pitch = this.pitch + dy * sensitivity * (this.options.invertY ? 1 : -1);
      this.pitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, pitch));
    }
    if (input.wasPressed('jump')) this.jumpBuffer = 0.1;
    this.wantsCrouch = this.options.toggleCrouch
      ? this.wantsCrouch !== input.wasPressed('crouch')
      : input.isDown('crouch');
    this.sprint = this.options.toggleSprint
      ? this.sprint !== input.wasPressed('sprint')
      : input.isDown('sprint');
  }

  /** Keep the old focus from competing with terrain preparation during a load. */
  setRelocating(active: boolean): void {
    // A save load takes precedence over any outstanding debug request.
    this.debugDestination = null;
    this.relocation = active ? 'preparing' : null;
    this.jumpBuffer = 0;
  }

  private async teleport(position: Vec3): Promise<void> {
    const { services, body } = this;
    if (!services || !body || this.relocation === 'preparing') return;
    const destination = feetPosition.safeParse(position);
    if (!destination.success) {
      services.bus.emit('ui:notification', {
        kind: 'system',
        text: 'Invalid teleport coordinates.',
      });
      return;
    }

    // The parsed tuple is a private copy and identifies this request across awaits.
    const feet = destination.data;
    const { world, bus } = services;
    const { prepareGround } = this.options;
    this.setRelocating(true);
    this.debugDestination = feet;
    try {
      if (prepareGround) await prepareGround(feet);
      if (this.debugDestination !== feet) return;
      const [x, y, z] = feet;
      // There may be a hill on top of the cave that this is in.
      const ground = world.heightAt(x, z, y + 0.4);
      if (ground === null || y < ground - 0.01) throw new Error('Invalid destination ground');
      const previous = this.mode;
      const water = world.sampleWater(feet);
      const eye = this.crouch ? CROUCH_EYE : STANDING_EYE;
      const mode =
        water.submerged && water.depth >= SWIM_DEPTH
          ? water.depth > eye
            ? 'diving'
            : 'swimming'
          : y > ground + 0.01
            ? 'airborne'
            : this.crouch
              ? 'crouching'
              : 'walking';
      this.restore({
        position: feet,
        yaw: this.yaw,
        pitch: this.pitch,
        crouched: this.crouch,
        mode,
      });
      if (mode !== previous) bus.emit('player:movement-mode-changed', { mode, previous });
    } catch {
      if (this.debugDestination !== feet) return;
      bus.emit('ui:notification', {
        kind: 'system',
        text: 'Teleport failed. Check destination ground.',
      });
      // A failed remote load can have evicted the original collider.
      const [x, , z] = body.position;
      if (prepareGround && world.heightAt(x, z) === null) {
        try {
          await prepareGround(body.position);
        } catch {
          if (this.debugDestination !== feet) return;
          // Keep physics off missing ground but allow a new teleport or save load.
          this.debugDestination = null;
          this.relocation = 'missing-ground';
          bus.emit('ui:notification', {
            kind: 'system',
            text: 'Ground unavailable. Retry teleport or load a save.',
          });
          return;
        }
      }
      if (this.debugDestination === feet) world.setFocus(body.position);
    } finally {
      if (this.debugDestination === feet) this.setRelocating(false);
    }
  }

  private breathe(
    services: PlayerServices,
    depth: number,
    dt: number,
    refuge = false,
    stale = false,
  ): void {
    if (depth === 0 && this.breath === 1 && this.lastPhase === 'ready' && this.lastBand === 10)
      return;
    let warning = 0.25;
    if (depth > 0 && !refuge) {
      // Reserve enough air for a measured round trip and a short observation.
      const cost = 1 + Math.min(0.75, depth / 8);
      const capacity = (this.options.hasReserve?.() ? 72 : 36) * (this.suit?.airCapacity ?? 1);
      const rate = cost / capacity;
      // At depth the last quarter may not cover a normal ascent. Allow two
      // seconds to react and budget for the slower, unassisted route.
      const rises = RISE_SPEED * (this.options.buoyant?.() ?? 1);
      const ascent = (depth / rises + 2) * rate;
      this.under = ascent > 1 || this.roofed(services);
      if (!this.under) warning = Math.max(warning, ascent);
      const spent = this.options.holdsBreath?.() ? 0 : dt * rate;
      const drawn = Math.min(this.spare, spent);
      this.spare -= drawn;
      this.breath = Math.max(0, this.breath + drawn - spent);
      if (this.breath === 0) this.forcedRise = true;
    } else {
      this.breath = Math.min(1, this.breath + dt / (stale ? 40 : 4));
      this.spare = 0;
      if (this.breath >= 0.5) this.forcedRise = false;
    }
    const phase =
      depth === 0 || refuge
        ? this.breath === 1
          ? 'ready'
          : 'recovering'
        : this.forcedRise
          ? 'ascending'
          : this.breath <= warning
            ? 'low'
            : 'submerged';
    // The last of it is a step of its own, or nobody would be told that there is none left.
    const band = Math.floor(depth) * 11 + Math.ceil(this.breath * 10);
    if (phase === this.lastPhase && band === this.lastBand) return;
    if (phase !== this.lastPhase && (phase === 'low' || phase === 'ascending')) {
      services.bus.emit('ui:notification', {
        kind: 'system',
        text:
          phase === 'low'
            ? this.under
              ? 'Low breath. Find air.'
              : 'Low breath. Swim up for air.'
            : this.under
              ? 'Out of breath. Get to air now, any air.'
              : 'Out of breath. Rising for air.',
      });
    }
    this.lastPhase = phase;
    this.lastBand = band;
    services.bus.emit('player:dive-changed', { depth, breath: this.breath, phase });
  }

  /** What is left of their own movements and those of the water, from 0 to 1. */
  private get loose(): number {
    return 1 - (this.options.still?.() ?? 0);
  }

  private get suit() {
    return this.options.suit?.();
  }

  /** Whether the ground closes over them again somewhere above. */
  private roofed({ world, render }: PlayerServices): boolean {
    const { x, y, z } = render.camera.position;
    const top = world.heightAt(x, z);
    return top !== null && top > y + 0.3;
  }

  /** How much breath is left in them, from 0 to 1. */
  get air(): number {
    return this.breath;
  }
  get wantsAir(): boolean {
    return this.lastPhase !== 'ready' && this.breath <= 0.95 && this.spare <= 0;
  }
  /** Air from a flask. Refused when there is nothing to refill, so none is wasted. */
  refillAir(fraction: number): boolean {
    if (!this.wantsAir) return false;
    this.spare = Math.max(0, this.breath + fraction - 1);
    this.breath = Math.min(1, this.breath + fraction);
    if (this.breath >= 0.5) this.forcedRise = false;
    return true;
  }

  fixedUpdate(dt: number): void {
    const body = this.body;
    const services = this.services;
    if (this.relocation || !body || !services || services.clock.paused) return;
    this.sample(services);
    const ride = this.options.ride?.();
    if (ride) {
      this.carry(services, body, ride, dt);
      return;
    }
    this.unstrap();
    this.previousRoll = this.roll;
    this.roll = this.swung.yaw = this.swung.pitch = 0;
    if (this.cling(services, body, dt)) return;
    this.previousRock = this.rocked;
    this.rocked += (this.rock - this.rocked) * ease(dt, 3);
    this.rock = 0;
    this.settle(services, body);
    const water = services.world.sampleWater(body.position);
    const swimming = water.submerged && (this.low || water.depth >= SWIM_DEPTH);
    /** Metres of water over where their feet would be if they hung upright. */
    const deep = water.depth + (this.low ? LIFT : 0);
    const refuge = swimming && !!this.options.inAirStream?.(body.position);
    if (!swimming) this.releaseDive = false;
    this.breathe(
      services,
      swimming ? Math.max(0, water.depth - this.eye) : 0,
      dt,
      refuge,
      water.stale,
    );
    if (swimming) {
      // Swim controls share default keys with jump/crouch, including toggle crouch.
      this.jumpBuffer = 0;
      this.wantsCrouch = false;
    }
    // Keep intent separate so a blocked stand retries without another tap.
    if (!this.low && this.crouch !== this.wantsCrouch) {
      const height = this.wantsCrouch ? CROUCH_HEIGHT : STANDING_HEIGHT;
      if (body.trySetHeight?.(height) ?? true) {
        this.crouch = this.wantsCrouch;
        this.settling = STOOP;
      }
    }
    const { input } = services;
    const { loose } = this;
    const forward = (input.amount('move_forward') - input.amount('move_back')) * loose;
    const right = (input.amount('move_right') - input.amount('move_left')) * loose;
    const running = this.sprint && !this.crouch && (forward !== 0 || right !== 0);
    const speed = swimming
      ? SWIM_SPEED * (this.suit?.swimSpeed ?? 1)
      : this.crouch
        ? 1.65
        : running
          ? 6 * (this.suit?.runSpeed ?? 1)
          : 3.4;
    const most = Math.max(1, Math.hypot(forward, right));
    const sin = Math.sin(this.yaw),
      cos = Math.cos(this.yaw);
    const grips = forward > 0 && input.isDown('jump');
    const reach = grips && !this.crouch;
    // One that stands in the sea can be taken hold of from there, by whoever has their head out.
    const dry = !swimming || water.depth < (this.low ? LOW_EYE : STANDING_EYE);
    const hands = reach || (grips && this.low && !this.cramped);
    const laddered = dry && hands && this.canClimb(services, body.position, sin, cos);
    if (body.grounded) this.footing = body.position[1];
    const edge =
      laddered || !reach ? null : this.edgeAhead(services, body.position, water, sin, cos);
    this.hold.edge = edge;
    const braced =
      reach && !laddered && !edge && !swimming && this.canBrace(services, body.position, sin, cos);
    if (braced) this.footing = body.position[1];
    const climbing = laddered || braced;
    const { own } = this;
    const { velocity } = own;
    const wayX = (right * cos - forward * sin) / most;
    const wayZ = (-forward * cos - right * sin) / most;

    this.plunge = false;
    this.reaching = false;
    if (swimming || climbing || body.grounded) this.soaring = 0;
    const drive = (swimming && !edge && this.options.drive?.()) || null;
    if (!drive && this.tow.speed) this.tow.stop();
    let lifted = false;
    let lean: Lean | null = null;
    if (edge) {
      own.walk(dt, 0, 0, 0, true);
      this.pullUp(body.position, edge, dt);
    } else if (swimming && !laddered) {
      // A held descent must not start a second dive during recovery.
      const down = input.isDown('swim_down');
      this.releaseDive = down && (this.lifted || this.releaseDive);
      const inputY = this.lifted
        ? 1
        : loose < 0.5
          ? 0
          : Number(input.isDown('swim_up')) - Number(down && !this.releaseDive);
      // Coast to a stop on release, and hold that depth. Only settle to the waterline with the eye
      // in air, or on the way up again after falling in.
      if (inputY !== 0) this.dunked = false;
      const hovering = inputY === 0 && water.depth > this.eye && !this.dunked;
      const assisted = inputY > 0 && !!this.options.risingCurrent?.(body.position);
      lifted = assisted;
      // Streamline for shaft travel. Only an explicit descent at depth can engage the glide.
      this.scraped = Math.max(0, this.scraped - dt);
      const wading = !!drive && (this.scraped > 0 || this.wades(services, body));
      const throttle = drive ? this.throttle(drive, forward, right, inputY, wading, dt) : false;
      this.plunge =
        !throttle && inputY < 0 && this.sprint && !this.forcedRise && water.depth > this.eye;
      this.stuck = throttle && wading && this.tow.speed < STALLED ? this.stuck + dt : 0;
      if (throttle) {
        // A shore stops the motors. There they push off it with their own strength as well.
        const towed = (wayX * this.tow.velocity[0] + wayZ * this.tow.velocity[2]) / speed;
        const share = wading ? Math.max(0, Math.min(1, 1 - towed)) : 0;
        own.swim(dt, wayX * share, 0, wayZ * share, speed, this.got);
      } else own.swim(dt, wayX, inputY, wayZ, speed, this.got, this.crawls(water.depth, forward));
      const clearance = (deep - FLOAT_DEPTH) * 4;
      const pace = inputY && !this.plunge ? own.surge : 1;
      const buoyant = inputY > 0 ? (this.options.buoyant?.() ?? 1) : 1;
      // The help is no strain on them, but motors are.
      lifted ||= buoyant > 1 && !throttle;
      const rises = assisted ? 4.4 : inputY > 0 ? RISE_SPEED * buoyant * pace : 1.1;
      const lift = Math.min(rises, clearance);
      const targetY = inputY < 0 ? (this.plunge ? -4.4 : -2.2 * pace) : lift;
      // The sea stops a fall quickly, but not at once.
      const fastest = this.plunge ? -4.4 : -3;
      if (this.verticalSpeed < fastest)
        this.verticalSpeed += (fastest - this.verticalSpeed) * ease(dt, 7);
      const damped = Math.min(assisted ? 4.4 : 3.2 * buoyant, this.verticalSpeed);
      if (throttle) {
        // Not at once, or it would hold them down on a bank that they are pushed up.
        const sinks = Math.max(-1.1, Math.min(0, clearance));
        this.verticalSpeed = wading ? damped + (sinks - damped) * ease(dt, 12) : sinks;
      } else if (hovering) {
        this.verticalSpeed = damped * Math.exp(-COAST * dt);
        if (Math.abs(this.verticalSpeed) < 0.02) this.verticalSpeed = 0;
      } else {
        const rate = inputY ? 8 : this.dunked && damped < -1 ? 4 : 12;
        this.verticalSpeed = damped + (targetY - damped) * ease(dt, rate);
      }
      this.delta[0] = velocity[0] * dt;
      this.delta[1] = this.verticalSpeed * dt;
      this.delta[2] = velocity[2] * dt;
      if (drive) {
        const [vx, vy, vz] = this.tow.velocity;
        // The motors do the work, so strokes stop. They cannot lift a swimmer out of the water.
        this.delta[0] += vx * dt;
        this.delta[1] += Math.min(vy, Math.max(0, clearance)) * dt;
        this.delta[2] += vz * dt;
      }
      // A rising swimmer can follow a sloping underside out of a passage.
      // Only assist neutral horizontal input. Leave steering to the diver.
      if (inputY > 0 && water.depth > this.eye && services.physics.raycast) {
        this.probe[0] = body.position[0];
        this.probe[1] = body.position[1] + this.eye;
        this.probe[2] = body.position[2];
        const hit = services.physics.raycast(this.probe, UP, 1.55, CLIMB_SOLIDS);
        if (hit?.group === 'static' && hit.normal[1] < -0.55) {
          this.reaching = true;
          if (!forward && !right) {
            this.delta[0] += hit.normal[0] * dt * 1.6;
            this.delta[2] += hit.normal[2] * dt * 1.6;
          }
        }
      }
      for (const i of [0, 1, 2] as const) this.through[i] = this.delta[i];
      const { felt, through } = this;
      // Nothing is any weaker where the sea carries everybody back to the land.
      const calmed = water.homeward ? 1 : (this.options.calmed?.() ?? 1);
      if (water.current && !refuge) {
        const [x, y, z] = water.current;
        const along = through[0] * x + through[2] * z > 1e-6 ? 1 : calmed;
        const up = inputY * y > 0 || (y > 0 && !inputY) ? 1 : calmed;
        felt[0] += (along - felt[0]) * ease(dt, CALMS);
        felt[1] += (up - felt[1]) * ease(dt, CALMS);
        this.delta[0] += x * felt[0] * dt;
        const flow = y * felt[1];
        // Treading water holds against a slow one, and against that much of a fast one.
        const held = hovering ? Math.max(-HOLD_SPEED, Math.min(HOLD_SPEED, flow)) : 0;
        if (!this.lifted) this.delta[1] += (flow - held) * dt;
        this.delta[2] += z * felt[0] * dt;
      } else felt.fill(calmed);
      const over = Math.max(0, water.depth - this.eye);
      const broken = refuge || this.lifted ? null : this.meetWaves(body.position, over);
      if (broken !== null) {
        const { tossed } = this;
        for (const i of [0, 1, 2] as const) this.delta[i] += (tossed[i] *= calmed) * dt;
        const aside = tossed[0] * cos - tossed[2] * sin;
        const lean = ROCKING * aside + TUMBLE * broken * (aside < 0 ? -1 : 1);
        this.rock = Math.max(-MOST_ROCK, Math.min(MOST_ROCK, lean));
        // Whoever has their head out, or nearly, comes up again by themselves after every wave.
        if (throttle && over > 0.5) this.dunked = false;
        else if (over < BUOYED && inputY >= 0) this.dunked = true;
      }
      for (const i of [0, 1, 2] as const) this.delta[i] *= loose;
      this.beDrawn(body);
    } else if (climbing) {
      this.jumpBuffer = 0;
      this.verticalSpeed = 0;
      own.walk(dt, 0, 0, 0, true);
      this.delta[0] = -sin * 0.45 * dt;
      this.delta[2] = -cos * 0.45 * dt;
      this.delta[1] = CLIMB_SPEED * haul(body.position[1]) * dt;
    } else {
      // What weighs on them never makes a jump any shorter.
      const burden = body.grounded ? (this.options.burden?.() ?? 1) : 1;
      if (body.grounded) lean = this.bend(body);
      if (lean?.way) {
        const [x, z] = lean.way;
        const pace = Math.hypot(x, z);
        this.jumpBuffer = 0;
        own.walk(dt, x / (pace || 1), z / (pace || 1), pace, true);
      } else
        own.walk(dt, wayX, wayZ, speed * burden * (this.options.trodden?.() ?? 1), body.grounded);
      this.delta[0] = velocity[0] * dt;
      this.delta[2] = velocity[2] * dt;
      if (body.grounded && this.jumpBuffer > 0) {
        this.verticalSpeed = JUMP_SPEED;
        this.jumpBuffer = 0;
      }
      this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);
      this.verticalSpeed = Math.max(-45, this.verticalSpeed - GRAVITY * dt);
      if (this.verticalSpeed < -LADDER_SPEED && this.options.onLadder?.(body.position))
        this.verticalSpeed = -LADDER_SPEED;
      // It never moves somebody who stands still, or who is crouched down out of it.
      const gust = (forward || right) && !this.crouch ? this.options.gust?.() : null;
      if (gust) {
        this.delta[0] += gust[0] * dt;
        this.delta[2] += gust[1] * dt;
      }
      const shove = this.options.shove?.();
      if (shove) {
        this.delta[0] += shove[0] * dt;
        this.delta[2] += shove[1] * dt;
      }
      // It opens at the top of a jump, and then stays open however fast the air is rising.
      const opens = this.soaring > 0 || this.verticalSpeed < 1.5;
      if (!body.grounded && !this.crouch && opens && input.isDown('jump'))
        this.soar(this.options.sail?.(body.position) ?? null, forward, right, sin, cos, dt);
      else this.soaring = 0;
      this.delta[1] = this.verticalSpeed * dt;
    }
    if (this.options.borne?.(body.position, this.tossed))
      for (const i of [0, 1, 2] as const) this.delta[i] += this.tossed[i];
    this.fendOff(body.position, dt);
    // Some physics implementations update the same feet tuple in place.
    const [x, y, z] = body.position;
    this.previous[0] = x;
    this.previous[1] = y;
    this.previous[2] = z;
    this.previousEye = this.eye;
    this.height.step(
      dt,
      this.low ? LOW_EYE : (lean?.eye ?? (this.crouch ? CROUCH_EYE : STANDING_EYE)),
      this.settling,
    );
    const { behind } = this;
    behind.before = behind.now;
    behind.now *= Math.exp(-LEVEL * dt);
    if (Math.abs(behind.now) < 1e-4) behind.now = 0;

    this.keepToMap(services, x, z, dt);
    const stood = body.grounded && !swimming && !edge;
    const result = body.move(this.delta);
    const rise = result.applied[1];
    const asked = swimming && !edge && !laddered ? this.through[1] : 0;
    const far = Math.min(Math.abs(asked), Math.abs(rise), lifted ? RISE_SPEED * dt : Infinity);
    this.climb = asked * rise > 0 ? (Math.sign(asked) * far) / dt : 0;
    if (stood && result.grounded && Math.abs(rise) > LEDGE)
      behind.now = Math.max(-0.4, Math.min(0.4, behind.now - rise + Math.sign(rise) * LEDGE));
    this.got = own.meet(this.delta, result.applied, dt);
    if (this.low && !this.cramped && !edge && !laddered && !this.welcome(services, body)) {
      const [px, py, pz] = this.previous;
      body.teleport([px, py, pz]);
      this.tow.stop();
      own.velocity.fill(0);
      this.verticalSpeed = 0;
    }
    if (edge) this.gain(result.applied, dt);
    if (drive) this.stream(drive, result.applied, dt);
    if (this.tow.speed) {
      this.tow.meet(this.delta, result.applied);
      // Something under them turned them aside on the way down.
      if (this.delta[1] < -0.001 && result.applied[1] > 0.7 * this.delta[1]) this.scraped = SCRAPE;
    }
    if (result.grounded || (this.delta[1] > 0 && result.applied[1] < this.delta[1] - 0.001))
      this.verticalSpeed = 0;
    if (!swimming) this.dunked = !result.grounded && this.verticalSpeed < -DUNK;
    const mode = edge
      ? 'climbing'
      : swimming && !laddered
        ? water.surfaceY !== null && body.position[1] + this.eye < water.surfaceY
          ? 'diving'
          : 'swimming'
        : climbing && result.applied[1] > 0.001
          ? 'climbing'
          : !result.grounded
            ? 'airborne'
            : this.crouch
              ? 'crouching'
              : running
                ? 'running'
                : 'walking';
    this.become(services, mode);
  }

  /** Nobody gets into the body of an animal, however fast they or it may be. */
  private fendOff([x, y, z]: Vec3, dt: number): void {
    const { delta, tossed } = this;
    const middle = y + (this.low ? LOW_HEIGHT / 2 : GIRTH);
    const next: Vec3 = [x + delta[0], middle + delta[1], z + delta[2]];
    if (!this.options.fends?.(next, GIRTH, tossed)) return;
    // Somebody who is deep in it, after loading a save, comes out in a moment and not at once.
    const share = Math.min(1, (FENDS * dt) / Math.max(1e-6, Math.hypot(...tossed)));
    for (const i of [0, 1, 2] as const) delta[i] += tossed[i] * share;
    // They have come down on it.
    if (tossed[1] > 0) this.verticalSpeed = Math.max(0, this.verticalSpeed);
  }

  /**
   * Whoever wants to go fast with their head out swims a front crawl. A wave over them does not make
   * them stop, and with something heavy on their arms they can't.
   */
  private crawls(depth: number, forward: number): boolean {
    if (!this.sprint || forward < 0.3 || this.lifted || this.verticalSpeed < -0.6) return false;
    return depth - this.eye < (this.own.crawl > 0.5 ? 0.5 : 0.04) && !this.options.laden?.();
  }

  /** What the waves do to somebody whose eye is under so much water. The answer is in `tossed`. */
  private meetWaves([x, y, z]: Vec3, over: number): number | null {
    const { probe } = this;
    probe[0] = x;
    probe[1] = y + this.eye;
    probe[2] = z;
    return this.options.toss?.(probe, over, this.tossed) ?? null;
  }

  /** Turn the head by so many radians, for something that turns all of them. */
  turn(yaw: number, pitch = 0): void {
    this.yaw = (this.yaw + yaw) % (2 * Math.PI);
    this.pitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, this.pitch + pitch));
  }

  /** They have let go of something, and go on at this speed until the water has stopped them. */
  fling([x, y, z]: Vec3): void {
    const { velocity } = this.own;
    velocity[0] = x;
    velocity[2] = z;
    this.verticalSpeed = y;
  }

  /**
   * Hands on something that goes its own way. It takes them there, through water and air alike, and
   * only what is solid keeps them back. None of it is their own swimming, so it costs little breath
   * and no bends come of it.
   */
  private cling(services: PlayerServices, body: CharacterBody, dt: number): boolean {
    const [x, y, z] = body.position;
    const eye = y + this.eye;
    const { yaw, pitch } = this;
    const to = this.options.clings?.({ eye: [x, eye, z], yaw, pitch, roll: 0 });
    if (!to) return false;
    if (!this.low && this.reshape(body, LOW_HEIGHT, LIFT)) this.low = true;
    body.setAfloat?.(true);
    this.crouch = this.wantsCrouch = this.cramped = this.plunge = this.reaching = false;
    this.dunked = this.releaseDive = false;
    this.jumpBuffer = this.verticalSpeed = this.soaring = this.climb = 0;
    this.previousRock = this.rocked;
    this.rock = this.rocked = 0;
    this.tow.stop();
    this.own.reset();
    this.got = 1;
    const { behind, delta } = this;
    behind.before = behind.now;
    behind.now = 0;
    this.previous[0] = x;
    this.previous[1] = body.position[1];
    this.previous[2] = z;
    this.previousEye = this.eye;
    this.height.step(dt, LOW_EYE, this.settling);
    const water = services.world.sampleWater([x, eye, z]);
    const { submerged, depth, stale } = water;
    const under = submerged && !this.options.inAirStream?.(body.position);
    this.breathe(
      services,
      submerged ? depth : 0,
      under ? dt * IDLE : dt,
      submerged && !under,
      stale,
    );
    delta[0] = to.eye[0] - x;
    delta[1] = to.eye[1] - eye;
    delta[2] = to.eye[2] - z;
    this.keepToMap(services, x, z, dt);
    body.move(delta);
    this.become(services, submerged ? 'diving' : 'swimming');
    return true;
  }

  /** They turn to what they bend down to. */
  private bend({ position }: CharacterBody): Lean | null {
    const { eye, yaw, pitch, roll, swung } = this;
    const [x, y, z] = position;
    const lean = this.options.leans?.({ eye: [x, y + eye, z], yaw, pitch, roll }, position) ?? null;
    if (!lean) return null;
    const turned = lean.yaw - yaw;
    swung.yaw = Math.atan2(Math.sin(turned), Math.cos(turned));
    swung.pitch = lean.pitch - pitch;
    this.yaw = lean.yaw;
    this.pitch = lean.pitch;
    return lean;
  }

  /** Whatever has hold of them takes them with it, and turns their head. */
  private beDrawn({ position: [x, y, z] }: CharacterBody): void {
    const { drawn } = this.options;
    if (!drawn) return;
    const high = this.eye + this.behind.now;
    const to = drawn({ eye: [x, y + high, z], yaw: this.yaw, pitch: this.pitch, roll: this.roll });
    if (!to) return;
    const { swung, delta } = this;
    this.through.fill(0);
    this.rock = 0;
    delta[0] = to.eye[0] - x;
    delta[1] = to.eye[1] - high - y;
    delta[2] = to.eye[2] - z;
    this.own.velocity.fill(0);
    this.verticalSpeed = 0;
    const turned = to.yaw - this.yaw;
    swung.yaw = Math.atan2(Math.sin(turned), Math.cos(turned));
    swung.pitch = to.pitch - this.pitch;
    this.yaw = to.yaw;
    this.pitch = to.pitch;
    this.roll = to.roll;
  }

  /** Hang under an open sail: lean forward to go faster and lower, or back to slow down. */
  private soar(
    sail: Sail | null,
    forward: number,
    right: number,
    sin: number,
    cos: number,
    dt: number,
  ): void {
    if (!sail) {
      this.soaring = 0;
      return;
    }
    const goal = sail.speed * (forward > 0 ? 1.25 : forward < 0 ? 0.4 : 1);
    const { velocity } = this.own;
    // It opens at the speed that they jumped with.
    if (!this.soaring) this.soaring = Math.min(goal, -sin * velocity[0] - cos * velocity[2]);
    this.soaring = Math.max(1.5, this.soaring) + (goal - this.soaring) * Math.min(1, 1.2 * dt);
    const slip = right * 2.6;
    this.delta[0] = (-sin * this.soaring + cos * slip) * dt;
    this.delta[2] = (-cos * this.soaring - sin * slip) * dt;
    velocity[0] = this.delta[0] / dt;
    velocity[2] = this.delta[2] / dt;
    const sink = forward > 0 ? 2.7 : forward < 0 ? 1.4 : 1.9;
    // The cloth carries the whole weight, so the fall of this step is taken back.
    this.verticalSpeed += GRAVITY * dt;
    this.verticalSpeed += (sail.rise - sink - this.verticalSpeed) * Math.min(1, 2.6 * dt);
  }

  /** Past the last ground there is nothing to stand on. Slide along the edge of it instead. */
  private keepToMap({ world, bus }: PlayerServices, x: number, z: number, dt: number): void {
    this.sinceEdge += dt;
    if (world.heightAt(x, z) === null) return;
    const [dx, , dz] = this.delta;
    const open = (ahead: number, aside: number) => world.heightAt(ahead, aside) !== null;
    const held = [
      dx !== 0 && !open(x + dx + Math.sign(dx) * MAP_MARGIN, z),
      dz !== 0 && !open(x, z + dz + Math.sign(dz) * MAP_MARGIN),
    ];
    if (held[0]) this.delta[0] = 0;
    if (held[1]) this.delta[2] = 0;
    if (!held[0] && !held[1]) return;
    // Say it once for each time somebody walks up to it, not for as long as they lean on it.
    if (this.sinceEdge > 4)
      bus.emit('ui:notification', {
        kind: 'system',
        text: 'Nothing past here is charted. Turn back.',
      });
    this.sinceEdge = 0;
  }

  private become({ bus }: PlayerServices, mode: MovementMode): void {
    if (this.mode === mode) return;
    const previous = this.mode;
    this.mode = mode;
    bus.emit('player:movement-mode-changed', { mode, previous });
  }

  /** The vehicle moves and the player goes with it, breathing its air. */
  private carry(services: PlayerServices, body: CharacterBody, ride: Ride, dt: number): void {
    const { input } = services;
    const stride = {
      forward: input.amount('move_forward') - input.amount('move_back'),
      right: input.amount('move_right') - input.amount('move_left'),
      jump: this.jumpBuffer > 0,
      crouch: this.wantsCrouch,
    };
    this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);
    this.verticalSpeed = 0;
    this.plunge = this.reaching = this.releaseDive = false;
    if (this.tow.speed) this.tow.stop();
    if (this.low) {
      if (this.reshape(body, STANDING_HEIGHT, -LIFT)) {
        this.low = this.crouch = false;
        body.setAfloat?.(false);
      }
    } else if (this.crouch && (body.trySetHeight?.(STANDING_HEIGHT) ?? true)) this.crouch = false;
    const [x, y, z] = body.position;
    this.previous[0] = x;
    this.previous[1] = y;
    this.previous[2] = z;
    this.stop();
    this.climb = 0;
    this.previousRoll = this.roll;
    const seat = ride.step(dt, this.yaw, this.pitch, stride);
    if (!seat.mode || seat.mode === 'airborne') this.jumpBuffer = 0;
    if (!seat.mode) this.wantsCrouch = false;
    this.breathe(services, seat.under ?? 0, dt, false, seat.stale);
    this.height.set((this.previousEye = STANDING_EYE));
    const pitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, seat.pitch));
    const turned = seat.yaw - this.yaw;
    this.swung.yaw = Math.atan2(Math.sin(turned), Math.cos(turned));
    this.swung.pitch = pitch - this.pitch;
    this.yaw = seat.yaw;
    this.pitch = pitch;
    if (seat.mount) {
      this.mounted.copy(this.strapped ? this.mount : seat.mount);
      this.mount.copy(seat.mount);
    }
    if (this.strapped === !seat.mount) this.swung.yaw = this.swung.pitch = 0;
    this.strapped = !!seat.mount;
    // The short way round, for a hull that goes right over.
    const over = seat.roll - this.previousRoll;
    this.roll = this.previousRoll + Math.atan2(Math.sin(over), Math.cos(over));
    const [ex, ey, ez] = seat.eye;
    body.teleport([ex, ey - STANDING_EYE, ez]);
    this.become(services, seat.mode ?? 'piloting');
  }

  private readonly lies = new Quaternion();
  /** Which way they look over the ground, whatever they sit in. */
  private outlook(): { yaw: number; pitch: number } {
    if (!this.strapped) return { yaw: this.yaw, pitch: this.pitch };
    const { angles, lies, mount } = this;
    lies.setFromEuler(angles.set(this.pitch, this.yaw, 0)).premultiply(mount);
    angles.setFromQuaternion(lies);
    return { yaw: angles.y, pitch: Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, angles.x)) };
  }
  /** Out of a seat, still looking the way that they did in it. */
  private unstrap(): void {
    if (!this.strapped) return;
    const { yaw, pitch } = this.outlook();
    this.yaw = yaw;
    this.pitch = pitch;
    this.strapped = false;
  }

  /** Step out of a vehicle, or in through a hatch, standing or swimming with the feet here. */
  setDown(feet: Vec3, yaw: number, pitch = 0): void {
    const { services, body } = this;
    if (!services || !body) return;
    const { world } = services;
    const ground = world.heightAt(feet[0], feet[2], feet[1] + 0.4);
    const water = world.sampleWater(feet);
    const mode =
      water.submerged && water.depth >= SWIM_DEPTH
        ? water.depth > STANDING_EYE
          ? 'diving'
          : 'swimming'
        : ground !== null && feet[1] > ground + 0.4 && !water.around
          ? 'airborne'
          : 'walking';
    const { breath } = this;
    const previous = this.mode;
    this.restore({
      position: [...feet],
      yaw: yaw % (2 * Math.PI),
      pitch: Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, pitch)),
      crouched: false,
      mode,
    });
    this.breath = breath;
    this.roll = this.previousRoll = this.swung.yaw = this.swung.pitch = 0;
    if (mode !== previous) services.bus.emit('player:movement-mode-changed', { mode, previous });
  }

  /** Steer by looking. Returns whether the motors, not the arms, are moving the swimmer. */
  private throttle(
    drive: HandDrive,
    forward: number,
    right: number,
    rise: number,
    wading: boolean,
    dt: number,
  ): boolean {
    const live = drive.charge > 0 && !this.forcedRise && this.sprint;
    const brake = live && forward < 0;
    const running = live && !brake && (forward > 0 || right !== 0 || rise !== 0);
    const { heading } = this;
    if (running) {
      // Looking down at the ground they lie on, or at a shore, leads up along it and not into it.
      const along = this.pitch < 0 && rise === 0 && wading;
      const pitch = along ? 0 : this.pitch;
      const flat = Math.cos(pitch) * Math.max(0, forward);
      const sin = Math.sin(this.yaw);
      const cos = Math.cos(this.yaw);
      heading[0] = -sin * flat + cos * right * 0.8;
      heading[1] = Math.sin(pitch) * Math.max(0, forward) + rise * 0.8;
      heading[2] = -cos * flat - sin * right * 0.8;
      const length = Math.hypot(...heading) || 1;
      for (const i of [0, 1, 2] as const) heading[i] /= length;
    }
    this.tow.step(dt, running ? heading : null, brake, drive.speed, drive.handling);
    drive.run(this.tow.load, dt);
    return running;
  }

  /** Say how fast the water goes past them. What carries them along with it does not count. */
  private stream(drive: HandDrive, applied: Vec3, dt: number): void {
    const { delta, through } = this;
    let far = 0;
    for (const i of [0, 1, 2] as const) {
      const asked = delta[i];
      // Something solid takes the same share of all of it.
      const share = Math.abs(asked) < 1e-4 ? 1 : Math.max(0, Math.min(1, applied[i] / asked));
      far = Math.hypot(far, through[i] * share);
    }
    const flow = far / dt;
    drive.stream(flow, Math.max(0, flow - this.tow.speed), dt);
  }

  update(_dt: number, alpha: number): void {
    if (this.relocation || !this.body || !this.services) return;
    this.sample(this.services);
    this.placeCamera(this.services, this.body, alpha);
  }

  private placeCamera(services: PlayerServices, body: CharacterBody, alpha: number): void {
    const { camera } = services.render;
    const [x, y, z] = body.position;
    const [px, py, pz] = this.previous;
    const { behind } = this;
    const eye =
      this.previousEye +
      (this.eye - this.previousEye) * alpha +
      behind.before +
      (behind.now - behind.before) * alpha;
    this.shown = alpha;
    camera.position.set(px + (x - px) * alpha, py + (y - py) * alpha + eye, pz + (z - pz) * alpha);
    const roll = this.previousRoll + (this.roll - this.previousRoll) * alpha;
    const rock = this.previousRock + (this.rocked - this.previousRock) * alpha;
    const { swung } = this;
    camera.rotation.set(
      this.pitch - swung.pitch * (1 - alpha),
      this.yaw - swung.yaw * (1 - alpha),
      roll + rock,
      'YXZ',
    );
    if (this.strapped)
      camera.quaternion.premultiply(this.lies.slerpQuaternions(this.mounted, this.mount, alpha));
    services.world.setFocus(body.position);
    // Fog and audio follow the interpolated camera, not simulated feet.
    camera.position.toArray(this.viewPosition);
    const water = services.world.sampleWater(this.viewPosition);
    const medium = water.submerged ? 'water' : 'air';
    const { around } = water;
    if (medium !== this.medium || (around !== undefined) !== this.sheltered) {
      this.medium = medium;
      this.sheltered = around !== undefined;
      services.bus.emit('player:medium-changed', {
        medium,
        depth: water.depth,
        ...(around !== undefined && { around }),
      });
    }
  }

  /** An older save stays one until everything in it has been moved to where the ground is now. */
  private land = LAND;

  saveProvider(): SaveSectionProvider<PlayerSave> {
    return {
      key: 'player',
      version: 2,
      migrations: playerMigrations,
      parse: (data) => playerSave.parse(data),
      capture: () => {
        if (!this.body) throw new Error('Player is not active');
        return {
          position: [...this.body.position],
          ...this.outlook(),
          // In a cabin it is the vehicle that lets them duck, and their own body stands. Whoever
          // loads this is stood there again, and ducks if there is no room for that.
          mode: this.mode === 'crouching' && !this.crouch ? 'walking' : this.mode,
          crouched: this.crouch,
          ...(this.low && { low: true }),
          land: this.land,
        };
      },
      restore: (data) => {
        const saved = playerSave.parse(data);
        const debugHold = this.debugDestination || this.relocation === 'missing-ground';
        this.restore(saved);
        this.land = saved.land;
        if (debugHold) this.setRelocating(false);
      },
    };
  }

  private restore(saved: Omit<PlayerSave, 'land'>): void {
    const { body, services } = this;
    if (!body || !services) throw new Error('Player is not active');
    const [x, y, z] = saved.position;
    if (services.world.heightAt(x, z) === null) throw new Error('Restore terrain is not loaded');

    const wet = saved.mode === 'swimming' || saved.mode === 'diving';
    const upright = saved.mode === 'walking' || saved.mode === 'running';
    let low = !!body.trySetHeight && (wet || (!!saved.low && !upright));
    let crouch = saved.crouched && !(wet && low);
    // Anything but a save of a swimmer gives their feet, as if they hung upright.
    let lift = 0;
    if (low && !saved.low) {
      const { submerged, depth } = services.world.sampleWater(saved.position);
      lift = submerged ? Math.max(0, Math.min(LIFT, depth - (FLOAT_DEPTH - LIFT))) : LIFT;
    }

    // Shrink before entering cover. Test expansion at the destination, never at the old feet.
    const before = this.low ? LOW_HEIGHT : this.crouch ? CROUCH_HEIGHT : STANDING_HEIGHT;
    const height = low ? LOW_HEIGHT : saved.crouched ? CROUCH_HEIGHT : STANDING_HEIGHT;
    if (height <= before && height < STANDING_HEIGHT && body.trySetHeight?.(height) === false)
      throw new Error('Cannot restore crouched height');
    const origin = [...body.position] as const;
    body.teleport([x, y + lift, z]);
    if (height > before && body.trySetHeight?.(height) === false) {
      if (!this.low) {
        body.teleport(origin);
        throw new Error('Cannot stand at saved position');
      }
      // A swimmer put down where it is tight is not refused. They get up as soon as they can.
      crouch = true;
      low = !body.trySetHeight(CROUCH_HEIGHT);
    }
    body.setAfloat?.(wet && low);

    this.previous[0] = x;
    this.previous[1] = y + lift;
    this.previous[2] = z;
    this.strapped = false;
    this.yaw = saved.yaw;
    this.pitch = saved.pitch;
    this.mode = saved.mode;
    this.low = low;
    this.cramped = false;
    this.crouch = crouch;
    this.wantsCrouch = saved.crouched && crouch && !low;
    this.settling = STOOP;
    this.stop();
    this.sprint = saved.mode === 'running' && Boolean(this.options.toggleSprint);
    this.previousEye = low
      ? wet && !saved.low
        ? STANDING_EYE - lift
        : LOW_EYE
      : this.crouch
        ? CROUCH_EYE
        : STANDING_EYE;
    this.height.set(this.previousEye);
    this.verticalSpeed = this.jumpBuffer = 0;
    this.soaring = 0;
    this.roll = this.previousRoll = this.swung.yaw = this.swung.pitch = 0;
    this.tow.stop();
    this.breath = 1;
    this.plunge = false;
    this.reaching = false;
    this.forcedRise = this.under = false;
    this.spare = 0;
    this.releaseDive = false;
    this.breathe(services, 0, 0);
    this.sampledFrame = services.clock.frame;
    this.placeCamera(services, body, 1);
  }

  dispose(): void {
    this.offTeleport?.();
    this.offTeleport = null;
    this.setRelocating(false);
    this.body?.dispose();
    this.body = null;
    this.services = null;
  }
}
