import { Matrix4, Quaternion, Vector3 } from 'three';
import {
  SYSTEM_ORDER,
  type AirPocket,
  type AirSample,
  type GameServices,
  type GameSystem,
  type InputAction,
  type Ride,
  type Seat,
  type Vec3,
  type VehicleDefinition,
} from '../contracts';
import { Atlas, EYE, FRAME, KNEELING, type Pilot } from './atlas';
import { AtlasArms } from './atlas-arms';
import { atlasPlaces } from './atlas-model';
import type { AtlasReadings } from './atlas-screen';
import { AtlasPaint, AtlasView, releaseAtlases } from './atlas-view';
import { Beacons } from './beacons';
import { Cab, HELP, idle, type Beam, type Instruments, type Machine, type Yard } from './cab';
import type { Outside } from './chase-view';
import type { Expedition } from './expedition';
import { FLEET_LIMIT, type Launch, type Vessel } from './fleet';
import { GroundShade } from './ground-shade';
import { Headlights } from './headlights';
import { crushing } from './manta';
import { nameplate } from './nameplate';
import type { Prize } from './prize';
import { SettleIn, smooth } from './step-in';
import type { Pose } from './strider';

type Finder = (eye: Vector3, look: Vector3, metres: number) => (Prize & { off: number }) | null;

/** One suit as it stands in the world. */
interface Walker extends Machine {
  readonly motion: Atlas;
  readonly view: AtlasView;
  readonly outside: Outside;
  /** Where it last knelt. */
  sound: Pose;
  /** How far its canopy stands open, from 0 to 1. */
  canopy: number;
  /** It has found the ground under it since the land came in, or the water that it floats on. */
  placed: boolean;
  /** Seconds that it has looked for that. */
  looked: number;
  /** Its jets were lit a step ago, and the seconds before they may be heard to light again. */
  lit: boolean;
  hush: number;
}

/** Seconds: the canopy goes up, they are in the seat, it has come down, and they are strapped in. */
const [OPEN, SEATED, SHUT, ENTER] = [0.75, 1.25, 1.5, 2.3];
/** Seconds from the moment that it is down on one knee until they stand beside it. */
const LEAVE = 1.15;
/** And the longest that anybody waits for that knee. */
const KNEEL = 3.4;
/** Below this it saves what is left: slower, with dimmer lamps. */
const RESERVE = 0.1;
const THRIFT = { speed: 0.72, drain: 0.45, light: 0.65 } as const;
const RESTART = 0.03;
const LOW = 0.2;
/** Charge that both lamps take in a second. */
const LAMPS = 0.045;
/** Metres short of its limit at which the sphere begins to complain. */
const MARGIN = 8;
/** Seconds for which both keys are held before the ballast goes. */
const BALLAST = 1.4;
/** Seconds after which one that floats begins to take water in. */
const VENTS = 0.45;
/** Metres per second at which a landing is heard as one. */
const LANDED = 5.4;
const VIEW = 420;
const SHOVE = 0.04;
/** How far ahead of the player a new one is put together. */
const AHEAD = 5.4;
/** Metres of open view at which both lamps burn at full power. Nearer to a wall they turn down. */
const OPEN_VIEW = 15;
/** How much lower than it looks both lamps point, as a slope. */
const DIPPED = 0.14;
/** Metres of water over its hips under which one that is read from a save must have been afloat. */
const AWASH = 1.2;
/** Radians to either side in which a wall is looked for too. */
const BESIDE = 0.4;
/** What carries in the water, and what looks right over it. */
const [SEA, AIR]: readonly [number, number] = [0xb4fff0, 0xffeccb];
/** Radians that the work may be away from the middle of the view before the eyes follow it. */
const LOOSE = 0.05;

/** Seconds for which a sound that comes again needs no more words. */
const WORDLESS = 14;
const spokenOf = new Set(['atlas_cut', 'atlas_break', 'atlas_claw']);

const DOWN: Vec3 = [0, -1, 0];
const UNIT = new Vector3(1, 1, 1);
/** Metres that its own frame lies under the ground while it is down on one knee. */
const SUNK = FRAME.hip - KNEELING;
/** Where somebody can step out to: in front of it first, then to the sides and behind. */
const steps: readonly Vec3[] = [
  [0.5, SUNK, -2.5],
  [2.5, SUNK, -0.9],
  [-2.5, SUNK, -0.9],
  [2.4, SUNK, 1.6],
  [-2.4, SUNK, 1.6],
  [0, SUNK, 3.1],
];
/** And onto its shoulders when there is no room anywhere else. */
const ROOF: Vec3 = [0, 4.75, 0.3];
const TOP: Vec3 = [0, 4.95, 0.45];
/** In front of the open canopy. */
const DOOR = new Vector3(0, EYE.y + 0.15, -1.5);

const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
const quiet: Pilot = {
  ...{ forward: 0, right: 0, rise: false, drop: false, fast: false, quiet: false },
  ...{ yaw: 0, pitch: 0, work: null, grasp: null },
};

/** The player's walking suits in the world: climbing in, walking, working, and all that wears them. */
export class Atlases extends Cab<Walker> implements GameSystem, AirPocket {
  readonly id = 'atlases';
  readonly order = SYSTEM_ORDER.gameplay + 2;
  readonly craft = 'atlas';
  // Its cockpit. Between the arms and the legs there is room for a fish.
  protected readonly bulk = [
    {
      at: atlasPlaces.ball,
      half: [1, 1, 1].map((r) => r * (atlasPlaces.within + 0.1)) as unknown as Vec3,
    },
  ];
  private paint: AtlasPaint | null = null;
  private lamps: Headlights | null = null;
  private beacons: Beacons | null = null;
  private arms: AtlasArms | null = null;

