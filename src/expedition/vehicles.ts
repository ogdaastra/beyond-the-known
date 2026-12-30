import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import {
  audioCueId,
  entityId,
  FIXED_TIMESTEP_SECONDS,
  PETTING,
  stroking,
  SYSTEM_ORDER,
  vehicleId,
  type AirPocket,
  type AirSample,
  type CharacterBody,
  type EntityId,
  type Escorted,
  type GameEventMap,
  type GameServices,
  type Handles,
  type GameSystem,
  type InputAction,
  type Looming,
  type RaycastHit,
  type Ride,
  type Seat,
  type Unsubscribe,
  type Vec3,
} from '../contracts';
import { keyName } from '../core';
import { lieOn, Moored, rides, type Lying } from './afloat';
import { AtHand } from './at-hand';
import { Beacons } from './beacons';
import { carried, Footing } from './bedrock';
import { Bubbles } from './bubbles';
import type { Outside } from './chase-view';
import type { Expedition } from './expedition';
import { HULL, type Berth, type Vessel } from './fleet';
import { Headlights } from './headlights';
import { approach, clearWay, Homing, inSight, STAND } from './homing';
import type { Readings } from './helm-screen';
import type { Asked } from './manta-helm';
import { crushing, FLOAT, LIGHTS, Manta, QUIET, type Helm, type Stick, type Waves } from './manta';
import { DUCTS, hullOver, LAMPS, mantaParts, releaseManta, SEAT } from './manta-model';
import { EYE, LENS } from './manta-eye';
import { MantaSplash } from './manta-splash';
import { handAt } from './livery/livery';
import {
  GATHERS,
  MantaCabin,
  MantaPaint,
  MantaView,
  wingBend,
  type HullFrame,
  type Stirring,
} from './manta-view';
import { nameplate } from './nameplate';
import { FACE } from './headgear';
import { around, opens } from './resettle';
import { ScanBeam } from './scan-beam';
import { Sounder } from './sounder';
import { SurfaceWake } from './surface-wake';
import { swell, swellCount, swellSecond, wingbeat } from './swell';
import { SwellRing } from './swell-ring';
import { WheelDust } from './wheel-dust';
import { WhistlePattern } from './whistle-pattern';
import { SettleIn, smooth, stepIn } from './step-in';
import { Throttle } from './throttle';
import { hueOf } from './stirring/life';
import { Manner, type Feels, type Voice } from './stirring/manner';
import { HULL_REACH, HullSkin } from './stirring/touch';
import { Veil } from './veil';
import './vehicles.css';

type Triple = [number, number, number];
/** Metres from the middle of its hull to the skin of a large animal, at least. */
const BEAM = 1.5;
/** Where the hull is and how it lies: x, y, z, yaw, pitch, roll. */
type Lie = [number, number, number, number, number, number];
type Phase = 'none' | 'boarding' | 'piloting' | 'docking' | 'casting' | 'leaving';
type Instruments = NonNullable<GameEventMap['vehicle:instruments']>;

export interface Beam {
  readonly on: boolean;
  readonly metres: number;
  readonly position: Vector3;
  readonly direction: Vector3;
}
interface PromptLabel {
  readonly text: string;
  readonly blocked?: boolean;
  /** Stays in view where the words round it are left out. */
  readonly name?: string;
}
interface Registrar {
  register(id: EntityId, verb: 'use', site?: undefined, label?: () => PromptLabel): Unsubscribe;
  relabel(): void;
}
/** What a scan that is going on has to tell: how far it has got, and the point that it is on. */
export interface Reading {
  readonly progress: number;
  readonly spot: Vec3 | null;
}
/** What a hull can know of the explorer, and of whatever else is about. */
export interface Company {
  looming(): readonly Looming[];
  /** How full their chest is, and what is left of the air that they carry, from 0 to 1. */
  chest(): number;
  air(): number;
  /** The lamp that they carry is lit. */
  lamp(): boolean;
  /** Where their hands lie on something. */
  palms(): readonly { readonly at: Vector3; readonly normal: Vector3 }[];
}
/** How somebody wants to fly. */
export interface Flying {
  /** By hand, with a throttle, and not by where they look. */
  readonly hand: boolean;
  /** Pushed ahead, the stick brings the nose up. */
  readonly push: boolean;
  /** They have the mouse upside down for looking, which is no way to fly. */
  readonly upended: boolean;
  /** The hull comes level when they let go of the stick. */
  readonly levels: boolean;
}
const BY_EYE: Flying = { hand: false, push: false, upended: false, levels: false };
/** Keys that let them look round. The mouse does not fly for as long as one of them is held. */
const looks = ['free_look', 'scan', 'look_up', 'look_down', 'look_left', 'look_right'] as const;
/** Radians of the view that a mouse has to go for the whole stick, and how soon that comes back. */
const [SWEEP, RETURNS] = [0.55, 3.2];

const nobody: Company = {
  looming: () => [],
  chest: () => 0.5,
  air: () => 1,
  lamp: () => false,
  palms: () => [],
};
interface Parked {
  readonly view: MantaView;
  readonly hull: Moored;
  readonly stirring: { -readonly [K in keyof Stirring]: Stirring[K] } | null;
  readonly off: Unsubscribe[];
}

const CRAFT = 'manta';
/** Seconds from the hatch to the seat, half of it on the way and half as the light comes up. */
const BOARD = 1.25;
const LEAVE = 0.8;
const DOCKING = 3.6;
const CASTING = 2.2;
/** How close the hull has to come before a dock can take it. */
const CALL = 9;
/** The same for the dock it has just left, which lets go of it further out than this. */
const RECALL = 3.5;
/** Metres that it has to be below the clamps of a bay before that takes it in. */
const BENEATH = 2.6;
/** Water runs out of the cabin through its floor. */
const DRAIN = 1.7;
const DOCK_CHARGE = 1.2;
const DOCK_MEND = 0.012;
const FILM = 0.08;
const PATCH = 0.35;
const LOW = 0.2;
/** Below this the hull saves what is left: no boost, slower motors and dimmer lamps. */
const RESERVE = 0.1;
const THRIFT = { speed: 0.62, drain: 0.34, light: 0.55 } as const;
/** A cell that ran flat has to hold this much again before the motors come back. */
const RESTART = 0.03;
/** The film finds a little light even at night, from the water itself. */
const NIGHT_FILM = 0.16;
/** A knock that leaves less hull than this opens a seam. */
const LEAKS = 0.55;
/** Seconds for a wide open seam to fill the cabin in deep water. */
const FILL = 62;
/** Hull that one pot of paste gives back when it is worked in from the seat. */
const SEAL = 0.15;
const FLOOR = -0.5;
const UNIT = new Vector3(1, 1, 1);
const UP = new Vector3(0, 1, 0);
/** The scanner of a hull that nobody flies. */
const IDLE: { look: Quaternion | null; reading: number } = { look: null, reading: 0 };
/** Metres in front of the nose that are looked at before a swell may carry the hull there. */
const AHEAD = 30;
/** Metres from the middle of the hull at which that look is taken: the nose and both wings. */
const abreast = [0, -1.7, 1.7] as const;
/** Share of a swell that the wings have to catch before anybody would call it a ride. */
const TELL = 0.3;
/** Metres above the rated depth at which the instruments start to complain. */
const MARGIN = 5;
/** Metres of open sea that it wants in front of it before it leaps. */
const RUNWAY = 42;
/** Metres over the sea at which one that nobody flies has been left on land. */
const ASHORE = 0.7;
/** Seconds on a bank after which the sea is given some help. */
const STUCK = 9;
const HELP = 12;
/** Seconds in a Manta after which nobody needs them any more. */
const TAUGHT = 30;
const VIEW = 400;
/** Metres within which small company under the wings of a parked one can be seen. */
const COMPANY = 48;
/** Load of the motors that nothing small keeps up with. */
const FLAT_OUT = 0.9;
const feelers: readonly (readonly [number, number, number, number])[] = [
  [0, 0, -1, HULL.long + 0.2],
  [0, 0, 1, HULL.long],
  [-1, 0, 0, HULL.wide],
  [1, 0, 0, HULL.wide],
];
/** Hull lost to an animal that has had enough of being crowded. */
const SHOVE = 0.12;
/** Share of what a breaking wave does to a swimmer that a hull does not feel. */
const LADEN = 0.6;

/** Seconds from the end of the call until it is on its way. */
const HEEDS = 1.6;
/** Metres from somebody within which one that nothing hides swims from where it is. */
const ABOUT = 75;
/** Metres that somebody on land may be from the water that it comes to. */
const SHORE = 70;
/** Metres over the rated depth at which one that comes by itself stays, and below that it is of no use. */
const [SPARES, BELOW] = [3, 14];
/** Seconds between two notes on its way. */
const HUMS = 7;

/** Where a pilot can climb out, in the hull's frame: the middle of their body. */
const steps: readonly Triple[] = [
  [-1.8, 0.1, -1.5],
  [1.8, 0.1, -1.5],
  [0, 1.75, -0.4],
  [0, 0.2, -3.3],
  [0, 0.2, 3.3],
];

const clampTo = (value: number, most: number) => Math.max(-most, Math.min(most, value));
const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

const voices: Readonly<Record<Voice, string>> = {
  hums: 'manta_low',
  starts: 'manta_start',
  sighs: 'manta_breath',
};
/** Metres at which a hand can be laid on a wing, and that it moves there. */
const [ARM, STROKE] = [1.5, 0.2];
/** Metres at which somebody in the water is beside a hull, and at which the eye under it sees them. */
const [BESIDE, SEES] = [14, 18];
/** The ends of a hull, a little further out than its solid parts, and the way that they turn. */
const ends: readonly (readonly [at: Triple, way: Triple])[] = [
  [
    [0, 0, -2.5],
    [-1, 0, 0],
  ],
  [
    [0, 0, 2.5],
    [1, 0, 0],
  ],
  [
    [2.6, 0.1, 0.5],
    [0, 0, -1],
  ],
  [
    [-2.6, 0.1, 0.5],
    [0, 0, 1],
  ],
];

/** The nearest place where a hull can float with room round it, and swim on from there. */
function openWater({ world, physics }: GameServices, at: Vec3): Vec3 | null {
  const ground = {
    heightAt: (x: number, z: number) => world.heightAt(x, z),
    depthAt: (point: Vec3) => world.sampleWater(point, true).depth,
  };
  const clear = [
    [0, 0],
    [5, 0],
    [-5, 0],
    [0, 5],
    [0, -5],
  ] as const;
  for (const [x, z] of around(at, 4)) {
    if (!clear.every(([dx, dz]) => (world.heightAt(x + dx, z + dz) ?? 0) < -2.5)) continue;
    if (physics.raycast([x, 8, z], [0, -1, 0], 10, ['static'])) continue;
    if (opens(ground, x, z, true)) return [x, -FLOAT, z];
  }
  return null;
}

/** The player's fleet in the world: boarding, piloting, docking, and everything a hull does. */
export class Vehicles implements GameSystem, AirPocket {
  readonly id = 'vehicles';
  // After the controller has run this frame's steps, and after the habitats have moved.
  readonly order = SYSTEM_ORDER.gameplay + 2;
  private services: GameServices | null = null;
  private readonly off: Unsubscribe[] = [];
  private readonly parked = new Map<Vessel, Parked>();
  private paint: MantaPaint | null = null;
  private cabin: MantaCabin | null = null;
  private lamps: Headlights | null = null;
  private wake: Bubbles | null = null;
  private track: SurfaceWake | null = null;
  private spray: WheelDust | null = null;
  private splash: MantaSplash | null = null;
  private sounder: Sounder | null = null;
  private scanBeam: ScanBeam | null = null;
  private ring: SwellRing | null = null;
  private beacons: Beacons | null = null;
  private readonly veil = new Veil();
  private readonly panel = document.createElement('div');
  private readonly line = document.createElement('span');
  private readonly help = document.createElement('small');

  private phase: Phase = 'none';
  private vessel: Vessel | null = null;
  private body: CharacterBody | null = null;
  private readonly craft = new Manta();
  private readonly throttle = new Throttle();
  private readonly lie: Lie = [0, 0, 0, 0, 0, 0];
  private readonly before: Lie = [0, 0, 0, 0, 0, 0];
  private age = 0;
  /** The view has changed from outside the hull to inside it. */
  private aboard = false;
  private from: Vec3 = [0, 0, 0];
  private start: Lie = [0, 0, 0, 0, 0, 0];
  private berth: Berth | null = null;
  /** Height of the water in the cabin, in the hull's frame. */
  private flood = -Infinity;
  /** The cell ran flat and has not recovered. */
  private spent = false;
  private drip = 0;
  /** Seconds the cabin has been full to the roof. */
  private drowned = 0;
  private depth = 0;
  /** Height of the surface over it, or under it. */
  private level = 0;
  private quiet = false;
  /** What they have asked for with a hand that is still on its way. */
  private readonly atHand = new AtHand();
  private asked: Asked = { forward: 0, right: 0, rise: 0, stick: null };
  private helpFor = 0;
  private spill = 0;
  private told = '';
  private shown = '';
  private heard = -1;
  private alarm = 0;
  private creak = 0;
  private blocked = 0;
  private sounded = false;
  /** The swell that last carried the pilot, by its number. */
  private rode = -1;
  private readonly warned = new Set<string>();

  constructor(
    private readonly root: HTMLElement,
    private readonly interactions: Registrar,
    private readonly kit: Expedition,
    private readonly player: { setDown(feet: Vec3, yaw: number, pitch?: number): void },
    private readonly still: () => boolean = () => false,
    private readonly open: (vessel: Vessel) => void = () => undefined,
    /** Metres from the pilot's eyes to the camera, or 0 while they look out of the canopy. */
    private readonly away: () => number = () => 0,
    private readonly reading: () => Reading = () => ({ progress: 0, spot: null }),
    private readonly company: Company = nobody,
    private readonly flying: () => Flying = () => BY_EYE,
  ) {
    this.panel.className = 'helm-prompt';
    this.panel.setAttribute('role', 'status');
    this.panel.hidden = true;
    this.panel.append(this.line, this.help);
  }

