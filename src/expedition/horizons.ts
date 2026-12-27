import { makerAt, serveries } from './horizon-rooms';
import { Matrix4, Quaternion, Vector3 } from 'three';
import {
  SYSTEM_ORDER,
  type AirPocket,
  type AirSample,
  type EntityId,
  type GameServices,
  type GameSystem,
  type InputAction,
  type Ride,
  type Seat,
  type Stride,
  type Vec3,
  type VehicleDefinition,
} from '../contracts';
import { Anchorages, DIVES } from './anchorages';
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
  type Yard,
} from './cab';
import type { Lookout, Outside } from './chase-view';
import type { Expedition } from './expedition';
import { FLEET_LIMIT, type Berth, type Launch, type Vessel } from './fleet';
import { Horizon, type Helm, type Sea, type VoyageTraits, type Works } from './horizon';
import { HorizonBay } from './horizon-bay';
import { Decor } from './horizon-decor';
import { Course, type Landfall } from './horizon-course';
import { aboardFrom, doorways, furnished, SAIL_DOOR } from './horizon-fittings';
import { beamAt, horizonParts, releaseHorizon } from './horizon-model';
import {
  BESIDE,
  bodies,
  CEILING,
  DECK,
  EYE,
  FLOOR,
  GANGWAY,
  HAWSE,
  KEEL,
  LADDER_FOOT,
  LADDER_HEAD,
  OPEN_BESIDE,
  OPEN_EYE,
  place,
  POOLSIDE,
  seams,
  spots,
  TOP,
} from './horizon-plan';
import type { HorizonReadings } from './horizon-screen';
import { HorizonPaint, HorizonView, type DoorName, type HorizonFrame } from './horizon-view';
import {
  HorizonWorks,
  MENDS,
  SWAMPED,
  Telegraph,
  type Circuit,
  type Fitness,
} from './horizon-works';
import { crushing } from './manta';
import { nameplate } from './nameplate';
import { Reserve } from './reserve';
import { SeaRelief } from './sea-relief';
import type { Pose } from './strider';
import type { Plate } from './printer';
import { fabricatorSite, type Site } from './wall-projector';
import type { Bed } from './waking';

/** Things aboard her that other parts of the game know how to run. */
export type Bench = 'galley' | 'bench' | 'laboratory';
/** What only the rest of the game can do for a vessel that is a home. */
export interface Shipyard extends Yard {
  /** Show the stages that she is built in, and what the next one takes. */
  refit(vessel: Vessel): void;
  /** Choose something to put in one of her places. */
  furnish(vessel: Vessel, spot: number): void;
  work(vessel: Vessel, at: Bench): void;
  journal(): void;
  /** Take the controls of something that is held in her bay. */
  fly(vessel: Vessel): void;
  /** Something was taken hold of in her bay, and is not a thing on its own any more. */
  taken?(): void;
  /** The outside camera that the picture comes from, by name. */
  watching?(): string | null;
}

type Loose<T> = { -readonly [K in keyof T]: T[K] };

/** One of them as she lies in the world. */
interface Ship extends Machine {
  readonly motion: Horizon;
  readonly view: HorizonView;
  readonly works: HorizonWorks;
  readonly bay: HorizonBay;
  /** What somebody has put up in her, made once anybody is near enough to see it. */
  decor: Decor | null;
  readonly outside: Loose<Outside>;
  /** What she can do just now, with all that is wrong with her. */
  readonly traits: Loose<VoyageTraits>;
  readonly doors: Record<DoorName, number>;
  hatch: number;
  /** The land round her has come in since she was read from a save, and she lies clear of it. */
  placed: boolean;
  looked: number;
  /** Seconds that she has lain still with nobody aboard. */
  resting: number;
  /** How much she is seen to stir on the swell while nothing about her is worked out, 0 to 1. */
  bob: number;
  readonly speed: Vector3;
  readonly pushed: Vector3;
  /** Metres of water that were over her deck a step ago. */
  sunk: number;
  /** Seconds since the last time that anything about her was drawn anew. */
  unseen: number;
}

/** Where somebody lies and sits up in it, on the plan of the room, and the ways to its foot and out. */
const BED: Bed = {
  lying: place([-1.95, 0.02, -3.2]),
  sitting: place([-1.55, 0.56, -3.08]),
  foot: place([1, 0, 0]),
  room: place([0, 0, 1]),
};
/** Seconds to climb aboard, half of it before they are there, and the same for getting off. */
const ENTER = 1.2;
const LEAVE = 0.9;
/** Seconds on the ladder. */
const CLIMB = 0.9;
/** Below this she saves what is left. */
const RESERVE = 0.1;
const THRIFT = { speed: 0.6, drain: 0.45 } as const;
const RESTART = 0.02;
const LOW = 0.2;
/** Charge that one spare cell of the size somebody carries puts into hers. */
const SPARE_CELL = 120;
/** Metres a second at which she counts as lying still. */
const AT_REST = 0.5;
/** Metres of water over her deck short of what she is rated for at which the hull speaks up. */
const MARGIN = 10;
/** Metres past which she is only a place on the chart, and past which nobody sees her. */
const FAR = 400;
const VIEW = 620;
/** Radians off her stern that she is seen from while she goes straight, and at most in a turn. */
const QUARTER = 0.34;
const FLANK = 0.8;
/** Metres from which nobody can make out what stands behind her windows. */
const NEAR = 60;
/** Metres from which it is no loss that her flag and the foam round her move by fits and starts. */
const CLOSE = 90;
/** Metres of water under her keel that a Manta needs to come and go. */
const UNDER = 3.6;
/** Metres of water under her keel past which nothing on the bottom reaches her. */
const TALLEST = 12;
const BUNK_MINUTES = 12;
/** Seconds that a stage takes when the plans do not say. */
const STAGE = 25;
/** Seconds for which the horn is heard by whatever has ears. */
const HORN = 2.4;
/** Seconds for which an order to the engines is shown to somebody in the seat. */
const SHOWN = 2.6;
const TAPES = 3;
const TAPE_SECONDS = 15;
const WORDLESS = 16;
const SHOVE = 0.015;

const furnishings = spots.map((_, i) => i);
/** Nobody walks while they are on the ladder. */
const standing: Stride = { forward: 0, right: 0, jump: false, crouch: false };
/** The sea has no ground for a shadow to fall on. */
const unshaded = { update: () => undefined, hide: () => undefined, dispose: () => undefined };
const UNIT = new Vector3(1, 1, 1);
/** Metres from her middle to her stem. */
const PROW = -18.5;
/** Metres down to which she keeps the waves off the water round her, and from which that is seen. */
const [SHELTERS, SEEN] = [7, 700];
/** Her crown light, which is seen from far off. */
const CROWN: Vec3 = [0, TOP - 0.5, 3.4];
/** Over the rail beside the gangway, and other places along her where there may be room. */
const overside: readonly Vec3[] = [
  [6, 0, 12.4],
  [6.2, 0, 3],
  [-6.2, 0, 3],
  [-6, 0, 12.4],
  [0, 0, -20],
];
/** Under the pool, or beside her where she lies too close to the bottom for that. */
const below: readonly Vec3[] = [
  [0, KEEL - 2.6, 11.3],
  [6.4, KEEL + 1.2, 11.3],
  [-6.4, KEEL + 1.2, 11.3],
  [6.4, KEEL + 1.2, -3],
  [-6.4, KEEL + 1.2, -3],
];
/** What her outside cameras see. They look along her, mostly at what is coming. */
const cameras: readonly Lookout[] = [
  { name: 'Mast', at: [0, 6.9, 3.2], yaw: 0, pitch: -0.2 },
  { name: 'Bow', at: [0, 2.75, -13.6], yaw: 0, pitch: -0.12 },
  { name: 'Keel', at: [0, KEEL - 0.7, -9.5], yaw: 0, pitch: -0.32 },
  { name: 'Stern', at: [-2.2, 3.4, 15.4], yaw: Math.PI, pitch: -0.24 },
];

const endings: Record<Landfall, string> = {
  land: 'There is no way through ahead.',
  edge: 'Nothing past here is charted.',
  flat: 'The engines have no power.',
  broken: 'The hull has given way.',
};
const circuitNames: Record<Circuit, string> = {
  drive: 'Engines',
  pumps: 'Pumps',
  house: 'Lamps and air',
  bay: 'Bay and floodlights',
};
const orders = ['Stop', 'Slow', 'Half', 'Three quarters', 'Full'] as const;
/** What a ship's telegraph says at this place of its lever. */
const orderOf = (lever: number): string => {
  const notch = Math.round(lever * 4);
  const word = orders[Math.abs(notch)] ?? orders[4];
  return notch ? `${word} ${notch > 0 ? 'ahead' : 'astern'}` : word;
};
const nothing: PromptLabel = { text: 'Nothing here yet', blocked: true };
const percent = (share: number) => `${String(Math.ceil(share * 100))}%`;
const isCircuit = (name: string): name is Circuit => name in circuitNames;

/** The vessel that is a home: sailing her, living in her, and all that happens to her. */
export class Horizons extends Cab<Ship> implements GameSystem, AirPocket {
  readonly id = 'horizons';
  readonly order = SYSTEM_ORDER.gameplay + 2;
  readonly craft = 'horizon';
  protected readonly bulk = bodies;
  private paint: HorizonPaint | null = null;
  private beacons: Beacons | null = null;
  private readonly watch = document.createElement('div');
  /** Which way the telegraph stands, for whoever moves it or cannot see it from outside. */
  private readonly scale = document.createElement('div');
  /** Where she can go, from the height of the land as it comes in. */
  readonly water = new Anchorages((x, z) => this.services?.world.heightAt(x, z) ?? null);

  private course: Course | null = null;
  private patience = 0;
  private readonly telegraph = new Telegraph();
  /** The bottom of the sea on the table on her bridge. */
  private relief: SeaRelief | null = null;
  private laid: Ship | null = null;
  /** Which wheel they hold. */
  private wheel: 'bridge' | 'deck' | null = null;
  /** They are on their way up or down the ladder. */
  private climb: { readonly to: Vec3; readonly yaw: number; age: number; done: boolean } | null =
    null;
  /** Over the side, or down through the pool. */
  private exit: 'deck' | 'pool' = 'deck';
  /** Where they were when they began to climb aboard: under water or not. */
  private diving = false;
  private readonly leaky: (() => void)[] = [];
  private bench = '';
  private creak = 0;
  private alarm = 0;
  private jolted = 0;
  private drip = 0;
  private horn = 0;
  /** Seconds since anything stood in her way. */
  private free = 0;
  private tape = 0;
  private playing = 0;
  private built = 0;
  private asked = false;
  private weak = 0;
  /** What the things aboard answered to a look when it was last worked out. */
  private worded = '';
  private welcomed = false;
  private readonly called = new Map<string, number>();
  private readonly empties = new Reserve(0, 0, () => 0);