  /** They sit in it, with the canopy over them. */
  private seated = false;
  /** Seconds since it went down on its knee to let them out, or -1. */
  private down = -1;
  /** Where the pilot looks: heading and pitch. */
  private readonly gaze: [number, number] = [0, 0];
  private creak = 0;
  private alarm = 0;
  /** Seconds that both keys for the ballast have been held. */
  private letting = 0;
  /** And that the one that lets it down has been held alone, once the ballast is gone. */
  private venting = 0;
  private jolted = 0;
  private servo = 0;
  private welcomed = false;
  /** Whether this pilot has been up a wall, and whether one stands in front of them until then. */
  private climbed = false;
  private facing = false;
  private glance = 0;

  constructor(
    root: HTMLElement,
    interactions: ConstructorParameters<typeof Cab>[1],
    kit: Expedition,
    yard: Yard,
    /** Everything in the world that its arms can take something from. */
    private readonly finders: readonly Finder[] = [],
  ) {
    super(root, interactions, kit, yard);
  }

  override init(services: GameServices): void {
    super.init(services);
    const { bus, render, world } = services;
    this.beacons = new Beacons(render);
    const release = world.addAirPocket?.(this);
    if (release) this.off.push(release);
    this.off.push(
      bus.on('save:loaded', () => {
        this.resume();
      }),
      bus.on('debug:teleport-requested', ({ position: [x, y, z] }) => {
        const { held } = this;
        if (!held || !this.seated) return;
        const { motion } = held;
        this.euler.set(0, motion.heading, 0, 'YXZ');
        this.put(held, {
          position: [x, y + 0.1, z],
          turn: this.turn.setFromEuler(this.euler).toArray(),
        });
        held.placed = false;
        held.looked = 0;
        this.note(this.vessel, motion);
      }),
    );
    // A game that continues at boot was read before anything here was listening.
    this.resume();
  }

  // ------------------------------------------------------------------------------- Asked by others

  override get inside(): boolean {
    return this.phase !== 'none' && this.seated;
  }
  override get driving(): boolean {
    return this.inside;
  }
  /** The middle of it, and not its soles. */
  override get hullAt(): Vec3 | null {
    const { held } = this;
    return held && this.inside && !held.motion.asleep ? held.motion.hip.toArray() : null;
  }
  readonly outside = (): Outside | null => {
    const { held } = this;
    return held && this.phase === 'aboard' ? held.outside : null;
  };
  readonly beam = (): Beam | null => {
    const { vessel, held } = this;
    if (!vessel || !held || !this.inside) return null;
    const { lamp } = this;
    const wet = held.motion.depth > 0.5;
    lamp.on = vessel.lights && this.live(vessel);
    lamp.tint = wet ? SEA : AIR;
    lamp.power = (wet ? 1.35 : 1.3 - 1.2 * (this.services?.sky?.daylight ?? 1)) * this.glow;
    lamp.metres = vessel.traits.lightMetres * (vessel.charge < RESERVE ? THRIFT.light : 1);
    return lamp;
  };
  /** How far the lamps are turned up, from 0 to 1. */
  private glow = 1;
  /** What the lamps last found to the right, ahead and to the left, as parts of an open view. */
  private readonly looks = [1, 1, 1];
  private turnOf = 0;
  private readonly lamp = {
    on: false,
    power: 1,
    tint: SEA,
    metres: 0,
    position: new Vector3(),
    direction: new Vector3(0, 0, -1),
  };

  shoved(): void {
    const { vessel } = this;
    if (!vessel || !this.inside || vessel.broken) return;
    vessel.hull = Math.max(Math.min(vessel.hull, 0.12), vessel.hull - SHOVE * vessel.traits.wear);
    this.cue('hull_bump');
    this.notify('Something shoved the frame. Leave it some room.');
  }

  // -------------------------------------------------------------------------------- Scene

  protected override over({ motion }: Walker): number {
    return -SUNK * motion.bow;
  }

  protected dress(vessel: Vessel, { view }: Walker): void {
    view.fit(vessel.bays);
  }

  protected raise(services: GameServices, vessel: Vessel): Walker {
    this.paint ??= new AtlasPaint(() => this.kit.wornIn('body')?.id);
    const motion = new Atlas(this.land);
    motion.place(this.poseOf(vessel));
    const placed = motion.mode === 'kneel';
    motion.asleep = true;
    const view = new AtlasView(services.render, this.paint);
    return {
      ...idle(motion),
      ...{ motion, view, placed, canopy: 0, looked: 0, lit: false, hush: 0 },
      outside: {
        ...{ position: view.root.position, turn: view.root.quaternion },
        ...{ back: 8.6, up: 4.7, look: 2.5, aims: true },
      },
      shade: new GroundShade(services.render, [1.35, 3.6, 1.2]),
      sound: motion.capture(),
    };
  }

  /** Its front is the way in. Everything behind the pilot's back is the hold. */
  protected fix(services: GameServices, vessel: Vessel, machine: Walker): void {
    const id = this.name(vessel);
    const box = (name: string, at: Vec3, half: Vec3) => {
      this.wall(services, machine, machine.motion, name, at, half);
    };
    box(id, [0, 3.35, -0.62], [1.2, 1.15, 0.62]);
    box(`${id}_hull`, [0, 3.35, 0.72], [1.35, 1.35, 0.68]);
    for (const side of [-1, 1]) {
      box(id, [side * 1.62, 2.9, -0.45], [0.42, 1.2, 0.8]);
      box(id, [side * 0.8, 1.62, -0.55], [0.5, 0.66, 0.85]);
      box(`${id}_hull`, [side * 0.8, 1.5, 0.95], [0.5, 0.56, 0.75]);
    }
    this.label(machine.off, id, () => {
      const name = nameplate(vessel);
      return { text: `Climb into the ${name}`, name };
    });
    this.label(machine.off, `${id}_hull`, () => this.hullLabel(vessel));
  }