  init(services: GameServices): void {
    if (this.services) throw new Error('Vehicles already active');
    this.services = services;
    const { bus, render, world } = services;
    this.root.append(this.veil.element, this.panel);
    this.wake = new Bubbles(render, 340, 'manta-wake');
    this.sounder = new Sounder(render, world);
    this.scanBeam = new ScanBeam(render);
    this.beacons = new Beacons(render, true);
    this.ring = new SwellRing(render);
    const release = world.addAirPocket?.(this);
    if (release) this.off.push(release);
    this.off.push(
      bus.on('save:loaded', () => {
        this.resume(services);
      }),
      bus.on('engine:paused', () => {
        this.heard = -1;
      }),
      bus.on('debug:teleport-requested', ({ position: [x, y, z] }) => {
        if (!this.vessel || this.phase === 'none') return;
        this.move(this.vessel, [x, y + 1.3, z]);
      }),
      bus.on('player:called', ({ call, open, position }) => {
        const now = services.clock.elapsed;
        const hailed = call === 'twice' || this.hail.heard(call, now);
        if (hailed && open && !this.active && !this.coming)
          this.called = { at: now + HEEDS, from: position };
      }),
      bus.on('interaction:performed', ({ target }) => {
        for (const vessel of this.parked.keys()) {
          const id = this.name(vessel);
          if (target === id) this.board(vessel);
          else if (target === `${id}_hold`) this.open(vessel);
          else if (target === `${id}_hull`) this.tend(vessel);
        }
      }),
    );
    // A game that continues at boot was read before anything here was listening.
    this.resume(services);
  }

  private name(vessel: Vessel): EntityId {
    return entityId(`veh_${String(vessel.id)}`);
  }

  /** In a seat, or on the way in or out of one. */
  get active(): boolean {
    return this.phase !== 'none';
  }
  /** Somebody at the controls has a scanner on the hull, and a cell to run it. */
  get scans(): boolean {
    const { vessel } = this;
    return !!vessel?.traits.scans && this.phase === 'piloting' && this.live(vessel);
  }
  /** Where the hull being flown is, or null. */
  get hullAt(): Vec3 | null {
    if (this.phase !== 'piloting') return null;
    for (const i of [0, 1, 2] as const) this.at[i] = this.lie[i];
    return this.at;
  }
  private readonly at: [number, number, number] = [0, 0, 0];

  /** Something alive has pushed it. That costs some hull, and never the last of it. */
  shoved(): void {
    const { vessel } = this;
    if (!vessel || !this.active || vessel.broken) return;
    vessel.hull = Math.max(Math.min(vessel.hull, 0.12), vessel.hull - SHOVE * vessel.traits.wear);
    this.cue('hull_bump');
    this.spring(vessel, SHOVE);
    this.notify('Something shoved the hull. Leave it some room.');
  }

  /**
   * Something is wearing the plating away, by this share of it since the last call. It stops short
   * of the last of the hull, the same as everything else alive.
   */
  gnawed(id: number, share: number): void {
    const vessel = this.kit.fleet.vessels.find((one) => one.id === id);
    if (!vessel || vessel.broken) return;
    vessel.hull = Math.max(Math.min(vessel.hull, 0.12), vessel.hull - share * vessel.traits.wear);
    const now = this.services?.clock.elapsed ?? 0;
    if (vessel !== this.piloted || now < this.grated) return;
    this.grated = now + 25;
    this.notify('Something is grating at the hull. Cut the motors, or outrun it.');
  }
  private grated = 0;

  /** Seconds until somebody who climbs in is through the hatch, or null. */
  door(): number | null {
    return this.phase === 'boarding' && !this.aboard ? Math.max(0, BOARD / 2 - this.age) : null;
  }
  /** What the pilot has their hands on, or null for anybody else. */
  handles(): Handles | null {
    return this.active && this.aboard ? (this.cabin?.handles ?? null) : null;
  }
  /** The vehicle the player is aboard. */
  get piloted(): Vessel | null {
    return this.active ? this.vessel : null;
  }

  // -------------------------------------------------------------------------------- Scene

  /** A vehicle was launched, taken apart, docked or moved. */
  changed(): void {
    const { services } = this;
    if (!services) return;
    const vessels = this.kit.fleet.of(CRAFT);
    for (const [vessel, entry] of this.parked)
      if (!vessels.includes(vessel)) {
        if (this.coming?.vessel === vessel) this.arrives();
        this.lift(services, vessel, entry);
      }
    for (const vessel of vessels) {
      const entry = this.parked.get(vessel) ?? this.raise(services, vessel);
      // What hangs in the clamps of something that sails is left to whoever sails it.
      const held =
        (this.active && vessel === this.vessel) ||
        vessel === this.coming?.vessel ||
        !!vessel.berth?.afloat;
      if (held === (entry.hull.parts.length === 0)) continue;
      if (held) this.loosen(services, entry);
      else this.fix(services, vessel, entry);
    }
  }

  private raise(services: GameServices, vessel: Vessel): Parked {
    this.paint ??= new MantaPaint(services.cast);
    const view = new MantaView(services.render, this.paint);
    const { life } = vessel;
    const stirring = life && {
      life,
      manner: new Manner(life, (voice, loud) => {
        this.voiced(vessel, voice, loud);
      }),
      dark: 0,
    };
    const entry = { view, hull: new Moored(), off: [], stirring };
    this.parked.set(vessel, entry);
    return entry;
  }

  /** Solid and usable, for as long as nobody is flying it. */
  private fix({ physics }: GameServices, vessel: Vessel, entry: Parked): void {
    const id = this.name(vessel);
    const { heading } = vessel;
    entry.hull.place(vessel.position, heading);
    const box = (userData: string, at: Vec3, half: Vec3) => {
      const handle = physics.addCollider({
        group: 'static',
        position: this.point(vessel.position, heading, at),
        turn: heading,
        shape: { kind: 'box', halfExtents: half },
        userData,
      });
      entry.hull.parts.push({ handle, at, half });
    };
    box(id, [0, 0.15, -0.7], [0.86, 0.72, 1.55]);
    box(`${id}_hold`, [0, 0.05, 1.5], [0.5, 0.42, 0.75]);
    box(`${id}_hull`, [0, 0.02, 0.45], [2.35, 0.2, 0.95]);
    const label = (suffix: string, text: () => PromptLabel) => {
      entry.off.push(
        this.interactions.register(entityId(`${id}${suffix}`), 'use', undefined, text),
      );
    };
    label('', () => this.boardLabel(vessel));
    label('_hold', () => ({ text: 'Open the hold', name: nameplate(vessel) }));
    label('_hull', () => this.hullLabel(vessel));
  }
  private loosen({ physics }: GameServices, entry: Parked): void {
    for (const off of entry.off.splice(0)) off();
    for (const { handle } of entry.hull.parts.splice(0)) physics.removeCollider(handle);
  }
  private lift(services: GameServices, vessel: Vessel, entry: Parked): void {
    this.loosen(services, entry);
    entry.view.dispose();
    this.parked.delete(vessel);
  }

  private point([x, y, z]: Vec3, heading: number, [lx, ly, lz]: Vec3): Triple {
    const sin = Math.sin(heading);
    const cos = Math.cos(heading);
    return [x + lx * cos + lz * sin, y + ly, z - lx * sin + lz * cos];
  }

  private move(vessel: Vessel, at: Vec3): void {
    this.floated = [];
    for (const i of [0, 1, 2] as const) vessel.position[i] = this.lie[i] = this.before[i] = at[i];
    this.craft.stop();
    this.lever();
    this.layOn(vessel);
    this.before[1] = this.lie[1];
  }

  /** Take every vehicle out of the scene. The next save to load puts its own there. */
  clear(): void {
    const { services } = this;
    if (!services) return;
    for (const [vessel, entry] of [...this.parked]) this.lift(services, vessel, entry);
  }

  /** Everything follows the save that was just read, and the pilot stays in their seat. */
  private resume(services: GameServices): void {
    this.coming?.homing.dispose();
    this.coming = this.called = null;
    this.clear();
    this.leaveSeat();
    this.veil.drop();
    const { fleet } = this.kit;
    const vessel = fleet.of(CRAFT).find(({ piloted }) => piloted);
    fleet.moor();
    if (vessel) {
      this.take(services, vessel);
      this.aboard = true;
      this.phase = 'piloting';
      this.cabin?.show(true);
      this.helpFor = HELP;
    }
    this.changed();
  }

  // -------------------------------------------------------------------------------- Words

  private key(action: InputAction): string {
    const { input } = this.services ?? {};
    if (!input) return '';
    const name = keyName(input, action);
    return input.device === 'keys' ? name.toUpperCase() : name;
  }
  private cue(name: string, position: Vec3 | null = null): void {
    this.services?.bus.emit('audio:cue', { cue: audioCueId(name), position });
  }
  private notify(text: string): void {
    this.services?.bus.emit('ui:notification', { kind: 'system', text });
  }
  /** Why the key that they just pressed did nothing. It shows in quiet play as well. */
  private refuse(text: string): void {
    this.services?.bus.emit('ui:notification', { kind: 'answer', text });
  }
  private tell(vessel: Vessel, change: GameEventMap['vehicle:changed']['change']): void {
    this.services?.bus.emit('vehicle:changed', {
      vehicle: vehicleId(vessel.definition.id),
      change,
    });
  }
  /** Said once, until whatever caused it has clearly passed. */
  private warn(kind: string, active: boolean, over: boolean, text: string): void {
    if (over) this.warned.delete(kind);
    if (!active || this.warned.has(kind)) return;
    this.warned.add(kind);
    this.notify(text);
  }

  private condition(vessel: Vessel): string {
    return `${nameplate(vessel)}, hull ${String(Math.ceil(vessel.hull * 100))}%`;
  }
  private boardLabel(vessel: Vessel): PromptLabel {
    const name = nameplate(vessel);
    return vessel.broken
      ? { text: 'Its hull is breached. Patch it with seal paste.', name, blocked: true }
      : { text: `Board the ${name}`, name };
  }
  private hullLabel(vessel: Vessel): PromptLabel {
    const name = nameplate(vessel);
    if (vessel.hull > 0.995)
      return { text: vessel.livery?.wet ? 'Wet paint' : this.condition(vessel), name };
    const paste = this.patch();
    return paste
      ? { text: `Patch the hull · 1 ${this.kit.name(paste)}`, name }
      : {
          text: `Hull ${String(Math.ceil(vessel.hull * 100))}% · needs seal paste`,
          name,
          blocked: true,
        };
  }
  /** Seal paste in the pack, or else in the hold. */
  private paste(vessel: Vessel): boolean {
    return this.patch() !== null || vessel.cargo.count('itm_seal_paste') > 0;
  }

  private patch(): string | null {
    return this.kit.pack.count('itm_seal_paste') ? 'itm_seal_paste' : null;
  }

  /** One pot of paste on whatever is worst. */
  private tend(vessel: Vessel): void {
    if (vessel.hull > 0.995) {
      // There is nothing to mend, but it can be touched.
      const felt = this.layHand(vessel);
      const wet = felt && !!vessel.livery?.wet;
      if (!wet && (!felt || !vessel.life?.sign('feels'))) this.notify(`${this.condition(vessel)}.`);
      return;
    }
    const paste = this.patch();
    if (!paste) {
      this.cue('denied');
      return;
    }
    this.kit.spend([{ item: paste, count: 1 }]);
    vessel.hull = Math.min(1, vessel.hull + PATCH);
    vessel.leak = 0;
    this.cue('hull_patch', vessel.position);
    this.interactions.relabel();
    this.tell(vessel, 'repaired');
    this.services?.bus.emit('save:requested', { reason: 'checkpoint' });
  }

  /**
   * Work paste into a leaking seam from the seat. False when there is nothing to seal, so that the
   * same key can do its usual job.
   */
  seal(): boolean {
    const vessel = this.piloted;
    if (!vessel?.leak || vessel.broken || this.phase !== 'piloting') return false;
    const { kit } = this;
    // A pot in the hold is as good as one in the pack.
    if (this.patch()) kit.spend([{ item: 'itm_seal_paste', count: 1 }]);
    else if (!vessel.cargo.remove([{ item: 'itm_seal_paste', count: 1 }])) {
      this.cue('denied');
      this.refuse('No seal paste aboard. Go up: the leak stops at the surface, and the pumps win.');
      return true;
    }
    vessel.leak = 0;
    vessel.hull = Math.min(1, vessel.hull + SEAL);
    this.cue('hull_patch');
    this.notify('Seam sealed. The pumps are clearing the cabin.');
    this.tell(vessel, 'sealed');
    return true;
  }

  /** A blow on a hull that is already weak opens a seam. */
  private spring(vessel: Vessel, blow: number): void {
    if (vessel.hull >= LEAKS || vessel.broken) return;
    const before = vessel.leak;
    vessel.leak = Math.min(1, Math.max(before, 0.3) + (LEAKS - vessel.hull) * 0.5 + blow);
    if (before) return;
    this.drip = 0;
    this.tell(vessel, 'leaking');
    const key = this.key('recharge');
    const paste = this.paste(vessel);
    this.notify(
      paste
        ? `A seam has opened. Press ${key} to work seal paste into it, or go up.`
        : 'A seam has opened, and there is no seal paste aboard. Go up.',
    );
  }

  /** Power for something small, from the vehicle the player is sitting in. */
  outlet(): Vessel['power'] | null {
    const vessel = this.piloted;
    return vessel && this.aboard && vessel.charge > 0.3 && this.live(vessel) ? vessel.power : null;
  }

  /** Fit a spare cell to the vehicle the player is aboard. Says why when it cannot. */
  recharge(): string | null {
    const vessel = this.piloted;
    if (!vessel) return 'You are not aboard anything.';
    if (vessel.charge > 0.95) return `The ${vessel.name}'s cell is already full.`;
    // The same spare that fills a skimmer goes a shorter way in something this size.
    const given = this.kit.drain((1 - vessel.charge) / 0.5);
    if (typeof given === 'string') return given;
    vessel.power.charge += vessel.power.capacity * 0.5 * given;
    this.cue('cell_fit');
    return null;
  }

  // ------------------------------------------------------------------------ Hands and wings

  private skin: HullSkin | null = null;
  private stroke: {
    readonly vessel: Vessel;
    readonly at: Triple;
    readonly normal: Vec3;
    time: number;
  } | null = null;
  private readonly there = new Vector3();
  private readonly way = new Vector3();
  private readonly unlie = new Quaternion();

