import { Matrix4, Quaternion, Vector3 } from 'three';
import {
  SYSTEM_ORDER,
  discoveryId,
  type AirPocket,
  type AirSample,
  type GameServices,
  type GameSystem,
  type InputAction,
  type Ride,
  type Seat,
  type Stride,
  type Vec3,
  type VehicleDefinition,
} from '../contracts';
import { Beacons } from './beacons';
import {
  Cab,
  HELP,
  idle,
  type Beam,
  type Instruments,
  type Machine,
  type PromptLabel,
  type Triple,
} from './cab';
import type { Outside } from './chase-view';
import { Drill, type Drilled } from './drill';
import { FLEET_LIMIT, SPARE, type Launch, type Vessel } from './fleet';
import { GroundShade } from './ground-shade';
import { Grubscrews } from './grubscrews';
import { Headlights } from './headlights';
import { LOADS } from './lode-plan';
import type { Digs, Found } from './lodes';
import type { Fixture } from './moving-room';
import { nameplate } from './nameplate';
import { FACE } from './headgear';
import { BODY, BUMPER, LAMPS, RADIUS, Strider, type Pose, type Wheel } from './strider';
import { Course, type Ending } from './strider-course';
import { BITE, FEET, type DrillFrame } from './strider-drill';
import { releaseStrider } from './strider-model';
import {
  AISLE,
  BESIDE,
  CEILING,
  CRADLE,
  EYE,
  FLOOR,
  HEADLAMPS,
  LEVER,
  LOCKER,
  BUNK,
  DOORWAY,
  place,
  OUTSIDE,
  solids,
  SWITCH,
  THRESHOLD,
} from './strider-plan';
import type { RoverReadings } from './strider-screen';
import { StriderPaint, StriderView } from './strider-view';
import { SurfaceWake } from './surface-wake';
import { WheelDust } from './wheel-dust';
import type { Bed } from './waking';

/** One rover as it stands in the world. */
interface Rover extends Machine {
  readonly motion: Strider;
  readonly view: StriderView;
  readonly outside: Outside;
  readonly pushed: Vector3;
  /** Where it last stood parked. */
  sound: Pose;
  readonly speed: Vector3;
  /** How far its door stands open. */
  door: number;
  readonly drill: Drill;
  /** Height of the ground under its bit and under each foot, in its own frame. */
  ground: number;
  readonly soles: number[];
}

const ENTER = 1.2;
const LEAVE = 0.8;
/** Below this the rover saves what is left: slower, with dimmer lamps. */
const RESERVE = 0.1;
const THRIFT = { speed: 0.6, drain: 0.4, light: 0.6 } as const;
const RESTART = 0.03;
const LOW = 0.2;
/** Metres a second at which it keeps a course with nobody at the wheel. */
const AMBLE = 3.6;
/** Slower than this somebody can step out of the door. */
const STOPPED = 0.4;
/** Seconds for its cradle to fill a flat drive, and the charge that takes. */
const CRADLE_SECONDS = 20;
const CRADLE_POWER = 10;
const BUNK_MINUTES = 6;
/** Where somebody lies and sits up in it, on the plan of the room, and the ways to its foot and out. */
const BED: Bed = {
  lying: place([-1.52, 1.31, 1.02]),
  sitting: place([-1.2, 1.76, 0.94]),
  foot: place([1, 0, 0]),
  room: place([0, 0, -1]),
};
/** Metres from a lode at which the driver is told what to do about it. */
const SPIES = 8;
/** Slower than this it is about to stop. */
const CRAWLS = 2;
/** What is stuck to it: mud, and what died in it. */
const GUNK = 0xa89c5a;
/** Charge that the drill takes each second, at rest in the hole and all that it adds in hard rock. */
const DRILLS = [0.12, 0.22] as const;
/** The strain at which it is time to let go. */
const HEAVY = 0.75;
const VIEW = 420;
const SHOVE = 0.05;
/** How far ahead of the player a new one is put together. */
const AHEAD = 6.6;

const DOWN: Vec3 = [0, -1, 0];
/** Whether whoever is at the wheel is slowing it down. */
const slows = (wheel: Wheel | null, pace: number) =>
  !!wheel && Math.abs(pace) > 0.4 && (wheel.brake || wheel.forward * pace < 0);

/** Where somebody can step out to, in the rover's frame: behind it first. */
const steps: readonly Triple[] = [
  [OUTSIDE[0], OUTSIDE[1], OUTSIDE[2]],
  [-2.2, -RADIUS, 1.7],
  [2.2, -RADIUS, 1.7],
  [-2.2, -RADIUS, -1],
  [2.2, -RADIUS, -1],
  [0, -RADIUS, -3.7],
];
/** And onto its roof when there is no room anywhere else. */
const ROOF: Vec3 = [0, BODY.roof + 0.1, 0.4];
/** Where its marker light sits. */
const TOP: Vec3 = [0, BODY.roof + 0.12, 0.7];

const endings: Record<Ending, string> = {
  water: 'The water ahead is too deep to wade.',
  edge: 'Nothing past here is charted.',
  drop: 'There is a drop ahead.',
  wall: 'There is no way through ahead.',
  rolled: 'It went over.',
  flat: 'The cell is flat.',
  broken: 'The frame has given way.',
};

/** Its walls, and what can be used in it, a hand's width out from what it is built into. */
const cabin: readonly Fixture[] = [
  ...solids.map((part, i) => (i === solids.length - 1 ? { ...part, name: 'seat' } : part)),
  { name: 'lever', at: [AISLE - 0.02, LEVER[1] + 0.05, LEVER[2]], half: [0.03, 0.3, 0.24] },
  { name: 'bunk', at: [AISLE - 0.02, BUNK[1] + 0.05, BUNK[2]], half: [0.03, 0.45, 0.78] },
  { name: 'locker', at: [-AISLE + 0.02, LOCKER[1], LOCKER[2]], half: [0.03, 0.4, 0.72] },
  { name: 'cradle', at: [-AISLE + 0.02, CRADLE[1] + 0.05, CRADLE[2]], half: [0.03, 0.4, 0.34] },
  { name: 'switch', at: [SWITCH[0], SWITCH[1], 2.385], half: [0.16, 0.24, 0.03] },
  { name: 'door', at: [0.04, 1.36, 2.385], half: [0.42, 0.92, 0.03] },
];