  /** Everything follows the save that was just read, with the player where they were in it. */
  private resume(): void {
    this.arms?.release(null);
    const vessel = this.restore();
    const { held } = this;
    if (!vessel || !held) return;
    this.take();
    this.seated = true;
    held.placed = false;
    this.gaze[0] = vessel.heading;
    this.helpFor = HELP;
  }
  /** Nobody is in it any more, or somebody else is about to be. */
  private take(): void {
    const { services, vessel } = this;
    if (!services || !vessel) return;
    this.spent = vessel.charge < 0.005;
    this.warned.clear();
    this.down = -1;
    this.letting = this.venting = 0;
    const spread = Math.abs(atlasPlaces.lamp[0]);
    this.lamps ??= new Headlights(services.render, [
      [-spread, 0, 0],
      [spread, 0, 0],
    ]);
    this.arms ??= new AtlasArms(services.render, this.finders, {
      cue: (name, at) => {
        if (spokenOf.has(name)) this.call(name, at);
        else this.cue(name, at);
      },
      stow: (from) => {
        this.stow(from);
      },
    });
  }

  /** The claw has let go over the basket. */
  private stow(vessel: Vessel): void {
    if (!vessel.claw.length) return;
    const { claw } = vessel;
    // Somebody may have filled the hold while it was on its way there.
    if (!this.kit.gather(claw, vessel.cargo) && !this.kit.gather(claw)) return;
    vessel.claw = [];
    this.cue('item_gained');
  }

  protected used(): void {
    // Its front and its back are all there is to use.
  }

  // -------------------------------------------------------------------------- In and out

  board(vessel: Vessel): void {
    const { services } = this;
    if (!services || this.phase !== 'none') return;
    this.enter(services, vessel);
    this.take();
    this.gaze[0] = this.held?.motion.heading ?? 0;
    this.gaze[1] = 0;
    this.changed();
    this.call('atlas_canopy_open', vessel.position);
  }

  /** Down on one knee, for as long as the pilot can live outside and there is ground to kneel on. */
  private leave(motion: Atlas): void {
    const rated = this.services?.survival?.rated ?? Infinity;
    const { mode } = motion;
    const why =
      mode === 'float' && motion.depth < 3
        ? null
        : mode !== 'stand' && mode !== 'walk'
          ? mode === 'float'
            ? 'It is on its way up. Wait until it is there.'
            : 'It needs firm ground under both feet first.'
          : motion.depth > rated
            ? `Too deep to get out. The suit you wear can bear ${String(Math.round(rated))} metres.`
            : null;
    if (why) {
      this.cue('denied');
      this.notify(why);
      return;
    }
    this.phase = 'leaving';
    this.age = 0;
    this.down = -1;
    if (this.vessel) this.arms?.release(this.vessel);
    if (mode !== 'float') this.call('atlas_kneel');
  }

  protected override empty(): void {
    this.arms?.release(this.vessel);
    this.seated = false;
    this.down = -1;
    this.lamps?.update(0, this.at, this.lie);
    super.empty();
  }

  /** Finish leaving, after the controller's own step. It may not be moved from inside one. */
  private stepOut(services: GameServices, vessel: Vessel, { motion }: Walker): void {
    vessel.piloted = false;
    let [feet, yaw] = this.clearSpot(services, motion, motion.heading, steps, ROOF, 3.2);
    if (motion.light && motion.depth > 0.5) {
      // Into the water beside it, near enough to climb back in.
      const { x, y, z } = this.spot
        .set(0, 2.6, -2.3)
        .applyQuaternion(motion.turn)
        .add(motion.position);
      [feet, yaw] = [[x, y, z], motion.heading];
    }
    this.empty();
    this.changed();
    this.yard.setDown(feet, yaw);
    this.tell(vessel, 'left');
    this.checkpoint();
    this.call('atlas_canopy_shut', vessel.position);
  }

  // ------------------------------------------------------------------------------- Motion

  protected readonly through = SEATED;

  readonly ride = (): Ride | null => (this.phase === 'none' ? null : this.carrier);
  private readonly carrier: Ride = {
    step: (dt, yaw, pitch) => this.step(dt, yaw, pitch),
  };