  /** What a line meets of a hull as it is drawn, in that hull's own frame. */
  private meets({ root }: MantaView, from: Vec3, way: Vec3, metres: number) {
    const { there, unlie } = this;
    unlie.copy(root.quaternion).invert();
    there
      .set(...from)
      .sub(root.position)
      .applyQuaternion(unlie);
    if (there.length() > HULL_REACH + metres) return null;
    this.way.set(...way).applyQuaternion(unlie);
    this.skin ??= new HullSkin(mantaParts().body);
    return this.skin.ray(there.toArray(), this.way.toArray(), metres);
  }
  /** The skin of any hull that a hand can be put on, along a line in the world. */
  readonly felt = (from: Vec3, way: Vec3, metres: number): RaycastHit | null => {
    let best: RaycastHit | null = null;
    for (const [vessel, { view }] of this.parked) {
      if ((this.active && vessel === this.vessel) || !view.root.visible) continue;
      const hit = this.meets(view, from, way, Math.min(metres, best?.distance ?? metres));
      if (!hit) continue;
      const { position, quaternion } = view.root;
      const point = this.there
        .set(...hit.point)
        .applyQuaternion(quaternion)
        .add(position);
      const normal = this.way.set(...hit.normal).applyQuaternion(quaternion);
      best = {
        point: point.toArray(),
        normal: normal.toArray(),
        distance: hit.distance,
        group: 'static',
        userData: this.name(vessel),
      };
    }
    return best;
  };

  /** They lay a hand on the wing that they look at. False when there is none within reach. */
  private layHand(vessel: Vessel): boolean {
    const view = this.parked.get(vessel)?.view;
    const { camera } = this.services?.render ?? {};
    if (!view || !camera || this.active) return false;
    const look = camera.getWorldDirection(new Vector3());
    const hit = this.meets(view, camera.position.toArray(), look.toArray(), ARM);
    // Only on what faces up, where a palm comes down on it.
    if (!hit || hit.normal[1] < 0.35) return false;
    this.stroke = { vessel, at: [...hit.point], normal: hit.normal, time: 0 };
    return true;
  }
  /** Where their hand is on a wing, for as long as they stroke it, or null. */
  get palm(): Vec3 | null {
    const on = this.stroke && this.parked.get(this.stroke.vessel);
    if (!this.stroke || !on) return null;
    const { at, time } = this.stroke;
    const { position, quaternion } = on.view.root;
    this.there
      .set(at[0], at[1], at[2] + STROKE * (stroking(time).along - 0.5))
      .applyQuaternion(quaternion)
      .add(position);
    return this.there.toArray();
  }
  letGo(): void {
    this.stroke = null;
  }
  /** Where the hull of a vehicle lies as it is drawn, or null when it is not. */
  lieOf(vessel: Vessel): Pick<MantaView['root'], 'position' | 'quaternion'> | null {
    return this.parked.get(vessel)?.view.root ?? null;
  }
  /** Where a hand lies on it now, in its own frame. */
  private handOn(vessel: Vessel, view: MantaView): Vec3 | null {
    const { stroke } = this;
    if (stroke?.vessel === vessel) {
      const { along } = stroking(stroke.time);
      const [x, y, z] = stroke.at;
      return stroke.time > PETTING.touch ? [x, y, z + STROKE * (along - 0.5)] : null;
    }
    for (const { at, normal } of this.company.palms()) {
      const from = this.probe.copy(at).addScaledVector(normal, 0.12).toArray();
      const hit = this.meets(view, from, [-normal.x, -normal.y, -normal.z], 0.3);
      if (hit) return hit.point;
    }
    return null;
  }

  // --------------------------------------------------------------------- What it has become

  private readonly spoke = new Set<Voice>();
  private voiced(vessel: Vessel, voice: Voice, loud: number): void {
    if (loud < 0.15) return;
    const name = voices[voice];
    const mine = this.active && vessel === this.vessel;
    this.cue(this.spoke.has(voice) ? `${name}_on` : name, mine ? null : vessel.position);
    this.spoke.add(voice);
  }

  /** The colour of what lived in the last hull, while it has no other, or null. */
  get stowaway(): Vec3 | null {
    const { remnant } = this.kit.fleet;
    return remnant && hueOf(remnant.deep);
  }

  /** Whatever got away from the last hull goes into the one that they lay a hand on. */
  private inherit(vessel: Vessel): void {
    if (this.kit.fleet.settleIn(vessel))
      this.parked.get(vessel)?.stirring?.manner.greet(this.services?.clock.elapsed ?? 0);
  }

  private readonly feels: { -readonly [K in keyof Feels]: Feels[K] } = {
    ...{ dt: 0, now: 0, still: false, flown: false, free: false, depth: 0 },
    ...{ at: [0, 0, 0], heading: 0, who: [0, 0, 0], swims: false, chest: 0.5, air: 1 },
    ...{ lamp: false, hand: null, looming: [], sun: null, day: 1, hull: 1 },
    ...{ turning: 0, lifting: 0, effort: 0 },
  };
  /** The hand that is on a hull goes on. Paint that is wet keeps the shape of where it came down. */
  private press(dt: number): void {
    const { stroke, services } = this;
    if (!stroke) return;
    const { vessel, at, normal, time } = stroke;
    stroke.time += dt;
    const root = this.parked.get(vessel)?.view.root;
    if (services && root && time <= PETTING.touch && stroke.time > PETTING.touch) {
      const { position, quaternion } = root;
      const who = this.there.copy(services.render.camera.position).sub(position);
      who.applyQuaternion(this.unlie.copy(quaternion).invert());
      if (vessel.livery?.press(handAt(at, normal, who.toArray())))
        services.bus.emit('save:requested', { reason: 'checkpoint' });
    }
    if (stroke.time > PETTING.over) this.stroke = null;
  }
  /** One frame in the life of everything that lives in a hull. */
  private stir({ clock, render, sky, world }: GameServices, dt: number): void {
    const { feels, company, lie, before, craft } = this;
    const { x, y, z } = render.camera.position;
    feels.dt = dt;
    feels.now = clock.elapsed;
    feels.still = this.still();
    feels.who = [x, y, z];
    feels.swims = !this.active && world.sampleWater([x, y, z]).submerged;
    feels.chest = company.chest();
    feels.air = company.air();
    feels.lamp = company.lamp();
    feels.looming = company.looming();
    feels.sun = sky?.sun ?? null;
    feels.day = sky?.daylight ?? 1;
    this.press(dt);
    for (const { livery } of this.kit.fleet.vessels)
      if (livery?.dry(dt)) this.interactions.relabel();
    const hour = sky?.seconds ?? clock.elapsed;
    for (const [vessel, entry] of this.parked) {
      const { stirring, view } = entry;
      if (!stirring) continue;
      const { life, manner } = stirring;
      const mine = this.active && vessel === this.vessel;
      const { position, berth, broken } = vessel;
      feels.flown = mine && this.aboard;
      const comes = vessel === this.coming?.vessel;
      feels.free = !berth && !comes && !(mine && !feels.flown) && !broken;
      feels.at = feels.flown ? [lie[0], lie[1], lie[2]] : position;
      feels.heading = vessel.heading;
      feels.depth = feels.flown ? this.depth : -position[1];
      feels.hull = vessel.hull;
      feels.turning = feels.flown ? wrap(lie[3] - before[3]) / FIXED_TIMESTEP_SECONDS : 0;
      feels.lifting = feels.flown ? (lie[4] - before[4]) / FIXED_TIMESTEP_SECONDS : 0;
      feels.effort = feels.flown ? craft.load : 0;
      const far = Math.hypot(position[0] - x, position[1] - y, position[2] - z);
      feels.hand = far < 6 && !mine ? this.handOn(vessel, view) : null;
      // A dock at home hangs in the sea like the home itself. The bay of a ship does not.
      vessel.growth?.pass(hour, berth?.afloat ? null : feels.depth, feels.flown);
      if (broken) this.kit.fleet.lose(vessel);
      else {
        if (feels.hand) this.inherit(vessel);
        const flown = feels.flown && this.phase === 'piloting';
        life.pass(dt, flown, feels.swims && far < BESIDE, berth ? null : feels.depth);
        vessel.hull = Math.min(1, vessel.hull + life.heal(dt, vessel.hull, broken));
      }
      manner.update(feels);
      const light = feels.day * Math.exp(-0.05 * Math.max(0, feels.depth));
      stirring.dark = 1 - smooth(Math.min(1, light / 0.55));
      if (!mine && !berth) this.turnRound(entry, vessel, dt);
    }
  }

  /** It comes round to whoever it knows, for as long as nothing is in its way. */
  private turnRound({ hull, stirring }: Parked, vessel: Vessel, dt: number): void {
    const { services } = this;
    const by = stirring?.manner.turnBy(dt, vessel.heading) ?? 0;
    if (!by || !services || !hull.parts.length) return;
    const { position, heading } = vessel;
    const way = Math.sign(by);
    for (const [at, [wx, , wz]] of ends) {
      const from = this.point(position, heading, at);
      const [tx, , tz] = this.point([0, 0, 0], heading, [wx * way, 0, wz * way]);
      const bed = services.world.heightAt(from[0], from[2], from[1] + 1);
      const free = bed !== null && bed < from[1] - 0.35;
      if (free && !services.physics.raycast(from, [tx, 0, tz], 0.6, ['static', 'terrain']))
        continue;
      stirring?.manner.gives();
      return;
    }
    vessel.heading = wrap(heading + by);
    hull.stir();
  }

  // ------------------------------------------------------------------------ Called to them

  /** Two short whistles with so long between them that nobody else takes them for one call. */
  private readonly hail = new WhistlePattern(['rising', 'rising']);
  private called: { readonly at: number; readonly from: Vec3 } | null = null;
  private coming: {
    readonly vessel: Vessel;
    readonly homing: Homing;
    /** Where it was asked to come, and the height that the land lets it have there. */
    goal: Vec3;
    /** The middle of them is what it goes to, for as long as they are in the sea. */
    readonly follows: boolean;
    hums: number;
    /** How often it got no further while they could see it. */
    stuck: number;
  } | null = null;

  /** Where a hull has to go for somebody who is here, or null when there is no sea near them. */
  private meeting(services: GameServices, from: Vec3): { goal: Vec3; follows: boolean } | null {
    const { world } = services;
    const [x, y, z] = from;
    const bed = world.heightAt(x, z, y + 0.4);
    if (y < -2.5 || (y < 1.2 && bed !== null && bed < -2.8))
      return { goal: [x, Math.min(y, -FLOAT), z], follows: true };
    const goal = openWater(services, from);
    return goal && Math.hypot(goal[0] - x, goal[2] - z) < SHORE ? { goal, follows: false } : null;
  }

  /** The call has got to it. One that has never grown used to them does not know what it means. */
  private heed(services: GameServices): void {
    const { called, kit, still } = this;
    const { camera } = services.render;
    if (!called || services.clock.elapsed < called.at) return;
    this.called = null;
    if (this.active || this.coming) return;
    const far = ({ position }: Vessel) =>
      Math.hypot(...position.map((value, i) => value - (called.from[i] ?? 0)));
    const known = kit.fleet
      .of(CRAFT)
      .filter(({ life }) => life?.sign('comes'))
      .sort((a, b) => far(a) - far(b));
    if (!known.length) return;
    const vessel = known.find((one) => !one.broken && one.charge > 0.02 && !one.berth?.afloat);
    if (!vessel) {
      const [one] = known;
      if (one?.berth?.afloat) this.notify(`The ${one.name} can't come. It is held in a bay.`);
      else this.notify(`The ${one?.name ?? ''} can't come. Its cell is flat.`);
      return;
    }
    const { berth, name, position, traits } = vessel;
    const entry = this.parked.get(vessel);
    const deepest = traits.depth - SPARES;
    if (-called.from[1] > deepest + BELOW) {
      this.notify(`You are deeper than the ${name} can go.`);
      return;
    }
    const { x, y, z } = camera.position;
    const meets = this.meeting(services, [x, y, z]);
    if (!meets) {
      this.notify(`The ${name} can't come. You are too far from open water.`);
      return;
    }
    const goal: Vec3 = [meets.goal[0], Math.max(meets.goal[1], -deepest), meets.goal[2]];
    if (!berth && Math.hypot(position[0] - x, position[1] - y, position[2] - z) < STAND + 5) {
      // It is here already.
      entry?.stirring?.manner.greet(services.clock.elapsed);
      this.voiced(vessel, 'hums', 0.8);
      return;
    }
    const waters = { physics: services.physics, heightAt: this.landAt };
    const swims =
      inSight(waters, camera, position) ||
      (!berth && far(vessel) < ABOUT && clearWay(waters, position, goal, STAND));
    const route = swims ? null : approach(waters, camera, goal, deepest);
    if (!swims && !route) {
      this.notify(`The ${name} can't get to you here. Try again in more open water.`);
      return;
    }
    const homing = new Homing(waters, position, vessel.heading, berth && this.wayOut(berth));
    if (route) homing.start(route);
    this.coming = { vessel, homing, goal, follows: meets.follows, hums: HUMS, stuck: 0 };
    if (berth) {
      vessel.berth = null;
      this.cue('dock_release', position);
      this.tell(vessel, 'released');
    }
    vessel.power.configure(traits.cell, 0);
    this.changed();
    this.interactions.relabel();
    for (const i of [0, 1, 2] as const) vessel.position[i] = homing.lie[i];
    vessel.heading = homing.lie[3];
    if (!still()) entry?.stirring?.manner.greet(services.clock.elapsed);
    this.voiced(vessel, 'hums', 1);
  }
  private readonly landAt = (x: number, z: number, below?: number) =>
    this.services?.world.heightAt(x, z, below) ?? null;