/** The player's rovers in the world: driving them, living in them, and all that happens to them. */
export class Striders extends Cab<Rover> implements GameSystem, AirPocket {
  readonly id = 'striders';
  readonly order = SYSTEM_ORDER.gameplay + 2;
  readonly craft = 'strider';
  protected readonly bulk = [
    {
      at: [0, (BODY.belly + BODY.roof) / 2, 0],
      half: [BODY.wide, (BODY.roof - BODY.belly) / 2, BODY.long],
    },
  ] as const;
  private paint: StriderPaint | null = null;
  private lamps: Headlights | null = null;
  private dust: WheelDust | null = null;
  private wake: SurfaceWake | null = null;
  private beacons: Beacons | null = null;
  private grubs: Grubscrews | null = null;
  /** Where the lodes are. Nobody has one here until it is given. */
  digs: Digs | null = null;
  /** What lies near the bit of the rover that somebody drives. */
  private found: Found | null = null;
  /** How hard the driver leans on the drill, and whether they have done it since it came down. */
  private lean = 0;
  private leaned = false;
  private grinds = -1;

  private course: Course | null = null;
  /** Seconds before a course is taken up again after a load, while the land comes in. */
  private patience = 0;
  private asked: Wheel | null = null;
  /** Whether the door and the bunk last read that it was under way. */
  private moving = false;
  private settled = true;
  private wet = 0;
  private jolted = 0;
  /** Seconds since anything ahead last stopped it. */
  private free = 0;
  private welcomed = false;

  override init(services: GameServices): void {
    super.init(services);
    const { bus, render, world } = services;
    this.beacons = new Beacons(render);
    const release = world.addAirPocket?.(this);
    if (release) this.off.push(release);
    this.off.push(
      bus.on('save:loaded', () => {
        this.resume(services);
      }),
      bus.on('debug:teleport-requested', ({ position: [x, y, z] }) => {
        const machine = this.held;
        if (!machine) return;
        const { motion, was } = machine;
        this.euler.set(0, motion.heading, 0, 'YXZ');
        motion.place({
          position: [x, y + RADIUS + 0.1, z],
          turn: this.turn.setFromEuler(this.euler).toArray(),
        });
        was.at.copy(motion.position);
        was.turn.copy(motion.turn);
        this.note(this.vessel, motion);
      }),
    );
    // A game that continues at boot was read before anything here was listening.
    this.resume(services);
  }

  // ------------------------------------------------------------------------------- Asked by others

  /** For the view from outside, as long as somebody is at the wheel. */
  readonly outside = (): Outside | null => {
    const { held } = this;
    return held && this.driving && this.phase === 'aboard' ? held.outside : null;
  };
  /** For the lamp the player already carries: the rover's own takes its place. */
  readonly beam = (): Beam | null => {
    const { vessel } = this;
    if (!vessel || !this.inside) return null;
    this.lamp.on = vessel.lights && this.live(vessel);
    this.lamp.power = 1.25 - 1.2 * (this.services?.sky?.daylight ?? 1);
    this.lamp.metres = vessel.traits.lightMetres * (vessel.charge < RESERVE ? THRIFT.light : 1);
    // On foot in the cabin, their own lamp is theirs again once the rover's are off.
    return this.lamp.on || this.driving ? this.lamp : null;
  };
  private readonly lamp = {
    on: false,
    power: 1,
    tint: 0xffeccb,
    metres: 0,
    position: new Vector3(),
    direction: new Vector3(0, 0, -1),
  };

  /** Something alive has pushed it. That costs a little of the hull, and never the last of it. */
  shoved(): void {
    const { vessel } = this;
    if (!vessel || !this.inside || vessel.broken) return;
    vessel.hull = Math.max(Math.min(vessel.hull, 0.12), vessel.hull - SHOVE * vessel.traits.wear);
    this.cue('hull_bump');
    this.notify('Something shoved the frame. Leave it some room.');
  }

  // -------------------------------------------------------------------------------- Scene

  protected override over(): number {
    return RADIUS;
  }

  protected dress(vessel: Vessel, { view }: Rover): void {
    const item = vessel.cradle?.item ?? null;
    const speed = item ? (this.kit.items.get(item)?.equipment?.effects.driveSpeed ?? 0) : 0;
    view.fit(vessel.bays, item, speed > 6);
    if (vessel.cradle) view.charge(vessel.cradle.charge);
  }

  protected raise(services: GameServices, vessel: Vessel): Rover {
    this.paint ??= new StriderPaint(services.cast);
    this.dust ??= new WheelDust(services.render);
    const motion = new Strider(this.land);
    motion.place(this.poseOf(vessel));
    motion.asleep = true;
    const view = new StriderView(services.render, this.paint);
    const drill = new Drill();
    drill.restore(vessel.gunk);
    return {
      ...idle(motion),
      motion,
      view,
      outside: {
        position: view.root.position,
        turn: view.root.quaternion,
        back: 6.8,
        up: 2.9,
        look: 1.45,
      },
      shade: new GroundShade(services.render, [1.42, BODY.roof + RADIUS - 0.1, 2.55]),
      pushed: new Vector3(),
      sound: motion.capture(),
      speed: new Vector3(),
      door: 0,
      drill,
      ground: -RADIUS,
      soles: FEET.map(() => -RADIUS),
    };
  }

  protected fix(services: GameServices, vessel: Vessel, machine: Rover): void {
    const id = this.name(vessel);
    const box = (name: string, at: Vec3, half: Vec3) => {
      this.wall(services, machine, machine.motion, name, at, half);
    };
    const { wide, long, belly, roof } = BODY;
    box(`${id}_hull`, [0, (belly + roof) / 2, 0], [wide - 0.03, (roof - belly) / 2, long - 0.12]);
    for (const side of [-1, 1])
      box(`${id}_hull`, [side * 1.3, -0.06, 0], [0.24, 0.49, 1.85 + RADIUS - 0.05]);
    box(id, [0, 1.3, long - 0.08], [0.5, 1.1, 0.06]);
    box(`${id}_cradle`, [-1.02, 1.4, long - 0.08], [0.32, 0.4, 0.06]);
    this.label(machine.off, id, () => {
      const name = nameplate(vessel);
      return { text: `Get in the ${name}`, name };
    });
    this.label(machine.off, `${id}_hull`, () => this.hullLabel(vessel));
    this.label(machine.off, `${id}_cradle`, () => this.cradleLabel(vessel));
    const { drill, view } = machine;
    if (!drill.stowed) box(`${id}_drill`, [BITE[0], 0.3, BITE[2] + 0.06], [0.17, 0.9, 0.24]);
    else if (drill.gunk > 0) box(`${id}_drill`, [0, 0.2, -2.68], [0.72, 0.15, 0.13]);
    else return;
    this.label(
      machine.off,
      `${id}_drill`,
      () => this.drillLabel(drill),
      () => view.drill.grasp(),
    );
  }