  private readonly pilot: { -readonly [K in keyof Pilot]: Pilot[K] } = { ...quiet };
  private readonly eye = new Vector3();
  private readonly settling = new SettleIn();
  private step(dt: number, yaw: number, pitch: number): Seat {
    const { services, vessel, held } = this;
    if (!services || !vessel || !held) throw new Error('No craft to ride');
    this.age += dt;
    const { motion } = held;
    if (this.phase === 'entering') {
      if (!this.seated && this.age >= SEATED) {
        this.seated = true;
        vessel.piloted = true;
        [yaw, pitch] = [motion.heading, 0];
      }
      if (this.age >= ENTER) {
        this.phase = 'aboard';
        this.helpFor = HELP;
        this.tell(vessel, 'boarded');
        this.checkpoint();
        this.cue('atlas_servo');
        this.welcome();
      }
    }
    // They let themselves down into the seat, and look up as the sphere closes.
    const sinks = this.seated && this.phase === 'entering' && !this.yard.still();
    const [down, nod] = this.settling.step(sinks ? (this.age - SEATED) / (ENTER - SEATED) : 1);
    pitch += nod;
    // And push themselves up out of it again, as soon as it is open.
    const rises = this.phase === 'leaving' && this.down > 0 && !this.yard.still();
    const up = rises ? 0.3 * smooth(Math.min(1, this.down / LEAVE)) : down;
    const aboard = this.phase === 'aboard';
    if (aboard) [yaw, pitch] = this.follow(motion, yaw, pitch, dt);
    this.gaze[0] = yaw;
    this.gaze[1] = pitch;
    if (this.settle(services, held, dt))
      this.walk(vessel, held, dt, aboard ? this.steer(services, vessel, motion, dt) : null);
    if (!this.seated) {
      const door = this.spot.copy(DOOR).applyQuaternion(motion.turn).add(motion.position);
      return this.approach(door, yaw, pitch);
    }
    const still = this.yard.still();
    motion.eye(this.eye);
    this.euler.setFromQuaternion(motion.turn, 'YXZ');
    return {
      eye: [this.eye.x, this.eye.y + up, this.eye.z],
      yaw,
      pitch,
      roll: still ? 0 : this.euler.z * 0.3,
      stale: !this.live(vessel),
    };
  }
  private welcome(): void {
    if (this.welcomed) return;
    this.welcomed = true;
    this.notify(
      `Walk against a wall to climb it. Hold ${this.key('use_equipment')} to cut whatever you look at.`,
    );
  }

  /** The pilot's eyes stay on the work while the suit bends down to it. */
  private follow(motion: Atlas, yaw: number, pitch: number, dt: number): [number, number] {
    const at = this.arms?.gaze;
    if (!at) return [yaw, pitch];
    const { x, y, z } = this.spot.copy(at).sub(motion.eye(this.eye));
    const aside = wrap(Math.atan2(-x, -z) - yaw);
    const over = Math.atan2(y, Math.hypot(x, z)) - pitch;
    const off = Math.hypot(aside, over);
    if (off <= LOOSE || off > 1.2) return [yaw, pitch];
    const pull = ((off - LOOSE) / off) * (1 - Math.exp(-3 * dt));
    return [yaw + aside * pull, pitch + over * pull];
  }

  /** What the pilot asks for on this step. */
  private steer(services: GameServices, vessel: Vessel, motion: Atlas, dt: number): Pilot {
    const { input } = services;
    const { pilot, arms, gaze } = this;
    const down = (action: InputAction) => input.amount(action);
    pilot.forward = down('move_forward') - down('move_back');
    pilot.right = down('move_right') - down('move_left');
    pilot.rise = input.isDown('jump');
    pilot.drop = input.isDown('crouch') || input.isDown('swim_down');
    pilot.fast = input.isDown('sprint') && vessel.charge > RESERVE;
    pilot.quiet = input.isDown('quiet');
    pilot.yaw = gaze[0];
    pilot.pitch = gaze[1];
    this.ballast(vessel, motion, dt);
    if (!arms) return pilot;
    arms.step(dt, vessel, motion, input.isDown('use_equipment'), this.live(vessel));
    if (arms.leads && !pilot.forward && !pilot.right) {
      const { x, z } = arms.lead;
      const [sin, cos] = [Math.sin(pilot.yaw), Math.cos(pilot.yaw)];
      pilot.forward = -x * sin - z * cos;
      pilot.right = x * cos - z * sin;
      pilot.fast = false;
    }
    pilot.work = arms.work;
    pilot.grasp = arms.grasp;
    return pilot;
  }

  /** Up and down at once: that is no way to go, so it is how the ballast is let go. */
  private ballast(vessel: Vessel, motion: Atlas, dt: number): void {
    const { rise, drop } = this.pilot;
    // Without it the way down is slow. Under a roof of rock there may be no other way out.
    this.venting = motion.light && drop && !rise ? this.venting + dt : 0;
    if (motion.light && this.venting < VENTS) this.pilot.drop = false;
    this.letting = rise && drop && motion.depth > 1.2 && !motion.light ? this.letting + dt : 0;
    if (this.letting < BALLAST) return;
    this.pilot.rise = this.pilot.drop = false;
    this.rises(vessel, motion);
  }
  private rises(vessel: Vessel, motion: Atlas): void {
    this.letting = 0;
    this.arms?.release(vessel);
    motion.surface();
    this.call('atlas_ballast');
    this.warn(
      'ballast',
      !vessel.broken,
      false,
      `It floats up from here. Hold ${this.key('crouch')} to take water in and go down again.`,
    );
  }

  /**
   * One that was read from a save, or moved, waits for the land to come in under it. True as soon
   * as it stands on something, hangs on something, or floats.
   */
  private settle({ world, physics }: GameServices, machine: Walker, dt: number): boolean {
    if (machine.placed) return true;
    const { motion } = machine;
    const { x, y, z } = motion.position;
    if (world.heightAt(x, z) === null && machine.looked < 20) return false;
    machine.looked += dt;
    const near = physics.raycast([x, y + 2.4, z], DOWN, 4.4, ['terrain', 'static']);
    const manned = machine === this.held;
    if (!near && machine.looked < (manned ? 0.5 : 4)) return false;
    machine.placed = true;
    this.put(machine, motion.capture(), manned);
    // Nobody left it in the middle of the water. It can only have been afloat.
    if (motion.mode === 'sink' && (!manned || motion.depth < AWASH)) motion.surface();
    else if (manned || motion.mode === 'kneel') motion.asleep = !manned;
    else motion.asleep = true;
    if (!manned) this.changed();
    return true;
  }
  private put({ motion, was }: Walker, pose: Pose, manned = true): void {
    motion.place(pose, manned);
    was.at.copy(motion.position);
    was.turn.copy(motion.turn);
  }