  /** One step of its way to them. */
  private come(services: GameServices): void {
    const { coming } = this;
    if (!coming || services.clock.paused) return;
    const { homing, vessel } = coming;
    const { traits } = vessel;
    const { camera } = services.render;
    const { x, y, z } = camera.position;
    if (coming.follows && y < 1) {
      const water = services.world.sampleWater([x, y - 0.3, z]);
      // Indoors they are out of its reach. It goes to where it last knew them to be.
      if (water.submerged && water.around === undefined) {
        const deepest = traits.depth - SPARES;
        coming.goal = [x, Math.max(Math.min(y, -FLOAT), -deepest), z];
      }
    }
    const dt = FIXED_TIMESTEP_SECONDS;
    const stand = coming.follows ? STAND : 1;
    const how = homing.step(dt, coming.goal, stand, traits);
    vessel.power.charge = Math.max(0, vessel.power.charge - homing.used);
    homing.used = 0;
    for (const i of [0, 1, 2] as const) vessel.position[i] = homing.lie[i];
    vessel.heading = wrap(homing.lie[3]);
    coming.hums -= dt;
    if (coming.hums <= 0) {
      coming.hums = HUMS;
      this.voiced(vessel, 'hums', 0.7);
    }
    if (how === 'there') {
      // Its solid parts come back once nobody is in the middle of them.
      if (this.within(vessel, [x, y, z])) return;
      this.arrives();
      this.voiced(vessel, 'sighs', 0.7);
      this.parked.get(vessel)?.stirring?.manner.greet(services.clock.elapsed);
      return;
    }
    if (how !== 'stuck') return;
    const waters = { physics: services.physics, heightAt: this.landAt };
    const route = inSight(waters, camera, homing.at)
      ? null
      : approach(waters, camera, coming.goal, traits.depth - SPARES);
    if (route) homing.start(route);
    else if (++coming.stuck > 3) this.arrives();
  }
  /** Is somebody's body where the solid parts of this hull would be? */
  private within({ position, heading }: Vessel, [x, y, z]: Vec3): boolean {
    const [s, c] = [Math.sin(heading), Math.cos(heading)];
    const [dx, dy, dz] = [x - position[0], y - position[1], z - position[2]];
    const [right, back] = [dx * c - dz * s, dx * s + dz * c];
    return Math.abs(right) < 2.8 && Math.abs(back) < 2.8 && dy > -1.2 && dy < 2.6;
  }
  /** It is where it was going, or as far as it gets, and lies there like any that was left. */
  private arrives(): void {
    const { coming } = this;
    if (!coming) return;
    coming.homing.dispose();
    this.coming = null;
    this.kit.fleet.settle(coming.vessel);
    this.changed();
    this.interactions.relabel();
  }

  // -------------------------------------------------------------------------------- Docks

  moor(): void {
    this.kit.fleet.moor();
    this.changed();
    this.interactions.relabel();
  }
  private held(key: string): Vessel | null {
    return this.kit.fleet.vessels.find(({ berth }) => berth?.key === key) ?? null;
  }
  /** For the hatch at the end of a dock. */
  dockLabel(key: string): PromptLabel {
    const vessel = this.held(key);
    if (!vessel) return { text: 'Dock · nothing in the cradle' };
    if (vessel.broken) return this.hullLabel(vessel);
    return { text: `Board the ${this.condition(vessel)}`, name: nameplate(vessel) };
  }
  useDock(key: string): void {
    const vessel = this.held(key);
    if (!vessel) this.refuse('Bring a vehicle to the outside of this hatch and it will take hold.');
    else if (vessel.broken) this.tend(vessel);
    else this.board(vessel);
  }

  /** Which way it is from the clamps into open water. */
  private wayOut({ out, heading }: Berth): Vec3 {
    return out ?? [Math.sin(heading), 0, Math.cos(heading)];
  }
  private nearest(): Berth | null {
    const { vessel, lie } = this;
    if (!vessel) return null;
    let best: Berth | null = null;
    let closest = CALL;
    let beside = false;
    for (const berth of this.kit.fleet.berths()) {
      // A dock takes in nothing that is broken. A bay does, and mends it.
      if (vessel.broken && !berth.afloat) continue;
      const [x, y, z] = berth.at;
      const gap = Math.hypot(x - lie[0], y - lie[1], z - lie[2]);
      const left = berth.key === this.castOff;
      if (left && gap < CALL) beside = true;
      if (
        gap >= (left ? Math.min(closest, RECALL) : closest) ||
        !this.kit.fleet.free(berth, vessel)
      )
        continue;
      // Only from the open side. The glide in would otherwise go through the wall.
      const [ox, oy, oz] = this.wayOut(berth);
      const along = (lie[0] - x) * ox + (lie[1] - y) * oy + (lie[2] - z) * oz;
      if (along < (berth.afloat ? BENEATH : -1.5)) continue;
      closest = gap;
      best = berth;
    }
    // Once well away from it, they can come back to it like to any other.
    if (!beside) this.castOff = null;
    return best;
  }

  // ------------------------------------------------------------------------- In and out

  /** Take the controls of a vehicle within reach. */
  board(vessel: Vessel): void {
    const { services } = this;
    if (!services || this.active) return;
    if (vessel.broken) {
      this.cue('denied');
      return;
    }
    if (this.coming?.vessel === vessel) this.arrives();
    const { x, y, z } = services.render.camera.position;
    this.from = [x, y, z];
    this.take(services, vessel);
    this.phase = 'boarding';
    this.aboard = false;
    vessel.berth?.afloat?.hail(vessel);
    this.letGo();
    this.inherit(vessel);
    this.parked.get(vessel)?.stirring?.manner.greet(services.clock.elapsed);
    this.changed();
    this.cue('canopy_open', vessel.position);
  }

  private take(services: GameServices, vessel: Vessel): void {
    this.vessel = vessel;
    this.age = 0;
    this.craft.stop(vessel.heading);
    this.lie.splice(0, 6, ...vessel.position, vessel.heading, 0, 0);
    this.layOn(vessel);
    this.before.splice(0, 6, ...this.lie);
    this.berth = vessel.berth;
    // Whatever it had taken on is still in there.
    this.flood = vessel.leak && !vessel.berth ? FLOOR + 0.12 : -Infinity;
    this.spent = vessel.charge < 0.005;
    this.warned.clear();
    this.sounded = this.aired = this.resting = false;
    this.floated = [];
    this.footing.reset();
    this.lain = 0;
    this.lever();
    this.strapped = false;
    this.cabin ??= new MantaCabin(services.render, mantaParts());
    this.lamps ??= new Headlights(services.render, LAMPS);
    this.body?.dispose();
    this.body = null;
    vessel.power.configure(vessel.traits.cell, 0);
  }

  /** Out of the seat, with nothing said about where the player goes next. */
  private leaveSeat(): void {
    this.phase = 'none';
    this.aboard = false;
    this.strapped = false;
    this.lever();
    this.arrange();
    this.body?.dispose();
    this.body = null;
    this.cabin?.show(false);
    this.services?.render.setRoomWater?.(null);
    this.veil.lift();
    this.panel.hidden = true;
    this.told = '';
    this.berth = null;
    this.vessel = null;
    if (!this.services) return;
    this.sound(0, 0);
    this.enclose(false);
    if (this.shown) this.services.bus.emit('vehicle:instruments', null);
    this.shown = '';
  }

  /** Finish leaving, after the controller's own step. It may not be moved from inside one. */
  private stepOut(services: GameServices, vessel: Vessel): void {
    const { kit, player, lie } = this;
    vessel.piloted = false;
    vessel.heading = wrap(lie[3]);
    kit.fleet.settle(vessel);
    const { berth } = vessel;
    const [yaw, pitch] = this.gaze;
    this.leaveSeat();
    this.changed();
    if (berth?.afloat) berth.afloat.welcome(vessel);
    else if (berth) player.setDown(berth.step, berth.heading);
    else {
      player.setDown(this.clearSpot(services, vessel), yaw, pitch);
      // They walk away from where it ran aground. It does not stay there.
      this.tide = 0;
    }
    this.tell(vessel, berth ? 'docked' : 'left');
    services.bus.emit('save:requested', { reason: 'checkpoint' });
    this.cue(berth ? 'canopy_open' : 'canopy_shut', vessel.position);
  }

  /** Beside the canopy if there is room, or above, ahead or behind. Feet. */
  private clearSpot({ physics, world }: GameServices, vessel: Vessel): Vec3 {
    const { heading } = vessel;
    const [mx, my, mz] = vessel.position;
    const waves = vessel.berth ? undefined : world.waves;
    const { rise } = lieOn(waves, vessel.position, heading, this.still(), this.afloat, physics);
    const position: Vec3 = [mx, my + rise, mz];
    let spare: Vec3 | null = null;
    for (const step of steps) {
      const at = this.point(position, heading, step);
      const floor = world.heightAt(at[0], at[2], at[1] + 1.2);
      if (floor === null) continue;
      const feet: Triple = [at[0], Math.max(at[1] - 0.9, floor + 0.06), at[2]];
      spare ??= feet;
      if (feet[1] > at[1] + 0.9) continue;
      const from: Vec3 = [position[0], position[1] + (step[1] > 1 ? 1 : 0.1), position[2]];
      const middle: Vec3 = [at[0], feet[1] + 0.9, at[2]];
      const to = middle.map((value, i) => value - (from[i] ?? 0)) as Triple;
      const span = Math.hypot(...to);
      const along = to.map((value) => value / span) as Triple;
      const wall = physics
        .raycast(from, along, span + 0.45, ['static', 'terrain'])
        ?.userData?.startsWith(this.name(vessel));
      // Its own walls went up a moment ago, and they are not in the way.
      if (wall === false) continue;
      if (physics.raycast(feet, [0, 1, 0], 1.85, ['static'])) continue;
      return feet;
    }
    return spare ?? this.point(position, heading, [0, 1, 0]);
  }

  // ------------------------------------------------------------------------------- Motion

  private gaze: [number, number] = [0, 0];
  private readonly seatPoint = new Vector3();
  private readonly turn = new Quaternion();
  private readonly euler = new Euler(0, 0, 0, 'YXZ');
  private lying(lie: Lie): Quaternion {
    return this.turn.setFromEuler(this.euler.set(lie[4], lie[3], lie[5], 'YXZ'));
  }

  /** For the player's controls. Null when they have their own legs to move them. */
  readonly ride = (): Ride | null => (this.phase === 'none' ? null : this.carrier);
  private readonly carrier = {
    step: (dt: number, yaw: number, pitch: number) => this.step(dt, yaw, pitch),
    steer: (right: number, down: number) => this.steer(right, down),
  };

  // The seat of a hull that is flown by hand turns every way that the hull does, and the pilot
  // looks round from straight ahead in it. Otherwise their look is over the ground, as on foot.
  private strapped = false;
  private readonly mount = new Quaternion();
  private readonly look = new Quaternion();
  /** Seconds since they last looked round by themselves. */
  private rested = 0;
  /** How far the mouse has pushed the stick, right and down. It comes back by itself. */
  private readonly mouse: [number, number] = [0, 0];
  private get byHand(): boolean {
    return this.phase === 'piloting' && this.strapped;
  }

  /** The throttle at nothing, and nobody's hand on the stick. */
  private lever(): void {
    this.throttle.rest();
    this.mouse.fill(0);
  }
  private arranged = false;
  /** The keys fly the hull for as long as there is something to fly. */
  private arrange(): void {
    const { byHand, services } = this;
    if (byHand === this.arranged) return;
    this.arranged = byHand;
    services?.input.arrange?.(byHand);
  }

  /** The mouse is the stick, unless they hold down what lets them look round with it. */
  private steer(right: number, down: number): boolean {
    const { mouse, services } = this;
    const input = services?.input;
    if (!this.byHand || !input || input.device !== 'keys') return false;
    if (looks.some((action) => input.isDown(action))) return false;
    const flip = this.flying().upended ? -1 : 1;
    mouse[0] = clampTo(mouse[0] + right / SWEEP, 1);
    mouse[1] = clampTo(mouse[1] + (flip * down) / SWEEP, 1);
    return true;
  }

  /** How the seat lies. Whoever asked for less motion has a level horizon in front of them. */
  private lies(): Quaternion {
    const { craft, euler, lie, mount } = this;
    const still = this.still();
    const nod = still ? craft.nod : 0.6 * craft.nod;
    euler.set(lie[4] - nod, lie[3], still ? 0 : lie[5] - 0.6 * craft.list, 'YXZ');
    return mount.setFromEuler(euler);
  }
  /** Turns a look over the ground into one from the seat, or the other way round. */
  private turned(yaw: number, pitch: number, into: boolean): [yaw: number, pitch: number] {
    const { euler, look } = this;
    look.setFromEuler(euler.set(pitch, yaw, 0, 'YXZ'));
    look.premultiply(into ? this.lies().conjugate() : this.lies());
    euler.setFromQuaternion(look, 'YXZ');
    return [euler.y, euler.x];
  }

  /** Their eyes come back to where the nose points, once they have seen what they wanted to. */
  private glances(dt: number, yaw: number, pitch: number): [yaw: number, pitch: number] {
    const { craft, gazed, services } = this;
    const input = services?.input;
    if (!input) return [yaw, pitch];
    const holds = looks.some((action) => input.isDown(action));
    const moves = Math.abs(yaw - gazed[0]) + Math.abs(pitch - gazed[1]) > 1e-4;
    this.rested = holds || moves ? 0 : this.rested + dt;
    const wait = input.device === 'keys' ? 0.15 : 0.9;
    const goes = this.phase !== 'piloting' || craft.speed > 1 || craft.aloft !== null;
    const back = goes && this.rested > wait ? Math.exp(-2.4 * dt) : 1;
    return [clampTo(yaw * back, 2.6), clampTo(pitch * back, 1.35)];
  }
  private readonly gazed: [number, number] = [0, 0];

  private readonly settling = new SettleIn();
  /** Metres that the waves have the hull over the height it would have on a flat sea. */
  private heave = 0;
  private readonly afloat: Lying = { rise: 0, nod: 0, list: 0 };
  /** It lies on the sea as it does with nobody in it. Its own place is the one on a flat sea. */
  private layOn(vessel: Vessel): void {
    const { afloat, craft, lie, services } = this;
    const waves = vessel.berth ? undefined : services?.world.waves;
    lieOn(waves, vessel.position, vessel.heading, this.still(), afloat, services?.physics);
    this.heave = afloat.rise;
    lie[1] = vessel.position[1] + afloat.rise;
    lie[4] = craft.nod = afloat.nod;
    lie[5] = craft.list = afloat.list;
  }

  private readonly shoves: Triple = [0, 0, 0];
  /** What the waves of a storm do to the hull where it is now, or null on a flat sea. */
  private swells({ world }: GameServices, depth: number): Waves | null {
    const { afloat, lie, shoves } = this;
    const { waves } = world;
    const [x, y, z] = lie;
    this.heave = 0;
    if (!waves?.height) return null;
    const thrown = waves.flow([x, y, z], depth, shoves);
    // It is far heavier than a swimmer, and a crest that breaks over it only shoves it along.
    for (const i of [0, 1, 2] as const) shoves[i] *= 1 - LADEN * thrown;
    lieOn(waves, [x, -depth, z], lie[3], this.still(), afloat);
    const { rate, rise, slope } = waves.at(x, z);
    this.heave = rise * rides(depth);
    return { rate, slope, flow: shoves, lying: afloat };
  }