  /** Everything follows the save that was just read, with the player where they were in it. */
  private resume(services: GameServices): void {
    const vessel = this.restore();
    if (!vessel) return;
    this.take(vessel);
    this.open(services, vessel);
    if (vessel.aboard) this.room?.stand(vessel.aboard.feet, vessel.aboard.yaw);
    else this.room?.sit(EYE, true);
    if (vessel.course !== null) this.course = new Course(vessel.course, this.land);
    this.patience = 2;
    this.helpFor = HELP;
  }

  // -------------------------------------------------------------------------------- Words

  private cradleLabel({ cradle }: Vessel): PromptLabel {
    const own = this.kit.driveAt();
    if (cradle) {
      const held = `${this.kit.name(cradle.item)} · ${String(Math.ceil(cradle.charge * 100))}%`;
      return { text: own ? `Swap for the ${held}` : `Take the ${held}` };
    }
    return own
      ? { text: `Rack the ${this.kit.name(own)}` }
      : { text: 'Cradle · holds a skimmer and charges it', blocked: true };
  }

  private drillLabel({ gunk, jammed }: Drill): PromptLabel {
    if (gunk <= 0) return { text: 'The drill is clean', blocked: true };
    const much = `${String(Math.ceil(gunk * 100))}% clogged`;
    return { text: `Pull the gunk off the drill · ${jammed ? 'jammed' : much}` };
  }

  // ------------------------------------------------------------------------- What is used

  protected used(vessel: Vessel, what: string): void {
    switch (what) {
      case 'cradle':
        this.rack(vessel);
        break;
      case 'drill':
        this.scrape(vessel);
        break;
      case 'seat':
        this.room?.sit(EYE);
        this.settled = false;
        vessel.piloted = true;
        vessel.aboard = null;
        this.helpFor = HELP;
        this.interactions.relabel();
        break;
      case 'lever':
        this.keep(!this.course);
        break;
      case 'locker':
        this.yard.open(vessel);
        break;
      case 'switch':
        vessel.lit = !vessel.lit;
        this.cue('helm_switch');
        this.interactions.relabel();
        break;
      case 'bunk':
        if (this.rolling) this.cue('denied');
        else this.yard.sleep(() => this.live(vessel), BUNK_MINUTES, this.berth(BED));
        break;
      case 'door':
        this.leave();
    }
  }

  /** Under way, or being lifted: no time for the door or the bunk. */
  private get rolling(): boolean {
    const motion = this.held?.motion;
    return !!this.course || (!!motion && (motion.speed > STOPPED || motion.righting));
  }

  /** The drive in the cradle and the one that the player has change places. Either can be missing. */
  private rack(vessel: Vessel): void {
    const { cradle } = vessel;
    const own = this.kit.ownDrive();
    if (!cradle && !own) {
      this.cue('denied');
      return;
    }
    if (!this.kit.swapDrive(cradle?.item ?? null, cradle?.charge)) {
      this.cue('denied');
      this.refuse('Clear some space in the pack first.');
      return;
    }
    vessel.cradle = own ? { item: own.item, charge: own.charge } : null;
    this.cue('dock_clamp', own ? null : vessel.position);
    this.changed();
    this.checkpoint();
  }

  /** One handful of what is stuck to the drill, from outside. */
  private scrape(vessel: Vessel): void {
    const machine = this.machines.get(vessel);
    if (!machine) return;
    const { drill } = machine;
    const jammed = drill.jammed;
    machine.view.drill.lumpAt(this.spot);
    if (!drill.clean()) {
      this.cue('denied');
      return;
    }
    vessel.gunk = drill.gunk;
    this.cue('drill_scrape', vessel.position);
    if (!this.yard.still()) this.dust?.crumble(this.spot, GUNK);
    this.yard.gum?.();
    if (jammed && !drill.jammed) this.refuse('The drill turns again. It is not clean yet.');
    else if (!drill.gunk) this.refuse('The drill is clean.');
    this.interactions.relabel();
    if (!drill.gunk || (jammed && !drill.jammed)) this.checkpoint();
  }

  /** Take up a course along the way it points now, or let go of one. */
  private keep(on: boolean): void {
    const { vessel, held } = this;
    if (!vessel || !held) return;
    if (on && (this.spent || vessel.broken || held.motion.righting)) {
      this.cue('denied');
      return;
    }
    this.course = on ? new Course(held.motion.heading, this.land) : null;
    vessel.course = this.course?.heading ?? null;
    this.patience = 0;
    this.cue('helm_switch');
    this.interactions.relabel();
  }
  private ended(vessel: Vessel, why: Ending): void {
    this.course = null;
    vessel.course = null;
    this.cue('rover_chime');
    this.notify(`${endings[why]} The ${vessel.name} has stopped.`);
    this.interactions.relabel();
  }

  // -------------------------------------------------------------------------- In and out

  /** Climb in through the back door. */
  board(vessel: Vessel): void {
    const { services } = this;
    if (!services || this.phase !== 'none') return;
    this.enter(services, vessel);
    this.take(vessel);
    this.changed();
    this.cue('rover_door_open', vessel.position);
  }

  private take(vessel: Vessel): void {
    const { services } = this;
    if (!services) return;
    this.spent = vessel.charge < 0.005;
    this.warned.clear();
    this.course = null;
    this.asked = null;
    this.lamps ??= new Headlights(services.render, HEADLAMPS);
  }

  /** The cabin, to walk about in and to use. */
  private open(services: GameServices, vessel: Vessel): void {
    this.furnish(services, vessel, cabin, {
      seat: () => ({
        text: this.course ? 'Take the wheel · it is keeping course' : 'Take the wheel',
      }),
      lever: () =>
        this.course
          ? { text: 'Stop' }
          : vessel.broken || this.spent
            ? { text: vessel.broken ? 'The frame is broken' : 'The cell is flat', blocked: true }
            : { text: 'Keep going straight ahead by itself' },
      locker: () => ({
        text: `Open the hold · ${String(vessel.cargo.used)} of ${String(vessel.cargo.capacity)}`,
      }),
      cradle: () => this.cradleLabel(vessel),
      switch: () => ({ text: vessel.lit ? 'Lights out' : 'Lights on' }),
      bunk: () =>
        this.rolling
          ? { text: 'Stop before you lie down', blocked: true }
          : { text: 'Rest a while' },
      door: () =>
        this.rolling ? { text: 'Stop before you step out', blocked: true } : { text: 'Step out' },
    });
  }