  constructor(
    private readonly page: HTMLElement,
    interactions: ConstructorParameters<typeof Cab>[1],
    kit: Expedition,
    protected override readonly yard: Shipyard,
  ) {
    super(page, interactions, kit, yard);
    this.watch.className = 'ship-camera';
    this.watch.hidden = true;
    this.scale.className = 'ship-order';
    this.scale.setAttribute('role', 'status');
    this.scale.hidden = true;
  }

  override init(services: GameServices): void {
    super.init(services);
    const { bus, render, world } = services;
    this.page.append(this.watch, this.scale);
    this.beacons = new Beacons(render);
    for (const release of [world.addAirPocket?.(this), world.addWaterMover?.(this.aside)])
      if (release) this.off.push(release);
    this.off.push(
      bus.on('save:loaded', () => {
        this.resume(services);
      }),
      bus.on('debug:teleport-requested', ({ position: [x, y, z] }) => {
        const { held, vessel } = this;
        if (!held || !vessel) return;
        this.put(vessel, held, { position: [x, Math.min(0, y), z], heading: held.motion.heading });
      }),
    );
    // A game that continues at boot was read before anything here was listening.
    this.resume(services);
  }

  // ------------------------------------------------------------------------------- Asked by others

  /** On her deck, or half over the rail: outdoors, whatever else is aboard. */
  override get outdoors(): boolean {
    if (!this.room) return false;
    return this.wheel === 'deck' || (!this.wheel && this.room.feet[1] > DECK - 0.6);
  }
  /** Lying still she is a rock to whatever lives round her. */
  override get hullAt(): Vec3 | null {
    const motion = this.held?.motion;
    return motion && this.inside && motion.speed > AT_REST ? motion.position.toArray() : null;
  }
  /** Metres from there to where she parts the water. */
  override get bow(): number | null {
    return this.hullAt && -PROW;
  }
  /** The one whose fabricator has this name, while there is power for it. */
  makerOf(target: EntityId): Vessel | null {
    const { vessel, held } = this;
    if (!vessel || !held?.works.on.house || vessel.stage < aboardFrom('maker')) return null;
    return target === `${this.name(vessel)}_maker` ? vessel : null;
  }
  /** Where her fabricator stands. It looks across her, from her port side to the passage. */
  makerSite(vessel: Vessel): Site | undefined {
    const outside = this.machines.get(vessel)?.outside;
    return outside && fabricatorSite(outside, place(makerAt), 0);
  }
  /** Where a dish is put down in her galley, or a thing on her workbench. */
  servery(vessel: Vessel, bench: keyof typeof serveries): { readonly serves?: Plate } {
    const frame = this.machines.get(vessel)?.outside;
    const { at, angle } = serveries[bench];
    return frame ? { serves: { frame, at: place(at), angle, head: 'served' } } : {};
  }
  readonly outside = (): Outside | null =>
    this.held && this.wheel && this.phase === 'aboard' ? this.held.outside : null;

  private readonly lamp = {
    on: false,
    power: 1,
    tint: 0xe9fbff,
    metres: 0,
    position: new Vector3(),
    direction: new Vector3(0, 0, -1),
  };
  /** Her floodlights, from between the two at her bow. On foot their own lamp is theirs. */
  readonly beam = (): Beam | null => {
    const { vessel, held, lamp } = this;
    if (!vessel || !held || !this.inside) return null;
    lamp.on = vessel.lights && held.works.on.bay;
    const wet = held.motion.position.y < -1;
    lamp.power = wet ? 4 : 2.2 - 2.1 * (this.services?.sky?.daylight ?? 1);
    lamp.metres = vessel.traits.lightMetres;
    return lamp.on || this.wheel ? lamp : null;
  };

  override outlet(): Vessel['power'] | null {
    const { vessel, held } = this;
    return vessel && held && this.inside && held.works.on.house && vessel.charge > 0.1
      ? vessel.power
      : null;
  }
  override recharge(): string | null {
    const { vessel } = this;
    if (!vessel || !this.inside) return 'You are not aboard anything.';
    if (vessel.charge > 0.95) return `The ${vessel.name}'s cells are already full.`;
    const given = this.kit.drain((vessel.power.capacity - vessel.power.charge) / SPARE_CELL);
    if (typeof given === 'string') return given;
    vessel.power.charge += SPARE_CELL * given;
    this.cue('cell_fit');
    return null;
  }

  /** Something alive has leaned on her. She hardly feels it. */
  shoved(): void {
    const { vessel } = this;
    if (!vessel || !this.inside || vessel.broken) return;
    vessel.hull = Math.max(Math.min(vessel.hull, 0.12), vessel.hull - SHOVE * vessel.traits.wear);
    this.cue('ship_knock');
  }

  /** The clamps under each of them, for whatever is small enough to be held there. */
  *berths(): Generator<Berth> {
    for (const { bay } of this.machines.values()) if (bay.free) yield bay.free;
  }

  /** Something was put up in her, or taken down. */
  altered(): void {
    this.changed();
    this.cue('kit_move');
    this.checkpoint();
  }
  /** Where the sea is calmer round her while she is at the surface, or null. */
  get lee(): { readonly at: Vec3; readonly long: number } | null {
    const eye = this.services?.render.camera.position;
    if (!eye) return null;
    let nearest: Horizon | null = null;
    for (const { motion } of this.machines.values())
      if (motion.position.y > -SHELTERS && motion.position.distanceTo(eye) < SEEN)
        if (!nearest || motion.position.distanceTo(eye) < nearest.position.distanceTo(eye))
          nearest = motion;
    if (!nearest) return null;
    // The deeper she is the smaller it gets, until there is nothing of it left.
    const share = Math.min(1, 1.25 * (1 + nearest.position.y / SHELTERS));
    return { at: nearest.position.toArray(), long: -PROW * share };
  }
  /** Nothing under her is pressed flat by wheels. */
  override readonly under = (): null => null;
  /** Where nothing may grow, or its top would come up through her floors. */
  *lying(): Generator<{ readonly position: Vec3; readonly size: number }> {
    for (const { motion } of this.machines.values()) {
      if (this.beneath(motion) > TALLEST) continue;
      // Under way she clears a few metres of it at a time, and not some of it every frame.
      const step = motion.asleep ? 0.5 : 5;
      for (const along of [-16, -8, 0, 8, 16]) {
        const at = this.world(motion, [0, KEEL, along]);
        const [x, y, z] = at.map((metres) => Math.round(metres / step) * step) as Triple;
        yield { position: [x, y, z], size: motion.asleep ? 3.6 : 5.4 };
      }
    }
  }

  // -------------------------------------------------------------------------------- Scene

  protected override dress(vessel: Vessel, { view, decor }: Ship): void {
    view.build(vessel.stage, vessel.rising);
    view.fit(vessel.bays);
    decor?.show(vessel.decor);
    if (vessel !== this.vessel || !this.room) return;
    // What stands about on her floors has changed, so there is something else to walk round.
    const bench = `${String(vessel.stage)} ${JSON.stringify(vessel.decor)}`;
    if (bench !== this.bench) this.refurnish(vessel);
  }

  private readonly sea: Sea = {
    ray: (from, way, metres) => this.land.ray(from, way, metres),
    charted: (x, z) => this.land.charted(x, z),
  };

  protected raise(services: GameServices, vessel: Vessel): Ship {
    this.paint ??= new HorizonPaint(() => this.kit.wornIn('body')?.id);
    // Drawing her up takes a second or two. While a save is being read nobody notices.
    horizonParts().prepare(vessel.stage + Math.ceil(vessel.rising));
    const motion = new Horizon(this.sea);
    motion.place({ ...this.poseOf(vessel), anchor: vessel.anchor });
    motion.asleep = true;
    const view = new HorizonView(services.render, this.paint);
    const works = new HorizonWorks(vessel);
    const bay = new HorizonBay({
      vessel,
      power: () => (works.on.bay ? vessel.power : this.empties),
      open: () =>
        works.fit.works &&
        !vessel.stopped &&
        vessel.circuits.bay &&
        motion.speed < AT_REST &&
        this.beneath(motion) > UNDER,
      cue: (name) => {
        this.cue(name, vessel === this.vessel ? null : vessel.position);
      },
      welcome: () => {
        this.welcome(services, vessel);
      },
      changed: () => {
        this.interactions.relabel();
      },
      taken: () => {
        this.yard.taken?.();
      },
    });
    return {
      ...idle(motion),
      ...{ motion, view, works, bay, shade: unshaded },
      traits: { ...vessel.traits },
      outside: {
        position: view.root.position,
        turn: view.root.quaternion,
        /** The sea closes in on her as she goes down, and the camera with it. */
        get back() {
          return 40 - 8 * Math.min(1, motion.depth / 5);
        },
        get up() {
          return 12 - 4 * Math.min(1, motion.depth / 5);
        },
        round: QUARTER,
        ...{ look: 2.2, cameras },
      },
      doors: {
        ...{ saloon: 0, passage: 0, bay: 0, engines: 0 },
        ...{ workshop: 0, stores: 0, quarters: 0, laboratory: 0 },
      },
      ...{
        decor: null,
        hatch: 0,
        placed: false,
        looked: 0,
        resting: 0,
        bob: 1,
        sunk: motion.depth,
        unseen: 1,
      },
      speed: new Vector3(),
      pushed: new Vector3(),
    };
  }

  /** Metres of water under her keel, whether or not she has felt for it lately. */
  private beneath({ position: { x, y, z }, clearance, asleep }: Horizon): number {
    if (!asleep) return clearance;
    const bed = this.services?.world.heightAt(x, z, y) ?? null;
    return bed === null ? 0 : y + KEEL - bed;
  }

  protected fix(services: GameServices, vessel: Vessel, ship: Ship): void {
    const id = this.name(vessel);
    for (const { at, half } of bodies) this.wall(services, ship, ship.motion, id, at, half);
    this.label(ship.off, id, () => {
      const name = nameplate(vessel);
      return {
        text: this.fromBelow(ship) ? 'Come up into the bay' : `Climb aboard the ${name}`,
        name,
      };
    });
  }
  /** Somebody under water comes in from below, as long as she has a bay to come up into. */
  private fromBelow({ works, motion }: Ship): boolean {
    const eye = this.services?.render.camera.position;
    if (!eye || !works.fit.works) return false;
    return motion.position.y < -1.2 || eye.y < -1;
  }