  /**
   * A hull that lies in a storm takes whoever stands on it along, and washes off whoever it rolls
   * against. Fills in the metres of this step. False for anybody else.
   */
  readonly borne = (feet: Vec3, out: [number, number, number]): boolean => {
    const waves = this.services?.world.waves;
    if (!waves?.height) return false;
    for (const [{ position, heading }, { hull }] of this.parked)
      if (
        Math.hypot(position[0] - feet[0], position[2] - feet[2]) < 4 &&
        hull.carry(FIXED_TIMESTEP_SECONDS, waves, position, heading, this.still(), feet, out)
      )
        return true;
    return false;
  };

  private step(dt: number, yaw: number, pitch: number): Seat {
    const { services, vessel, lie, before } = this;
    if (!services || !vessel) throw new Error('No vehicle to ride');
    for (const i of [0, 1, 2, 3, 4, 5] as const) before[i] = lie[i];
    this.age += dt;
    const facing = lie[3];
    this.asked = { forward: 0, right: 0, rise: 0, stick: null };
    this.quiet = false;
    if (this.phase === 'piloting' || this.phase === 'casting') {
      const { hand } = this.flying();
      if (hand !== this.strapped) {
        [yaw, pitch] = this.turned(yaw, pitch, hand);
        this.strapped = hand;
        this.gazed[0] = yaw;
        this.gazed[1] = pitch;
        this.lever();
      }
    }
    if (this.strapped) [yaw, pitch] = this.glances(dt, yaw, pitch);
    this.arrange();
    switch (this.phase) {
      case 'boarding':
        if (!this.aboard && this.age >= BOARD / 2) {
          this.arrive(services, vessel);
          yaw = facing;
          pitch = 0;
        }
        // The sea does not wait for them.
        this.layOn(vessel);
        if (this.age >= BOARD) this.launch(vessel);
        break;
      case 'piloting':
        this.fly(services, vessel, dt, yaw, pitch);
        break;
      case 'docking':
        this.glide(dt);
        break;
      case 'casting':
        this.cast();
        break;
      case 'leaving':
        if (!vessel.berth) this.drift(services, vessel, dt, null);
        break;
      case 'none':
    }
    if (!this.strapped && (this.phase === 'docking' || this.phase === 'casting')) {
      yaw += wrap(lie[3] - facing);
      // With nothing to steer, the pilot's eyes drift to where the hull is going.
      const ease = 1 - Math.exp(-0.9 * dt);
      yaw -= wrap(yaw - lie[3]) * ease;
      pitch -= pitch * ease;
    }
    if (this.aboard) this.bilge(vessel, dt);
    // They let themselves down through the hatch into the seat, and look up as it closes.
    const sinks = this.aboard && this.phase === 'boarding' && !this.still();
    const [down, nod] = this.settling.step(sinks ? (2 * this.age) / BOARD - 1 : 1);
    pitch += nod;
    // And push themselves up out of it again.
    const rises = this.phase === 'leaving' && !this.still();
    const up = rises ? 0.3 * smooth(Math.min(1, this.age / (LEAVE / 2))) : down;
    for (const i of [0, 1, 2] as const) vessel.position[i] = lie[i];
    // Kept, and left somewhere, as on a flat sea. The waves are not the same ones any more by then.
    if (!vessel.berth && this.phase !== 'docking' && this.phase !== 'casting')
      vessel.position[1] +=
        this.phase === 'boarding'
          ? -this.heave
          : carried(services.physics, [lie[0], lie[1], lie[2]], -this.heave);
    vessel.heading = wrap(lie[3]);
    this.gaze = this.strapped ? this.turned(yaw, pitch, false) : [yaw, pitch];
    this.gazed[0] = yaw;
    this.gazed[1] = pitch;
    const seat = this.seatPoint.set(...SEAT).applyQuaternion(this.lying(lie));
    const eye: Triple = [lie[0] + seat.x, lie[1] + seat.y + up, lie[2] + seat.z];
    if (!this.aboard) {
      const t = this.still() ? 0 : (2 * this.age) / BOARD;
      return { ...stepIn(this.from, eye, t, yaw, pitch), stale: false, under: 0 };
    }
    return {
      eye,
      yaw,
      pitch,
      roll: this.still() || this.strapped ? 0 : lie[5] * 0.4,
      mount: this.strapped ? this.lies() : undefined,
      stale: !this.live(vessel),
      under: Math.max(0, this.flood - SEAT[1]),
    };
  }

  /** Water in the cabin: what a leak lets in, against what the pumps take out. */
  private bilge(vessel: Vessel, dt: number): void {
    const tight = !vessel.leak || !!vessel.berth || this.phase === 'docking';
    // The deeper it is the harder it comes, and at the surface nothing pushes it at all.
    const press = tight ? 0 : Math.min(1.3, Math.max(0, this.depth - 0.8) / 14);
    const inflow = press * (0.25 + 0.75 * vessel.leak) * ((SEAT[1] + 0.4 - FLOOR) / FILL);
    if (inflow > 0) {
      this.flood = Math.min(SEAT[1] + 0.4, Math.max(FLOOR, this.flood) + inflow * dt);
      this.drip -= dt;
      if (this.drip <= 0) {
        this.drip = 3.4;
        this.cue('hull_leak');
      }
      // Hold the last of the air for as long as there is any, then get out through the canopy.
      if (this.flood < SEAT[1] + 0.38 || this.phase !== 'piloting') return;
      if (this.drowned < 14) {
        this.drowned += dt;
        return;
      }
      this.notify('The cabin is full. You let the canopy go and kick for the surface.');
      this.phase = 'leaving';
      this.age = 0;
      this.cue('canopy_open');
      return;
    }
    this.drowned = 0;
    if (this.flood === -Infinity) return;
    // A leak that is only being held back empties slowly. Hand pumps do the work of a flat cell.
    const rate = vessel.leak ? 0.16 : vessel.berth || this.phase === 'docking' ? 1 : 0.4;
    this.flood -= ((dt * 1.4) / DRAIN) * rate * (this.live(vessel) || tight ? 1 : 0.5);
    if (this.flood < FLOOR) this.flood = -Infinity;
  }

  /** The canopy closes over the pilot, and the sea that came in with them starts to leave. */
  private arrive(services: GameServices, vessel: Vessel): void {
    this.aboard = true;
    vessel.piloted = true;
    this.cabin?.show(true);
    const sea = this.sea(services);
    this.cue('canopy_shut');
    if (sea.depth < 0.9 || vessel.berth) return;
    this.flood = SEAT[1] + 0.28;
    this.cue('cabin_drain');
    this.cue('water_out');
  }

  private launch(vessel: Vessel): void {
    this.age = 0;
    this.helpFor = this.taught() ? 0 : HELP;
    this.tell(vessel, 'boarded');
    this.castOff = this.berth?.key ?? null;
    if (this.berth) {
      this.phase = 'casting';
      this.start = [...this.lie];
      vessel.berth = null;
      this.cue('dock_release');
      this.tell(vessel, 'released');
    } else this.phase = 'piloting';
  }

  /** They have flown one before, and know its keys. */
  private taught(): boolean {
    const { fleet } = this.kit;
    return !!fleet.remnant || fleet.of(CRAFT).some(({ life }) => (life?.company ?? 0) > TAUGHT);
  }
  /** The dock they have just left and are still beside. They mean to get out here, not go back in. */
  private castOff: string | null = null;

  private live(vessel: Vessel): boolean {
    return vessel.power.charge > 0 && !vessel.broken && !(vessel === this.vessel && this.spent);
  }

  private readonly current: Triple = [0, 0, 0];
  private readonly aside: Triple = [0, 0, 0];
  /** The shortest way out of an animal that something `room` metres thick has got into, or false. */
  fends: ((at: Vec3, room: number, out: Triple) => boolean) | null = null;
  /** The water round the middle of the hull. Asked for a little lower, so that it can float. */
  private sea({ world }: GameServices): { depth: number; current: Vec3 | null } {
    const [x, y, z] = this.lie;
    const water = world.sampleWater([x, y - 1, z]);
    const deep = water.around ?? (water.submerged ? water.depth : 0);
    // Over a bank, and high in the air, there is no water to ask about. The sea is still down there.
    const depth = deep > 0 ? deep - 1 : (water.surfaceY ?? 0) - y;
    if (!water.current || this.vessel?.berth) return { depth, current: null };
    for (const i of [0, 1, 2] as const) this.current[i] = water.current[i];
    return { depth, current: this.current };
  }

  private fly(services: GameServices, vessel: Vessel, dt: number, yaw: number, pitch: number) {
    const { input } = services;
    const down = (action: InputAction) => input.amount(action);
    const rise = down('swim_up') - down('swim_down');
    const quiet = input.isDown('quiet');
    this.quiet = quiet;
    if (this.strapped) {
      const { throttle } = this;
      const push = { up: input.isDown('throttle_up'), down: input.isDown('throttle_down') };
      throttle.step(dt, { ...push, boost: input.isDown('sprint') });
      this.pressing = push.up || push.down;
      const stick = this.stick(dt, down);
      const forward = Math.min(1, throttle.asked);
      const boost = throttle.burn;
      this.asked = { forward, right: 0, rise, stick };
      this.drift(services, vessel, dt, { ...this.asked, stick, boost, quiet, yaw, pitch });
      return;
    }
    const forward = down('move_forward') - down('move_back');
    const right = down('move_right') - down('move_left');
    this.pressing = forward !== 0;
    this.asked = { forward, right, rise, stick: null };
    const boost = Number(input.isDown('sprint'));
    this.drift(services, vessel, dt, { forward, right, rise, boost, quiet, yaw, pitch });
  }
  /** They are driving it on in this step, and have not only left the throttle open. */
  private pressing = false;

  /** What the stick, the mouse and the pedals ask of the hull. Pulled back, the nose comes up. */
  private stick(dt: number, down: (action: InputAction) => number): Stick {
    const { mouse } = this;
    const { levels, push } = this.flying();
    const back = down('pitch_up') - down('pitch_down') + mouse[1];
    const over = down('roll_right') - down('roll_left') + mouse[0];
    const left = Math.exp(-RETURNS * dt);
    for (const i of [0, 1] as const) mouse[i] = Math.abs(mouse[i]) < 0.02 ? 0 : mouse[i] * left;
    return {
      pitch: clampTo(push ? -back : back, 1),
      roll: clampTo(over, 1),
      yaw: down('yaw_right') - down('yaw_left'),
      calm: this.still(),
      levels,
    };
  }

  /** Places where it last floated freely, the newest first. */
  private floated: Vec3[] = [];
  private resting = false;
  /** Seconds that it has lain on a bank with nobody driving it on. */
  private lain = 0;
  /** Out of the water, with nothing under it. */
  private get airborne(): boolean {
    return this.craft.aloft !== null && !this.resting;
  }

  /** The flat way off a bank, back to where it came from, or null when it floats or flies. */
  private back({ world }: GameServices, vessel: Vessel, depth: number): Vec3 | null {
    const { lie, floated } = this;
    const [x, y, z] = lie;
    if (depth > FLOAT - 0.08) {
      const last = floated[0];
      if (!this.craft.speed || (last && Math.hypot(last[0] - x, last[2] - z) < 3)) return null;
      floated.unshift([x, y, z]);
      floated.splice(4);
      return null;
    }
    const bed = world.heightAt(x, z, y + 0.5);
    if (!this.resting && (bed === null || y - bed > 1.9)) return null;
    // Left here by an older game, or set down here. Nobody saw it come, so nobody sees it go.
    if (!floated.length || this.lain > STUCK) {
      this.lain = 0;
      if (this.refloat(vessel)) return null;
    }
    while (floated.length > 1 && floated[0] && Math.hypot(floated[0][0] - x, floated[0][2] - z) < 1)
      floated.shift();
    const [to] = floated;
    if (!to) return null;
    const far = Math.max(0.01, Math.hypot(to[0] - x, to[2] - z));
    return [(to[0] - x) / far, 0, (to[2] - z) / far];
  }

  /** Puts one that lies on land into the nearest open water. False while none is known. */
  private refloat(vessel: Vessel): boolean {
    const { services } = this;
    const spot = services && openWater(services, vessel.position);
    if (!spot) return false;
    this.move(vessel, spot);
    this.notify(`The ${vessel.name} was on dry land. It is back in the water now.`);
    return true;
  }

  /** Whatever was left lying on land goes back to the sea, as soon as the land round it is there. */
  private tide = 0;
  private ebb(services: GameServices): void {
    if (services.clock.elapsed < this.tide) return;
    this.tide = services.clock.elapsed + 2;
    for (const [vessel, entry] of this.parked) {
      const { position, berth } = vessel;
      if (berth || (this.active && vessel === this.vessel) || position[1] < ASHORE) continue;
      if (services.world.heightAt(position[0], position[2]) === null) continue;
      const spot = openWater(services, position);
      if (!spot) continue;
      for (const i of [0, 1, 2] as const) vessel.position[i] = spot[i];
      this.loosen(services, entry);
      this.kit.fleet.settle(vessel);
      this.changed();
      this.notify(`The ${vessel.name} was on dry land. It is back in the water now.`);
    }
  }

  /** Nothing but deep enough sea in front of the nose, for as far as a leap goes. */
  private runway({ physics, world }: GameServices): boolean {
    const [x, , z] = this.lie;
    const [sin, cos] = [Math.sin(this.craft.yaw), Math.cos(this.craft.yaw)];
    for (const side of [0, -3, 3]) {
      const from: Vec3 = [x + side * cos, 0.8, z - side * sin];
      for (let far = 0; far <= RUNWAY; far += 3) {
        const bed = world.heightAt(from[0] - sin * far, from[2] - cos * far);
        if (bed === null || bed > -2.5) return false;
      }
      if (physics.raycast(from, [-sin, 0, -cos], RUNWAY, ['static', 'terrain'])) return false;
    }
    return true;
  }