  private arrive(services: GameServices, vessel: Vessel): void {
    this.open(services, vessel);
    this.room?.arrive(THRESHOLD, 0, [0, -0.32, 0.5]);
    this.cue('rover_door_shut');
    if (this.welcomed) return;
    this.welcomed = true;
    this.notify(
      'Take the seat to drive. The lever behind it keeps the rover rolling while you walk about.',
    );
  }

  private leave(): void {
    if (this.phase !== 'aboard') return;
    if (this.rolling) {
      this.cue('denied');
      return;
    }
    this.phase = 'leaving';
    this.age = 0;
    this.room?.depart(DOORWAY, LEAVE / 2);
    this.cue('rover_door_open');
  }

  protected override empty(): void {
    this.course = null;
    this.found = null;
    this.asked = null;
    this.wet = 0;
    super.empty();
  }

  /** Finish leaving, after the controller's own step. It may not be moved from inside one. */
  private stepOut(services: GameServices, vessel: Vessel, { motion }: Rover): void {
    vessel.piloted = false;
    vessel.aboard = null;
    vessel.course = null;
    const [feet, yaw] = this.clearSpot(services, motion, motion.heading, steps, ROOF);
    this.empty();
    this.changed();
    this.yard.setDown(feet, yaw);
    this.tell(vessel, 'left');
    this.checkpoint();
    this.cue('rover_door_shut', vessel.position);
  }

  // ------------------------------------------------------------------------------- Motion

  protected readonly through = ENTER / 2;

  /** For the player's controls. Null when they have their own legs to move them. */
  readonly ride = (): Ride | null => (this.phase === 'none' ? null : this.carrier);
  private readonly carrier: Ride = {
    step: (dt, yaw, pitch, stride) => this.step(dt, yaw, pitch, stride),
  };

  private step(dt: number, yaw: number, pitch: number, stride: Stride): Seat {
    const { services, vessel, held } = this;
    if (!services || !vessel || !held) throw new Error('No rover to ride');
    this.age += dt;
    if (this.phase === 'entering' && !this.room && this.age >= ENTER / 2)
      this.arrive(services, vessel);
    if (this.phase === 'entering' && this.age >= ENTER) {
      this.phase = 'aboard';
      this.tell(vessel, 'boarded');
      this.checkpoint();
    }
    this.roll(vessel, held, dt, this.steer(services, vessel, held, dt));
    const { room } = this;
    if (!room) {
      const door = this.spot.set(...OUTSIDE).applyQuaternion(held.motion.turn);
      door.add(held.motion.position).y += 1.62;
      return this.approach(door, yaw, pitch);
    }
    const seat = room.step(dt, yaw, pitch, stride, held.motion, this.yard.still());
    vessel.piloted = room.seated;
    vessel.aboard = room.seated ? null : { feet: room.feet, yaw: room.facing };
    return this.live(vessel) ? seat : { ...seat, stale: true };
  }

  /** What whoever is at the wheel wants: the driver, or the course that it keeps by itself. */
  private steer(
    services: GameServices,
    vessel: Vessel,
    { motion, drill }: Rover,
    dt: number,
  ): Wheel | null {
    const { input } = services;
    this.lean = 0;
    if (this.phase !== 'aboard') return (this.asked = null);
    let wheel: Wheel | null = null;
    if (this.driving) {
      const down = (action: InputAction) => input.amount(action);
      wheel = {
        forward: down('move_forward') - down('move_back'),
        right: down('move_right') - down('move_left'),
        brake: input.isDown('jump'),
        fast: input.isDown('sprint'),
        quiet: input.isDown('quiet'),
      };
      if (!drill.stowed) {
        // It stands on its feet. What would drive it forward leans on the drill instead.
        this.lean = Math.max(0, wheel.forward);
        return (this.asked = null);
      }
      if (this.course && (wheel.forward || wheel.right || wheel.brake)) this.keep(false);
    }
    if (this.course) {
      this.patience -= dt;
      const { traits } = vessel;
      if (this.patience > 0) wheel = null;
      else if (motion.righting) this.ended(vessel, 'rolled');
      else if (vessel.broken || this.spent) this.ended(vessel, vessel.broken ? 'broken' : 'flat');
      else {
        wheel = this.course.drive(motion, traits.depth, Math.min(1, AMBLE / traits.speed), dt);
        const { ending } = this.course;
        if (ending) {
          this.ended(vessel, ending);
          wheel = null;
        }
      }
    }
    return (this.asked = wheel);
  }

  /** One step over the ground, and what it costs. True once it has come to rest. */
  private roll(vessel: Vessel, machine: Rover, dt: number, wheel: Wheel | null): boolean {
    const { motion, was } = machine;
    was.at.copy(motion.position);
    was.turn.copy(motion.turn);
    const manned = vessel === this.vessel && this.inside;
    if (manned) {
      if (vessel.power.charge <= 0) this.spent = true;
      else if (vessel.charge > RESTART) this.spent = false;
    }
    const powered = this.live(vessel);
    const thrift = powered && vessel.charge < RESERVE;
    const { traits } = vessel;
    const righting = motion.righting;
    const used = motion.step(
      dt,
      thrift && wheel ? { ...wheel, fast: false } : wheel,
      thrift
        ? { ...traits, speed: traits.speed * THRIFT.speed, drain: traits.drain * THRIFT.drain }
        : traits,
      { powered, sound: !vessel.broken },
    );
    const lights = manned && vessel.lights && powered ? LAMPS * (thrift ? THRIFT.light : 1) : 0;
    vessel.power.charge = Math.max(0, vessel.power.charge - used - lights * dt);
    machine.flow += (-(used / dt + lights) - machine.flow) * Math.min(1, 2 * dt);
    machine.pushed.copy(motion.velocity).sub(machine.speed).divideScalar(dt);
    machine.speed.copy(motion.velocity);
    this.jolted -= dt;
    if (motion.knock > 2 && this.jolted <= 0) {
      this.jolted = 0.6;
      this.cue(motion.knock > BUMPER ? 'hull_bump' : 'rover_jolt');
    }
    if (motion.righting && !righting) {
      this.cue('rover_arms', manned ? null : vessel.position);
      if (manned) this.notify(`The ${vessel.name} is getting itself back on its wheels.`);
    }
    this.rescue(machine);
    this.note(vessel, motion);
    this.bore(vessel, machine, dt, manned);
    return motion.asleep;
  }

  // ------------------------------------------------------------------------------- The drill

  private readonly bit = new Vector3();
  /** A point in its own frame, where that is in the world. */
  private placed(point: Vec3, { motion }: Rover, out: Vector3): Vector3 {
    return out
      .set(...point)
      .applyQuaternion(motion.turn)
      .add(motion.position);
  }