  /** Everything follows the save that was just read, with the player where they were in it. */
  private resume(services: GameServices): void {
    const vessel = this.restore();
    if (!vessel) return;
    this.take(vessel);
    this.unlock(services, vessel);
    if (vessel.aboard) this.room?.stand(vessel.aboard.feet, vessel.aboard.yaw);
    else this.sit(vessel.stage > 1 ? 'bridge' : 'deck', true);
    this.telegraph.lever = vessel.lever;
    if (vessel.course !== null) this.course = new Course(vessel.course, vessel.keeps, this.sea);
    this.patience = 2;
    this.helpFor = HELP;
  }

  private put(
    vessel: Vessel,
    ship: Ship,
    { position, heading }: { readonly position: Vec3; readonly heading: number },
  ): void {
    const { motion, was } = ship;
    const { asleep } = motion;
    this.euler.set(0, heading, 0, 'YXZ');
    motion.place({ position, turn: this.turn.setFromEuler(this.euler).toArray() });
    motion.asleep = asleep;
    was.at.copy(motion.position);
    was.turn.copy(motion.turn);
    ship.speed.setScalar(0);
    this.note(vessel, motion);
    vessel.anchor = null;
  }

  // -------------------------------------------------------------------------------- Words

  /** The bow, the beam, or nothing at all: what there is to use, in words. */
  private words(vessel: Vessel, ship: Ship): Record<string, () => PromptLabel | null> {
    const { works, motion } = ship;
    const breaker = (circuit: Circuit) => () => ({
      text: `${circuitNames[circuit]} · ${
        vessel.stopped
          ? 'the stop is pulled'
          : vessel.circuits[circuit]
            ? 'switch off'
            : 'switch on'
      }`,
    });
    const powered = (text: string) => () =>
      works.on.house ? { text } : { text: 'No power for this', blocked: true };
    const list: Record<string, () => PromptLabel | null> = {
      helm: () => ({
        text: this.course ? 'Take the wheel · she is keeping course' : 'Take the wheel',
      }),
      wheel: () => ({
        text: this.course ? 'Take the wheel · she is keeping course' : 'Take the wheel out here',
      }),
      course: () =>
        this.course
          ? { text: 'Stop her' }
          : works.on.drive && !vessel.broken
            ? { text: 'Keep this course by herself' }
            : { text: 'The engines are out', blocked: true },
      anchor: () => this.anchorLabel(motion),
      chart: () => ({ text: this.waters(motion) }),
      board: () => this.boardLabel(vessel, ship),
      galley: powered('Cook something'),
      music: () => ({ text: this.playing > this.now ? 'Tape player · playing' : 'Play a tape' }),
      bunk: () =>
        motion.speed > AT_REST && !this.course
          ? { text: 'Bring her to a stop before you lie down', blocked: true }
          : { text: 'Rest a while' },
      desk: () => ({ text: 'Read the journal' }),
      laboratory: powered('Study a material'),
      bench: powered('Work at the bench'),
      // Its menu opens by itself.
      maker: () => (works.on.house ? null : { text: 'No power for this', blocked: true }),
      hold: () => ({
        text: `Open the stores · ${String(vessel.cargo.used)} of ${String(vessel.cargo.capacity)}`,
      }),
      ladder: () => ({
        text: this.dryDeck(motion) ? 'Go up on deck' : 'The hatch stays shut under water',
        blocked: !this.dryDeck(motion),
      }),
      hatch: () => ({ text: works.fit.closed ? 'Go below' : 'Look at the plans' }),
      dive: () => ({
        text: motion.speed > AT_REST ? 'Bring her to a stop first' : 'Drop into the water',
        blocked: motion.speed > AT_REST,
      }),
      craft: () => this.craftLabel(vessel, ship),
      locker: () => {
        const craft = this.heldBy(vessel);
        return craft
          ? { text: `Open the ${craft.name}'s hold` }
          : { text: 'Clamps · nothing in them', blocked: true };
      },
      cradle: () => this.cradleLabel(vessel),
      stop: () => ({
        text: vessel.stopped ? 'Bring everything back' : 'Emergency stop · everything goes out',
      }),
      overboard: () => ({ text: 'Climb over the side' }),
    };
    for (const circuit of ['drive', 'pumps', 'house', 'bay'] as const)
      list[circuit] = breaker(circuit);
    for (const i of furnishings)
      list[`spot_${String(i)}`] = () => ({
        text: vessel.decor[i] ? 'Change what stands here' : 'Put something here',
      });
    for (const [name, say] of Object.entries(list)) {
      const stage = name.startsWith('spot_') ? 4 : aboardFrom(name);
      list[name] = () => (vessel.stage < stage ? nothing : say());
    }
    return list;
  }
  private get now(): number {
    return this.services?.clock.elapsed ?? 0;
  }
  private anchorLabel({ anchor }: Horizon): PromptLabel {
    return anchor
      ? { text: `Weigh anchor · ${String(Math.round(anchor.chain))} metres of chain out` }
      : { text: 'Let go the anchor' };
  }
  /** Metres down to where somebody is once they are out through the pool. */
  private poolDepth({ position }: Horizon): number {
    return 1 - (position.y + KEEL);
  }
  private craftLabel(vessel: Vessel, { motion }: Ship): PromptLabel {
    const craft = this.heldBy(vessel);
    if (!craft) return { text: 'Clamps · bring a Manta up under her', blocked: true };
    if (craft.broken) return { text: `The ${craft.name} has to be mended first`, blocked: true };
    if (motion.speed > AT_REST) return { text: 'Bring her to a stop first', blocked: true };
    const { depth } = craft.traits;
    if (this.poolDepth(motion) > depth)
      return {
        text: `Too deep for the ${craft.name}. It can bear ${String(Math.round(depth))} metres`,
        blocked: true,
      };
    if (this.beneath(motion) < UNDER)
      return { text: 'There is too little water under her keel', blocked: true };
    return {
      text: `Launch the ${craft.name} · cell ${percent(craft.charge)}, hull ${percent(craft.hull)}`,
    };
  }
  private cradleLabel({ cradle }: Vessel): PromptLabel {
    const own = this.kit.driveAt();
    if (cradle) {
      const held = `${this.kit.name(cradle.item)} · ${percent(cradle.charge)}`;
      return { text: own ? `Swap for the ${held}` : `Take the ${held}` };
    }
    return own
      ? { text: `Rack the ${this.kit.name(own)}` }
      : { text: 'Rack · holds a skimmer and charges it', blocked: true };
  }
  /** What lies in her stores is as good as what is in the pack. */
  private has(vessel: Vessel, item: string): boolean {
    return this.kit.pack.count(item) + vessel.storage.count(item) > 0;
  }
  /** What is there to mend her with, best first. */
  private patch(vessel: Vessel): string | null {
    if (vessel.hull > 0.995) return null;
    const missing = 1 - vessel.hull;
    const list = Object.keys(MENDS).filter((item) => this.has(vessel, item));
    return list.find((item) => (MENDS[item] ?? 0) <= missing) ?? list[0] ?? null;
  }
  private boardLabel(vessel: Vessel, { works }: Ship): PromptLabel {
    const leaks = vessel.leaks.filter((leak) => leak > 0).length;
    const state = `Hull ${percent(vessel.hull)}${
      leaks ? `, ${String(leaks)} ${leaks > 1 ? 'seams' : 'seam'} open` : ''
    }`;
    const patch = this.patch(vessel);
    if (patch) return { text: `${state} · mend her with 1 ${this.kit.name(patch)}` };
    if (vessel.rising) return { text: `${state} · the next stage is going up` };
    if (vessel.hull <= 0.995)
      return { text: `${state} · needs seal paste or hull panels`, blocked: works.fit.rooms };
    return { text: works.fit.rooms ? `${state} · all is well` : `${state} · build her further` };
  }
  /** How much water she has round her, for whoever looks at the chart. */
  private waters({ position: { x, z }, clearance }: Horizon): string {
    const water = this.water.water(x, z);
    const room = Math.round(Math.max(0, this.water.room(x, z)));
    const deep =
      clearance < 40
        ? `${String(Math.floor(clearance))} metres under her keel`
        : 'Deep water under her';
    return water === null || !room
      ? `${deep} · close to the shore`
      : `${deep} · clear for ${String(room)} metres round${water === 'deep' ? '' : ', too shallow to dive'}`;
  }

  private dryDeck({ position }: Horizon): boolean {
    return position.y > -1.1;
  }
  private heldBy({ held }: Vessel): Vessel | null {
    return held === null ? null : (this.kit.fleet.vessels.find(({ id }) => id === held) ?? null);
  }

  // ------------------------------------------------------------------------- What is used

  protected used(vessel: Vessel, what: string): void {
    const ship = this.held;
    if (!ship || vessel !== this.vessel || this.phase !== 'aboard' || this.climb) return;
    if (vessel.stage < aboardFrom(what) || (what.startsWith('spot_') && vessel.stage < 4)) {
      this.cue('denied');
      return;
    }
    const { works, motion } = ship;
    if (isCircuit(what)) {
      works.flip(what);
      this.cue('ship_breaker');
      this.changedState();
      return;
    }
    const [kind = '', number = ''] = what.split('_');
    switch (kind) {
      case 'helm':
      case 'wheel':
        this.sit(kind === 'helm' ? 'bridge' : 'deck');
        break;
      case 'course':
        this.keep(!this.course);
        break;
      case 'anchor':
        this.moor(vessel, motion);
        break;
      case 'chart':
        this.notify(`${this.waters(motion)}.`);
        this.cue('kit_move');
        break;
      case 'board':
        this.mend(vessel);
        break;
      case 'galley':
      case 'laboratory':
      case 'bench':
        if (works.on.house) this.yard.work(vessel, kind);
        else this.cue('denied');
        break;
      case 'music':
        this.play();
        break;
      case 'bunk':
        if (motion.speed > AT_REST && !this.course) this.cue('denied');
        else this.yard.sleep(() => works.on.house, BUNK_MINUTES, this.berth(BED));
        break;
      case 'desk':
        this.yard.journal();
        break;
      case 'hold':
        this.yard.open(vessel);
        break;
      case 'ladder':
        if (this.dryDeck(motion)) {
          this.level(vessel);
          this.pass(LADDER_HEAD, Math.PI);
        } else this.cue('denied');
        break;
      case 'hatch':
        if (works.fit.closed) this.pass(LADDER_FOOT, 0);
        else this.yard.refit(vessel);
        break;
      case 'dive':
        this.leave('pool', ship);
        break;
      case 'craft':
        this.launch(vessel, ship);
        break;
      case 'locker': {
        const craft = this.heldBy(vessel);
        if (craft) this.yard.open(craft);
        break;
      }
      case 'cradle':
        this.rack(vessel);
        break;
      case 'stop':
        this.halt(vessel, ship);
        break;
      case 'overboard':
        this.leave('deck', ship);
        break;
      case 'seam':
        this.seal(ship, Number(number));
        break;
      case 'spot':
        this.yard.furnish(vessel, Number(number));
    }
  }
  private changedState(): void {
    this.interactions.relabel();
    this.checkpoint();
  }