  private readonly want: Triple = [0, 0, 0];
  private readonly probe = new Vector3();
  private drift(services: GameServices, vessel: Vessel, dt: number, helm: Helm | null): void {
    const { craft, lie, want } = this;
    const { physics, world } = services;
    const [x, y, z] = lie;
    this.body ??= physics.createCharacter({
      position: [x, y - 1.1, z],
      radius: 1.1,
      height: 2.2,
      stepHeight: 0,
      maxSlope: Math.PI / 2,
      vessel: true,
    });
    const { body } = this;
    const gap = Math.hypot(body.position[0] - x, body.position[1] + 1.1 - y, body.position[2] - z);
    if (gap > 0.01) body.teleport([x, y - 1.1, z]);

    const pushed = helm && helm.forward > 0 ? swell(services.clock.elapsed) : 0;
    const water = this.sea(services);
    const back = this.back(services, vessel, water.depth);
    this.lain = back && !(helm && this.pressing) ? this.lain + dt : 0;
    // It may just have been put somewhere else.
    if (lie[0] !== x || lie[2] !== z) return;
    const quick = craft.aloft === null && water.depth < 3 && craft.speed > 8 && craft.pitch > 0.1;
    const sea = {
      ...water,
      back,
      open: quick && this.runway(services),
      // Half as hard for whoever asked for less motion.
      swell: pushed * (this.still() ? 0.5 : 1),
      room: pushed > 0 ? this.clearance(services, vessel) : AHEAD,
      waves: this.swells(services, water.depth),
    };
    if (vessel.power.charge <= 0) this.spent = true;
    else if (vessel.charge > RESTART) this.spent = false;
    const powered = !this.spent;
    const thrift = powered && vessel.charge < RESERVE;
    const { traits } = vessel;
    const used = craft.step(
      dt,
      thrift && helm ? { ...helm, boost: 0 } : helm,
      thrift
        ? { ...traits, speed: traits.speed * THRIFT.speed, drain: traits.drain * THRIFT.drain }
        : traits,
      sea,
      { powered, sound: !vessel.broken },
      want,
    );
    const lights =
      vessel.lights && this.live(vessel) ? LIGHTS * (thrift ? THRIFT.light : 1) * dt : 0;
    vessel.power.charge = Math.max(0, vessel.power.charge - used - lights);
    // The film on the wings works at the surface, in whatever light there is.
    if (sea.depth < FLOAT + 0.4)
      vessel.power.charge += FILM * Math.max(NIGHT_FILM, this.services?.sky?.daylight ?? 1) * dt;

    const asked: Vec3 = [...want];
    // Nothing is loaded out there yet, or nothing is there at all. Wait at the edge.
    const flat = Math.hypot(want[0], want[2]);
    if (flat > 1e-5) {
      const reach = 5 / flat;
      if (world.heightAt(x + want[0] * reach, z + want[2] * reach) === null) {
        want[0] = want[2] = 0;
        this.blocked += dt;
        this.warn('edge', this.blocked > 1.2, false, 'Nothing past here is charted. Turn back.');
      } else {
        this.blocked = 0;
        this.warned.delete('edge');
      }
    }
    const turn = this.lying(lie);
    for (const [fx, fy, fz, length] of feelers) {
      const { probe } = this;
      probe.set(fx, fy, fz).applyQuaternion(turn);
      const hit = physics.raycast([x, y, z], [probe.x, probe.y, probe.z], length + 0.6, [
        'terrain',
        'static',
      ]);
      if (!hit) continue;
      const room = hit.distance - length;
      const towards = want[0] * probe.x + want[1] * probe.y + want[2] * probe.z;
      const over = towards - Math.max(room, -2 * dt);
      if (over <= 0) continue;
      want[0] -= probe.x * over;
      want[1] -= probe.y * over;
      want[2] -= probe.z * over;
    }
    const { aside } = this;
    if (this.fends?.([x + want[0], y + want[1], z + want[2]], BEAM, aside)) {
      const share = Math.min(1, 0.4 / Math.max(1e-6, Math.hypot(...aside)));
      for (const i of [0, 1, 2] as const) want[i] += aside[i] * share;
    }
    const { applied, grounded } = body.move(want);
    this.resting = grounded;
    // It is heard and seen on the paint, and the hull takes no harm from it.
    const knock = craft.meet(asked, applied);
    if (knock > 0 && !vessel.broken) {
      this.cue('hull_bump');
      this.scrapes(vessel, asked[0] - applied[0], asked[2] - applied[2], knock);
    }
    lie[0] = body.position[0];
    lie[1] = body.position[1] + 1.1;
    lie[2] = body.position[2];
    lie[3] = craft.yaw;
    lie[4] = craft.pitch + craft.nod;
    lie[5] = craft.roll + craft.list;
    this.depth = sea.depth;
    this.level = y + sea.depth;
    this.breaks(craft.slapped);
    this.strain(vessel, dt);
    this.catches(services);
    const asks = !!helm && (helm.forward !== 0 || helm.right !== 0 || helm.rise !== 0);
    const out = this.footing.step(physics, body, asks, dt);
    if (out) this.unearth(services, vessel, out);
  }

  private readonly footing = new Footing();
  /** Rock holds it on every side, however it came there. Nobody should have to give it up for that. */
  private unearth(services: GameServices, vessel: Vessel, out: Vec3 | 'lost'): void {
    const to = out === 'lost' ? openWater(services, vessel.position) : out;
    if (!to) return;
    this.move(vessel, to);
    this.footing.reset();
    this.notify(`The ${vessel.name} was stuck in the ground. It is in open water again.`);
  }

  /** The mark that a knock leaves, on the side that it came from. */
  private scrapes({ life }: Vessel, x: number, z: number, hard: number): void {
    const now = this.services?.clock.elapsed ?? 0;
    if (!life || now < this.marked) return;
    this.marked = now + 1.2;
    const [s, c] = [Math.sin(this.lie[3]), Math.cos(this.lie[3])];
    const [right, back] = [x * c - z * s, x * s + z * c];
    const far = Math.hypot(right, back);
    // From straight above or below it is the belly, wherever that may be.
    const [out, along] = far > 1e-4 ? [right / far, back / far] : [0.4, -0.5];
    const loose = Math.random() - 0.5;
    // On a wing it is near the leading edge, and in front it is beside the nose.
    const at = clampTo(1.5 * out + 0.5 * loose, 1.75);
    const side = Math.abs(at) < 0.95 ? Math.sign(at || loose) * (0.95 + 0.5 * Math.random()) : at;
    life.scrape(
      side,
      clampTo(0.8 * along + 0.25 + 0.4 * loose, 0.75),
      Math.PI / 2 + 0.7 * loose,
      0.16 + Math.min(0.3, 1.6 * hard),
    );
  }
  private marked = 0;

  /** Metres of clear water in front of the nose, counting the depth that the hull can stand. */
  private clearance({ physics }: GameServices, vessel: Vessel): number {
    const [x, y, z] = this.lie;
    const nose = this.craft.heading();
    let room = AHEAD;
    if (nose[1] < -0.05) room = Math.max(0, vessel.traits.depth - MARGIN - this.depth) / -nose[1];
    const [cos, sin] = [Math.cos(this.craft.yaw), Math.sin(this.craft.yaw)];
    for (const side of abreast) {
      const from: Vec3 = [x + side * cos, y, z - side * sin];
      const hit = physics.raycast(from, nose, AHEAD, ['terrain', 'static']);
      if (hit) room = Math.min(room, hit.distance);
    }
    return room;
  }

  /** Out through the surface, or down on it again. */
  private aired = false;
  private breaks(slapped: number): void {
    const { craft } = this;
    if (this.airborne && !this.aired && craft.velocity[1] > 1) {
      this.aired = true;
      this.ring?.stop();
      this.cue('manta_leap');
      this.cue('manta_air');
      this.throws(0.35);
    }
    if (craft.aloft !== null || !this.aired) return;
    this.aired = false;
    this.cue(slapped > 6 ? 'manta_slap_hard' : 'manta_slap');
    this.throws(Math.min(1, slapped / 9));
  }
  private throws(hard: number): void {
    const { services, lie, craft } = this;
    if (!services || this.still()) return;
    this.splash ??= new MantaSplash(services.render);
    this.spot.set(lie[0], lie[1], lie[2]);
    this.splash.burst(this.spot, this.lying(lie), craft.velocity, this.level, hard);
  }

  /** A swell has taken hold of the wings. */
  private catches({ clock }: GameServices): void {
    const count = swellCount(clock.elapsed);
    if (this.craft.carried < TELL || count === this.rode) return;
    const first = this.rode < 0;
    this.rode = count;
    this.vessel?.life?.rode();
    this.cue(first ? 'manta_swell' : 'manta_swell_on');
    if (!this.still() && this.depth > 2) this.ring?.start();
    if (!first) return;
    const how = this.strapped ? 'Keep the throttle up' : `Hold ${this.key('move_forward')}`;
    this.notify(
      `A swell caught the wings. ${how} when the next one comes, and it carries you for free.`,
    );
  }

  /** Pressure works on the hull, and the hull says so well before it gives. */
  private strain(vessel: Vessel, dt: number): void {
    const { depth } = this;
    const { traits } = vessel;
    const over = depth - traits.depth;
    this.creak -= dt;
    if (over > -MARGIN && this.creak <= 0) {
      this.creak = over > 0 ? 1.4 : 5.5;
      this.cue('hull_creak');
    }
    if (over <= 0 || vessel.broken) return;
    vessel.hull = Math.max(0, vessel.hull - crushing(depth, traits.depth) * traits.wear * dt);
    this.spring(vessel, 0);
    if (vessel.hull > 0) return;
    this.cue('hull_breach');
    this.notify(`The ${vessel.name}'s hull has given way. Its tanks are taking you up.`);
    this.tell(vessel, 'disabled');
  }

  /** The dock brings it in: a curve from wherever it was to the clamps, nose to the hatch. */
  private glide(dt: number): void {
    const { berth, lie, start, vessel } = this;
    if (!berth || !vessel) return;
    const t = smooth(Math.min(1, this.age / DOCKING));
    const out = 5.2;
    const way = this.wayOut(berth);
    const via = berth.at.map((metres, i) => metres + (way[i] ?? 0) * out) as Triple;
    for (const i of [0, 1, 2] as const)
      lie[i] = start[i] * (1 - t) ** 2 + via[i] * 2 * t * (1 - t) + berth.at[i] * t * t;
    const turned = smooth(Math.min(1, t / 0.75));
    lie[3] = start[3] + wrap(berth.heading - start[3]) * turned;
    lie[4] = start[4] * (1 - turned);
    lie[5] = start[5] * (1 - turned);
    this.craft.stop(lie[3]);
    this.craft.load = 0.25 * (1 - t);
    this.depth += (-berth.at[1] - this.depth) * Math.min(1, dt * 4);
    if (this.age < DOCKING) return;
    vessel.berth = berth;
    if (berth.afloat) berth.afloat.caught(vessel);
    else this.cue('dock_clamp', berth.at);
    this.phase = 'leaving';
    this.age = 0;
  }

  private cast(): void {
    const { berth, lie, start } = this;
    if (!berth) return;
    const t = smooth(Math.min(1, this.age / CASTING));
    const way = this.wayOut(berth);
    for (const i of [0, 1, 2] as const) lie[i] = start[i] + way[i] * 5 * t;
    this.craft.load = 0.3 * Math.sin(Math.PI * t);
    if (this.age < CASTING) return;
    this.berth = null;
    this.phase = 'piloting';
    this.age = 0;
    this.lever();
    this.craft.stop(lie[3]);
  }

  fixedUpdate(): void {
    const { services, vessel } = this;
    if (services && vessel && this.phase === 'leaving' && this.age >= LEAVE / 2)
      this.stepOut(services, vessel);
    if (!services) return;
    this.ebb(services);
    this.heed(services);
    this.come(services);
    const { physics, world } = services;
    for (const [vessel, { hull }] of this.parked)
      if (!vessel.berth)
        hull.settle(physics, world.waves, vessel.position, vessel.heading, this.still());
  }

  // ---------------------------------------------------------------------------------- Air

  private readonly air: { -readonly [K in keyof AirSample]: AirSample[K] } = {
    level: -Infinity,
    stale: false,
  };
  private readonly inner = new Vector3();
  private readonly unturn = new Quaternion();
  sample([x, y, z]: Vec3): AirSample | null {
    const { vessel, lie } = this;
    if (!this.aboard || !vessel) return null;
    this.unturn.copy(this.lying(lie)).invert();
    const at = this.inner.set(x - lie[0], y - lie[1], z - lie[2]).applyQuaternion(this.unturn);
    // The view is drawn up to one step behind the hull. Allow for the fastest of them.
    if (Math.abs(at.x) > 1 || at.y < -0.7 || at.y > 1.4 || at.z < -1.6 || at.z > 0.9) return null;
    this.air.stale = !this.live(vessel);
    // What has leaked in lies on the floor of the cabin, also for somebody who hangs over it.
    this.air.level = y - at.y + this.flood;
    return this.air;
  }

  // ------------------------------------------------------------------------------- Frames

  /** For the lamp the player already carries: the vessel's own takes its place. */
  readonly beam = (): Beam | null => {
    const { vessel } = this;
    if (!vessel || !this.aboard) return null;
    this.lamp.on = vessel.lights && this.live(vessel);
    this.lamp.metres =
      vessel.traits.lightMetres * (vessel.charge < RESERVE ? THRIFT.light + 0.15 : 1);
    return this.lamp;
  };
  private readonly lamp = {
    on: false,
    metres: 0,
    position: new Vector3(),
    direction: new Vector3(0, 0, -1),
  };

  private readonly after = new Quaternion();
  private readonly place = new Vector3();
  private readonly pose = new Quaternion();
  /** For the view from outside, as long as somebody is at the controls. */
  readonly outside = (): Outside | null =>
    this.aboard && this.phase !== 'leaving' ? this.hull : null;
  private readonly hull: Outside & { flown: boolean } = {
    position: this.place,
    turn: this.pose,
    back: 6.7,
    up: 2.1,
    look: 0.6,
    aims: true,
    flown: false,
  };
  private readonly tossed: Lying = { rise: 0, nod: 0, list: 0 };