  /** Put its feet down with the bit over whatever is under it, or fold it away. */
  private lower(machine: Rover, on: boolean): void {
    const { drill, motion, soles } = machine;
    drill.wanted = on;
    this.leaned = false;
    this.helpFor = on ? HELP : 0;
    this.cue('drill_swing');
    if (!on) return;
    if (this.course) this.keep(false);
    const down = this.way.set(0, -1, 0).applyQuaternion(motion.turn).toArray();
    const under = ([x, , z]: Vec3) => {
      const from = this.placed([x, 0.9, z], machine, this.spot).toArray();
      return 0.9 - (this.land.ray(from, down, 2.4)?.distance ?? 0.9 + RADIUS);
    };
    machine.ground = under(BITE);
    for (const [i, foot] of FEET.entries()) soles[i] = under(foot);
    const { x, z } = this.placed(BITE, machine, this.bit);
    this.found?.open(x, z);
  }

  private bore(vessel: Vessel, machine: Rover, dt: number, manned: boolean): void {
    const { drill } = machine;
    if (drill.stowed) return;
    const found = manned && this.driving ? this.found : null;
    const next = found?.under && found.left > 0 ? found.next : null;
    const turns = !!next && this.live(vessel) && !vessel.broken && vessel.cargo.fits(next);
    const push = manned ? this.lean : 0;
    if (push > 0.2 && drill.ready) this.leaned = true;
    const now = drill.step(dt, { push, turns, hard: found?.hard(drill.done) ?? 0 });
    vessel.gunk = drill.gunk;
    const used = drill.spin * (DRILLS[0] + DRILLS[1] * drill.strain) * dt;
    vessel.power.charge = Math.max(0, vessel.power.charge - used);
    machine.flow -= (used / dt) * Math.min(1, 2 * dt);
    if (now) this.drilled(now, vessel, machine, found);
    if (manned && drill.swarm > 0.3 && this.meet()) this.checkpoint();
  }
  /** The first time that they come to the drill, there is a page about them. */
  private meet(): boolean {
    return this.services?.discovery.record(discoveryId('grubscrew')) ?? false;
  }

  private drilled(now: Drilled, vessel: Vessel, machine: Rover, found: Found | null): void {
    const manned = vessel === this.vessel;
    switch (now) {
      case 'down':
        this.cue('drill_down');
        break;
      case 'up':
        if (!manned) this.settle(vessel, machine);
        break;
      case 'bound':
        this.cue('drill_bind');
        this.refuse('The bit has stuck. Let go when the strain climbs.');
        break;
      case 'jammed':
        this.cue('drill_jam');
        this.meet();
        this.refuse('The drill is jammed solid. Get out and pull the gunk off it.');
        this.checkpoint();
        break;
      case 'load':
        if (!found || !this.kit.gather(found.next, vessel.cargo)) break;
        found.take();
        this.cue('drill_load');
        if (found.left > 1) break;
        this.notify('That is all of it for now. It takes a few hours to settle again.');
        this.lower(machine, false);
        this.checkpoint();
    }
    this.interactions.relabel();
  }
  /** Its drill has moved while it stands there. What is solid about it follows. */
  private settle(vessel: Vessel, machine: Rover): void {
    const { services } = this;
    if (!services || !machine.solids.length) return;
    this.loosen(services, machine);
    this.fix(services, vessel, machine);
  }

  /** What the driver is told in front of a lode, and while the drill is out. */
  private drillJob(vessel: Vessel, { drill, motion }: Rover) {
    const { found } = this;
    const say = (text: string, action: InputAction | null = null) => ({
      ...{ action: action ?? 'use_equipment', text, blocked: !action },
    });
    if (!drill.stowed) {
      if (!drill.wanted) return say('The drill folds away');
      if (!drill.ready) return say('The feet go down');
      if (drill.jammed) return say('Jammed. Get out and clean the drill');
      if (!this.live(vessel)) return say('The cell is flat');
      if (found?.under && found.left > 0 && !vessel.cargo.fits(found.next))
        return say('The hold is full · fold the drill away', 'use_equipment');
      if (drill.strain > HEAVY || drill.bound > 0) return say('Let go! The bit is binding');
      if (!this.leaned) return say('Hold to push the drill down', 'move_forward');
      return say('Fold the drill away', 'use_equipment');
    }
    if (!found || motion.speed > CRAWLS || motion.righting) return null;
    if (!found.left) return found.under ? say('Nothing left to drill here for now') : null;
    if (!found.under) return say('Put the nose over the cracked ground to drill');
    if (vessel.broken || this.spent) return null;
    if (drill.jammed) return say('The drill is jammed. Get out and clean it');
    return motion.speed < STOPPED ? say('Put the drill down', 'use_equipment') : null;
  }

  /** How hard it grinds, for the ears, the hands and whatever lives near by. */
  private grind(drill: Drill | null): void {
    const { spin = 0, strain = 0, bound = 0 } = drill ?? {};
    const load = spin < 0.05 ? 0 : 0.2 * spin + 0.8 * Math.min(1, strain);
    const now = Math.round((bound > 0 ? 0 : load) * 30) / 30;
    if (now === this.grinds) return;
    this.grinds = now;
    this.services?.bus.emit('engine:load', { engine: 'drill', load: now, noise: now ? 1 : 0 });
  }

  /** Dust and splinters out of the hole, and what comes for the noise. */
  private stir(services: GameServices, machine: Rover | null, dt: number, daylight: number): void {
    if (!machine) {
      this.grubs?.update(dt, null);
      return;
    }
    const { drill } = machine;
    const still = this.yard.still();
    const at = this.placed([BITE[0], machine.ground, BITE[2]], machine, this.bit);
    if (drill.biting && !drill.bound && !still) {
      const { kind, damp } = services.world.groundAt?.(at.x, at.z, at.y + 0.6) ?? {
        ...{ kind: 'soil' as const, damp: 0 },
      };
      this.dust?.bore(dt, at, drill.strain, kind, damp, this.found?.tint ?? 0x8a7a66);
    }
    if (drill.swarm > 0)
      this.grubs ??= new Grubscrews(
        services.render,
        (x, y, z) => this.land.ray([x, y + 1, z], DOWN, 2.4)?.point[1] ?? y,
      );
    this.grubs?.update(dt, {
      ...{ at, turn: machine.view.root.quaternion, body: machine.view.root.position },
      ...{ swarm: drill.swarm, daylight, still },
    });
  }
  private readonly frame = {
    ...{ out: 0, spin: 0, deep: 0, gunk: 0, strain: 0, bound: false, ground: 0 },
    soles: [] as readonly number[],
  };
  private drawn({ drill, ground, soles }: Rover): DrillFrame {
    const { out, spin, deep, gunk, strain, bound } = drill;
    return Object.assign(this.frame, {
      ...{ out, spin, deep, gunk, strain, bound: bound > 0, ground, soles },
    });
  }