  private sit(wheel: 'bridge' | 'deck', at = false): void {
    this.wheel = wheel;
    this.room?.sit(wheel === 'bridge' ? EYE : OPEN_EYE, at);
    this.asked = true;
    this.helpFor = HELP;
    this.interactions.relabel();
  }
  /** Out of the seat. She goes on as she was set, and stops by herself where she has to. */
  private rise(vessel: Vessel): void {
    if (this.telegraph.lever > 0 && !this.course) this.keep(true);
    if (!this.course) this.telegraph.lever = 0;
    this.room?.rise(this.wheel === 'deck' ? OPEN_BESIDE : BESIDE);
    this.wheel = null;
    vessel.lever = this.telegraph.lever;
    this.interactions.relabel();
  }

  /** Take up a course the way she points and at the depth she has, or let go of one. */
  private keep(on: boolean): void {
    const { vessel, held, telegraph } = this;
    if (!vessel || !held) return;
    const { motion, works } = held;
    if (on && (!works.on.drive || vessel.broken)) {
      this.cue('denied');
      return;
    }
    if (on && telegraph.lever <= 0) telegraph.lever = 0.5;
    // Whoever takes her in hand keeps the way she has on. From anywhere else, she is brought to.
    if (!on && !this.wheel) telegraph.lever = 0;
    this.course = on ? new Course(motion.heading, motion.depth, this.sea) : null;
    vessel.course = this.course?.heading ?? null;
    vessel.keeps = this.course?.depth ?? 0;
    this.patience = 0;
    this.cue('helm_switch');
    this.interactions.relabel();
  }
  /** She stays up on the course that she keeps, whatever depth it was set at. */
  private level(vessel: Vessel): void {
    if (!this.course?.depth) return;
    this.course = new Course(this.course.heading, 0, this.sea);
    vessel.keeps = 0;
  }
  private ended(vessel: Vessel, why: Landfall): void {
    this.course = null;
    vessel.course = null;
    this.telegraph.lever = 0;
    this.cue('ship_alarm_on');
    this.notify(`${endings[why]} The ${vessel.name} is lying to.`);
    this.interactions.relabel();
  }

  private moor(vessel: Vessel, motion: Horizon): void {
    if (motion.anchor) {
      motion.weigh();
      this.sing('ship_anchor_weigh');
    } else if (motion.speed > 2) {
      this.cue('denied');
      this.notify('She has too much way on for the anchor. Slow her down first.');
    } else if (motion.drop()) {
      this.course = null;
      vessel.course = null;
      this.telegraph.lever = 0;
      this.sing('ship_anchor_drop');
    } else {
      this.cue('denied');
      this.notify('The bottom is too deep for the anchor here.');
    }
    this.interactions.relabel();
  }

  private halt(vessel: Vessel, { works }: Ship): void {
    works.stop(!vessel.stopped);
    this.cue(vessel.stopped ? 'ship_stop' : 'ship_restart');
    if (vessel.stopped) this.course = null;
    vessel.course = this.course?.heading ?? null;
    this.telegraph.lever = 0;
    this.changedState();
  }

  /** What is wrong with her is on the board, and so is what comes next. */
  private mend(vessel: Vessel): void {
    const patch = this.patch(vessel);
    if (!patch) {
      this.yard.refit(vessel);
      return;
    }
    this.kit.spend([{ item: patch, count: 1 }], [vessel.storage]);
    const { broken } = vessel;
    vessel.hull = Math.min(1, vessel.hull + (MENDS[patch] ?? 0));
    this.cue('hull_patch');
    if (broken) this.notify(`The ${vessel.name}'s hull holds again.`);
    if (vessel.hull > 0.3) this.warned.delete('hull');
    this.tell(vessel, 'repaired');
    this.changedState();
  }
  private seal({ works }: Ship, i: number): void {
    const { vessel } = this;
    if (!vessel || !works.ship.leaks[i]) return;
    if (!this.kit.spend([{ item: 'itm_seal_paste', count: 1 }], [vessel.storage])) {
      this.cue('denied');
      return;
    }
    works.seal(i);
    this.cue('hull_patch');
    this.cracks(vessel);
    this.tell(vessel, 'sealed');
    this.changedState();
  }

  private play(): void {
    if (this.playing > this.now) {
      this.notify('Let it finish. It is a good one.');
      return;
    }
    this.tape = (this.tape % TAPES) + 1;
    this.playing = this.now + TAPE_SECONDS;
    this.cue(`tape_${String(this.tape)}`);
  }

  /** The drive in the rack and the one that the player has change places. */
  private rack(vessel: Vessel): void {
    const { cradle } = vessel;
    const own = this.kit.ownDrive();
    if ((!cradle && !own) || !this.kit.swapDrive(cradle?.item ?? null, cradle?.charge)) {
      this.cue('denied');
      if (cradle) this.notify('Clear some space in the pack first.');
      return;
    }
    vessel.cradle = own ? { item: own.item, charge: own.charge } : null;
    this.cue('dock_clamp');
    this.changedState();
  }

  // -------------------------------------------------------------------------- In and out

  board(vessel: Vessel): void {
    const { services } = this;
    const ship = this.machines.get(vessel);
    if (!services || !ship || this.phase !== 'none') return;
    this.diving = this.fromBelow(ship);
    this.enter(services, vessel);
    this.take(vessel);
    this.changed();
    if (this.diving) ship.bay.call();
    else this.cue('ship_hatch', vessel.position);
  }

  private take(vessel: Vessel): void {
    this.spent = vessel.charge < 0.003;
    this.warned.clear();
    this.course = null;
    this.climb = null;
    this.wheel = null;
    this.telegraph.lever = 0;
    this.asked = false;
    const ship = this.machines.get(vessel);
    if (!ship) return;
    ship.motion.wake();
    ship.resting = 0;
    ship.sunk = ship.motion.depth;
    ship.works.step(0, 0, vessel.charge > 0, false);
  }

  /** Her rooms and her deck, to walk about on and to use. */
  private unlock(services: GameServices, vessel: Vessel): void {
    const ship = this.machines.get(vessel);
    if (!ship) return;
    this.bench = `${String(vessel.stage)} ${JSON.stringify(vessel.decor)}`;
    this.furnish(services, vessel, furnished(vessel.decor), this.words(vessel, ship));
    this.cracks(vessel);
  }
  /** The same rooms with something else in them, and whoever is there where they were. */
  private refurnish(vessel: Vessel): void {
    const { services, room, wheel } = this;
    if (!services || !room) return;
    const { feet, facing } = room;
    this.unlock(services, vessel);
    if (wheel) this.sit(wheel, true);
    else this.room?.stand(feet, facing);
  }
  /** Only a seam that is open has anything to say. */
  private cracks(vessel: Vessel): void {
    for (const off of this.leaky.splice(0)) off();
    if (!this.room) return;
    for (const [i, leak] of vessel.leaks.entries())
      if (leak > 0)
        this.label(this.leaky, `${this.name(vessel)}_seam_${String(i)}`, () =>
          this.has(vessel, 'itm_seal_paste')
            ? { text: `Seal the seam · 1 ${this.kit.name('itm_seal_paste')}` }
            : { text: 'An open seam · needs seal paste', blocked: true },
        );
  }

  private arrive(services: GameServices, vessel: Vessel): void {
    this.unlock(services, vessel);
    // Out of the water on to the edge of the pool, or up over the side.
    if (this.diving) this.room?.arrive(POOLSIDE, 0, [0, -0.9, 0.7]);
    else this.room?.arrive(GANGWAY, 0, [0.6, -0.5, 0.2]);
    if (this.welcomed) return;
    this.welcomed = true;
    if (vessel.stage === 1)
      this.notify(
        'The wheel is ahead of the shelter, and the plans for the rest of her are in it.',
      );
    else if (!this.diving) this.notify('The door in the tower leads below.');
  }
  /** The bay has caught something, and its pilot steps out of it beside the pool. */
  private welcome(services: GameServices, vessel: Vessel): void {
    if (this.phase !== 'none') return;
    this.diving = true;
    this.enter(services, vessel);
    this.take(vessel);
    this.changed();
    this.arrive(services, vessel);
    this.room?.stand(POOLSIDE, Math.PI);
    this.age = ENTER / 2;
  }

  private pass(to: Vec3, yaw: number): void {
    if (this.climb || this.phase !== 'aboard') return;
    this.climb = { to, yaw, age: 0, done: false };
    const [x, y, z] = this.room?.feet ?? to;
    // A rung or two is all that is seen of a ladder before it is dark.
    this.room?.depart([x, y + 1.62 + Math.sign(to[1] - y) * 1.1, z], CLIMB / 2);
    this.cue('ship_hatch');
  }

  private leave(exit: 'deck' | 'pool', { motion, bay }: Ship): void {
    if (this.phase !== 'aboard' || this.climb) return;
    const deep = this.poolDepth(motion);
    const rated = this.services?.survival?.rated ?? Infinity;
    if (exit === 'pool' && (motion.speed > AT_REST || deep > rated)) {
      this.cue('denied');
      if (deep > rated)
        this.notify(
          `Too deep to go out. The suit you wear can bear ${String(Math.round(rated))} metres.`,
        );
      return;
    }
    this.exit = exit;
    this.phase = 'leaving';
    this.age = 0;
    if (exit === 'pool') bay.call();
    const [x, y, z] = this.room?.feet ?? GANGWAY;
    this.room?.depart([x, y + 1, exit === 'pool' ? z + 1.2 : z], LEAVE / 2);
  }

  /** Into the Manta that hangs in the clamps, and out through the pool. */
  private launch(vessel: Vessel, ship: Ship): void {
    const craft = this.heldBy(vessel);
    if (!craft || this.craftLabel(vessel, ship).blocked) {
      this.cue('denied');
      return;
    }
    this.abandon(vessel);
    this.empty();
    this.yard.fly(craft);
    this.changed();
  }
  /** Nobody is aboard any more. She takes the way off and lies where she is. */
  private abandon(vessel: Vessel): void {
    vessel.piloted = false;
    vessel.aboard = null;
    vessel.course = null;
    vessel.lever = 0;
  }