  update(dt: number, alpha: number): void {
    const { services } = this;
    if (!services || services.clock.paused) return;
    const { clock, render } = services;
    const { camera } = render;
    this.rest(dt);
    // Its bubbles end where the sea does, and none of them follow it into the air.
    this.wake?.update(dt, this.level);
    const { vessel, lie, before } = this;
    this.beat = wingbeat(clock.elapsed);
    if (vessel && this.active) {
      this.place.set(before[0], before[1], before[2]);
      this.place.lerp(this.spot.set(lie[0], lie[1], lie[2]), alpha);
      this.pose.copy(this.lying(before)).slerp(this.lying(lie), alpha);
      this.hull.flown = this.strapped;
      this.pilot(services, vessel, dt);
      this.ring?.update(dt, this.place, this.pose);
    } else {
      this.lamps?.update(0, this.place, this.pose);
      this.skim(services, dt);
    }
    this.sounder?.update(
      dt,
      vessel && this.phase === 'piloting' && !this.quiet && this.live(vessel)
        ? vessel.traits.sonarMetres
        : 0,
      this.place,
      () => {
        this.cue(this.sounded ? 'sonar_ping' : 'sonar_ping_first');
        this.sounded = true;
      },
    );
    this.readOut(dt);
    this.stir(services, dt);
    this.beacons?.show(this.adrift(), clock.elapsed, this.still());
    for (const [other, { view, stirring }] of this.parked) {
      const mine = other === vessel && this.aboard;
      const inside = mine && this.away() === 0;
      const { root } = view;
      const [x, y, z] = other.position;
      root.visible = !inside && Math.hypot(x - camera.position.x, z - camera.position.z) < VIEW;
      if (!root.visible) continue;
      if (other === vessel && this.active) {
        root.position.copy(this.place);
        root.quaternion.copy(this.pose);
      } else if (other.berth?.afloat) {
        root.position.copy(other.berth.afloat.seen);
        root.quaternion.copy(other.berth.afloat.turn);
      } else {
        // Afloat it rides the swell. Held by a dock or its own trim it does not stir.
        const afloat = !other.berth && y > -0.8 && !this.still();
        const swell = afloat ? Math.sin(clock.elapsed * 1.1 + other.id) : 0;
        const waves = other.berth ? undefined : services.world.waves;
        const { rise, nod, list } = lieOn(
          waves,
          other.position,
          other.heading,
          this.still(),
          this.tossed,
          services.physics,
        );
        const own = stirring?.manner;
        root.position.set(x, y + rise + swell * 0.045 + (own?.rise ?? 0), z);
        root.rotation.set(
          nod + swell * 0.012 + (own?.nod ?? 0),
          other.heading,
          list + 0.02 * swell + (own?.list ?? 0),
          'YXZ',
        );
        if (other === this.coming?.vessel) {
          const { before: was, lie: now } = this.coming.homing;
          root.position.set(was[0], was[1], was[2]);
          root.position.lerp(this.spot.set(now[0], now[1], now[2]), alpha);
          root.position.y += rise;
          root.quaternion.copy(this.lying(was)).slerp(this.after.copy(this.lying(now)), alpha);
        }
      }
      const frame = this.motion(other, mine, stirring);
      view.update(dt, frame);
      if (frame.lit && !mine) this.shine(services, root);
    }
  }

  /** Its lamps in the eyes of whoever it points at. */
  private shine({ render }: GameServices, root: MantaView['root']): void {
    if (!render.shine || root.position.distanceTo(render.camera.position) > 14) return;
    const way = this.spot.set(0, 0, -1).applyQuaternion(root.quaternion).toArray();
    for (const lamp of LAMPS)
      render.shine(
        this.spot
          .set(...lamp)
          .applyQuaternion(root.quaternion)
          .add(root.position)
          .toArray(),
        way,
        1,
      );
  }

  /** The light of the scanner under the nose, for as long as it reads something. */
  private readonly eye: { look: Quaternion | null; reading: number } = { look: null, reading: 0 };
  private readonly lens = new Vector3();
  private readOut(dt: number): void {
    const { eye, lens, services } = this;
    eye.look = services && this.phase === 'piloting' ? services.render.camera.quaternion : null;
    const { progress, spot } = this.scans ? this.reading() : { progress: 0, spot: null };
    eye.reading = progress < 1 ? progress : 0;
    const to = eye.reading ? spot : null;
    lens
      .set(...EYE)
      .applyQuaternion(this.pose)
      .add(this.place);
    if (eye.look) lens.addScaledVector(this.spot.set(0, 0, -1).applyQuaternion(eye.look), LENS);
    this.scanBeam?.update(dt, lens, to, this.still());
  }

  /**
   * The hull in the water that small company would swim with: the one being flown, or else the
   * nearest, as it is drawn in this frame.
   */
  escorted(): Escorted | null {
    const { escort, vessel, services, place } = this;
    if (!services) return null;
    const { position: eye } = services.render.camera;
    let [best, view]: [Vessel | null, MantaView | null] = [null, null];
    if (vessel && this.active) {
      if (!vessel.berth && this.phase !== 'docking') best = vessel;
    } else {
      let least = COMPANY;
      for (const [one, entry] of this.parked) {
        const far = entry.view.root.position.distanceTo(eye);
        if (one.berth || !entry.view.root.visible || far >= least) continue;
        [best, view, least] = [one, entry.view, far];
      }
    }
    if (!best?.life?.company) return null;
    escort.id = best.id;
    escort.position.copy(view?.root.position ?? place);
    escort.turn.copy(view?.root.quaternion ?? this.pose);
    escort.flown = !view;
    escort.rushed = !view && this.phase === 'piloting' && this.craft.load > FLAT_OUT;
    escort.beat = this.still() ? 0 : this.beat * (view ? 0.4 : 1);
    escort.grown = best.life.grown;
    return escort;
  }
  private readonly escort: { -readonly [K in keyof Escorted]: Escorted[K] } = {
    id: 0,
    position: new Vector3(),
    turn: new Quaternion(),
    flown: false,
    rushed: false,
    beat: 0,
    grown: 0,
    over(x, z) {
      const hull = hullOver(x, z);
      const up = wingBend(x) * GATHERS * this.beat;
      return hull && [hull[0] + up, hull[1] + up];
    },
  };

  /** What one hull is doing, for whoever sees it from outside. */
  private motion(vessel: Vessel, flown: boolean, stirring: Stirring | null): HullFrame {
    const { frame, lie, before, asked, craft } = this;
    frame.lit = vessel.power.charge > 0 && !vessel.broken;
    frame.still = this.still();
    frame.load = flown ? craft.load : 0;
    frame.dry = flown && craft.aloft !== null;
    frame.forward = flown ? asked.forward : 0;
    frame.right = flown ? asked.right : 0;
    frame.rise = flown ? asked.rise : 0;
    // Right over on its back, a compass and a plumb line say nothing about how it turns.
    const hand = flown && this.byHand;
    const [lifting, turning, rolling] = craft.rates;
    frame.stick = (hand && asked.stick) || null;
    frame.rolling = hand ? rolling : 0;
    frame.turning = hand ? turning : flown ? wrap(lie[3] - before[3]) / FIXED_TIMESTEP_SECONDS : 0;
    frame.lifting = hand ? lifting : flown ? (lie[4] - before[4]) / FIXED_TIMESTEP_SECONDS : 0;
    frame.speed = flown ? craft.speed : 0;
    // One that nobody flies stirs a little as well, unless something has hold of it.
    const free = !vessel.berth && vessel.position[1] < -0.6;
    frame.beat = this.beat * (flown && this.phase === 'piloting' ? 1 : free ? 0.4 : 0);
    frame.carried = flown ? craft.carried : 0;
    // From inside their helmet nobody sees it.
    frame.pilot = flown && this.away() > FACE;
    if (frame.pilot && this.services) frame.gaze = this.services.render.camera.quaternion;
    if (vessel === this.coming?.vessel) {
      const { craft: own, before: was, forward, lie: now, rise } = this.coming.homing;
      frame.load = own.load;
      frame.forward = forward;
      frame.rise = rise;
      frame.turning = wrap(now[3] - was[3]) / FIXED_TIMESTEP_SECONDS;
      frame.lifting = (now[4] - was[4]) / FIXED_TIMESTEP_SECONDS;
      frame.speed = own.speed;
    }
    const { eye } = this;
    frame.eye = vessel.traits.scans ? (flown ? eye : this.watches(vessel, stirring)) : null;
    frame.stirring = stirring;
    frame.livery = vessel.livery;
    frame.growth = vessel.growth;
    frame.lamps = (flown ? this.berth : vessel.berth)?.afloat?.lamps ?? null;
    return frame;
  }
  /** With nobody in it the eye hangs down. Later on it goes after whoever swims by. */
  private watches(
    { life, broken }: Vessel,
    stirring: Stirring | null,
  ): { look: Quaternion | null; reading: number } {
    const { watch, services } = this;
    const camera = services?.render.camera;
    const { x, y, z } = camera?.position ?? this.spot;
    const root = [...this.parked.values()].find((one) => one.stirring === stirring)?.view.root;
    const near = !!root && Math.hypot(root.position.x - x, root.position.z - z) < SEES;
    if (!life?.sign('turns') || broken || !near || (stirring?.manner.asleep ?? 1) > 0.3)
      return IDLE;
    this.lens
      .set(...EYE)
      .applyQuaternion(root.quaternion)
      .add(root.position);
    this.facing.lookAt(this.lens, this.spot.set(x, y, z), UP);
    watch.look.setFromRotationMatrix(this.facing);
    return watch;
  }
  private readonly watch = { look: new Quaternion(), reading: 0 };
  private readonly facing = new Matrix4();

  private beat = 0;
  private readonly frame: { -readonly [K in keyof HullFrame]: HullFrame[K] } = {
    lit: false,
    load: 0,
    dry: false,
    forward: 0,
    right: 0,
    rise: 0,
    stick: null,
    turning: 0,
    lifting: 0,
    rolling: 0,
    speed: 0,
    beat: 0,
    carried: 0,
    pilot: false,
    still: false,
    lamps: null,
    eye: null,
    stirring: null,
  };

  /** Docks mend whatever they hold, and charge it unless that is switched off. */
  private rest(dt: number): void {
    for (const vessel of this.kit.fleet.of(CRAFT)) {
      const { berth, power } = vessel;
      if (!berth || (vessel === this.vessel && this.active)) continue;
      const charges = berth.charges?.() ?? true;
      const wanted = charges ? Math.min(power.capacity - power.charge, DOCK_CHARGE * dt) : 0;
      if (wanted > 0 && berth.power.draw(wanted)) power.charge += wanted;
      if (vessel.hull >= 1 || !berth.power.draw(DOCK_MEND * 12 * dt)) continue;
      vessel.hull = Math.min(1, vessel.hull + DOCK_MEND * dt);
      if (vessel.leak && vessel.hull > LEAKS) {
        vessel.leak = 0;
        this.tell(vessel, 'sealed');
      }
      if (vessel.hull >= 1) this.tell(vessel, 'repaired');
    }
  }

  private *adrift(): Generator<Vec3> {
    for (const [vessel, { view }] of this.parked) {
      if (vessel.berth || (this.active && vessel === this.vessel)) continue;
      const { root } = view;
      const over = root.visible ? root.position.y - vessel.position[1] : 0;
      yield this.point(vessel.position, vessel.heading, [0, 0.98 + over, 0.72]);
    }
  }

  /** What the nearest one that nobody is in is called, and where it is. */
  waiting([x, y, z]: Vec3): { readonly name: string; readonly at: Vec3 } | null {
    let found: { name: string; at: Vec3 } | null = null;
    let least = Infinity;
    for (const [vessel, { view }] of this.parked) {
      if (this.active && vessel === this.vessel) continue;
      // One that is held by something that sails goes where that goes.
      const { afloat } = vessel.berth ?? {};
      const at: Vec3 = afloat
        ? [afloat.seen.x, afloat.seen.y, afloat.seen.z]
        : vessel === this.coming?.vessel
          ? [view.root.position.x, view.root.position.y, view.root.position.z]
          : vessel.position;
      const metres = Math.hypot(at[0] - x, at[1] - y, at[2] - z);
      if (metres < least) [least, found] = [metres, { name: vessel.name, at }];
    }
    return found;
  }

  /** The cabin as a box, in the hull's own frame, and then where that is in the world. */
  private readonly tub = new Matrix4().compose(
    new Vector3(0, FLOOR + 0.85, -0.34),
    new Quaternion(),
    new Vector3(0.85, 0.85, 0.94),
  );
  private readonly walls = new Matrix4();
  /** What stands in the cabin lies level, however the hull lies. False if it has to be drawn in there. */
  private fill({ render }: GameServices, vessel: Vessel): boolean {
    this.walls.compose(this.place, this.pose, UNIT).multiply(this.tub).invert();
    return (
      render.setRoomWater?.({
        id: `${CRAFT}:${String(vessel.id)}`,
        walls: this.walls,
        level: this.place.y + this.flood,
        floor: this.place.y + FLOOR,
        // Down between the pedals.
        drain: [0, -0.3],
        murk: 1,
        bare: true,
      }) ?? false
    );
  }

  private pilot(services: GameServices, vessel: Vessel, dt: number): void {
    const { input, clock, render } = services;
    const { craft, phase, aboard } = this;
    const { camera } = render;
    if (phase === 'piloting') {
      const still = this.still();
      if (input.wasPressed('interact'))
        this.atHand.send(() => {
          this.act();
        }, still);
      if (input.wasPressed('lamp'))
        this.atHand.send(() => {
          vessel.lights = !vessel.lights;
          this.cue('helm_switch');
        }, still);
      for (const key of ['scan', 'quiet'] as const)
        if (input.wasPressed(key)) this.atHand.send(() => this.cabin?.switches.tap(key), still);
      this.atHand.step(dt);
      this.caution(vessel, dt);
    } else this.atHand.drop();

    // Dark at the moment the view moves from one side of the canopy to the other.
    const dip =
      phase === 'boarding'
        ? 1 - Math.abs(this.age / (BOARD / 2) - 1)
        : phase === 'leaving'
          ? Math.min(1, this.age / (LEAVE / 2))
          : 0;
    this.veil.set(dip);

    const eyeDepth = this.depth - SEAT[1];
    const live = this.live(vessel);
    const state = this.state(vessel);
    if (aboard) {
      const filled = this.fill(services, vessel);
      this.seatPoint.set(...SEAT);
      this.cabin?.update(
        dt,
        {
          eye: camera.quaternion,
          hull: this.pose,
          seat: this.seatPoint,
          ...this.asked,
          depth: eyeDepth,
          daylight: services.sky?.daylight ?? 1,
          powered: live,
          lights: vessel.lights,
          leaves: phase === 'leaving' || phase === 'docking',
          flood: this.flood > -Infinity ? this.flood : null,
          filled,
          still: this.still(),
          elapsed: clock.elapsed,
          gather: phase === 'piloting' ? Math.max(0, this.beat, craft.carried) : 0,
          stirring: this.parked.get(vessel)?.stirring ?? null,
          livery: vessel.livery,
          growth: vessel.growth,
        },
        this.readings(vessel, state, clock.elapsed),
      );
      this.lamp.direction.set(0, -0.05, -1).normalize().applyQuaternion(this.pose);
      this.lamp.position.set(0, -0.1, -1.6).applyQuaternion(this.pose).add(this.place);
    }
    const lit = vessel.lights && live && this.depth > 0.6;
    this.lamps?.update(lit ? Math.min(1, 0.3 + this.depth * 0.035) : 0, this.place, this.pose);
    this.shed(dt);
    this.skim(services, dt);
    this.sound(craft.load, craft.noise);
    if (aboard) this.enclose(true, live);
    this.report(services, vessel, state);
    this.prompt(vessel, dt);
  }