  /** One step, and what it costs. True once it has come to rest. */
  private walk(vessel: Vessel, machine: Walker, dt: number, pilot: Pilot | null): boolean {
    const { motion, was } = machine;
    was.at.copy(motion.position);
    was.turn.copy(motion.turn);
    const manned = vessel === this.vessel && this.inside;
    if (manned) {
      if (vessel.power.charge <= 0) this.spent = true;
      else if (vessel.charge > RESTART) this.spent = false;
    }
    // From the seat its stride is felt less than it is seen from outside.
    motion.calm = !manned || this.yard.away?.() ? 0 : this.yard.still() ? 0.95 : 0.5;
    const powered = this.live(vessel);
    const thrift = powered && vessel.charge < RESERVE;
    const { traits } = vessel;
    const used = motion.step(
      dt,
      pilot,
      thrift
        ? { ...traits, speed: traits.speed * THRIFT.speed, drain: traits.drain * THRIFT.drain }
        : traits,
      { powered, sound: !vessel.broken },
    );
    const lights = manned && vessel.lights && powered ? LAMPS * (thrift ? THRIFT.light : 1) : 0;
    vessel.power.charge = Math.max(0, vessel.power.charge - used - lights * dt);
    machine.flow += (-(used / dt + lights) - machine.flow) * Math.min(1, 2 * dt);
    this.hear(machine, dt);
    this.hurt(vessel, motion);
    if (manned) this.strain(vessel, motion, dt);
    // Afloat with nobody in it there is nothing left to work out.
    if (!manned && motion.light && motion.speed < 0.05 && motion.depth < 2.4) motion.asleep = true;
    this.rescue(machine);
    this.note(vessel, motion);
    return motion.asleep;
  }

  /** The first of a kind in a while is put into words. The rest of them are only heard. */
  private call(name: string, at: Vec3 | null = null): void {
    const now = this.services?.clock.elapsed ?? 0;
    const again = now - (this.called.get(name) ?? -Infinity) < WORDLESS;
    this.called.set(name, now);
    this.cue(again ? `${name}_on` : name, at);
  }
  private readonly called = new Map<string, number>();

  /** Everything that touches something can be heard, from the seat as well. */
  private hear(machine: Walker, dt: number): void {
    const { motion } = machine;
    this.jolted -= dt;
    this.servo -= dt;
    machine.hush -= dt;
    const landed = motion.knock > LANDED && this.jolted <= 0;
    if (landed) {
      this.jolted = 0.7;
      this.call('atlas_land', motion.position.toArray());
    } else
      for (const { at, wet, water } of motion.footfalls)
        this.cue(wet || water > 0 ? 'atlas_step_wet' : 'atlas_step', at);
    for (const hand of motion.arms) {
      if (hand.task !== 'hold' || !hand.down || hand.was.equals(hand.at)) continue;
      this.call('atlas_grip', hand.at.toArray());
    }
    const lit = motion.jets > 0.05;
    if (lit && !machine.lit && machine.hush <= 0) {
      machine.hush = 1.1;
      this.call('atlas_jets', motion.position.toArray());
    }
    machine.lit = lit;
    // Its waist and its shoulders are the only motors that can be told apart from the rest.
    if (this.servo > 0 || motion.asleep || motion.speed > 0.6) return;
    if (Math.abs(wrap(this.gaze[0] - motion.heading)) < 0.5 || !this.inside) return;
    this.servo = 1.4;
    this.cue('atlas_servo');
  }

  private hurt(vessel: Vessel, motion: Atlas): void {
    if (motion.harm <= 0 || vessel.broken) return;
    const left = vessel.hull - motion.harm;
    vessel.hull = Math.max(0, left);
    if (left <= 0) this.breaks(vessel, motion);
    else
      this.warn(
        'fall',
        true,
        false,
        this.live(vessel)
          ? `That hurt the frame. Hold ${this.key('jump')} on the way down to land softly.`
          : 'That hurt the frame. The jets need a charged cell to catch a fall.',
      );
  }
  private breaks(vessel: Vessel, motion: Atlas): void {
    const wet = motion.depth > 1.2;
    this.cue('hull_breach');
    this.notify(
      wet
        ? `The ${vessel.name}'s frame has given way. It drops its ballast and goes up.`
        : `The ${vessel.name}'s frame has given way. It still limps. Seal paste on its back mends it.`,
    );
    this.tell(vessel, 'disabled');
    if (wet) this.rises(vessel, motion);
  }
  /** Pressure works on the sphere, and the sphere says so well before it gives. */
  private strain(vessel: Vessel, motion: Atlas, dt: number): void {
    const { traits } = vessel;
    const over = motion.depth - traits.depth;
    this.creak -= dt;
    if (over > -MARGIN && this.creak <= 0) {
      this.creak = over > 0 ? 1.4 : 5.5;
      this.cue('hull_creak');
    }
    if (vessel.broken) {
      // It does not go down again before it is mended.
      if (motion.depth > 3 && !motion.light) this.rises(vessel, motion);
      return;
    }
    if (over <= 0) return;
    const left = vessel.hull - crushing(motion.depth, traits.depth) * traits.wear * dt;
    vessel.hull = Math.max(0, left);
    if (left <= 0) this.breaks(vessel, motion);
  }