  protected override empty(): void {
    for (const off of this.leaky.splice(0)) off();
    this.course = null;
    this.climb = null;
    this.wheel = null;
    this.watch.hidden = true;
    this.scale.hidden = true;
    this.moved = 0;
    super.empty();
  }

  /** Finish leaving, after the controller's own step. It may not be moved from inside one. */
  private stepOut(services: GameServices, vessel: Vessel, { motion }: Ship): void {
    this.abandon(vessel);
    const { exit } = this;
    const [feet, yaw] =
      exit === 'pool' ? this.outBelow(services, motion) : this.outBeside(services, motion);
    this.empty();
    this.changed();
    this.yard.setDown(feet, yaw);
    this.tell(vessel, 'left');
    this.checkpoint();
  }
  private world(motion: Horizon, at: Vec3): Vec3 {
    return this.spot
      .set(...at)
      .applyQuaternion(motion.turn)
      .add(motion.position)
      .toArray();
  }
  /** On the shore beside her if there is one, or else into the sea. */
  private outBeside({ world }: GameServices, motion: Horizon): [Vec3, number] {
    let spare: [Vec3, number] | null = null;
    for (const at of overside) {
      const [x, , z] = this.world(motion, at);
      const ground = world.heightAt(x, z, motion.position.y + DECK + 1.5);
      if (ground === null) continue;
      const yaw = motion.heading + (at[0] ? -Math.sign(at[0]) * (Math.PI / 2) : 0);
      const feet: Vec3 = [x, Math.max(ground + 0.05, -1.5), z];
      if (ground < -2.2 || ground > -1.1) return [feet, yaw];
      spare ??= [feet, yaw];
    }
    return spare ?? [this.world(motion, [0, DECK + 0.1, 8]), motion.heading];
  }
  private outBelow({ world }: GameServices, motion: Horizon): [Vec3, number] {
    for (const at of below) {
      const [x, y, z] = this.world(motion, at);
      const ground = world.heightAt(x, z, y + 1);
      if (ground !== null && ground < y - 0.2) return [[x, y, z], motion.heading];
    }
    return this.outBeside({ world } as GameServices, motion);
  }

  // ------------------------------------------------------------------------------- Motion

  protected readonly through = ENTER / 2;

  readonly ride = (): Ride | null => (this.phase === 'none' ? null : this.carrier);
  private readonly carrier: Ride = {
    step: (dt, yaw, pitch, stride) => this.step(dt, yaw, pitch, stride),
  };

  private step(dt: number, yaw: number, pitch: number, stride: Stride): Seat {
    const { services, vessel, held } = this;
    if (!services || !vessel || !held) throw new Error('No vessel to ride');
    this.age += dt;
    if (this.phase === 'entering' && !this.room && this.age >= ENTER / 2)
      this.arrive(services, vessel);
    if (this.phase === 'entering' && this.age >= ENTER) {
      this.phase = 'aboard';
      this.tell(vessel, 'boarded');
      this.checkpoint();
    }
    if (this.settle(services, vessel, held, dt))
      this.run(vessel, held, dt, this.steer(services, vessel, held, dt));
    const { room, climb } = this;
    if (!room) {
      const [x, y, z] = this.world(
        held.motion,
        this.diving ? [0, KEEL, 11.3] : [3.4, DECK + 1.2, 12.4],
      );
      return this.approach(this.spot.set(x, y, z), yaw, pitch);
    }
    if (climb) {
      climb.age += dt;
      if (!climb.done && climb.age >= CLIMB / 2) {
        climb.done = true;
        const up = climb.to[1] > room.feet[1];
        room.arrive(climb.to, climb.yaw, [0, up ? -0.7 : 0.7, 0.15]);
      }
      if (climb.age >= CLIMB) this.climb = null;
      stride = standing;
    }
    // Nobody is ever left outside the walls, whatever has happened to them.
    if (!room.seated && room.feet[1] < FLOOR - 3)
      room.stand(held.works.fit.closed ? POOLSIDE : GANGWAY, 0);
    const seat = room.step(dt, yaw, pitch, stride, held.motion, this.yard.still());
    vessel.piloted = this.wheel === 'bridge';
    vessel.aboard = vessel.piloted
      ? null
      : this.wheel
        ? { feet: OPEN_BESIDE, yaw: 0 }
        : { feet: room.feet, yaw: room.facing };
    vessel.lever = this.telegraph.lever;
    const wet = this.outdoors ? 0 : FLOOR + vessel.bilge - (this.eyes()?.[1] ?? 0);
    return { ...seat, stale: !this.outdoors && !held.works.on.house, under: Math.max(0, wet) };
  }
  /** Their eyes in her own frame. */
  private eyes(): Vec3 | null {
    if (!this.room) return null;
    if (this.wheel) return this.wheel === 'bridge' ? EYE : OPEN_EYE;
    const [x, y, z] = this.room.feet;
    return [x, y + 1.62, z];
  }

  private readonly orders: Loose<Helm> = {
    ...{ forward: 0, right: 0, rise: 0 },
    ...{ fast: false, quiet: false },
  };
  /** What whoever has the wheel wants, or the course that she keeps by herself. */
  private steer({ input }: GameServices, vessel: Vessel, ship: Ship, dt: number): Helm | null {
    const { orders, telegraph } = this;
    const { motion, works } = ship;
    if (this.phase === 'none' || this.phase === 'leaving') return null;
    const down = (action: InputAction) => input.amount(action);
    const seated = !!this.wheel && this.phase === 'aboard';
    const right = seated ? down('move_right') - down('move_left') : 0;
    const rise = seated ? down('swim_up') - down('swim_down') : 0;
    const quiet = seated && input.isDown('quiet');
    const fast = seated && input.isDown('sprint') && vessel.charge > RESERVE;
    if (this.course && (right || rise)) this.keep(false);
    orders.right = right;
    orders.rise = this.dives(works.fit, rise, motion) ? rise : Math.max(0, rise);
    orders.fast = fast;
    orders.quiet = quiet;
    if (this.course) {
      this.patience -= dt;
      if (this.patience > 0) return null;
      if (vessel.broken || (!works.on.drive && !works.restarting)) {
        this.ended(vessel, vessel.broken ? 'broken' : 'flat');
        return null;
      }
      if (telegraph.lever <= 0) {
        this.keep(false);
        return null;
      }
      const helm = this.course.steer(motion, telegraph.lever, ship.traits.speed, dt);
      const { ending } = this.course;
      if (ending) this.ended(vessel, ending);
      return ending ? null : { ...helm, fast, quiet };
    }
    if (!seated) return null;
    orders.forward = telegraph.lever;
    // With nothing left to pump with, whoever asks for the surface gets it.
    if (rise > 0 && !works.on.pumps && motion.depth > 0.5 && !motion.blown)
      this.blow(vessel, motion);
    return orders;
  }
  /** Whether she can be taken down from here, and a word about it when she cannot. */
  private dives(fit: Fitness, rise: number, motion: Horizon): boolean {
    if (rise >= 0) this.warned.delete('dive');
    if (rise >= 0) return true;
    const why = !fit.closed
      ? 'She has no skin yet. She can only float.'
      : this.wheel === 'deck'
        ? 'Nobody takes her down from out here. Use the wheel below.'
        : motion.position.y > -1 && motion.clearance < DIVES + KEEL
          ? 'The water is too shallow for her to go under here.'
          : null;
    this.warn('dive', !!why, false, why ?? '');
    return !why || why.startsWith('The water');
  }
  /** Everything out of the tanks at once. */
  private blow(vessel: Vessel, motion: Horizon): void {
    this.level(vessel);
    motion.emergency();
    this.sing('ship_blow');
  }

  /**
   * One that was read from a save waits for the land to come in round her. If it has changed so
   * much that she no longer lies clear of it, she is taken to the nearest place where she does.
   */
  private settle({ world }: GameServices, vessel: Vessel, ship: Ship, dt: number): boolean {
    if (ship.placed) return true;
    const { motion } = ship;
    const { x, y, z } = motion.position;
    ship.looked += dt;
    if (world.heightAt(x, z) === null && ship.looked < 20) return false;
    ship.placed = true;
    let stuck = false;
    // Rock that she only lies close to is no reason to move her.
    for (let along = -16; along <= 16; along += 4) {
      const wide = beamAt(-along, -1) * 0.75;
      for (const side of [-wide, 0, wide]) {
        const [px, , pz] = this.world(motion, [side, 0, along]);
        const bed = world.heightAt(px, pz, y + 1);
        stuck ||= bed !== null && bed > y + (Math.abs(along) > 11 ? 0.55 : 0.85) * KEEL;
      }
    }
    if (!stuck) return true;
    const mooring = this.mooring(x, z);
    if (mooring) this.put(vessel, ship, mooring);
    return true;
  }
  /** The nearest place where she floats clear, from all of the land that there is just now. */
  private mooring(x: number, z: number): { position: Vec3; heading: number } | null {
    while (!this.water.survey());
    const place = this.water.nearest(x, z);
    return place && { position: place.at, heading: place.heading };
  }

  private readonly able: Loose<Works> = { drive: false, pumps: false, sound: true, aboard: false };
  /** One step of hers, and what it costs. */
  private run(vessel: Vessel, ship: Ship, dt: number, helm: Helm | null): void {
    const { motion, works, was, traits } = ship;
    const { able } = this;
    was.at.copy(motion.position);
    was.turn.copy(motion.turn);
    const manned = vessel === this.vessel;
    if (manned) {
      if (vessel.power.charge <= 0) this.spent = true;
      else if (vessel.charge > RESTART) this.spent = false;
    }
    const live = this.live(vessel);
    const { fit } = works;
    const drawn = works.step(dt, manned ? -motion.position.y : -2, live, vessel.lights && manned);
    const thrift = vessel.charge < RESERVE;
    // Whatever she has taken on she has to push along as well.
    traits.speed =
      vessel.traits.speed * fit.speed * (thrift ? THRIFT.speed : 1) * (1 - 0.45 * works.weight);
    traits.drain = vessel.traits.drain * (thrift ? THRIFT.drain : 1);
    traits.depth = this.rated(vessel);
    traits.noise = vessel.traits.noise;
    traits.wear = vessel.traits.wear;
    able.drive = works.on.drive;
    able.pumps = works.on.pumps || (vessel.stage === 2 && works.on.drive);
    able.sound = !vessel.broken;
    able.aboard = manned;
    motion.swell = this.yard.still() ? 0 : 1;
    const used = motion.step(dt, helm, traits, able) + (manned ? drawn : 0);
    vessel.power.charge = Math.max(0, vessel.power.charge - used);
    ship.flow += (-used / dt - ship.flow) * Math.min(1, 2 * dt);
    // What hangs aboard feels a push, and not every jolt that goes into one.
    this.lead.copy(motion.velocity).sub(ship.speed).divideScalar(dt);
    ship.pushed.lerp(this.lead, 1 - Math.exp(-6 * dt));
    ship.speed.copy(motion.velocity);
    if (manned) {
      this.hear(ship, dt);
      this.hurt(vessel, ship, dt);
    }
    this.note(vessel, motion);
    const { anchor } = motion;
    vessel.anchor = anchor?.set ? [...anchor.at] : null;
    ship.bay.carry(this.heldBy(vessel));
  }
  private rated(vessel: Vessel): number {
    const { depth } = this.machines.get(vessel)?.works.fit ?? { depth: null };
    return depth ?? vessel.traits.depth;
  }