  /** Nothing should ever fall through the land. If it does, it is put back on top of it. */
  private rescue(machine: Rover): void {
    const { motion, was } = machine;
    const { x, y, z } = motion.position;
    if (motion.velocity.y > -9 || this.land.ray([x, y + 1, z], DOWN, 200)) return;
    const pose = this.stand(x, z, motion.heading) ?? machine.sound;
    motion.place(pose);
    was.at.copy(motion.position);
    was.turn.copy(motion.turn);
  }

  fixedUpdate(dt: number): void {
    const { services, vessel, held } = this;
    if (!services || services.clock.paused) return;
    if (vessel && held && this.phase === 'leaving' && this.age >= LEAVE / 2)
      this.stepOut(services, vessel, held);
    // One that somebody has just left still has to come to rest.
    for (const [other, machine] of this.machines) {
      if (other === this.vessel) continue;
      if (machine.motion.asleep) {
        this.bore(other, machine, dt, false);
        continue;
      }
      if (services.world.heightAt(other.position[0], other.position[2]) === null) continue;
      if (!this.roll(other, machine, dt, null)) continue;
      machine.sound = machine.motion.capture();
      machine.was.at.copy(machine.motion.position);
      machine.was.turn.copy(machine.motion.turn);
      this.changed();
    }
  }

  // ---------------------------------------------------------------------------------- Air

  private readonly air: { -readonly [K in keyof AirSample]: AirSample[K] } = {
    level: -Infinity,
    stale: false,
  };
  private readonly inner = new Vector3();
  private readonly unturn = new Quaternion();
  sample([x, y, z]: Vec3): AirSample | null {
    const { vessel, held } = this;
    if (!vessel || !held || !this.inside) return null;
    const { position, turn } = held.motion;
    const at = this.inner.set(x, y, z).sub(position);
    if (at.lengthSq() > 16) return null;
    at.applyQuaternion(this.unturn.copy(turn).invert());
    // The view is drawn up to one step behind the hull. Allow for the fastest of them.
    if (Math.abs(at.x) > 1.3 || at.y < FLOOR - 0.1 || at.y > CEILING || Math.abs(at.z) > 2.5)
      return null;
    this.air.stale = !this.live(vessel);
    return this.air;
  }

  // ------------------------------------------------------------------------------- Frames

  private readonly at = new Vector3();
  private readonly lie = new Quaternion();
  private readonly plumb = new Vector3();
  private readonly way = new Vector3();
  private readonly box = new Matrix4();
  private readonly walls = new Matrix4()
    .makeScale(1.34, (CEILING - FLOOR) / 2 + 0.12, 2.5)
    .setPosition(0, (CEILING + FLOOR) / 2, 0);

  update(dt: number, alpha: number): void {
    const { services } = this;
    if (!services || services.clock.paused) return;
    const { clock, render, sky } = services;
    const still = this.yard.still();
    const daylight = sky?.daylight ?? 1;
    const { vessel, held } = this;
    this.park(services, dt, daylight);
    if (vessel && held && this.phase !== 'none') this.controls(services, vessel, held, dt);
    if (this.moving !== this.rolling) {
      this.moving = !this.moving;
      this.interactions.relabel();
    }
    for (const [other, machine] of this.machines) {
      const { motion, view, was } = machine;
      const mine = other === vessel;
      const { at, lie } = this;
      if (motion.asleep) {
        at.copy(motion.position);
        lie.copy(motion.turn);
      } else {
        at.lerpVectors(was.at, motion.position, alpha);
        lie.slerpQuaternions(was.turn, motion.turn, alpha);
      }
      const far = at.distanceTo(render.camera.position);
      view.root.visible = far < VIEW;
      const open =
        mine && ((this.phase === 'entering' && !this.room) || this.phase === 'leaving') ? 1 : 0;
      machine.door += (open - machine.door) * (still ? 1 : 1 - Math.exp(-7 * dt));
      if (mine) this.aboardFrame(services, other, machine, at, lie, dt, daylight);
      // It is pinned to the ground, and shakes with whatever its drill does.
      const { drill } = machine;
      if (drill.biting && !still) {
        const t = clock.elapsed;
        const much = 0.0016 + 0.005 * drill.strain ** 2;
        at.y += much * Math.sin(t * 97);
        at.x += much * 0.6 * Math.sin(t * 83 + 1);
        lie.multiply(this.unturn.set(much * 0.35 * Math.sin(t * 71), 0, much * 0.3 * Math.sin(t * 89), 1)); // prettier-ignore
        lie.normalize();
      }
      if (!view.root.visible) {
        machine.shade.hide();
        continue;
      }
      view.pose(at, lie);
      this.cast(services, machine, far, dt);
      this.plumb
        .copy(machine.pushed)
        .multiplyScalar(motion.asleep ? 0 : -1)
        .clampLength(0, 14);
      this.plumb.y -= 9.8;
      this.plumb.applyQuaternion(this.unturn.copy(lie).invert());
      const live = this.live(other);
      view.update(dt, {
        hubs: motion.hubs,
        steer: motion.steer,
        live,
        lights: mine && this.inside && other.lights,
        lit: other.lit,
        door: machine.door,
        driven: mine && this.driving,
        kept: mine && !!this.course,
        forward: (mine && this.asked?.forward) || 0,
        daylight,
        plumb: this.plumb,
        pace: motion.pace,
        braking: mine && slows(this.asked, motion.pace),
        gaze: render.camera.quaternion,
        pilot: mine && this.driving && (this.yard.away?.() ?? 0) > FACE,
        far,
        still,
        readings: mine && this.inside ? this.readings(other, machine) : null,
        drill: this.drawn(machine),
      });
      if (!still && !motion.asleep && far < 120) this.kick(services, motion, at, lie, dt);
    }
    if (!vessel) {
      this.lamps?.update(0, this.at, this.lie);
      this.wake?.update(dt, this.at, this.way.set(0, 0, -1), 0, null, daylight);
    }
    // Whoever has stepped out can still see them go.
    const busy = [...this.machines.values()].find(({ drill }) => drill.swarm > 0) ?? null;
    this.stir(services, busy ?? (held?.drill.stowed ? null : held), dt, daylight);
    this.grind(busy?.drill ?? held?.drill ?? null);
    this.dust?.update(dt, daylight);
    this.beacons?.show(this.parked(TOP), clock.elapsed, still);
  }