  /** Nothing should ever fall through the land. If it does, it is put back on top of it. */
  private rescue(machine: Walker): void {
    const { motion } = machine;
    const { x, y, z } = motion.position;
    if (motion.velocity.y > -9 || this.land.ray([x, y + 1, z], DOWN, 200)) return;
    this.put(machine, this.stand(x, z, motion.heading) ?? machine.sound, machine === this.held);
  }

  fixedUpdate(dt: number): void {
    const { services, vessel, held } = this;
    if (!services || services.clock.paused) return;
    if (vessel && held && this.phase === 'leaving' && this.down >= LEAVE)
      this.stepOut(services, vessel, held);
    // One that somebody has just left still has to come to rest.
    for (const [other, machine] of this.machines) {
      if (other === this.vessel || !this.settle(services, machine, dt)) continue;
      if (machine.motion.asleep) continue;
      if (services.world.heightAt(other.position[0], other.position[2]) === null) continue;
      if (!this.walk(other, machine, dt, null)) continue;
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
  sample([x, y, z]: Vec3): AirSample | null {
    const { vessel, held } = this;
    if (!vessel || !held || !this.inside) return null;
    const { position, turn } = held.motion;
    const ball = this.inner.set(...atlasPlaces.ball).applyQuaternion(turn);
    // The view is drawn up to one step behind the suit. Allow for the fastest of falls.
    if (ball.add(position).distanceTo(this.eye.set(x, y, z)) > atlasPlaces.within + 0.35)
      return null;
    this.air.stale = !this.live(vessel);
    return this.air;
  }
  private readonly inner = new Vector3();

  // ------------------------------------------------------------------------------- Frames

  private readonly at = new Vector3();
  private readonly lie = new Quaternion();
  private readonly aimed = new Quaternion();
  private readonly box = new Matrix4();
  /** The inside of the ball, as a box that fits round it. */
  private readonly walls = new Matrix4()
    .makeScale(atlasPlaces.within, atlasPlaces.within, atlasPlaces.within)
    .setPosition(...atlasPlaces.ball);

  update(dt: number, alpha: number): void {
    const { services } = this;
    if (!services || services.clock.paused) return;
    const { clock, render, sky } = services;
    const still = this.yard.still();
    const daylight = sky?.daylight ?? 1;
    const { vessel, held, arms } = this;
    this.feed(services, dt, daylight);
    if (vessel && held && this.phase !== 'none') this.controls(services, vessel, held, dt);
    const away = this.yard.away?.() ?? 0;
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
      const goal = mine && this.opens() ? 1 : 0;
      machine.canopy = still
        ? goal
        : goal > machine.canopy
          ? Math.min(goal, machine.canopy + dt / OPEN)
          : Math.max(goal, machine.canopy - dt / OPEN);
      if (!view.root.visible && !mine) {
        machine.shade.hide();
        continue;
      }
      view.pose(at, lie);
      this.cast(services, machine, far, dt);
      const seated = mine && this.inside;
      const { pilot } = this;
      const drives = seated && this.phase === 'aboard';
      view.update(dt, {
        suit: motion,
        alpha,
        live: this.live(other),
        lights: seated && other.lights,
        canopy: machine.canopy,
        driven: seated,
        inside: seated && away === 0,
        gaze: render.camera.quaternion,
        daylight,
        far,
        still,
        forward: drives ? pilot.forward : 0,
        right: drives ? pilot.right : 0,
        jets: motion.jets,
        working: (mine && arms?.working) || 0,
        holding: mine && !!arms?.holding,
        ...(seated && { yaw: this.gaze[0], pitch: this.gaze[1] }),
        readings: seated ? this.readings(other, machine) : null,
      });
      if (!mine) continue;
      arms?.draw(motion, alpha, at, lie);
      this.aboardFrame(services, other, machine, at, lie, dt, daylight, away > 0);
    }
    this.beacons?.show(this.parked(TOP), clock.elapsed, still);
  }

  /** The canopy goes up to let them in, comes down over them, and goes up again at the end. */
  private opens(): boolean {
    return (
      (this.phase === 'entering' && this.age < SHUT) || (this.phase === 'leaving' && this.down >= 0)
    );
  }

  /**
   * How far the lamps may be turned up, from 0 to 1. One look a step is enough, straight ahead and
   * to either side in turn: a wall beside them glares as badly as one in front.
   */
  private clearing(from: Vector3, way: Vector3): number {
    const { looks } = this;
    this.turnOf = (this.turnOf + 1) % looks.length;
    const [cos, sin] = [Math.cos(BESIDE * (this.turnOf - 1)), Math.sin(BESIDE * (this.turnOf - 1))];
    const seen = this.land.ray(
      from.toArray(),
      [way.x * cos + way.z * sin, way.y, way.z * cos - way.x * sin],
      OPEN_VIEW,
    );
    looks[this.turnOf] = (seen?.distance ?? OPEN_VIEW) / OPEN_VIEW;
    const [right = 1, ahead = 1, left = 1] = looks;
    return Math.max(0.07, Math.min(ahead ** 1.3, Math.min(left, right) ** 0.45));
  }

  /** What only the suit that somebody is in has: its beams, and a cockpit that keeps water out. */
  private aboardFrame(
    { render, sky }: GameServices,
    vessel: Vessel,
    { motion, view }: Walker,
    at: Vector3,
    lie: Quaternion,
    dt: number,
    daylight: number,
    away: boolean,
  ): void {
    const { lamp, aimed } = this;
    view.beam(lamp.position, lamp.direction);
    // From this high up a level beam would go over the ground and never find it.
    lamp.direction.y -= DIPPED;
    lamp.direction.normalize();
    const room = this.clearing(lamp.position, lamp.direction);
    this.glow += (room - this.glow) * (1 - Math.exp(-4 * dt));
    this.euler.set(
      Math.asin(Math.max(-1, Math.min(1, lamp.direction.y))),
      Math.atan2(-lamp.direction.x, -lamp.direction.z),
      0,
      'YXZ',
    );
    aimed.setFromEuler(this.euler);
    const { depth } = motion;
    let haze = 0;
    if (this.inside && vessel.lights && this.live(vessel)) {
      const damp = Math.max(sky?.mist ?? 0, (sky?.rain ?? 0) * 0.6);
      haze = depth > 0.6 ? Math.min(1, 0.3 + depth * 0.02) : (1 - daylight) * (0.25 + 0.6 * damp);
      // From the side a beam is easier to see than along it.
      if (!away) haze *= 0.12;
      haze *= this.glow;
    }
    this.lamps?.update(haze, lamp.position, aimed);
    render.setDryRoom?.(
      this.inside && depth > 0
        ? this.box.compose(at, lie, UNIT).multiply(this.walls).invert()
        : null,
    );
  }

  private readonly look = new Vector3();
  private readonly open = (from: Vector3, to: Vector3, slack: number): boolean => {
    const way = this.inner.subVectors(to, from);
    const far = way.length();
    const hit = this.land.ray(from.toArray(), way.divideScalar(far || 1).toArray(), far);
    return !hit || hit.distance > far - slack;
  };

  private controls(services: GameServices, vessel: Vessel, machine: Walker, dt: number): void {
    const { input, render } = services;
    const { motion } = machine;
    const { arms } = this;
    const live = this.live(vessel);
    if (this.phase === 'aboard') {
      if (input.wasPressed('interact')) this.leave(motion);
      if (input.wasPressed('lamp')) {
        vessel.lights = !vessel.lights;
        this.cue('helm_switch');
      }
      render.camera.getWorldDirection(this.look);
      arms?.look(render.camera.position, this.look, motion, this.open);
      if (input.wasPressed('use_equipment')) arms?.tap(vessel, live);
      this.caution(vessel, motion, dt);
    }
    if (this.phase === 'leaving') {
      const knelt = motion.bow >= 1 || motion.light || this.age > KNEEL;
      if (this.down >= 0) this.down += dt;
      else if (knelt) {
        this.down = 0;
        this.call('atlas_canopy_open');
      }
      this.veil.set(this.down < 0 ? 0 : (this.down - LEAVE + 0.35) / 0.35);
    } else if (this.phase === 'entering') {
      this.veil.set(1 - Math.abs(this.age - SEATED) / 0.4);
      if (this.age >= SHUT && this.age - dt < SHUT) this.call('atlas_canopy_shut');
    } else this.veil.set(0);
    this.sound(motion.load, motion.noise);
    if (this.inside) this.enclose(true, live);
    this.report(this.inside ? this.gauges(vessel, motion) : null);
    this.teach(motion, dt);
    const job = arms ? spoken(arms.job(vessel, live)) : null;
    const wall = this.facing
      ? { action: 'move_forward' as const, text: 'Climb the wall', blocked: false }
      : null;
    this.prompt(
      dt,
      'Climb out',
      [
        ...(motion.climbing || this.facing ? [] : ([['move_forward', 'climbs walls']] as const)),
        ['jump', 'jets'],
        ['crouch', motion.climbing ? 'let go' : motion.light ? 'sink' : 'drop'],
        ['sprint', 'run'],
        ['quiet', 'quieter'],
        ['lamp', 'lights'],
      ],
      this.phase === 'aboard' ? (job ?? wall) : null,
    );
  }

  /** What it does best is said beside the first wall, until its pilot has been up one. */
  private teach(motion: Atlas, dt: number): void {
    if (this.climbed || this.phase !== 'aboard') {
      this.facing = false;
      return;
    }
    if (motion.climbing) {
      this.climbed = true;
      this.facing = false;
      // How to let go again.
      this.helpFor = HELP;
      return;
    }
    this.glance -= dt;
    if (this.glance > 0) return;
    this.glance = 0.25;
    this.facing = motion.climbable(this.look);
  }

  private caution(vessel: Vessel, motion: Atlas, dt: number): void {
    const { charge, traits } = vessel;
    const over = motion.depth - traits.depth;
    const both = `${this.key('jump')} and ${this.key('crouch')}`;
    this.warn(
      'low',
      charge < LOW && charge > RESERVE,
      charge > LOW + 0.1,
      'Cell low. Park it beside a home that has power, or fit a spare cell.',
    );
    this.warn(
      'reserve',
      charge < RESERVE && charge > 0 && !this.spent,
      charge > LOW,
      'On the reserve. It walks slower now, to get you home.',
    );
    this.warn(
      'flat',
      this.spent,
      !this.spent,
      motion.depth > 1.2
        ? `The cell is flat. It still walks and climbs. Hold ${both} together to drop the ballast and go up.`
        : 'The cell is flat. It still walks and climbs, on springs and on your own legs.',
    );
    this.warn(
      'depth',
      over > -MARGIN && !vessel.broken,
      over < -MARGIN - 6,
      `Close to its limit of ${String(Math.round(traits.depth))} metres.`,
    );
    this.warn(
      'edge',
      motion.halt === 'edge',
      motion.halt === null && motion.speed > 1,
      'Nothing past here is charted. Turn back.',
    );
    this.alarm -= dt;
    if (this.alarm > 0 || vessel.broken || over <= 0) return;
    this.alarm = 2.4;
    this.cue('helm_alarm');
  }

  private readings(vessel: Vessel, { motion, fed }: Walker): AtlasReadings {
    const over = motion.depth - vessel.traits.depth;
    const { mode } = motion;
    const alarm = vessel.broken || this.spent || over > -MARGIN || motion.halt !== null;
    const state = vessel.broken
      ? motion.light
        ? 'Frame broken · rising'
        : 'Frame broken · limping'
      : over > 0
        ? 'Too deep · go up'
        : this.spent
          ? 'Cell flat · by hand'
          : over > -MARGIN
            ? 'Near depth limit'
            : motion.halt === 'edge'
              ? 'End of the chart'
              : vessel.hull < 0.3
                ? 'Frame damaged'
                : vessel.charge < LOW
                  ? vessel.charge < RESERVE
                    ? 'On the reserve'
                    : 'Low charge'
                  : this.phase === 'leaving'
                    ? 'Kneeling'
                    : this.arms?.holding
                      ? 'Into the hold'
                      : this.arms?.working
                        ? 'Cutting'
                        : mode === 'float'
                          ? 'Afloat'
                          : mode === 'climb' || mode === 'haul'
                            ? 'Climbing'
                            : mode === 'air' || mode === 'sink'
                              ? motion.jets > 0.1
                                ? 'Jets'
                                : mode === 'air'
                                  ? 'In the air'
                                  : 'Sinking'
                              : fed && vessel.charge < 1
                                ? 'Charging from home'
                                : mode === 'walk'
                                  ? this.pilot.quiet
                                    ? 'Walking softly'
                                    : 'Walking'
                                  : 'Standing by';
    return {
      speed: motion.speed,
      depth: motion.depth,
      rated: vessel.traits.depth,
      charge: vessel.charge,
      hull: vessel.hull,
      heading: motion.heading,
      mode: state,
      alarm: alarm || vessel.charge < LOW || vessel.hull < 0.3,
    };
  }

  private gauges(vessel: Vessel, motion: Atlas): Instruments {
    const over = motion.depth - vessel.traits.depth;
    return {
      name: vessel.name,
      depth: Math.max(0, Math.floor(motion.depth)),
      rated: Math.round(vessel.traits.depth),
      // On land its depth would say nothing.
      ...(motion.depth <= 0 && { speed: Math.round(motion.speed) }),
      charge: Math.ceil(vessel.charge * 100) / 100,
      hull: Math.ceil(vessel.hull * 100) / 100,
      body: 'Frame',
      state: vessel.broken
        ? 'disabled'
        : this.spent
          ? 'flat'
          : over > -MARGIN
            ? 'pressure'
            : this.held?.fed && vessel.charge < 1
              ? 'charging'
              : this.pilot.quiet
                ? 'quiet'
                : 'ready',
    };
  }

  // ------------------------------------------------------------------------------ Slipway

  site(
    definition: VehicleDefinition,
    { eye, look }: { readonly eye: Vec3; readonly look: Vec3 },
  ): Launch {
    const { vessels } = this.kit.fleet;
    const heading = Math.atan2(-look[0], -look[2]);
    const [fx, fz] = [-Math.sin(heading), -Math.cos(heading)];
    // It faces whoever puts it together, so that they look into its window.
    const facing = wrap(heading + Math.PI);
    let pose: Pose | null = null;
    for (const [ahead, aside] of [
      [0, 0],
      [0.8, 0],
      [1.6, 0],
      [0.8, 1.1],
      [0.8, -1.1],
      [2.6, 0],
    ] as const) {
      const x = eye[0] + fx * (AHEAD + ahead) - fz * aside;
      const z = eye[2] + fz * (AHEAD + ahead) + fx * aside;
      pose = Atlas.rest(this.land, x, eye[1] + 1.8, z, facing, 7);
      if (pose) break;
    }
    const [x, z] = [eye[0] + fx * AHEAD, eye[2] + fz * AHEAD];
    const floor = this.services?.world.heightAt(x, z, eye[1] + 2) ?? eye[1] - 1.6;
    const at: Vec3 = pose?.position ?? [x, floor - SUNK, z];
    const problem =
      vessels.length >= FLEET_LIMIT
        ? 'Take one of your vehicles apart first.'
        : vessels.some(({ position: [px, , pz] }) => Math.hypot(px - at[0], pz - at[2]) < 5.2)
          ? 'Another vehicle is in the way.'
          : this.depthAt(at[0], at[1] + FRAME.hip, at[2]) > definition.depth
            ? 'It is too deep for it here.'
            : pose
              ? null
              : 'It needs flatter, open ground.';
    return { definition, at, heading: facing, tilt: [0, 0], problem };
  }
  stand(x: number, z: number, heading: number): Pose | null {
    const top = this.services?.world.heightAt(x, z) ?? null;
    return top === null ? null : Atlas.rest(this.land, x, top + 3, z, heading);
  }

  override dispose(): void {
    this.empty();
    this.clear();
    this.arms?.dispose();
    this.lamps?.dispose();
    this.beacons?.dispose();
    this.paint?.dispose();
    this.arms = this.lamps = this.beacons = this.paint = null;
    releaseAtlases();
    super.dispose();
  }
}

const spoken = (job: { readonly text: string; readonly blocked: boolean } | null) =>
  job && ({ action: 'use_equipment', ...job } as const);