  /** The first of a kind in a while is put into words. The rest of them are only heard. */
  private sing(name: string, at: Vec3 | null = null): void {
    const again = this.now - (this.called.get(name) ?? -Infinity) < WORDLESS;
    this.called.set(name, this.now);
    this.cue(again ? `${name}_on` : name, at);
  }
  /** Tanks, knocks and the weight of the sea. */
  private hear(ship: Ship, dt: number): void {
    const { motion } = ship;
    this.jolted -= dt;
    if (motion.knock > 0.7 && this.jolted <= 0) {
      this.jolted = 1.4;
      this.sing('ship_knock');
    }
    const before = ship.sunk;
    ship.sunk = motion.depth;
    if (motion.venting > 0.5 && !this.tanks) this.sing('ship_vent');
    if (motion.blowing > 0.55 && this.tanks !== -1 && !motion.blown) this.sing('ship_blow');
    this.tanks = motion.venting > 0.2 ? 1 : motion.blowing > 0.2 ? -1 : 0;
    // Every so many metres down she settles into the weight of it.
    if (Math.floor(before / 14) < Math.floor(ship.sunk / 14) && ship.sunk > 20)
      this.sing('ship_groan');
  }
  private tanks = 0;

  /** Blows, pressure, seams that open, and what comes in through them. */
  private hurt(vessel: Vessel, ship: Ship, dt: number): void {
    const { motion, works } = ship;
    const before = vessel.hull;
    if (motion.harm > 0 && !vessel.broken) {
      vessel.hull = Math.max(0, vessel.hull - motion.harm);
      this.weak += motion.harm;
      if (works.struck(motion.struck.toArray(), this.weak) !== null) this.springs(vessel);
      this.warn('knock', true, false, 'That hurt her hull. Give the rocks more room.');
    } else if (motion.knock <= 0) this.weak = 0;

    const depth = motion.depth;
    const over = depth - this.rated(vessel);
    this.creak -= dt;
    if (over > -MARGIN && depth > 1 && this.creak <= 0) {
      this.creak = over > 0 ? 5 : 8;
      this.sing('ship_groan');
      // Too deep, the next weakest place gives.
      if (over > 0) {
        this.crushed = (this.crushed + 1) % seams.length;
        works.open(this.crushed, 0.35);
        this.springs(vessel);
      }
    }
    if (over > 0 && !vessel.broken)
      vessel.hull = Math.max(
        0,
        vessel.hull - crushing(depth, this.rated(vessel)) * 0.6 * vessel.traits.wear * dt,
      );
    if (before > 0 && vessel.hull <= 0) {
      this.cue('hull_breach');
      this.notify(
        `The ${vessel.name}'s hull has given way. Her tanks are taking you up. The board on the bridge is where she is mended.`,
      );
      this.tell(vessel, 'disabled');
    }
    if (depth > 1 && !motion.blown) {
      if (vessel.bilge > SWAMPED) {
        this.notify('She has taken on more water than she can carry. She is coming up.');
        this.blow(vessel, motion);
      } else if (!this.live(vessel)) {
        this.notify('The cells are flat. She is coming up on the emergency air.');
        this.blow(vessel, motion);
      }
    }
    this.drip -= dt;
    if (this.drip > 0 || this.outdoors) return;
    if (!vessel.leaks.some((_, i) => works.spray(i, -motion.position.y) > 0)) return;
    this.drip = 4.2;
    this.sing('ship_leak');
  }
  private crushed = 0;
  private springs(vessel: Vessel): void {
    this.cracks(vessel);
    this.sing('ship_leak');
    this.warn(
      'seam',
      true,
      false,
      'A seam has opened. Find where the water comes in and seal it with paste.',
    );
    this.tell(vessel, 'leaking');
  }

  fixedUpdate(dt: number): void {
    const { services, vessel, held } = this;
    if (!services || services.clock.paused) return;
    if (vessel && held && this.phase === 'leaving' && this.age >= LEAVE / 2)
      this.stepOut(services, vessel, held);
    const eye = services.render.camera.position;
    for (const [other, ship] of this.machines) {
      this.grow(other, ship, dt);
      if (other === this.vessel) continue;
      const { motion } = ship;
      const far = motion.position.distanceTo(eye);
      if (far > FAR || !this.settle(services, other, ship, dt)) continue;
      if (motion.asleep) {
        ship.works.step(dt, -2, other.charge > 0, false);
        ship.bay.carry(this.heldBy(other));
        continue;
      }
      this.run(other, ship, dt, null);
      // Once she has no way on there is nothing more to work out, and she can be climbed.
      const lying = motion.speed < 0.35 && (!motion.anchor || motion.anchor.set);
      ship.resting = lying && !motion.blown ? ship.resting + dt : 0;
      if (ship.resting < 1.2) continue;
      motion.place(motion.capture());
      motion.asleep = true;
      ship.resting = 0;
      ship.was.at.copy(motion.position);
      ship.was.turn.copy(motion.turn);
      ship.speed.setScalar(0);
      this.changed();
    }
  }

  /** The next stage goes up, whether or not anybody is there to see it. */
  private grow(vessel: Vessel, ship: Ship, dt: number): void {
    if (!vessel.rising) return;
    const { name, seconds } = vessel.definition.stages?.[vessel.stage - 1] ?? {
      ...{ name: 'The next part', seconds: STAGE },
    };
    this.built -= dt;
    const at = vessel === this.vessel ? null : vessel.position;
    if (this.built <= 0) {
      this.built = 5.5;
      this.sing('ship_build', at);
    }
    const done = ship.works.raise(dt, seconds);
    ship.view.build(vessel.stage, vessel.rising);
    if (!done) return;
    this.cue('build_done', at);
    // Walls are enough to live behind.
    const home = vessel.stage === 2 ? ' There is a bunk below, made up and dry.' : '';
    this.notify(`Finished: ${name.toLowerCase()} of the ${vessel.name}.${home}`);
    this.changed();
    this.checkpoint();
  }
  /** The next stage was paid for. */
  raiseNext(vessel: Vessel): void {
    if (vessel.rising || vessel.stage >= 4) return;
    horizonParts().prepare(vessel.stage + 1);
    vessel.rising = 0.0001;
    this.built = 0;
    this.cue('build_start');
    this.changedState();
  }

  // ---------------------------------------------------------------------------------- Air

  private readonly air: Loose<AirSample> = { level: -Infinity, stale: false };
  private readonly inner = new Vector3();
  private readonly unturn = new Quaternion();
  /** Whether this point is in her rooms, with a little to spare for a step that is still to come. */
  private roomy(x: number, y: number, z: number, { position, turn }: Horizon): boolean {
    const at = this.inner.set(x, y, z).sub(position);
    if (at.lengthSq() > 460) return false;
    at.applyQuaternion(this.unturn.copy(turn).invert());
    return (
      at.z > -17 &&
      at.z < 19.8 &&
      Math.abs(at.x) < (at.z < -12 ? 3.6 : 4.5) &&
      at.y > FLOOR - 0.5 &&
      at.y < CEILING + 0.35
    );
  }
  sample([x, y, z]: Vec3): AirSample | null {
    const { vessel, held } = this;
    if (!vessel || !held || !this.inside || this.outdoors) return null;
    if (!this.roomy(x, y, z, held.motion)) return null;
    this.air.stale = !held.works.on.house;
    this.air.level =
      vessel.bilge > 0.02 ? held.motion.position.y + FLOOR + vessel.bilge : -Infinity;
    return this.air;
  }

  /** The sea gets out of her way, and takes with it whoever swims there. */
  private readonly aside = ([x, y, z]: Vec3, out: [number, number, number]): boolean => {
    for (const { motion } of this.machines.values()) {
      if (motion.asleep || motion.speed < AT_REST) continue;
      const at = this.inner.set(x, y, z).sub(motion.position);
      if (at.lengthSq() > 700) continue;
      at.applyQuaternion(this.unturn.copy(motion.turn).invert());
      if (Math.abs(at.x) > 7.5 || Math.abs(at.z) > 23 || at.y < KEEL - 2 || at.y > DECK) continue;
      const push = Math.min(4.5, 1.5 + motion.speed * 0.6);
      at.set(at.x < 0 ? -push : push, 0, 0).applyQuaternion(motion.turn);
      out[0] = at.x;
      out[1] = 0;
      out[2] = at.z;
      return true;
    }
    return false;
  };

  protected override moored({ motion }: Ship): boolean {
    return motion.asleep || motion.speed < AT_REST;
  }

  // ------------------------------------------------------------------------------- Frames

  private readonly at = new Vector3();
  private readonly lie = new Quaternion();
  private readonly plumb = new Vector3();
  private readonly lead = new Vector3();
  private readonly box = new Matrix4();
  private readonly dry = new Matrix4();
  /** As much of her rooms as one box can hold and still be inside her at the waterline. */
  private readonly walls = new Matrix4()
    .makeScale(4.3, 1.7, 12)
    .setPosition(0, (CEILING + FLOOR) / 2, 2);
  /** All of her rooms from the engines to the bow window. Nothing falls or drifts about in them. */
  private readonly rooms = new Matrix4()
    .makeScale(4.4, 1.6, 17.5)
    .setPosition(0, (CEILING + FLOOR) / 2 + 0.1, 2.1);