  /** What only the rover that somebody is in has: its beams, and a cabin that keeps water out. */
  private aboardFrame(
    { render, sky }: GameServices,
    vessel: Vessel,
    { motion }: Rover,
    at: Vector3,
    lie: Quaternion,
    dt: number,
    daylight: number,
  ): void {
    this.lamp.direction.set(0, -0.1, -1).normalize().applyQuaternion(lie);
    this.lamp.position.set(0, 0.95, -2.75).applyQuaternion(lie).add(at);
    const lit = this.inside && vessel.lights && this.live(vessel);
    // From the side a beam is easier to see than along it.
    const clear = this.yard.away?.() ? 0.42 : 0.22;
    const haze = clear + 0.6 * Math.max(sky?.mist ?? 0, (sky?.rain ?? 0) * 0.6);
    this.lamps?.update(lit ? (1 - daylight) * haze : 0, at, lie);
    const deep = this.depthAt(motion.position.x, motion.position.y - RADIUS, motion.position.z);
    this.wet += (deep - this.wet) * Math.min(1, dt * 6);
    this.wade(render, motion, at, lie, deep, dt, daylight);
    render.setDryRoom?.(
      this.inside && deep > 0.6
        ? this.box.compose(at, lie, UNIT).multiply(this.walls).invert()
        : null,
    );
  }

  /** White water behind it for as long as it wades. */
  private wade(
    render: GameServices['render'],
    motion: Strider,
    at: Vector3,
    lie: Quaternion,
    deep: number,
    dt: number,
    daylight: number,
  ): void {
    const wading = deep > 0.1 && !this.yard.still();
    if (!wading && !this.wake) return;
    this.wake ??= new SurfaceWake(render, { wide: 3.1, spread: 0.7, life: 3.6, full: 5 });
    const { spot, way } = this;
    way.set(0, 0, -Math.sign(motion.pace || 1)).applyQuaternion(lie);
    spot.copy(at).addScaledVector(way, -1.7);
    const level = wading ? motion.position.y - RADIUS + deep : null;
    this.wake.update(dt, spot, way, wading ? motion.speed : 0, level, daylight);
  }

  /** What the wheels throw up behind them. */
  private kick(
    { world }: GameServices,
    motion: Strider,
    at: Vector3,
    lie: Quaternion,
    dt: number,
  ): void {
    const { dust, spot, way } = this;
    if (!dust || (motion.speed < 1 && motion.load < 0.2)) return;
    way.set(0, 0, -1).applyQuaternion(lie);
    for (const hub of motion.hubs) {
      if (!hub.down) continue;
      spot
        .set(hub.x, hub.lift - RADIUS, hub.z)
        .applyQuaternion(lie)
        .add(at);
      const depth = this.wet > 0.02 || spot.y < 0.3 ? this.depthAt(spot.x, spot.y, spot.z) : 0;
      if (depth > 0.9) continue;
      const damp = world.groundAt?.(spot.x, spot.z, spot.y + 0.5)?.damp ?? 0;
      spot.y += depth;
      dust.kick(dt, spot, way, motion.pace, hub.slip, hub.kind, damp, depth > 0.02);
    }
  }

  /** Daylight on the film, power from a home close by, and a drive that fills up in the cradle. */
  private park(services: GameServices, dt: number, daylight: number): void {
    this.feed(services, dt, daylight);
    for (const [vessel, { view }] of this.machines) {
      const { cradle, power } = vessel;
      if (!cradle || cradle.charge >= 1 || vessel.charge < SPARE) continue;
      const step = Math.min(1 - cradle.charge, dt / CRADLE_SECONDS);
      if (!power.draw(step * CRADLE_POWER)) continue;
      vessel.cradle = { ...cradle, charge: cradle.charge + step };
      view.charge(vessel.cradle.charge);
    }
  }

  private controls(services: GameServices, vessel: Vessel, machine: Rover, dt: number): void {
    const { input } = services;
    const { motion } = machine;
    this.found = null;
    if (this.driving && (motion.speed < CRAWLS || !machine.drill.stowed)) {
      const { x, z } = this.placed(BITE, machine, this.bit);
      this.found = this.digs?.find(x, z, SPIES) ?? null;
    }
    if (this.phase === 'aboard') {
      const still = this.yard.still();
      if (this.driving) {
        // The press that sat them down is not the one that gets them up.
        if (this.settled && input.wasPressed('interact')) {
          this.room?.rise(BESIDE);
          vessel.piloted = false;
          this.interactions.relabel();
        } else if (input.wasPressed('use_equipment'))
          this.atHand.send(() => {
            const { drill } = machine;
            if (!drill.stowed) this.lower(machine, !drill.wanted);
            else if (this.drillJob(vessel, machine)?.blocked === false) this.lower(machine, true);
            else this.keep(!this.course);
          }, still);
        this.settled = true;
      }
      const lamps = () => {
        vessel.lights = !vessel.lights;
        this.cue('helm_switch');
      };
      if (this.driving ? input.wasPressed('lamp') : vessel.lights && input.wasPressed('lamp'))
        this.atHand.send(lamps, still || !this.driving);
      this.atHand.step(dt);
      this.caution(vessel, motion, dt);
    }
    if (!this.driving) this.atHand.drop();
    this.curtain(ENTER, LEAVE);
    this.sound(motion.load, motion.noise);
    if (this.inside) this.enclose(true, this.live(vessel));
    this.report(this.driving ? this.gauges(vessel, motion) : null);
    this.prompt(
      dt,
      'Get up',
      machine.drill.stowed
        ? [
            ['jump', 'brake'],
            ['sprint', 'faster'],
            ['quiet', 'quieter'],
            ['lamp', 'lights'],
            ['use_equipment', this.course ? 'drop the course' : 'keep this course'],
          ]
        : [
            ['move_forward', 'push down'],
            ['use_equipment', 'fold it away'],
            ['interact', 'get up'],
          ],
      this.drillJob(vessel, machine),
    );
  }

  private caution(vessel: Vessel, motion: Strider, dt: number): void {
    const { charge, traits } = vessel;
    // It creeps back and forth against whatever stops it. That is still the same stop.
    this.free = motion.halt === null ? this.free + dt : 0;
    const free = this.free > 4;
    this.warn(
      'low',
      charge < LOW && charge > RESERVE,
      charge > LOW + 0.1,
      'Cell low. Park it in daylight or beside a home that has power.',
    );
    this.warn(
      'reserve',
      charge < RESERVE && charge > 0,
      charge > LOW,
      'On the reserve. It goes slower now, to get you home.',
    );
    this.warn(
      'flat',
      this.spent,
      charge > 0.05,
      'The cell is flat. It will still creep along on what the film gives.',
    );
    this.warn(
      'water',
      motion.halt === 'water' && !this.course,
      free,
      `Too deep to wade. It can take ${traits.depth.toFixed(1)} metres.`,
    );
    this.warn(
      'edge',
      motion.halt === 'edge' && !this.course,
      free,
      'Nothing past here is charted. Turn back.',
    );
  }