  private act(): void {
    const { vessel } = this;
    const berth = this.nearest();
    if (berth && vessel) {
      this.berth = berth;
      this.start = [...this.lie];
      this.start[3] = wrap(this.start[3]);
      this.phase = 'docking';
      this.lever();
      this.body?.dispose();
      this.body = null;
      this.cue('dock_call');
      berth.afloat?.hail(vessel);
    } else {
      // Nobody climbs out up there.
      if (this.airborne) return;
      this.phase = 'leaving';
      this.lever();
      this.cue('canopy_open');
    }
    this.arrange();
    this.age = 0;
  }

  /**
   * Bubbles from the ducts under way, from the tanks as they blow, and from the tips of the wings
   * when they are made to work. They stay where they were left, so together they draw its track.
   */
  private readonly spot = new Vector3();
  private readonly push = new Vector3();
  private shed(dt: number): void {
    const { craft, wake, spot, push, lie, before } = this;
    // No water, no trail.
    if (!wake || this.still() || this.depth < 0.5 || craft.aloft !== null) return;
    const seen = this.away() > 0;
    const jets = craft.load * (seen ? 120 : 42);
    const tanks = Math.max(0, this.asked.rise) * (seen ? 60 : 26);
    const pull = this.byHand
      ? Math.hypot(...craft.rates)
      : Math.abs(wrap(lie[3] - before[3])) / FIXED_TIMESTEP_SECONDS;
    const tips = seen ? Math.max(0, craft.speed - 3) * (4 + 14 * Math.min(1.4, pull)) : 0;
    // Water that a swell drives along is full of fine air, and the hull runs through it.
    const swept = craft.carried * 80;
    this.spill = Math.min(24, this.spill + dt * (jets + tanks + tips + swept));
    for (; this.spill >= 1; this.spill--) {
      const from = Math.random() * (jets + tanks + tips + swept);
      const side = Math.random() < 0.5 ? -1 : 1;
      const loose = (metres: number) => (Math.random() - 0.5) * metres;
      let [size, life] = [0.01 + Math.random() * 0.024, seen ? 2.4 : 1.3];
      if (from < jets) {
        const [x, y, z] = DUCTS[side < 0 ? 0 : 1] ?? [0, 0, 0];
        spot.set(x + loose(0.36), y + loose(0.36), z + 0.4 + Math.random() * 0.8);
        push.set(loose(0.9), loose(0.9), 1.5 + Math.random() * 2.5);
      } else if (from < jets + tanks) {
        spot.set(loose(1.6), 0.1, -0.5 + Math.random() * 1.4);
        push.set(loose(0.6), 1.4, 0);
        size = 0.012 + Math.random() * 0.03;
      } else if (from < jets + tanks + swept) {
        const turn = Math.random() * Math.PI * 2;
        const wide = 1.5 + Math.random() * 3;
        spot.set(Math.cos(turn) * wide, Math.sin(turn) * wide, -7 - Math.random() * 11);
        push.set(0, 0, -4);
        size = 0.01 + Math.random() * 0.026;
        life = 1.8;
      } else {
        spot.set(side * (2.36 + loose(0.08)), 0.32 + loose(0.06), 0.8 + loose(0.5));
        push.set(0, 0, 0.2);
        size = 0.005 + Math.random() * 0.01;
        life = 1.8;
      }
      // What it is given in the hull's frame comes out where the hull was on the way here.
      const late = Math.random() * dt;
      spot.applyQuaternion(this.pose).add(this.place);
      for (const [i, axis] of (['x', 'y', 'z'] as const).entries())
        spot[axis] -= ((lie[i] ?? 0) - (before[i] ?? 0)) * (late / FIXED_TIMESTEP_SECONDS);
      wake.add(spot, push.applyQuaternion(this.pose), size, life);
    }
  }

  /** White water behind the hull at the surface, and spray off the front of its wings. */
  private readonly ahead = new Vector3();
  private skim({ render, sky }: GameServices, dt: number): void {
    const { craft, spot, ahead, vessel } = this;
    const daylight = sky?.daylight ?? 1;
    this.spray?.update(dt, daylight);
    this.splash?.update(dt, daylight);
    if (this.splash && this.airborne && craft.aloft !== null) {
      const { place, pose } = this;
      this.splash.shed(dt, place, pose, craft.velocity, this.level, craft.aloft);
    }
    const wet = this.craft.aloft === null && this.depth > 0;
    const afloat = !!vessel && this.aboard && !vessel.berth && wet && this.depth < FLOAT + 0.45;
    if (!afloat && !this.track) return;
    this.track ??= new SurfaceWake(render, { wide: 2.6, spread: 1.05, life: 4.5, full: 6 });
    const level = afloat ? this.lie[1] + this.depth : null;
    ahead.set(0, 0, -1).applyQuaternion(this.pose);
    spot.set(0, 0, 0.9).applyQuaternion(this.pose).add(this.place);
    this.track.update(dt, spot, ahead, afloat ? craft.speed : 0, level, daylight);
    if (level === null || this.still() || craft.speed < 1.5) return;
    this.spray ??= new WheelDust(render);
    for (const side of [-1, 1]) {
      spot
        .set(side * (0.9 + Math.random() * 0.9), 0, -1.1 + Math.random() * 0.8)
        .applyQuaternion(this.pose)
        .add(this.place);
      spot.y = level + 0.05;
      this.spray.kick(dt, spot, ahead, craft.speed, 0, 'rock', 0, true);
    }
  }

  private sound(load: number, noise: number): void {
    const now = Math.round(load * 40) / 40;
    if (now === this.heard) return;
    this.heard = now;
    this.services?.bus.emit('engine:load', { engine: 'manta', load: now, noise });
  }

  /** The cabin is a shelter like any other: the sea goes quiet outside it. */
  private closed = '';
  private enclose(inside: boolean, powered = true): void {
    const now = inside ? String(powered) : '';
    if (now === this.closed) return;
    this.closed = now;
    this.services?.bus.emit('shelter:changed', { inside, powered });
  }

  private caution(vessel: Vessel, dt: number): void {
    const { depth } = this;
    const { charge, traits } = vessel;
    const over = depth - traits.depth;
    const space = this.key('swim_up');
    this.warn('low', charge < LOW && charge > 0, charge > LOW + 0.1, 'Cell low. Head up or home.');
    this.warn(
      'reserve',
      charge < RESERVE && charge > 0,
      charge > LOW,
      'On the reserve. Motors slowed and lamps dimmed, to get you home.',
    );
    this.warn(
      'flat',
      this.spent,
      charge > 0.05,
      `The cell is flat. Hold ${space} to go up, and ${this.key(this.strapped ? 'throttle_up' : 'move_forward')} to pedal. The wings charge at the surface.`,
    );
    this.warn(
      'depth',
      over > -MARGIN && !vessel.broken,
      over < -MARGIN - 4,
      `Close to this hull's limit of ${String(Math.round(traits.depth))} metres.`,
    );
    this.alarm -= dt;
    if (this.alarm > 0 || vessel.broken || over <= 0) return;
    this.alarm = 2.4;
    this.cue('helm_alarm');
  }

  /** The throttle is set so low that the motors run quietly by themselves. */
  private get slow(): boolean {
    const { asked } = this.throttle;
    return this.byHand && asked !== 0 && Math.abs(asked) <= QUIET;
  }

  private state(vessel: Vessel): Instruments['state'] {
    const over = this.depth - vessel.traits.depth;
    return vessel.broken
      ? 'disabled'
      : this.spent
        ? 'flat'
        : this.phase === 'docking' || vessel.berth
          ? 'docked'
          : over > -MARGIN
            ? 'pressure'
            : this.quiet || this.slow
              ? 'quiet'
              : this.depth < FLOAT + 0.4 && vessel.charge < 1
                ? 'charging'
                : 'ready';
  }

  private readings(vessel: Vessel, state: Instruments['state'], elapsed: number): Readings {
    const { craft, lie, phase, depth } = this;
    const deep = depth > vessel.traits.depth;
    const riding = craft.carried > TELL;
    const words: Record<typeof state, string> = {
      disabled: 'Hull breached · rising',
      flat: `Cell flat · ${this.key(this.strapped ? 'throttle_up' : 'move_forward')} pedals`,
      docked: 'Docking',
      pressure: deep ? 'Too deep · go up' : 'Near depth limit',
      quiet: riding ? 'On the swell' : 'Running quiet',
      charging: this.airborne ? 'Out of the water' : 'Afloat · charging',
      ready: this.airborne
        ? 'Out of the water'
        : riding
          ? 'On the swell'
          : craft.speed > 0.4
            ? 'Under way'
            : 'Holding depth',
    };
    const alarm = state === 'disabled' || state === 'flat' || state === 'pressure';
    const text =
      phase === 'casting'
        ? 'Casting off'
        : vessel.leak && !vessel.broken
          ? `Leaking · ${this.key('recharge')} seals`
          : !alarm && vessel.hull < 0.3
            ? 'Hull damaged'
            : !alarm && vessel.charge < LOW
              ? vessel.charge < RESERVE
                ? 'On the reserve'
                : 'Low charge'
              : words[state];
    return {
      depth: Math.max(0, depth),
      rated: vessel.traits.depth,
      charge: vessel.charge,
      hull: vessel.hull,
      speed: craft.astern ? -craft.speed : craft.speed,
      throttle: this.strapped ? this.throttle.asked : null,
      yaw: lie[3],
      pitch: lie[4],
      roll: lie[5],
      lights: vessel.lights,
      scan: vessel.traits.scans ? this.eye.reading : null,
      second: swellSecond(elapsed),
      riding,
      state: text,
      alarm: alarm || vessel.leak > 0 || vessel.hull < 0.3 || vessel.charge < LOW,
    };
  }

  private report({ bus }: GameServices, vessel: Vessel, state: Instruments['state']): void {
    if (!this.aboard) return;
    const now: Instruments = {
      name: vessel.name,
      depth: Math.max(0, Math.floor(this.depth)),
      rated: Math.round(vessel.traits.depth),
      charge: Math.ceil(vessel.charge * 100) / 100,
      hull: Math.ceil(vessel.hull * 100) / 100,
      state,
    };
    const key = JSON.stringify(now);
    if (key === this.shown) return;
    this.shown = key;
    bus.emit('vehicle:instruments', now);
  }

  /** What flies it, for whoever has only just sat down. */
  private lesson(): [key: string, word: string][] {
    const device = this.services?.input.device;
    const both = (a: InputAction, b: InputAction) => [this.key(a), this.key(b)].join('\u00a0');
    return [
      [both('throttle_up', 'throttle_down'), 'throttle'],
      [device === 'keys' ? 'Mouse' : this.key('roll_left'), 'roll and climb'],
      [both('yaw_left', 'yaw_right'), 'yaw'],
      [both('swim_up', 'swim_down'), 'rise and sink'],
      ...(device === 'keys' ? [[this.key('free_look'), 'look'] as [string, string]] : []),
    ];
  }

  private prompt(vessel: Vessel, dt: number): void {
    this.helpFor = Math.max(0, this.helpFor - (this.phase === 'piloting' ? dt : 0));
    const berth = this.phase === 'piloting' ? this.nearest() : null;
    const kind = berth ? 'dock' : vessel.leak && this.paste(vessel) ? 'seal' : 'leave';
    const line = berth
      ? berth.afloat
        ? 'Go up into the bay'
        : 'Dock'
      : kind === 'seal'
        ? 'Seal the seam'
        : this.phase === 'piloting' && this.helpFor > 0
          ? `Leave the ${vessel.name}`
          : '';
    const keys = [
      ...(this.strapped
        ? this.lesson()
        : [
            ...(this.services?.input.device === 'touch' ? [[this.key('move_forward'), 'go']] : []),
            [this.key('swim_up'), 'rise'],
            [this.key('swim_down'), 'sink'],
            [this.key('sprint'), 'faster'],
            [this.key('quiet'), 'quieter'],
          ]),
      [this.key('lamp'), 'lights'],
      ...(vessel.traits.scans ? [[this.key('scan'), 'scan']] : []),
      [this.key('outside_view'), this.away() > 0 ? 'inside' : 'outside'],
    ].map(([key = '', word = '']) => `${key}\u00a0${word}`);
    const help = this.helpFor > 0 && line ? keys.join(' · ') : '';
    const press = this.key(kind === 'seal' ? 'recharge' : 'interact');
    const told = `${line}|${help}|${press}`;
    if (told === this.told) return;
    this.told = told;
    this.panel.hidden = !line;
    // Its words go with it.
    if (!line) return;
    this.panel.dataset['kind'] = kind;
    this.panel.dataset['view'] = this.away() > 0 ? 'outside' : 'seat';
    const cap = document.createElement('kbd');
    cap.textContent = press;
    const words = document.createElement('span');
    words.textContent = ` · ${line}`;
    this.line.replaceChildren(cap, words);
    this.help.textContent = help;
  }

  dispose(): void {
    const { services } = this;
    this.leaveSeat();
    this.coming?.homing.dispose();
    this.coming = null;
    if (services)
      for (const [vessel, entry] of [...this.parked]) this.lift(services, vessel, entry);
    for (const off of this.off.splice(0)) off();
    this.cabin?.dispose();
    this.lamps?.dispose();
    this.wake?.dispose();
    this.track?.dispose();
    this.spray?.dispose();
    this.splash?.dispose();
    this.sounder?.dispose();
    this.scanBeam?.dispose();
    this.ring?.dispose();
    this.paint?.dispose();
    this.cabin = this.lamps = this.wake = this.sounder = this.ring = this.paint = null;
    this.scanBeam = null;
    this.track = this.spray = this.splash = null;
    this.beacons?.dispose();
    this.beacons = null;
    releaseManta();
    this.veil.element.remove();
    this.panel.remove();
    this.services = null;
  }
}