  update(dt: number, alpha: number): void {
    const { services } = this;
    if (!services || services.clock.paused) return;
    const { clock, render, sky } = services;
    const still = this.yard.still();
    const daylight = sky?.daylight ?? 1;
    const { vessel, held } = this;
    this.feed(services, dt, daylight);
    if (vessel && held && this.phase !== 'none') this.controls(services, vessel, held, dt);
    // The chart grows a little at a time, for as long as there is a vessel to use it.
    if (this.machines.size) this.water.survey(512);
    const away = this.yard.away?.() ?? 0;
    for (const [other, ship] of this.machines) {
      const { motion, view, was, bay } = ship;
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
      this.stir(ship, dt, clock.elapsed, far, still);
      bay.update(dt, still);
      bay.show(at, lie, ship.works.on.house, daylight);
      this.trickle(other, ship, dt);
      view.root.visible = far < VIEW;
      if (!view.root.visible) continue;
      this.swing(ship, mine, dt, still);
      if (other.stage > 3 && far < NEAR) this.furnishings(other, ship, mine, dt, still);
      view.pose(at, lie);
      // Of one that only lies there, far off, there is little to see move.
      ship.unseen += dt;
      const often = !motion.asleep || other.rising || far < CLOSE ? 0 : far < FAR / 2 ? 0.1 : 0.4;
      if (ship.unseen < often) continue;
      const passed = ship.unseen;
      ship.unseen = 0;
      view.update(passed, this.picture(other, ship, mine, far, daylight, still, away));
      if (!mine) continue;
      this.swept(ship, dt);
      this.aboardFrame(services, ship, at, lie);
    }
    this.beacons?.show(this.parked(CROWN), clock.elapsed, still);
  }

  /** Seen from outside she shows the side that she turns towards, and keeps it until she turns back. */
  private swept({ outside, motion }: Ship, dt: number): void {
    const now = outside.round ?? 0;
    const turned = -motion.spin.y * 5;
    const side = Math.abs(turned) > 0.2 ? Math.sign(turned) : Math.sign(now) || 1;
    const goal = side * Math.min(FLANK, Math.max(QUARTER, Math.abs(turned)));
    outside.round = now + (goal - now) * (1 - Math.exp(-0.55 * dt));
  }

  /** The things that somebody has put up in her, and the chart on her table. */
  private furnishings(vessel: Vessel, ship: Ship, mine: boolean, dt: number, still: boolean): void {
    const { view, motion } = ship;
    if (!ship.decor) {
      ship.decor = new Decor(view.light);
      view.room.add(ship.decor.root);
      ship.decor.show(vessel.decor);
    }
    if (!mine || !this.inside) return;
    ship.decor.update(dt, this.lead.copy(this.plumb).normalize(), still);
    this.relief ??= new SeaRelief(
      (x, z) => this.services?.world.heightAt(x, z) ?? null,
      this.water,
    );
    const { x, z } = motion.position;
    this.relief.place(x, z, motion.heading);
    if (!this.relief.advance() || this.laid === ship) return;
    this.laid = ship;
    view.lay(this.relief.geometry);
  }

  /** Nothing is worked out about her while she lies to herself, but the sea never quite rests. */
  private stir(
    { motion, bob }: Ship,
    _: number,
    seconds: number,
    far: number,
    still: boolean,
  ): void {
    if (bob <= 0 || still || far > 260 || motion.position.y < -0.8) return;
    const { at, lie, turn, euler } = this;
    at.y += bob * (0.05 * Math.sin(seconds * 0.62) + 0.025 * Math.sin(seconds * 0.93 + 1));
    euler.set(
      bob * 0.0022 * Math.sin(seconds * 0.41),
      0,
      bob * (0.007 * Math.sin(seconds * 0.53) + 0.003 * Math.sin(seconds * 0.87)),
      'YXZ',
    );
    lie.multiply(turn.setFromEuler(euler));
  }

  /** Doors let go of their seals for whoever comes near, and shut behind them. */
  private swing(ship: Ship, mine: boolean, dt: number, still: boolean): void {
    ship.bob = Math.max(0, Math.min(1, ship.bob + (ship.motion.asleep ? dt / 6 : -dt / 2)));
    const eye = mine && !this.wheel ? this.eyes() : null;
    const below = !!eye && !this.outdoors;
    const ease = (now: number, goal: number, seconds: number) =>
      still ? goal : now + Math.max(-dt / seconds, Math.min(dt / seconds, goal - now));
    for (const { name, at } of doorways) {
      const near =
        below && ship.works.fit.closed && Math.hypot(eye[0] - at[0], eye[2] - at[2]) < 1.5;
      const was = ship.doors[name];
      if (near && was === 0) this.cue('ship_door_on');
      ship.doors[name] = ease(was, near ? 1 : 0, 0.4);
    }
    const out =
      mine &&
      (!!this.climb ||
        (this.outdoors && !!eye && Math.hypot(eye[0] - SAIL_DOOR[0], eye[2] - SAIL_DOOR[2]) < 1.9));
    ship.hatch = ease(ship.hatch, out ? 1 : 0, 0.7);
  }

  private readonly frame: Loose<HorizonFrame> = {
    ...{ stopped: 0, flat: false, lights: false, rudder: 0, planes: 0, throttle: 0, load: 0 },
    ...{ quiet: false, tanks: 0, venting: 0, blowing: 0, speed: 0, depth: 0, under: 40 },
    ...{ hatch: 0, pool: 0, clamps: 0, bilge: 0, harm: 0, daylight: 1, far: 0 },
    ...{ inside: false, alarm: false, still: false },
    power: { drive: false, pumps: false, house: false, bay: false },
    screws: [0, 0],
    thrust: [0, 0],
    anchor: null,
    doors: {
      ...{ saloon: 0, passage: 0, bay: 0, engines: 0 },
      ...{ workshop: 0, stores: 0, quarters: 0, laboratory: 0 },
    },
    driven: null,
    leaks: [],
    plumb: this.plumb,
    readings: null,
  };
  private readonly sprays: number[] = [];
  private picture(
    vessel: Vessel,
    ship: Ship,
    mine: boolean,
    far: number,
    daylight: number,
    still: boolean,
    away: number,
  ): HorizonFrame {
    const { motion, works, bay } = ship;
    const { frame, sprays, plumb } = this;
    plumb
      .copy(ship.pushed)
      .multiplyScalar(motion.asleep || still ? 0 : -1)
      .clampLength(0, 6);
    plumb.y -= 9.8;
    plumb.applyQuaternion(this.unturn.copy(this.lie).invert());
    frame.power = works.on;
    frame.stopped = works.handle;
    frame.flat = !this.live(vessel);
    // One that is left alone keeps a light on, as long as it has something to burn.
    frame.lights = vessel.lights && mine && this.inside;
    frame.screws = motion.screws;
    frame.thrust = motion.thrust;
    frame.rudder = motion.rudder;
    frame.planes = motion.planes;
    frame.throttle = mine ? this.telegraph.lever : 0;
    frame.load = motion.load;
    frame.quiet = this.orders.quiet && mine;
    frame.tanks = motion.tanks;
    frame.venting = motion.venting;
    frame.blowing = motion.blowing;
    frame.speed = motion.asleep ? 0 : motion.pace;
    frame.depth = motion.depth;
    frame.under = motion.clearance;
    const { anchor } = motion;
    if (anchor) {
      this.lead.fromArray(this.world(motion, HAWSE)).negate();
      this.lead.add(this.inner.fromArray(anchor.at)).applyQuaternion(this.unturn);
    }
    frame.anchor = anchor && { chain: anchor.chain, lead: this.lead };
    frame.doors = ship.doors;
    frame.hatch = ship.hatch;
    frame.pool = bay.doors;
    frame.clamps = bay.clamps;
    frame.driven = mine ? this.wheel : null;
    frame.inside = mine && this.inside && away === 0;
    if (this.services) frame.gaze = this.services.render.camera.quaternion;
    sprays.length = 0;
    for (const i of vessel.leaks.keys()) sprays.push(works.spray(i, -motion.position.y));
    frame.leaks = sprays;
    frame.bilge = vessel.bilge;
    frame.harm = 1 - vessel.hull;
    frame.alarm = mine && this.troubled(vessel, ship);
    frame.daylight = daylight;
    frame.far = far;
    frame.still = still;
    frame.readings = mine && this.inside ? this.readings(vessel, ship) : null;
    return frame;
  }

  /** What only the one that somebody is aboard has: beams that light things, and dry rooms. */
  private aboardFrame(
    { render }: GameServices,
    { motion }: Ship,
    at: Vector3,
    lie: Quaternion,
  ): void {
    this.lamp.position.set(0, -2.2, -16.8).applyQuaternion(lie).add(at);
    this.lamp.direction
      .set(0, this.lamp.power > 2 ? -0.3 : -0.16, -1)
      .normalize()
      .applyQuaternion(lie);
    // The surface goes right through her rooms. At her ends the view keeps it out by itself.
    const { y } = motion.position;
    const awash = this.inside && !this.outdoors && y > -2 && y < 1.2;
    const roofed = this.inside && !this.outdoors;
    const { box, dry } = this;
    if (roofed) box.compose(at, lie, UNIT);
    render.setDryRoom?.(
      awash ? dry.multiplyMatrices(box, this.walls).invert() : null,
      roofed ? box.multiply(this.rooms).invert() : null,
    );
  }

  /** Take every one of them out of the scene, with all that was put into it. */
  override clear(): void {
    for (const { view, decor } of this.machines.values()) {
      view.lay(null);
      decor?.dispose();
    }
    this.laid = null;
    super.clear();
  }

  /** A drive fills up in the rack, on the current of the bay. */
  private trickle(vessel: Vessel, { works }: Ship, dt: number): void {
    const { cradle, power } = vessel;
    if (!cradle || cradle.charge >= 1 || !works.on.bay || vessel.charge < RESERVE) return;
    const step = Math.min(1 - cradle.charge, dt / 20);
    if (power.draw(step * 10)) vessel.cradle = { ...cradle, charge: cradle.charge + step };
  }

  // --------------------------------------------------------------------------------- Helm