  private readings(vessel: Vessel, machine: Rover): RoverReadings {
    const { motion } = machine;
    const { traits, power } = vessel;
    const { drill } = machine;
    const out = !drill.stowed;
    const slipping = motion.hubs.filter(({ slip }) => slip > 0.5).length > 2;
    const alarm = vessel.broken || this.spent || motion.halt !== null || motion.righting;
    const warned = out && (drill.jammed || drill.bound > 0 || drill.strain > HEAVY);
    const state = motion.righting
      ? 'Getting up'
      : out && !this.spent
        ? drill.jammed
          ? 'Drill jammed'
          : drill.bound > 0
            ? 'Bit stuck'
            : drill.strain > HEAVY
              ? 'Bit binding'
              : drill.biting
                ? 'Drilling'
                : 'Drill out'
        : vessel.broken
          ? 'Frame broken · limping'
          : this.spent
            ? 'Cell flat · creeping'
            : motion.halt === 'water'
              ? 'Too deep ahead'
              : motion.halt === 'edge'
                ? 'End of the chart'
                : slipping
                  ? 'Wheels slipping'
                  : vessel.charge < LOW
                    ? vessel.charge < RESERVE
                      ? 'On the reserve'
                      : 'Low charge'
                    : vessel.hull < 0.3
                      ? 'Frame damaged'
                      : this.course
                        ? 'Keeping course'
                        : machine.fed && vessel.charge < 1
                          ? 'Charging from home'
                          : motion.asleep
                            ? machine.flow > 0.03 && vessel.charge < 1
                              ? 'Parked · sun on the film'
                              : 'Parked'
                            : this.asked?.quiet
                              ? 'Running quiet'
                              : 'Under way';
    this.euler.setFromQuaternion(motion.turn, 'YXZ');
    return {
      speed: Math.abs(motion.pace),
      range: (power.charge / (traits.drain * 0.78)) * (traits.speed / 1000),
      charge: vessel.charge,
      hull: vessel.hull,
      flow: machine.flow,
      heading: motion.heading,
      pitch: this.euler.x,
      roll: this.euler.z,
      course: this.course?.heading ?? null,
      hubs: motion.hubs,
      lights: vessel.lights,
      state,
      alarm: alarm || slipping || vessel.charge < LOW || vessel.hull < 0.3 || warned,
      drill: out
        ? {
            ...{ strain: drill.strain, gunk: drill.gunk },
            left: this.found?.under ? this.found.left / LOADS : null,
          }
        : null,
    };
  }

  /** The gauges, for as long as somebody is at the wheel. On foot the console shows it all. */
  private gauges(vessel: Vessel, motion: Strider): Instruments {
    return {
      name: vessel.name,
      depth: 0,
      rated: Math.round(vessel.traits.depth),
      speed: Math.round(Math.abs(motion.pace)),
      charge: Math.ceil(vessel.charge * 100) / 100,
      hull: Math.ceil(vessel.hull * 100) / 100,
      state: vessel.broken
        ? 'disabled'
        : this.spent
          ? 'flat'
          : this.held?.fed && vessel.charge < 1
            ? 'charging'
            : this.asked?.quiet
              ? 'quiet'
              : 'ready',
    };
  }

  // ------------------------------------------------------------------------------ Slipway

  private scout: Strider | null = null;
  /** Where a new one could be put together in front of the player, or why it cannot. */
  site(
    definition: VehicleDefinition,
    { eye, look }: { readonly eye: Vec3; readonly look: Vec3 },
  ): Launch {
    this.scout ??= new Strider(this.land);
    const { vessels } = this.kit.fleet;
    const heading = Math.atan2(-look[0], -look[2]);
    const [fx, fz] = [-Math.sin(heading), -Math.cos(heading)];
    let pose: Pose | null = null;
    for (const [ahead, aside] of [
      [0, 0],
      [0.9, 0],
      [1.8, 0],
      [0.9, 1.2],
      [0.9, -1.2],
      [2.7, 0],
    ] as const) {
      const [x, z] = [
        eye[0] + fx * (AHEAD + ahead) - fz * aside,
        eye[2] + fz * (AHEAD + ahead) + fx * aside,
      ];
      pose = this.scout.rest(x, eye[1] + 1.8, z, heading, 7);
      if (pose) break;
    }
    const [x, z] = [eye[0] + fx * AHEAD, eye[2] + fz * AHEAD];
    const at: Vec3 = pose?.position ?? [
      x,
      (this.services?.world.heightAt(x, z, eye[1] + 2) ?? eye[1] - 1.6) + RADIUS,
      z,
    ];
    if (pose) this.euler.setFromQuaternion(this.turn.fromArray(pose.turn), 'YXZ');
    else this.euler.set(0, heading, 0, 'YXZ');
    const wading = this.depthAt(at[0], at[1] - RADIUS + 0.02, at[2]);
    const problem =
      vessels.length >= FLEET_LIMIT
        ? 'Take one of your vehicles apart first.'
        : vessels.some(({ position: [px, , pz] }) => Math.hypot(px - at[0], pz - at[2]) < 6.4)
          ? 'Another vehicle is in the way.'
          : wading > definition.depth * 0.6
            ? 'It needs dry ground to stand on.'
            : pose
              ? null
              : 'It needs flatter, open ground.';
    return {
      definition,
      at,
      heading: this.euler.y,
      tilt: [this.euler.x, this.euler.z],
      problem,
    };
  }
  /** Somewhere that one could stand after the land has changed, or null. */
  stand(x: number, z: number, heading: number): Pose | null {
    this.scout ??= new Strider(this.land);
    const top = this.services?.world.heightAt(x, z) ?? null;
    if (top === null || this.depthAt(x, top + 0.05, z) > 0.4) return null;
    return this.scout.rest(x, top + 3, z, heading);
  }

  override dispose(): void {
    this.empty();
    this.clear();
    this.lamps?.dispose();
    this.dust?.dispose();
    this.wake?.dispose();
    this.beacons?.dispose();
    this.grubs?.dispose();
    this.paint?.dispose();
    this.lamps = this.dust = this.wake = this.beacons = this.paint = this.grubs = null;
    releaseStrider();
    super.dispose();
  }
}

const UNIT = new Vector3(1, 1, 1);