  private controls(services: GameServices, vessel: Vessel, ship: Ship, dt: number): void {
    const { input } = services;
    const { motion, works } = ship;
    if (this.phase === 'aboard') {
      if (this.wheel) {
        if (input.wasPressed('interact') && !this.asked) this.rise(vessel);
        this.asked = false;
      }
      if (this.wheel) {
        if (input.wasPressed('lamp')) {
          vessel.lights = !vessel.lights;
          this.cue('helm_switch');
        }
        if (input.wasPressed('use_equipment')) this.keep(!this.course);
        if (input.wasPressed('horn')) {
          this.horn = HORN;
          this.sing('ship_horn');
        }
        const way = Number(input.isDown('move_forward')) - Number(input.isDown('move_back'));
        if (this.telegraph.step(dt, way)) this.cue('helm_switch');
        if (way) this.moved = SHOWN;
      }
      this.caution(vessel, ship, dt);
      this.reword(vessel, ship);
    }
    const dip = Math.max(
      this.phase === 'entering'
        ? 1 - Math.abs(this.age / (ENTER / 2) - 1)
        : this.phase === 'leaving'
          ? Math.min(1, this.age / (LEAVE / 2))
          : 0,
      this.climb ? 1.2 - 1.2 * Math.abs(this.climb.age / (CLIMB / 2) - 1) : 0,
    );
    this.veil.set(dip);
    this.horn -= dt;
    if (this.horn > 0)
      services.bus.emit('engine:load', { engine: 'horizon', load: motion.load, noise: 1 });
    else this.sound(works.on.drive ? 0.06 + 0.94 * motion.load : 0, motion.noise);
    if (this.inside) this.enclose(!this.outdoors, works.on.house);
    this.report(this.inside && this.wheel ? this.gauges(vessel, ship) : null);
    this.prompt(dt, 'Get up', [
      ['move_forward', 'ahead'],
      ['move_back', 'astern'],
      ...(this.wheel === 'deck' || !works.fit.closed
        ? []
        : ([
            ['swim_up', 'rise'],
            ['swim_down', 'dive'],
          ] as const)),
      ['sprint', 'faster'],
      ['quiet', 'quieter'],
      ['use_equipment', this.course ? 'let go of the course' : 'keep this course'],
      ['lamp', 'lights'],
      ['horn', 'horn'],
    ]);
    const name = this.wheel ? (this.yard.watching?.() ?? null) : null;
    this.watch.hidden = !name;
    if (name && this.watch.textContent !== name) this.watch.textContent = name;
    this.moved -= dt;
    this.ordered(
      !!this.wheel && this.phase === 'aboard' && (this.moved > 0 || !!this.yard.away?.()),
    );
  }
  /** Seconds for which the order to the engines still shows. */
  private moved = 0;
  private ordering = '';
  private ordered(shown: boolean): void {
    const { scale, course } = this;
    scale.hidden = !shown;
    const lever = shown ? this.telegraph.lever.toFixed(2) : '';
    const now = `${lever}${String(!!course)}`;
    if (!shown || now === this.ordering) return;
    this.ordering = now;
    scale.style.setProperty('--lever', lever);
    scale.toggleAttribute('data-course', !!course);
    scale.textContent = `${orderOf(this.telegraph.lever)}${course ? ' · keeping course' : ''}`;
  }

  /** What she is doing decides what can be done aboard, so the words for it follow. */
  private reword(vessel: Vessel, { motion, works }: Ship): void {
    const { anchor, clearance } = motion;
    const now = [
      motion.speed > AT_REST,
      this.dryDeck(motion),
      Math.floor(Math.min(40, clearance)),
      Math.round(motion.depth),
      anchor && Math.round(anchor.chain),
      works.on.house,
      works.on.drive,
      this.playing > this.now,
      Math.ceil(vessel.hull * 100),
      this.heldBy(vessel)?.charge.toFixed(2),
      vessel.cradle?.charge.toFixed(2),
    ].join();
    if (now === this.worded) return;
    this.worded = now;
    this.interactions.relabel();
  }

  private troubled(vessel: Vessel, { works, motion }: Ship): boolean {
    return (
      vessel.broken ||
      this.spent ||
      works.leaking ||
      vessel.bilge > 0.1 ||
      vessel.hull < 0.3 ||
      motion.depth > this.rated(vessel)
    );
  }
  private caution(vessel: Vessel, ship: Ship, dt: number): void {
    const { charge } = vessel;
    const { motion, works } = ship;
    const over = motion.depth - this.rated(vessel);
    this.warn(
      'low',
      charge < LOW && charge > RESERVE,
      charge > LOW + 0.1,
      'Her cells are low. Lie near a home that has power, or switch off what she does not need.',
    );
    this.warn(
      'reserve',
      charge < RESERVE && charge > 0,
      charge > RESERVE + 0.05,
      'She is on the last of her charge, and goes slowly to save it.',
    );
    this.warn(
      'pressure',
      over > -MARGIN && over <= 0 && motion.depth > 1,
      over < -MARGIN - 6,
      'Her hull is close to its limit. Do not take her much deeper.',
    );
    this.warn('crushing', over > 0, over < -2, 'Too deep. The sea is pushing her seams open.');
    this.warn(
      'bilge',
      vessel.bilge > 0.25,
      vessel.bilge < 0.05,
      'Water is standing on her floors. She is getting heavy.',
    );
    this.warn(
      'hull',
      vessel.hull < 0.3 && !vessel.broken,
      vessel.hull > 0.4,
      'Her hull will not take much more. The board on the bridge shows where to mend it.',
    );
    this.free = motion.halt ? 0 : this.free + dt;
    this.warn(
      'halt',
      motion.halt !== null && !!this.wheel,
      this.free > 6,
      motion.halt === 'edge'
        ? 'Nothing past here is charted. Turn back.'
        : 'There is rock ahead. She will not go further this way.',
    );
    this.alarm -= dt;
    if (this.alarm > 0 || this.outdoors) return;
    if (over <= 0 && vessel.bilge < 0.12 && !(works.leaking && vessel.hull < 0.3)) return;
    this.alarm = 11;
    this.sing('ship_alarm');
  }

  private state(vessel: Vessel, ship: Ship): string {
    const { motion, works } = ship;
    const over = motion.depth - this.rated(vessel);
    if (vessel.broken) return 'Hull broken';
    if (vessel.stopped) return 'Emergency stop';
    if (this.spent) return 'Cells flat';
    if (motion.blown) return 'Blowing all tanks';
    if (works.restarting) return 'Coming back';
    if (over > 0) return 'Too deep';
    if (works.leaking) return 'Seam open';
    if (vessel.bilge > 0.1) return 'Taking water';
    if (motion.halt === 'edge') return 'End of the chart';
    if (motion.halt) return 'Rock ahead';
    if (over > -MARGIN && motion.depth > 1) return 'Near her limit';
    if (vessel.hull < 0.3) return 'Hull damaged';
    if (vessel.charge < LOW) return vessel.charge < RESERVE ? 'On the reserve' : 'Low charge';
    if (vessel.rising) return 'Being built';
    if (this.course) return 'Keeping course';
    if (ship.fed && vessel.charge < 1) return 'Charging from home';
    if (motion.anchor) return motion.anchor.set ? 'At anchor' : 'Anchor moving';
    if (motion.speed < 0.3) return motion.depth > 0.5 ? 'Holding her depth' : 'Lying to';
    return this.orders.quiet ? 'Running quiet' : 'Under way';
  }
  private readings(vessel: Vessel, ship: Ship): HorizonReadings {
    const { motion, works } = ship;
    return {
      speed: motion.pace,
      depth: motion.depth,
      rated: this.rated(vessel),
      heading: motion.heading,
      course: this.course?.heading ?? null,
      pitch: motion.pitch,
      roll: motion.heel,
      charge: vessel.charge,
      hull: vessel.hull,
      tanks: motion.tanks,
      flow: ship.flow,
      under: motion.clearance >= 40 ? Infinity : motion.clearance,
      throttle: this.telegraph.lever,
      power: works.on,
      chain: motion.anchor?.chain ?? null,
      leaks: vessel.leaks,
      lights: vessel.lights,
      quiet: this.orders.quiet,
      state: this.state(vessel, ship),
      alarm: this.troubled(vessel, ship),
    };
  }
  private gauges(vessel: Vessel, ship: Ship): Instruments {
    const { motion } = ship;
    const rated = this.rated(vessel);
    return {
      name: vessel.name,
      depth: Math.max(0, Math.floor(motion.depth)),
      rated: Math.round(rated),
      charge: Math.ceil(vessel.charge * 100) / 100,
      hull: Math.ceil(vessel.hull * 100) / 100,
      state: vessel.broken
        ? 'disabled'
        : this.spent
          ? 'flat'
          : motion.depth > rated - MARGIN && motion.depth > 1
            ? 'pressure'
            : ship.fed && vessel.charge < 1
              ? 'charging'
              : this.orders.quiet
                ? 'quiet'
                : 'ready',
    };
  }

  // ------------------------------------------------------------------------------ Slipway

  site(
    definition: VehicleDefinition,
    { eye, look }: { readonly eye: Vec3; readonly look: Vec3 },
  ): Launch {
    const heading = Math.atan2(-look[0], -look[2]);
    const ahead = (metres: number): Vec3 => [
      eye[0] - Math.sin(heading) * metres,
      0,
      eye[2] - Math.cos(heading) * metres,
    ];
    const { water } = this;
    if (!this.charted) while (!water.survey());
    this.charted = true;
    water.survey();
    const wanted = ahead(40);
    let at: Vec3 = wanted;
    let turned = heading + Math.PI / 2;
    // Side on to whoever builds her, so that they see all of her.
    const place = water.nearest(wanted[0], wanted[2], 34);
    if (place) {
      at = place.at;
      const across = Math.atan2(eye[0] - at[0], eye[2] - at[2]) + Math.PI / 2;
      turned =
        [across, across + Math.PI].find((way) => water.fits(at[0], at[2], way)) ?? place.heading;
    }
    const { vessels } = this.kit.fleet;
    const far = Math.hypot(at[0] - eye[0], at[2] - eye[2]);
    const problem = this.kit.fleet.of(this.craft).length
      ? 'You have one already. There is not a second like her.'
      : vessels.length >= FLEET_LIMIT
        ? 'Take one of your vehicles apart first.'
        : !place
          ? 'She needs deep, open water. Face the sea from the shore.'
          : far < 18
            ? 'She needs more room than that. Step back from the water.'
            : vessels.some(({ position: [x, , z] }) => Math.hypot(x - at[0], z - at[2]) < 24)
              ? 'Another vehicle is in the way.'
              : null;
    return { definition, at, heading: turned, tilt: [0, 0], problem };
  }
  private charted = false;
  /** Somewhere that she can lie after the land has changed, or null. */
  stand(x: number, z: number, heading: number): Pose | null {
    while (!this.water.survey());
    if (this.water.fits(x, z, heading)) {
      this.euler.set(0, heading, 0, 'YXZ');
      return { position: [x, 0, z], turn: this.turn.setFromEuler(this.euler).toArray() };
    }
    const place = this.water.nearest(x, z);
    if (!place) return null;
    this.euler.set(0, place.heading, 0, 'YXZ');
    return { position: place.at, turn: this.turn.setFromEuler(this.euler).toArray() };
  }

  override dispose(): void {
    this.empty();
    this.clear();
    this.watch.remove();
    this.scale.remove();
    this.relief?.dispose();
    this.relief = null;
    this.beacons?.dispose();
    this.beacons = null;
    this.paint = null;
    releaseHorizon();
    super.dispose();
  }
}
