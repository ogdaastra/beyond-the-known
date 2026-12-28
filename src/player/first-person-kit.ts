import {
  DoubleSide,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  Quaternion,
  Vector3,
  type BufferGeometry,
  type MeshLambertMaterial,
  type SkinnedMesh,
} from 'three';
import {
  audioCueId,
  suitLook,
  SYSTEM_ORDER,
  type EntityId,
  type Find,
  type GameServices,
  type GameSystem,
  type Grasp,
  type Groundwork,
  type HandledSupplies,
  type Heavy,
  type HeavyThings,
  type InputAction,
  type Handles,
  type InteractionVerb,
  type ItemId,
  type MovementMode,
  type PhysicsService,
  type Shower,
  type ShowerHead,
  type Unsubscribe,
  type Vec2,
  type Vec3,
  type Sight,
} from '../contracts';
import { facing, still as fixed } from '../core/grasps';
import type { Snare } from './fingertrap';
import { Body, type BodyMotion } from './body';
import type { Picture } from './bracelet';
import { ByHand } from './by-hand';
import { CabinLight } from './cabin-light';
import { Change } from './change';
import { DriveScreen } from './drive-screen';
import { Drips } from './drips';
import { Feeler, type Found, type Looks, type Rest } from './feeler';
import { makeFieldKit } from './field-kit';
import { findShape } from './finds';
import { habits, Habits, sundown, tossed, type Habit } from './habits';
import type { Given } from './figure/bearing';
import { Hands, type Controls, type WorkStyle } from './hands';
import { Heave } from './heave';
import { Heft } from './heft';
import { cell, Instruments } from './instruments';
import { Legs } from './legs';
import type { PlayerMotion } from './momentum';
import { Marks } from './marks';
import type { GestureName } from './moves';
import { blank, gripped, laid, railIn } from './pose';
import { diving, Mask, type Shore } from './mask';
import { WIPES } from './mask-moves';
import type { Lungs } from './respiration';
import { SeaLegs } from './sea-legs';
import { lensed } from './snared';
import { SandHeap } from './sand-heap';
import { Toil } from './toil';
import { Using } from './using';
import { Rinse } from './rinse';
import { clamp, smooth, Spring } from './springs';
import { Stowaway } from './stowaway';
import { SuitCloth } from './suit-cloth';
import type { Limb } from './suit-marks';
import type { SuitWear } from './suit-wear';
import { backlit, covers, SunShade } from './sun-shade';
import { torso } from './torso';
import { WetPrints } from './wet-prints';
import { Wrist, type WristServices } from './wrist';

type KitServices = Omit<WristServices, 'render' | 'input'> & {
  render: Pick<GameServices['render'], 'add' | 'remove' | 'camera'> &
    Partial<Pick<GameServices['render'], 'scene' | 'heldLight'>>;
  input: Pick<GameServices['input'], 'isDown' | 'wasPressed'> &
    Partial<Pick<GameServices['input'], 'bindings' | 'once'>>;
} & Partial<Pick<GameServices, 'physics'>> & {
    world?: Pick<GameServices['world'], 'sampleWater' | 'heightAt' | 'groundAt'>;
  };

/** Hand work in progress. `stroke` runs 0 to 1 for each swing or pull. */
export interface HandWork {
  readonly stroke: number | null;
  /** Shown in the right hand in place of the scanner. Null works with a bare glove. */
  readonly tool: Object3D | null;
  readonly style?: WorkStyle;
  /** The battery of that tool is being changed. */
  readonly reloading?: boolean;
  /** The tool stays in the hand between jobs, and is held up while it is in use. */
  readonly keep?: 'carried' | 'used' | null;
  /** Held in both hands in the water. Its grips sit 0.15 either side of its origin. */
  readonly drive?: {
    readonly model: Object3D;
    readonly load: number;
    /** From 0 to 1. Its screen shows it. */
    readonly charge: number;
    /** Its battery is being changed. */
    readonly swapping?: boolean;
    /** Metres per second of their own swimming that charge it now. */
    readonly legwork?: number;
    /** It does not pull: they look through it. */
    readonly sight?: Sight;
  } | null;
}

/** What the instruments are connected to. Each is asked for afresh every frame. */
export interface KitSenses {
  /** How far a recording has got, from 0 to 1. */
  readonly scan: () => number;
  /** The local time in hours, from 0 to 24. */
  readonly hour: () => number | null;
  /** Something of theirs that they have left somewhere, for the bracelet to point at. */
  readonly left?: () => { readonly name: string; readonly at: Vec3 } | null;
  /** The breath that lets the bubbles go. Only read under water. */
  readonly lungs: () => Lungs | null;
  /** How a hand goes with an item that is used up at once, or null. */
  readonly handling: (item: ItemId) => 'slot' | null;
  /** What the bracelet holds in the air over itself, or null while there is nothing. */
  readonly picture?: () => Picture | null;
  /** The picture is not from their own eyes, and no arm of theirs is in it. */
  readonly outside?: () => boolean;
  /** How far the head is turned while the arms stay where they are: radians to the left and up. */
  readonly glance?: () => readonly [yaw: number, pitch: number];
}

/** Hands that hold on to something, which goes where it likes. */
export interface Clinging {
  /** They have hold of it now. */
  readonly on: boolean;
  /** Hands that have come down on it since the start. */
  readonly touches: number;
  readonly rests: readonly [Rest, Rest] | null;
  /** What belongs among the hands besides them, in the same view. */
  readonly among: Object3D;
  /** Lay them out for this frame. */
  pose(dt: number, toView: (point: Vector3, out: Vector3) => Vector3): void;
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
  /** They have put away whatever they had in their hands. */
  readonly bare?: () => boolean;
  readonly senses?: KitSenses | null;
  /** What they eat, drink and mend themselves with, as it looks in a hand. */
  readonly supplies?: HandledSupplies;
  /** What takes both hands, as it looks in them. */
  readonly heavy?: HeavyThings;
  /** How an item looks in a hand that has just picked it up. */
  readonly find?: (item: ItemId) => Find | null;
  /** Where their eyes are in a room that is carrying them, as if it stood still, or null. */
  readonly within?: () => Vec3 | null;
  /** What they steer with, for as long as they do. */
  readonly handles?: () => Handles | null;
  /** The chair that they sit in, for as long as the picture is on its way there or back. */
  readonly chair?: () => Handles | null;
  /** They wear fins, which slide out for the water. */
  readonly fins?: () => boolean;
  /** What they wear on their body, by the name of the item, or null for the suit they came in. */
  readonly suit?: () => string | null;
  /** What their suits go through, and what those show of it. */
  readonly wears?: SuitWear;
  /** The hand shower that they rinse them with, as it looks in a hand. */
  readonly shower?: ShowerHead;
  /** How much the view may move by itself, from 0 to 1. An arm that holds a picture up does the same. */
  readonly share?: () => number;
  /** They have something to read right before them, and their hands go down out of the way. */
  readonly lowered?: () => boolean;
  /** They lie in a bunk and have only just come round. Whatever they carry lies somewhere else. */
  readonly abed?: () => boolean;
  /** Where on an animal their hand lies while they stroke it, or null. */
  readonly stroked?: () => Vec3 | null;
  /** Seconds until they are through the door of a vehicle that they climb into, or null. */
  readonly door?: () => number | null;
  /** How much their hands shake, and how hard they close, from 0 to 1. */
  readonly nerves?: () => { readonly tremble: number; readonly clench: number };
  /** Something has shut on their hand, and does not let go of it. */
  readonly snare?: () => Snare | null;
  /** The ground that they are at with their hands or boots. */
  readonly ground?: () => {
    readonly work: Groundwork | null;
    /** What is drawn there now, for the part of a hand that is in it. */
    readonly form: { readonly geometry: BufferGeometry; readonly matrix: Matrix4 } | null;
    /** So many grains of it run out of their hands. */
    spill(at: Vector3, grains: number): void;
  } | null;
  /** Both hands on something that carries them off, or null. */
  readonly clings?: () => Clinging | null;
  /** The way to the sun, and how much it would dazzle them with no hand before it, or null. */
  readonly sun?: () => { readonly way: Vec3; readonly glare: number } | null;
  /** They have looked into it for too long, and wince. */
  readonly winces?: () => void;
  /** Something that their hands or their suit can be heard doing, that loud from 0 to 1. */
  readonly sound?: (cue: string, volume: number) => void;
  /** Where all of this happens. */
  readonly around?: () => Surroundings;
  /** What a line meets of the hulls lying about, whose real shape no collider has, or null. */
  readonly hulls?: PhysicsService['raycast'];
  /** Where a line meets the glass of a window, or null. */
  readonly glass?: (
    from: Vec3,
    way: Vec3,
    metres: number,
  ) => Omit<Found, 'group' | 'userData'> | null;
  /** The colour of what has come along on the back of their glove, or null. */
  readonly stowaway?: () => Vec3 | null;
}

/** What there is round somebody, for their balance and for what their hands do by themselves. */
export interface Surroundings {
  /** How much the sea has them, from 0 on firm ground to 1 in the water. */
  readonly afloat: number;
  /** The wave that they are on: metres over the level of the sea, and metres a second upwards. */
  readonly wave: { readonly rise: number; readonly rate: number } | null;
  readonly walled: boolean;
  /** How hard it rains on them, and how frightened they are, from 0 to 1. */
  readonly rain: number;
  readonly fear: number;
  /** The way to the sun, late in the day, while it is not behind clouds. */
  readonly dusk: Vec3 | null;
  /** Something has all of their mind, and their hands forget to do anything. */
  readonly rapt?: boolean;
  /** Whether that is still in their pack. */
  readonly carries: (item: ItemId) => boolean;
}
/** So frightened that nobody takes the time to lift anything as it should be lifted. */
const HURRIED = 0.42;
/** Seconds that something heavy waits for both hands. */
const WAITS = 1.4;
/** Grains of sand a second that run out of full hands. */
const RUNS = 150;
/** Metres from the middle of where they dig that a hand may be out of sight. */
const HOLE = 0.125;
const SAND_POUR = audioCueId('sand_pour');
const NOWHERE: Surroundings = {
  afloat: 0,
  wave: null,
  walled: false,
  rain: 0,
  fear: 0,
  dusk: null,
  carries: () => false,
};

const rouses = (hands: { readonly job: { readonly name: string } | null } | null): boolean =>
  hands?.job?.name === 'rouse';

const verbs: Partial<Record<InteractionVerb, GestureName>> = {
  touch: 'touch',
  pet: 'pet',
  read: 'trace',
  listen: 'temple',
};
/** What they are at for a moment only, and leave for something to eat. */
const BRIEF: ReadonlySet<string> = new Set<GestureName | 'habit'>([
  'habit',
  'touch',
  'trace',
  'temple',
  'stow',
  'stretch',
  'flinch',
]);
/** Whoever presses any of these is up to something. */
const ACTS: readonly InputAction[] = [
  'move_forward',
  'move_back',
  'move_left',
  'move_right',
  'jump',
  'crouch',
  'swim_up',
  'swim_down',
  'interact',
  'scan',
  'use_equipment',
  'camera',
  'journal',
  'inventory',
  'lamp',
  'quick_use',
  'recharge',
  'build',
  'bare_hands',
  'hold_breath',
  'outside_view',
  'horn',
  'whistle',
  'close_eyes',
  'glance',
];
/** Radians a second at which somebody looks round, and does not only stand there. */
const TURNS = 0.14;
/** Metres at which the land between them and the setting sun is looked at, and where it is all sea. */
const HORIZON = Array.from({ length: 23 }, (_, i) => 12 * 1.25 ** i);
const OUT_AT_SEA = 900;
/** Things that a hand can be put on, and how far away they may be, in metres. */
const SOLID = ['terrain', 'static', 'dynamic', 'creature'] as const;
const FAR = 4;
/** Metres from what is solid about a window to the glass in it, at the most. */
const SET_BACK = 0.2;
/** Half of the angle of the lens that the hands are seen through. */
const LENS = Math.tan((29 * Math.PI) / 180);
/**
 * The part of a glance over the wrist that the arms do not take. With all of it, whatever they
 * point at on the sheet would slide away from under the pointer.
 */
const STAYS = 0.4;
/** Metres that the hands go down while something is to be read before them. */
const LOWERED = 0.42;
/** Look down further than this, in radians, and there they are. */
const DOWN = -0.42;
/** And in a seat, as the sine of it. */
const SINK = -0.12;
/** Seconds that it takes to get hold of both sides of a door and to pull. */
const HAUL = 0.62;
/** At the controls nothing sits over their eyes. */
const ABOARD: Shore = {
  under: false,
  swims: false,
  depth: 0,
  soon: false,
  aboard: true,
  free: false,
  pressed: false,
  called: false,
  still: false,
};

/** Where something small lies in the palm of the left hand. */
const IN_PALM: Vec3 = [0.036, 0.002, -0.03];
/** From the heel of the hand to the fingertips, along the hand, in metres. */
const HAND = [0.03, -0.13] as const;

const rad = (degrees: number) => (degrees * Math.PI) / 180;

/** Metres a second that nobody reaches by themselves or on the back of anything. */
const LEAP = 60;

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
  /** How far the hands are out of the way, from 0 to 1. */
  private low = 0;
  private legs: Legs | null = null;
  private trunk: Mesh | null = null;
  private wrist: Wrist | null = null;
  private instruments: Instruments | null = null;
  private sleeve: MeshLambertMaterial | null = null;
  /** What the suit is made of, and how much of what it went through there is to see. */
  private cloth: SuitCloth | null = null;
  private readonly cut: MeshLambertMaterial[] = [];
  private fresh: readonly [MeshLambertMaterial, MeshLambertMaterial] | null = null;
  private dons = -1;
  private shows = 1;
  private air = 1;
  private props: Readonly<
    Record<'cell', Mesh> & { find: Mesh<BufferGeometry, MeshLambertMaterial> }
  > | null = null;
  /** What goes into the pack next, and every shape that has been in the hand so far. */
  private find: Find | null = null;
  private readonly finds = new Map<Find['shape'], BufferGeometry>();
  private readonly body = new Body();
  private readonly feeler = new Feeler();
  private strokes = false;
  private readonly stowaway = new Stowaway();
  private readonly shade = new SunShade();
  /** The way to the sun, in the space of the hands. */
  private readonly sun = new Vector3();
  private readonly dark = { value: 0 };
  /** How much of the sun their hand keeps from their eyes, from 0 to 1. */
  shaded = 0;
  private readonly open: [boolean, boolean] = [false, false];
  private readonly off: Unsubscribe[] = [];

  /** What the arms are fixed to at the controls: it stays with the hull while the eyes turn. */
  private readonly bench = new Object3D();
  private readonly turned = new Quaternion();
  private cabin: CabinLight | null = null;
  private seat: { readonly at: Object3D; readonly world: boolean } | null = null;
  private readonly fixed: [boolean, boolean] = [false, false];
  private readonly controls = {
    grips: [blank(), blank()],
    triggers: [null, null] as [number | null, number | null],
    there: new Matrix4(),
    turn: new Quaternion(),
  } satisfies Controls;
  /** What each hand has hold of there. */
  private readonly holds: [Object3D | null, Object3D | null] = [null, null];
  private readonly hull = new Matrix4();
  private readonly rail = new Matrix4();

  private drive: Object3D | null = null;
  private readonly driveScreen = new DriveScreen();
  /** They are changing the battery of the drive. */
  private swaps = false;
  private reloads = false;
  private owed = false;
  /** Which way they looked a frame ago, in a seat. */
  private readonly looked: [number, number] = [0, 0];
  private queued: { readonly name: GestureName; readonly until: number } | null = null;
  private focus: EntityId | null = null;
  /** They have been somewhere for a frame, and what they wear there is settled. */
  private placed = false;
  private wet = false;
  /** What they do for no reason, and how far that has got with its sounds. */
  private readonly habits = new Habits(Math.random());
  private habit: Habit | null = null;
  private said = 0;
  private readonly balance = new SeaLegs();
  /** What the last thing was that went into their pack. */
  private last: ItemId | null = null;
  private mask: Mask | null = null;
  private hissed = false;
  /** Where their eyes were a frame ago, and how fast they go. */
  private readonly path = { from: new Vector3(), speed: new Vector3(), known: false };
  /** They have hold of the door of a vehicle already. */
  private climbs = false;
  private struck = 0;
  /** What they reach for, in the world, and as they see it. */
  private readonly aim = new Vector3();
  private aimed = false;
  private seen = true;
  /** What everything of them that can be seen is wearing. */
  private clothes = suitLook(null);
  /** Another suit, while they pull it on. */
  private change: Change | null = null;
  /** What they eat, drink, breathe or put on a wound. */
  private byHand: ByHand | null = null;
  private marks: Marks | null = null;
  /** A hand shower, on whatever they have on. */
  private rinse: Rinse | null = null;
  /** Something heavy in both hands, or next to go there, and all that weighs on them. */
  private heave: Heave | null = null;
  private lifts: Heavy | null = null;
  private readonly heft = new Heft();
  /** What runs off them, and where they have been with it. */
  private readonly drips = new Drips();
  private prints: WetPrints | null = null;
  /** At work on something that they hold the key for. */
  private toiling = false;
  /** They hold a tool to some work, so there is nothing else in their hands. */
  atWork = false;
  /** They use something, or work at it, or climb. */
  private engaged = false;
  /** What has their hand hides the part of it that is inside. It is there, and nobody sees it. */
  private readonly veil = new Mesh(
    undefined,
    new MeshBasicMaterial({ colorWrite: false, side: DoubleSide }),
  );
  /** It hides nothing further from there than this. As wide as the hole that two hands dig. */
  private readonly hole = { middle: { value: new Vector3() }, wide: { value: 1e3 } };
  /** How far the arms have stopped trailing after them, because something holds one of them. */
  private fast = 0;
  private readonly thing = new Vector3();
  private readonly ledge: readonly [Vector3, Vector3] = [new Vector3(), new Vector3()];
  private readonly rim: readonly [Vector3, Vector3] = [new Vector3(), new Vector3()];
  private edge: Vec3 | null = null;
  private wall = 0.5;
  private walled = 0;
  private readonly carried: [number, number, number] = [0, 0, 0];
  private readonly look = new Vector3();
  private readonly level = new Quaternion();
  private readonly ankles = [
    { at: new Vector3(), turn: new Quaternion() },
    { at: new Vector3(), turn: new Quaternion() },
  ] as const;
  private readonly lag = { x: new Spring(), y: new Spring(), z: new Spring() };

  constructor(private readonly options: KitOptions) {}

  /** How the body is moving, for the eyes to follow. */
  get motion(): BodyMotion {
    return this.body.motion;
  }
  /** What their suits have been through. */
  get wears(): SuitWear | undefined {
    return this.options.wears;
  }
  /** The window of their mask, for whatever is on the glass. */
  get pane(): Mask['pane'] | null {
    return this.mask?.pane ?? null;
  }
  /** They are eating, drinking or binding a wound. */
  get supplying(): boolean {
    return !!this.byHand?.busy;
  }

  /** Their mask is over their face. */
  get masked(): boolean {
    return (this.mask?.worn ?? 0) > 0.5;
  }
  /** Throw an arm up, unless their hands have something to do that matters more. */
  flinch(): boolean {
    const { hands, wrist } = this;
    this.hurry();
    hands?.unwind();
    if (!hands?.vacant(0) || this.owed || this.climbs || wrist?.raise || this.engaged) return false;
    return this.play('flinch');
  }
  /** Coming round: a hand comes up, is looked at, and rubs the sleep out of an eye. */
  rouse(): boolean {
    return this.play('rouse', true);
  }
  /**
   * Use up something of theirs by hand. `land` takes it and does them good, which is never later
   * than a moment from now. `now` is for somebody who cannot wait even for that, and `danger` for
   * somebody in a hurry.
   */
  help(item: ItemId, land: () => void, haste?: { now?: boolean; danger?: boolean }): void {
    if (this.byHand) this.byHand.use(item, land, haste);
    else land();
  }
  /** Take that shower off its hook and rinse their suit. Says whether they do. */
  wash(at: Shower): boolean {
    const { rinse, hands, engaged } = this;
    if (!rinse || !hands || engaged || this.change) return false;
    const job = hands.job?.name;
    const free = (!job || BRIEF.has(job)) && !this.byHand?.busy;
    if (!rinse.take(at, this.still, free)) return false;
    this.aim.fromArray(at.hook);
    this.aimed = true;
    return true;
  }
  /** The shower that they have off its hook. */
  get washing(): Shower | null {
    return this.rinse?.off ?? null;
  }
  /** The part of their pace on foot that is left under all that weighs on them. */
  get burden(): number {
    return this.heft.pace;
  }
  /** Whatever their hands have begun does them good at once, and they are free again. */
  hurry(): void {
    this.heave?.let();
    const { byHand, hands } = this;
    if (!byHand?.busy) return;
    byHand.settle();
    if (hands?.job?.name === 'deed') hands.drop();
  }
  /** Both hands are needed, and one of them holds a picture up. */
  get wantsBoth(): boolean {
    return !!this.byHand?.wantsBoth;
  }
  /** Their stomach has just said something. */
  growl(): void {
    this.habits.notice('belly');
  }
  /** Do one of the things now that they do for no reason. False while there is something else. */
  fidget(habit: Habit): boolean {
    if (this.still || !this.hands?.indulge(habit.gesture)) return false;
    this.habit = habit;
    this.said = 0;
    return true;
  }
  /** Their hands are on their mask, or not yet back on the drive: it must not pull them. */
  get masking(): boolean {
    return this.owed;
  }
  /** How far something is up at their eyes, to look through. */
  get sighted(): number {
    return this.hands?.sighted ?? 0;
  }
  /** The bracelet is on its way up or down, or it is up. */
  get glancing(): boolean {
    return (this.wrist?.raise ?? 0) > 0;
  }

  /** How far the bracelet is up before their eyes, from 0 to 1. */
  get raised(): number {
    return this.wrist?.raise ?? 0;
  }

  /** Where the middle of a rail in that hand would be, as their eyes see it. Only if it is seen. */
  hold(side: 0 | 1, out: Matrix4): boolean {
    const { hands } = this;
    const eyes = this.kit?.hands.parent;
    if (!hands || !eyes || !this.seen) return false;
    const { palm } = hands.arms[side].model;
    palm.updateWorldMatrix(true, false);
    out.copy(eyes.matrixWorld).invert().multiply(palm.matrixWorld);
    railIn(out, side ? 1 : -1);
    return true;
  }

  /** The hand that has a tool in it, and that, as long as both can be seen. */
  tooled(): { readonly palm: Object3D; readonly tool: Object3D } | null {
    const { hands, seen } = this;
    const tool = seen && hands?.inHand;
    return tool ? { palm: hands.arms[1].model.palm, tool } : null;
  }

  /** What a hand is at, put where it is in the world, for whoever sees them from outside. */
  given(side: 0 | 1, out: Given): void {
    const { hands, seen } = this;
    if (!hands) return;
    const { root } = hands.arms[side];
    out.doing = seen ? hands.shown(side, out.hand) : 0;
    out.carries = seen && side ? hands.carries : 0;
    root.updateWorldMatrix(true, false);
    out.hand.at.applyMatrix4(root.matrixWorld);
    out.hand.turn.premultiply(this.turned.setFromRotationMatrix(root.matrixWorld));
  }

  private get still(): boolean {
    return this.options.reducedMotion();
  }

  init(services: KitServices): void {
    if (this.kit) throw new Error('Kit already active');
    this.services = services;
    const kit = (this.kit = (this.options.createKit ?? makeFieldKit)());
    const { root, hands, body, scanner, material } = kit;
    hands.name = 'first-person-hands';
    root.remove(hands);
    services.render.add(root, 'world');
    // The light of the bracelet falls on the arm that wears it.
    const sleeve = (this.sleeve = material.clone());
    backlit(sleeve, this.dark, this.sun);
    const cloth = (this.cloth = new SuitCloth());
    const cut = (from: MeshLambertMaterial, limb: Limb, fresh = false) => {
      const made = cloth.cut(from, limb, fresh);
      this.cut.push(made);
      return made;
    };
    this.hands = new Hands(cut(material, 'right-arm'), cut(sleeve, 'left-arm'));
    this.fresh = [cut(sleeve, 'left-arm', true), cut(material, 'right-arm', true)];
    const [left, right] = this.hands.arms;
    hands.add(left.root, right.root);
    left.model.palm.add(this.stowaway.mesh);
    this.marks = new Marks(left, sleeve);
    const { supplies } = this.options;
    const say = (cue: string) => {
      services.bus?.emit('audio:cue', { cue: audioCueId(cue), position: null });
    };
    if (supplies) {
      this.byHand = new ByHand(this.hands, supplies, this.marks, say);
      services.render.add(supplies.sample, 'viewmodel');
    }
    const { heavy } = this.options;
    if (heavy) {
      this.heave = new Heave(this.hands, say);
      hands.add(this.heave.among);
      services.render.add(heavy.sample, 'viewmodel');
    }
    hands.add(this.drips.mesh);
    if (services.physics)
      this.prints = new WetPrints({
        ...{ physics: services.physics, render: services.render },
        ...(services.world && { world: services.world }),
      });
    const trunk = (this.trunk = new Mesh(torso(this.clothes), cut(material, 'trunk')));
    this.trunk.name = 'suit';
    body.add(trunk);
    this.legs = new Legs(body, [cut(material, 'left-leg'), cut(material, 'right-leg')]);
    const { wears, shower } = this.options;
    if (wears && shower) {
      this.rinse = new Rinse(this.hands, wears, shower, material, say);
      hands.add(this.rinse.among);
    }
    const { heldLight } = services.render;
    if (heldLight) this.cabin = new CabinLight(heldLight);
    const { senses } = this.options;
    if (senses) {
      this.instruments = new Instruments(scanner, hands);
      this.wrist = new Wrist(
        left.model.cuff,
        services,
        () => senses.picture?.() ?? null,
        () => this.clockFace(),
        material,
        sleeve,
        () => senses.left?.() ?? null,
      );
    }
    this.props = {
      cell: new Mesh(cell(), material),
      find: new Mesh<BufferGeometry, MeshLambertMaterial>(this.shapeOf('stone'), material.clone()),
    };
    this.props.find.name = 'held-find';
    const made = [
      this.props.find,
      trunk,
      right.model.mesh as SkinnedMesh<BufferGeometry, MeshLambertMaterial>,
    ];
    for (const one of this.cabin ? made : []) root.add(this.cabin?.sample(one) ?? one);
    for (const prop of Object.values(this.props)) {
      prop.position.fromArray(IN_PALM);
      prop.visible = false;
      left.model.palm.add(prop);
    }
    this.veil.name = 'veil';
    this.veil.material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.hole);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vThere;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvThere = position;');
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          '#include <common>\nvarying vec3 vThere;\nuniform vec3 middle;\nuniform float wide;',
        )
        .replace(
          '#include <clipping_planes_fragment>',
          '#include <clipping_planes_fragment>\nif (distance(vThere, middle) > wide) discard;',
        );
    };
    this.veil.visible = this.veil.frustumCulled = this.veil.matrixAutoUpdate = false;
    this.veil.renderOrder = -1;
    hands.add(this.veil);
    // It is there from the start, so that its shader is built with all the others.
    this.heap = new SandHeap();
    this.heap.root.visible = false;
    hands.add(this.heap.root);
    services.render.add(hands, 'viewmodel');
    this.mask = new Mask(
      (what) => {
        // It is only told in words the first time.
        const again = what === 'mask_unlock' && this.hissed ? '_on' : '';
        if (what === 'mask_unlock') this.hissed = true;
        services.bus?.emit('audio:cue', { cue: audioCueId(what + again), position: null });
      },
      () => services.render.heldLight?.sky,
    );
    services.render.add(this.mask.root, 'viewmodel');
    this.listen(services);
    this.update(0);
  }

  /**
   * Put on whatever they wear now, from the fingertips down to the boots. With both hands free they
   * pull it on, which begins once they have put down what they were reading.
   */
  private wear(dt: number, sees: boolean, free: boolean): void {
    const { hands, change, wrist } = this;
    const look = suitLook(this.options.suit?.());
    if (look === this.clothes) {
      if (change && !change.update()) this.change = null;
      if (!this.change) this.display(dt);
      return;
    }
    const { fresh } = this;
    if (!hands || !this.trunk || !fresh) return;
    change?.finish();
    this.change = null;
    const slow = this.placed && sees && !this.still;
    if (slow && (dt <= 0 || !free || !!wrist?.raise || this.byHand?.busy || !!hands.job)) return;
    this.clothes = look;
    this.marks?.clear();
    const rest = () => {
      this.legs?.dress(look);
      if (!this.trunk) return;
      this.trunk.geometry.dispose();
      this.trunk.geometry = torso(look);
    };
    if (slow) {
      this.change = new Change(hands, look, fresh, rest, (cue) => {
        this.services?.bus?.emit('audio:cue', { cue: audioCueId(cue), position: null });
      });
      return;
    }
    hands.dress(look);
    rest();
  }

  /** What the suit that they have on has been through. On another one it comes up as they look. */
  private display(dt: number): void {
    const { cloth, options } = this;
    const { wears } = options;
    if (!cloth || !wears) return;
    wears.don(options.suit?.() ?? null);
    if (wears.dons !== this.dons) {
      this.dons = wears.dons;
      this.shows = this.placed ? 0 : 1;
    }
    this.shows = Math.min(1, this.shows + dt / 1.6);
    this.air += (Number(!this.wet) - this.air) * (1 - Math.exp(-6 * dt));
    cloth.update(wears.marks, smooth(this.shows), this.air);
  }
  /** Whatever they do now leaves its mark on it. */
  private weather(dt: number, feet: Vec3 | null): void {
    const { options, services, body, feeler } = this;
    if (!options.wears || !services) return;
    const { position, rotation } = services.render.camera;
    options.wears.update(
      {
        ...{ dt, feet, motion: body.motion, eye: position, yaw: rotation.y },
        ...{ course: body.course, under: this.wet, palms: feeler.palms },
      },
      services,
    );
  }

  /** They pull another suit on, or are about to, and the wrist has to go down for that. */
  private get changing(): boolean {
    const { change, options, clothes } = this;
    if (options.senses?.picture?.() || options.clings?.()?.on) return false;
    return !!change || (this.placed && !this.still && suitLook(options.suit?.()) !== clothes);
  }

  /** What they are using, and what is still on their arm from the last time. */
  private useUp(dt: number, free: boolean, steers: boolean, sees: boolean): void {
    const { byHand, marks, hands, wrist, level, services } = this;
    marks?.update(dt);
    if (!byHand || !hands || !services || dt <= 0) return;
    const { camera } = services.render;
    const job = hands.job?.name;
    byHand.update({
      dt,
      still: this.still || !sees,
      // It can come between small things, and not between those that something else waits for.
      free: free && (!job || BRIEF.has(job) || !!this.heave?.on),
      reads: !!wrist?.raise,
      steers,
      masked: this.masked || this.wet,
      up: this.look.set(0, 1, 0).applyQuaternion(level.copy(camera.quaternion).invert()),
    });
    this.body.motion.tip = byHand.tilt;
  }
  /** Fresh water over it, for as long as they stand there and nothing else needs a hand. */
  private bathe(dt: number, free: boolean): void {
    const { rinse, services, level, body } = this;
    if (!rinse || !services || dt <= 0) return;
    const { camera, heldLight } = services.render;
    rinse.update({
      ...{ dt, free, still: this.still, eye: camera.position, light: heldLight?.sky },
      up: this.look.set(0, 1, 0).applyQuaternion(level.copy(camera.quaternion).invert()),
      toView: (point, out) => this.toView(point, out),
    });
    body.motion.tip += rinse.tilt;
  }

  private listen({ bus, clock }: KitServices): void {
    if (!bus) return;
    this.off.push(
      bus.on('interaction:performed', ({ verb }) => {
        const name = verbs[verb];
        if (name) this.reach(name, verb === 'pet');
        else if (verb === 'use' && !this.uses?.busy) this.lays = this.skin();
        // The work itself shows how they get it loose.
        else if (verb === 'take') this.point();
      }),
      bus.on('interaction:focus-changed', ({ target }) => {
        this.focus = target;
      }),
      // The hand and the sound of something that does not give belong together.
      bus.on('audio:cue', ({ cue }) => {
        if (cue === 'trap_bite') this.options.wears?.shutOn();
        if (!cue.startsWith('held_') || this.hands?.job?.name === 'tug') return;
        if (this.play('tug', true)) this.point();
      }),
      bus.on('scanner:scan-completed', ({ target, discovery, fresh }) => {
        const told = (discovery ?? fresh) ? 'recorded' : 'known';
        this.instruments?.scanned(target, told, clock.elapsed);
        // A small kick in the hand to say that it has it.
        this.lag.z.speed += 0.16;
      }),
      bus.on('inventory:changed', ({ item, delta, reason, hold }) => {
        if (hold) return;
        if (reason === 'gathered') {
          // Of several things at once, the first is what they came for.
          if (this.queued?.name !== 'stow') {
            this.find = this.options.find?.(item) ?? null;
            this.last = item;
          }
          // And of those, the heavy one is what they notice.
          const { heave, still, body } = this;
          const heavy = this.options.heavy?.get(item) ?? null;
          if (heavy && !still) this.lifts = heavy;
          else if (heavy && heave && body.motion.mode !== 'piloting') heave.hear();
          if (!this.wet) this.habits.notice('dust');
          this.queue('stow');
        } else if (reason === 'used') {
          const name = this.options.senses?.handling(item);
          if (name) this.queue(name);
        } else if (reason === 'charged') {
          // Of a full charger and a full hand, what comes out is what they came for.
          if (this.play(delta > 0 ? 'unload' : 'load', true)) this.point();
        }
      }),
      bus.on('player:medium-changed', ({ medium, around }) => {
        const wet = medium === 'water' && around === undefined;
        const { motion } = this.body;
        if (wet && !this.wet && motion.mode !== 'piloting' && motion.rise < -2.2)
          this.play('plunge', true);
        // Whatever they came up into, their gloves run with it.
        if (this.wet && !wet) this.habits.notice('shake');
        this.wet = wet;
      }),
      bus.on('vehicle:changed', ({ change }) => {
        if (change === 'left' || change === 'docked') this.play('alight', true);
      }),
      bus.on('save:loaded', () => {
        this.byHand?.forget();
        this.rinse?.forget();
        this.heave?.forget();
        this.lifts = null;
        this.heft.forget();
        this.drips.forget();
        this.prints?.forget();
        this.body.forget();
        this.hands?.forget();
        this.instruments?.forget();
        this.queued = null;
        this.path.known = this.placed = false;
        this.feeler.forget();
        this.shade.forget();
        this.habits.forget();
        this.balance.forget();
        this.last = this.habit = null;
        this.uses = this.lays = null;
      }),
    );
  }

  /** What one of their hands is on now, or on its way to. */
  private uses: Using | null = null;
  /** Something without a part that a hand would go to. An open one is laid on it. */
  private lays: Grasp | null = null;
  /** Put a hand on that. Says in how many seconds it is there, and 0 when none goes. */
  use(grasp: Grasp | null = this.skin()): number {
    const { hands, wrist, options, services, uses, rail, look } = this;
    if (!hands || !services || this.still || !this.seen || !grasp?.at(rail)) return 0;
    if (options.snare?.() || this.toil || this.change || this.climbs) return 0;
    if (this.mask?.work || this.rinse?.busy || this.byHand?.busy) return 0;
    const job = hands.job?.name;
    if (job && !BRIEF.has(job)) return 0;
    const steers = hands.controlled;
    look.setFromMatrixPosition(rail);
    const { camera } = services.render;
    const far = look.distanceTo(camera.position);
    if (steers) this.bench.worldToLocal(look);
    else this.toView(look, look);
    const can = (side: 0 | 1) =>
      steers
        ? hands.seated[side]
        : side
          ? !!options.bare?.() && hands.vacant(1)
          : !wrist?.raise && (hands.vacant(0) || !!job || uses?.side === 0);
    const [first, second] = look.x > (steers ? 0 : 0.06) ? ([1, 0] as const) : ([0, 1] as const);
    const side = can(first) ? first : can(second) ? second : null;
    if (side === null) return 0;
    if (job) hands.drop();
    this.lays = null;
    this.uses = new Using(grasp, side, steers ? null : far, uses?.side === side);
    return this.uses.wait;
  }
  /** Follow that, in the frame of the arm that does it. */
  private handle(dt: number, steers: boolean): Using | null {
    const { hands, services, body, lays } = this;
    body.motion.lunge = 0;
    if (!hands || !services) return null;
    // What goes into the pack is taken, and not only touched.
    if (lays && !this.queued) this.use(lays);
    this.lays = null;
    const { uses } = this;
    if (!uses) return null;
    const gone = this.still || !!this.toil || (steers && !hands.seated[uses.side]);
    if (hands.job) uses.let();
    if (!gone) uses.update(dt, this.fit, !steers);
    if (gone || uses.over) return (this.uses = null);
    if (!steers) body.motion.lunge = uses.lean * (this.options.share?.() ?? 1);
    return uses;
  }
  /** Where something is that they use, seen from the arms that they do it with. */
  private readonly fit = (grasp: Grasp): Matrix4 | null => {
    const { services, hands, uses, bench, rail, level, look, aside } = this;
    if (!services || !grasp.at(rail)) return null;
    if (hands?.controlled) return rail.premultiply(this.back.copy(bench.matrixWorld).invert());
    const { camera } = services.render;
    look.setFromMatrixPosition(rail);
    // They have leaned ahead by the time that it is drawn.
    const lean = (uses?.lean ?? 0) * (this.options.share?.() ?? 1);
    look.addScaledVector(camera.getWorldDirection(aside), -lean);
    this.toView(look, look);
    rail.extractRotation(rail);
    rail.premultiply(this.back.makeRotationFromQuaternion(level.copy(camera.quaternion).invert()));
    return rail.setPosition(look);
  };
  /** The skin of whatever is in the middle of the view. */
  private skin(): Grasp | null {
    const { services, look } = this;
    if (!services) return null;
    const { camera } = services.render;
    camera.getWorldDirection(look);
    const { x, y, z } = camera.position;
    const hit = services.physics?.raycast([x, y, z], [look.x, look.y, look.z], FAR, SOLID);
    if (!hit) return null;
    return { way: 'lay', at: fixed(facing(hit.point, hit.normal, [look.x, 1, look.z])) };
  }

  /** Start a small job. One that is `urgent` cuts short whatever the hands were doing. */
  private play(name: GestureName, urgent = false): boolean {
    if (this.still || this.options.snare?.() || !this.hands?.play(name, urgent)) return false;
    this.queued = null;
    return true;
  }
  private queue(name: GestureName): void {
    const waits = this.lifts ? WAITS : 0.7;
    this.queued = { name, until: (this.services?.clock.elapsed ?? 0) + waits };
  }

  /** Put a hand on whatever is in the middle of the view. */
  private reach(name: GestureName, urgent = false): void {
    if (this.play(name, urgent)) this.point();
  }
  /** Remember what is in the middle of the view, for the hand to go to. */
  private point(): void {
    const { services, aim, look } = this;
    if (!services) return;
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
    // An animal does not hold as still as a lever, so the hand goes along with it.
    const back = this.hands?.job?.name === 'pet' ? this.options.stroked?.() : null;
    if (back) this.aim.fromArray(back);
    this.aimed ||= !!back;
    if (!this.aimed || !(this.hands?.job ?? this.toiling)) return null;
    const { thing } = this;
    this.toView(this.aim, thing);
    if (thing.z > -0.2) return null;
    const far = clamp(-thing.z, 0.42, 0.6);
    thing.multiplyScalar(far / -thing.z);
    thing.x = clamp(thing.x, -0.28, 0.24);
    thing.y = clamp(thing.y, -0.21, 0.2);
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

  /** Let the hands find whatever is beside them, as long as they have nothing to do. */
  private feelRound(dt: number, free: boolean): void {
    const { services, hands, feeler, body, open, wrist } = this;
    if (!services || !hands) return;
    const { motion, course } = body;
    const { camera } = services.render;
    const calm = free && motion.mode !== 'airborne' && motion.mode !== 'climbing';
    const swims = motion.wet > 0.5;
    open[0] = calm && hands.vacant(0) && !wrist?.raise && !this.shade.held;
    // On land the right one holds the scanner, unless they have put that away.
    open[1] = calm && (swims || !!this.options.bare?.()) && hands.vacant(1);
    feeler.update(
      {
        dt,
        eye: camera.position,
        turn: camera.quaternion,
        yaw: camera.rotation.y,
        course,
        free: open,
        stroke: motion.stroke,
        toView: (point, out) => this.toView(point, out),
      },
      this.solids,
    );
    motion.touches = feeler.touches;
    motion.touch = feeler.force;
  }

  /** What a hand can find: whatever is solid, and the skin of a hull where its own shape is. */
  private readonly solids: Looks = {
    raycast: (from, way, metres, groups) => {
      const hit = this.services?.physics?.raycast(from, way, metres, groups) ?? null;
      // What is solid about a window stands before the glass, and a hand lies on the glass itself.
      if (hit && hit.group !== 'terrain') {
        const pane = this.options.glass?.(from, way, Math.min(hit.distance + SET_BACK, metres));
        if (pane) return { ...hit, ...pane, glass: true };
      }
      // Nobody braces against what only looks solid.
      if (groups?.includes('static')) return hit;
      return this.options.hulls?.(from, way, hit?.distance ?? metres, groups) ?? hit;
    },
  };
  /** Both of their hands as they feel for what is beside them, the left one first. */
  get feels() {
    return this.feeler.palms;
  }
  /** The hand that lies still on a window, if one does. */
  get onGlass() {
    return (
      this.feeler.palms.find(({ landed, kind, glass }) => landed && glass && kind === 'lies') ??
      null
    );
  }
  /** Leave that hand there for so many seconds more. */
  leaveOnGlass(seconds: number): void {
    const { onGlass } = this;
    if (onGlass) this.feeler.stay(onGlass, seconds);
  }
  /** Leave the hands that lie on something for so many seconds more. */
  leaveHands(seconds: number): void {
    for (const palm of this.feeler.palms) this.feeler.stay(palm, seconds);
  }
  /** Where their hands lie on something now. */
  get palms(): readonly { readonly at: Vector3; readonly normal: Vector3 }[] {
    return this.feeler.palms.filter(({ landed }) => landed);
  }

  /** Whoever looks into the sun for long holds a hand before it. `may` is whether they have one. */
  private cover(dt: number, may: boolean, lifts: boolean): void {
    const { services, hands, shade, sun, options } = this;
    const { way = null, glare = 0 } = options.sun?.() ?? {};
    if (!services || !hands) return;
    if (way) {
      this.look.fromArray(way).multiplyScalar(10).add(services.render.camera.position);
      this.toView(this.look, sun).normalize();
    }
    const now = services.clock.elapsed;
    const free = may && lifts && hands.vacant(0);
    // Whoever measures the sun has chosen to look at it, and does not mind for a while.
    const minds = may && this.habit === null;
    if (shade.update({ dt, now, glare: minds ? glare : 0, sun, free, stays: may }))
      options.winces?.();
  }

  /** What the hand keeps from the eyes, once it is where it is in this frame. */
  private block(): void {
    const { hands, shade, look, level } = this;
    this.shaded = 0;
    this.dark.value = smooth(shade.amount);
    if (!hands || shade.amount < 0.02) return;
    const { palm } = hands.arms[0].model;
    palm.updateWorldMatrix(true, false);
    this.shaded = covers(palm.getWorldPosition(look), palm.getWorldQuaternion(level), this.sun);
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
    const around = options.around?.() ?? NOWHERE;
    this.steady(step, mode, still, around);

    // A vehicle has the pilot's hands on its own controls, once they have climbed in.
    const door = options.door?.() ?? null;
    if (door === null) this.climbs = false;
    else if (!this.climbs && door < HAUL) this.climbs = this.play('board', true);
    const chair = options.chair?.() ?? null;
    const away = !chair && !!options.senses?.outside?.();
    if (chair || (mode === 'piloting' && door === null)) {
      this.wear(step, false, false);
      const helm = chair ?? (away ? null : (options.handles?.() ?? null));
      this.steer(step, dt, spread, still, away, around, helm);
      return;
    }
    this.show(!away);
    hands.arms[1].root.visible = !options.abed?.();

    const {
      stroke,
      tool,
      style,
      drive = null,
      keep = null,
      reloading = false,
    } = options.work?.() ?? {
      stroke: null,
      tool: null,
    };
    const snare = options.snare?.() ?? null;
    const toil = this.toilOn(step, snare);
    if (stroke !== null || input.isDown('scan')) this.uses?.let();
    const uses = this.handle(step, false);
    const own = options.own?.() ?? null;
    const within = options.within?.() ?? null;
    const at = within ?? camera.position.toArray(this.carried);
    const lungs = options.senses?.lungs() ?? null;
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
      lungs: this.wet || lungs?.held ? lungs : null,
    });
    const { motion } = body;
    this.weigh(step, swims, still, around.fear, within ? null : (own?.feet ?? null));
    // Nobody shifts from leg to leg who lies down or sits.
    const abed = !!options.abed?.();
    if (abed || away) motion.weight = 0;
    motion.struck =
      !!toil?.blow || (stroke !== null && style === 'swing' && stroke < this.struck - 0.5);
    if (toil) motion.dip = Math.max(motion.dip, 0.5 * toil.dip);
    this.struck = stroke ?? 0;

    const climbing = mode === 'climbing';
    /** Something has their hands that lets them do nothing else. */
    const seized = !!snare || !!toil?.busy || !!uses?.busy;
    const scans = !seized && input.isDown('scan');
    const ready = !climbing && !seized && !!options.scanInFocus?.();
    const used = keep === 'used';
    // It gives way to the scanner for as long as that has something to do.
    const kept = used || (keep === 'carried' && !scans && !ready);
    const using = used || scans;
    const working = stroke !== null;
    const free = !using && !working && !seized && hands.full < 0.05;
    if (drive?.swapping && !this.swaps && !using && !working) this.play('swap', true);
    this.swaps = !!drive?.swapping;
    if (reloading && !this.reloads) this.play('reload', true);
    this.reloads = reloading;
    this.toiling = working || hands.working > 0.02;
    this.atWork = this.toiling || used;
    this.stowaway.update(
      ...([dt, clock.elapsed, still, options.stowaway?.() ?? null] as const),
      hands.arms[0].model.mesh.geometry,
    );
    // A hand can be laid on something that never asked for it.
    const strokes = !!options.stroked?.();
    if (strokes && !this.strokes && hands.job?.name !== 'pet') this.reach('pet', true);
    this.strokes = strokes;
    // Nor strokes an animal that has gone.
    if (hands.job?.name === 'pet' && options.stroked && !options.stroked()) hands.release();
    const masked = this.dress(step, swims, free && !climbing && !scans, using || working);
    this.engaged = !free || climbing || masked;
    const idle =
      !using && !working && !seized && !climbing && !masked && !drive?.swapping && !reloading;
    // Whatever else they do with their hands comes first, and they have had the good of it.
    if (!idle && hands.job?.name === 'deed') hands.drop();
    const clings = options.clings?.() ?? null;
    this.wear(step, !away, idle && !clings?.on);
    // Whoever rides on something lets go of it with one hand, and never with both.
    this.useUp(step, idle && door === null, !!clings?.on, !away);
    const bathes = idle && door === null && !clings?.on;
    if (wrist?.raise) this.heave?.let();
    if (step > 0 && !still) this.errands(free && !climbing && !masked, around.fear);

    wrist?.update(
      dt,
      // Nobody is told about the weather before their eyes are open.
      free && !climbing && !masked && !options.abed?.(),
      still,
      motion.landed,
      (!!this.mask?.work && hands.grips[0] > 0.5) ||
        !!this.byHand?.both ||
        !!this.rinse?.busy ||
        this.changing,
    );
    const loose = !still && !this.engaged && !within && !own?.motion.edge && !clings?.on;
    this.cover(
      step,
      // What the right hand does with a tool is no matter for this one.
      !still &&
        !snare &&
        !toil &&
        !within &&
        !own?.motion.edge &&
        !climbing &&
        !masked &&
        !working &&
        !wrist?.raise &&
        hands.full < 0.05 &&
        !drive?.swapping &&
        !reloading &&
        !options.lowered?.() &&
        !options.abed?.() &&
        motion.stroke < 0.5,
      mode !== 'airborne' && motion.run < 0.6,
    );
    this.feelRound(step, loose && !options.lowered?.() && !abed);
    this.idly(
      step,
      around,
      idle &&
        !away &&
        !clings?.on &&
        !this.shade.held &&
        !this.rinse?.busy &&
        !this.feeler.palms.some(({ held }) => held) &&
        !options.lowered?.() &&
        !abed &&
        (swims
          ? !drive && !options.gliding?.() && motion.stroke < 0.05 && motion.speed < 0.7
          : mode === 'walking' && motion.pace < 0.05),
      motion.spin,
      motion.nod,
      tool && kept ? 'tool' : hands.inHand === kit.scanner ? 'scanner' : null,
    );
    if (clings && !clings.among.parent) this.veil.parent?.add(clings.among);
    clings?.pose(step, (point, out) => this.toView(point, out));
    const rests = clings?.rests ?? this.feeler.palms;
    motion.touches += clings?.touches ?? 0;
    if (clings?.on) motion.touch = 0.75;
    const { tremble = 0, clench = 0 } = options.nerves?.() ?? {};
    this.fast += (Number(!!snare || !!toil || !!uses) - this.fast) * (1 - Math.exp(-14 * step));
    this.ensnare(snare, toil);
    const shell = snare && (snare.snared.armed ? snare.tool : null);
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
      tool: shell ?? (tool && (kept || working) ? tool : kit.scanner),
      kept: kept && !!tool,
      bare: options.bare?.() ?? false,
      work: working ? stroke : null,
      style: style ?? (tool ? 'swing' : 'pull'),
      drive,
      reloading,
      gliding: !!options.gliding?.(),
      bracing: !!options.bracing?.(),
      wall: climbing ? this.feel(step) : 0.5,
      ledge: this.grip(own?.motion.edge ?? null, own?.feet ?? null),
      thing: this.spot(),
      controls: null,
      look: smooth(wrist?.raise ?? 0),
      level: smooth(wrist?.level ?? 0),
      share: options.share?.() ?? 1,
      mask: this.mask?.work ?? null,
      snare: snare?.snared ?? null,
      toil,
      uses,
      rests,
      shade: this.shade,
      tremble,
      clench,
    });
    this.attach();
    this.heave?.update(step);
    this.heapUp(step, toil);
    // The water comes from where the hands are in this very frame.
    this.bathe(step, bathes);
    // Once their mask is done with, the pull starts when their hands are back on the grips.
    this.owed = !!this.mask?.work || (this.owed && !!drive && !using && hands.full < 0.9);
    this.pull(drive?.model ?? null, hands.full);
    this.tell(drive?.sight ? null : (drive?.charge ?? null), drive?.legwork);
    this.carry();
    this.wiping();
    this.sway(
      step,
      still,
      using,
      (1 - this.fast) *
        (1 - smooth(wrist?.raise ?? 0) * (0.4 + 0.05 * (wrist?.level ?? 0))) *
        (1 - Math.max(...hands.grips)) *
        (1 - 0.85 * Math.max(...rests.map(({ amount }) => amount))) *
        (1 - 0.6 * this.shade.amount) *
        (1 - 0.75 * hands.sighted),
    );
    this.block();
    this.drain(step, within ? null : (own?.feet ?? null), around.rain);
    this.weather(step, within ? null : (own?.feet ?? null));
    this.read(step, ready);
    this.stand(step, own?.feet ?? null, within !== null);
  }

  private toil: Toil | null = null;
  private heap: SandHeap | null = null;
  private pours = 0;
  /** What they do to the ground with their own hands and boots, from the first moment to the last. */
  private toilOn(dt: number, snare: Snare | null): Toil | null {
    const { options, services } = this;
    const ground = options.ground?.() ?? null;
    const work = ground?.work ?? null;
    if (!services || this.still || snare) return (this.toil = null);
    if (work && work !== this.toil?.work) this.toil = new Toil(work);
    const { toil } = this;
    if (!toil) return null;
    toil.update(dt, toil.work === work, services.render.camera);
    // What they have scooped goes straight into the bag.
    if (toil.by === 'scoop' && toil.busy && this.queued?.name === 'stow') this.queued = null;
    if (toil.blow) this.options.wears?.worked(toil.by, toil.with, toil.blow);
    if (toil.tips) services.bus?.emit('audio:cue', { cue: SAND_POUR, position: null });
    if (toil.over) this.toil = null;
    return this.toil;
  }

  /** The sand in their hands, and what runs out between their fingers. */
  private heapUp(dt: number, toil: Toil | null): void {
    const { hands, services, options } = this;
    if (!hands || !services) return;
    const { heap } = this;
    if (!heap) return;
    heap.lay(hands.arms, toil?.heap ?? 0, !!toil?.work.wet);
    const runs = toil?.runs ?? 0;
    this.pours += dt * RUNS * runs;
    if (!toil || this.pours < 1) return;
    const grains = Math.floor(this.pours);
    this.pours -= grains;
    const { camera } = services.render;
    const out = toil.outward(camera, heap.under(hands.arms, this.look));
    options.ground?.()?.spill(out, grains);
  }

  /** Where a boot is that they stamp with, for legs that stand in the frame of the body. */
  private readonly boot = (i: 0 | 1, rests: Vector3, out: Vector3): number => {
    const { kit, toil, aside } = this;
    if (!kit || !toil) return 0;
    const much = toil.boot(i, aside.copy(rests).applyMatrix4(this.legsOut), out);
    if (much > 0) out.applyMatrix4(this.legsIn);
    return much;
  };
  private readonly aside = new Vector3();
  private readonly legsOut = new Matrix4();
  private readonly legsIn = new Matrix4();

  private readonly back = new Matrix4();
  /** Fit what they do to what has their hand, and hide the part of them that is in there. */
  private ensnare(snare: Snare | null, toil: Toil | null): void {
    const { services, veil } = this;
    if (!services) return;
    const { camera } = services.render;
    snare?.snared.fit(camera, snare.clam.pose, snare.clam.open);
    const form = snare
      ? snare.snared.inside
        ? snare.clam.form()
        : null
      : toil?.inside
        ? this.options.ground?.()?.form
        : null;
    veil.visible = !!form;
    if (!form) return;
    veil.geometry = form.geometry;
    // Only their hands go into the ground. A slope beside them does not cut through an arm.
    const { middle, wide } = this.hole;
    wide.value = snare || !toil ? 1e3 : HOLE / form.matrix.getMaxScaleOnAxis();
    if (toil && !snare)
      middle.value
        .setFromMatrixPosition(toil.work.site)
        .applyMatrix4(this.back.copy(form.matrix).invert());
    lensed(camera, veil.matrix).multiply(form.matrix);
    veil.matrixWorldNeedsUpdate = true;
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

  /** What the tool in the hand has to say. */
  private read(dt: number, ready: boolean): void {
    const { services, hands, options } = this;
    if (!services || !hands) return;
    const { survival, clock } = services;
    this.instruments?.update(
      {
        dt,
        now: clock.elapsed,
        still: this.still,
        progress: options.senses?.scan() ?? 0,
        focus: this.focus,
        readable: ready,
        temperature: survival ? Math.round(survival.temperature) : null,
        hour: this.clockFace(),
        range: () => this.range(),
      },
      hands.inHand,
      (point) => hands.toolPoint(point),
    );
  }

  /** Whether there is anything of them to be seen. */
  private show(seen: boolean): void {
    if (seen === this.seen || !this.kit) return;
    this.kit.hands.visible = this.bench.visible = this.seen = seen;
    if (this.mask) this.mask.seen = seen;
  }

  /** At the controls. The hands are on them, unless one is needed for something else. */
  private steer(
    dt: number,
    real: number,
    spread: number,
    still: boolean,
    away: boolean,
    around: Surroundings,
    helm: Handles | null,
  ): void {
    const { kit, hands, wrist, body, services, options } = this;
    if (!kit || !hands || !services) return;
    const { clock, input, render } = services;
    body.ride();
    body.motion.bow = 0;
    kit.body.visible = false;
    this.mask?.update(dt, ABOARD, render.camera.aspect);
    this.path.known = false;
    this.shade.forget();
    this.block();
    this.heave?.let();
    this.heave?.update(dt);
    this.heft.update({ dt, still, lifts: 0, swims: false, out: 1, fear: 0, condition: 1 });
    this.drain(dt, null, 0);
    this.weather(dt, null);
    if (helm && !still) {
      for (const [action, grasp] of helm.switches ?? [])
        if (input.wasPressed(action)) this.use(grasp);
    } else if (hands.job) hands.drop();
    this.useUp(dt, true, true, !!helm);
    const controls = helm && this.sit(helm);
    const uses = this.handle(dt, true);
    const { rotation } = render.camera;
    const seen = this.looked;
    const moment = Math.max(dt, 1e-3);
    this.idly(
      dt,
      around,
      !!helm && !still && hands.seated[0] && !wrist?.raise && !this.byHand?.busy,
      (rotation.y - seen[0]) / moment,
      (rotation.x - seen[1]) / moment,
      null,
    );
    seen[0] = rotation.y;
    seen[1] = rotation.x;
    wrist?.update(real, true, still);
    // With nothing to hold, all there is to be seen of them is the arm that is looked at.
    const look = wrist?.raise ?? 0;
    this.show(!away && (!!helm || look > 0));
    hands.arms[1].root.visible = !!helm;
    kit.hands.position.set(0, 0, 0);
    const [yaw, pitch] = this.stayed();
    kit.hands.rotation.set(pitch, yaw, 0);
    hands.update({
      dt,
      real,
      now: clock.elapsed,
      still,
      mode: 'piloting',
      spread,
      pitch: render.camera.rotation.x,
      body: body.motion,
      using: false,
      ready: false,
      tool: kit.scanner,
      kept: false,
      work: null,
      style: 'steady',
      drive: null,
      gliding: false,
      bracing: false,
      wall: 0.5,
      ledge: null,
      thing: this.spot(),
      controls,
      uses,
      look: smooth(look),
      level: smooth(wrist?.level ?? 0),
      share: options.share?.() ?? 1,
    });
    this.attach();
    this.pull(null, hands.full);
    this.carry();
    if (!helm) return;
    this.read(dt, false);
    this.settle(helm, dt, still);
  }

  /** Their legs, on the pedals. */
  private settle({ soles, stands, rests }: Handles, dt: number, still: boolean): void {
    const { kit, legs, bench, hull, rail, look, ankles } = this;
    if (!kit || !legs) return;
    const { body } = kit;
    if (body.parent !== bench) {
      bench.add(body);
      body.position.set(0, 0, 0);
      body.quaternion.identity();
      if (this.seat?.world) this.cabin?.dress(body, true, bench.layers.mask);
    }
    // Only somebody who looks down sees them.
    body.visible = look.set(0, 0, -1).applyQuaternion(this.controls.turn).y < SINK;
    if (!body.visible) return;
    hull.copy(bench.matrixWorld).invert();
    for (const i of [0, 1] as const) {
      soles[i].updateWorldMatrix(true, false);
      rail.multiplyMatrices(hull, soles[i].matrixWorld);
      rail.decompose(ankles[i].at, ankles[i].turn, look);
    }
    const now = this.services?.clock.elapsed ?? 0;
    legs.rest({ dt, now, still, soles: ankles, stands: !!stands, folded: rests === 'folded' });
  }

  /** Where the grips are from here, and which way it is from the eyes to the bench. */
  private sit({ seat, grips, triggers, rests }: Handles): Controls | null {
    const { services, bench, controls, hull, rail, look, level } = this;
    if (!services) return null;
    const { camera, scene } = services.render;
    if (this.seat?.at !== seat) {
      let top = seat;
      while (top.parent) top = top.parent;
      this.seat = { at: seat, world: top === scene };
      seat.add(bench);
    }
    const { world } = this.seat;
    seat.updateWorldMatrix(true, false);
    hull.copy(seat.matrixWorld).invert();
    // What stands on the layer in front of the world is seen from its middle, straight ahead.
    if (world) {
      camera.updateMatrixWorld();
      hull.multiply(camera.matrixWorld);
    }
    hull.decompose(bench.position, controls.turn, look);
    // The eyes only go to a chair just before the picture is drawn.
    if (rests) bench.position.set(0, 0, 0);
    bench.updateMatrixWorld();
    const lens = world ? LENS / Math.tan(rad(camera.fov) / 2) : 1;
    controls.there.makeRotationFromQuaternion(controls.turn).scale(look.set(1, 1, lens));
    hull.copy(bench.matrixWorld).invert();
    for (const i of [0, 1] as const) {
      const grip = grips[i];
      grip.updateWorldMatrix(true, false);
      const lay = rests ? laid : gripped;
      lay(rail.multiplyMatrices(hull, grip.matrixWorld), i ? 1 : -1, controls.grips[i]);
      controls.triggers[i] = triggers?.[i] ?? null;
      if (this.holds[i] !== grip) this.hands?.regrip(i);
      this.holds[i] = grip;
    }
    if (world) {
      seat.getWorldQuaternion(level);
      this.cabin?.aim(level, camera.quaternion);
    }
    return controls;
  }

  /** Move an arm over to the bench, or back to the eyes, once the hands say that it is there. */
  private attach(): void {
    const { hands, kit, fixed, bench, seat, cabin } = this;
    if (!hands || !kit) return;
    for (const i of [0, 1] as const) {
      const on = hands.seated[i];
      if (on === fixed[i]) continue;
      fixed[i] = on;
      const { root } = hands.arms[i];
      (on ? bench : kit.hands).add(root);
      cabin?.dress(root, on && !!seat?.world, (on ? (seat?.at ?? bench) : kit.hands).layers.mask);
    }
    if (seat && !fixed[0] && !fixed[1] && !hands.controlled) {
      if (kit.body.parent === bench) {
        kit.root.add(kit.body);
        cabin?.dress(kit.body, false, kit.root.layers.mask);
      }
      bench.removeFromParent();
      this.seat = null;
    }
  }

  /** Small jobs that nobody asked for: stowing, and what idle hands do. */
  private errands(free: boolean, fear: number): void {
    const { services, queued } = this;
    if (!services) return;
    const now = services.clock.elapsed;
    if (queued && now > queued.until) this.queued = this.lifts = null;
    else if (queued && free) {
      if (queued.name === 'stow') {
        if (this.lift(fear)) return;
        this.takeUp();
        this.reach('stow');
        if (this.aimed) this.options.wears?.took(this.aim.toArray(), services.world);
      } else this.play(queued.name);
    }
    if (services.input.wasPressed('lamp')) this.play('temple');
  }

  /** Take what is heavy with both hands. False when that is not what this is, or no time for it. */
  private lift(fear: number): boolean {
    const { lifts, heave, hands, wrist, services } = this;
    if (!lifts || !heave || !hands) return false;
    if (wrist?.raise || fear > HURRIED) {
      this.lifts = null;
      return false;
    }
    const job = hands.job?.name;
    if (!lifts.ready || (job && !BRIEF.has(job)) || this.byHand?.busy) return true;
    this.lifts = this.queued = null;
    this.takeUp();
    heave.take(lifts, this.masked || this.wet);
    this.point();
    if (this.aimed) this.options.wears?.took(this.aim.toArray(), services?.world);
    return true;
  }

  /** What weighs on them: something in their hands, and the sea in their suit. */
  private weigh(dt: number, swims: boolean, still: boolean, fear: number, feet: Vec3 | null): void {
    const { heft, heave, services, body } = this;
    const { motion } = body;
    const deep = feet ? (services?.world?.sampleWater([...feet]).depth ?? 0) : 0;
    heft.update({
      ...{ dt, still, swims, fear },
      lifts: (heave?.load ?? 0) * (1 - 0.5 * motion.wet),
      out: 1 - clamp(deep / 1.4, 0, 1),
      condition: services?.survival?.condition ?? 1,
    });
    motion.load = still ? 0 : heft.load;
    motion.sodden = still ? 0 : heft.sodden;
    motion.runs = swims ? 0 : heft.runs;
    motion.dip = still ? 0 : (heave?.dip ?? 0);
  }

  /** What runs off them, and what it leaves on the ground. */
  private drain(dt: number, feet: Vec3 | null, rain: number): void {
    const { drips, prints, hands, services, body } = this;
    if (!hands || !services) return;
    const { motion } = body;
    const { camera, heldLight } = services.render;
    const runs = this.wet ? 0 : motion.runs;
    camera.updateMatrixWorld();
    drips.update(dt, this.still ? 0 : runs, hands.arms, camera.matrixWorld, heldLight?.sky);
    const walks =
      motion.mode === 'walking' || motion.mode === 'running' || motion.mode === 'crouching';
    prints?.update({
      ...{ dt, runs, rain, feet: walks ? feet : null, yaw: camera.rotation.y },
      ...{ steps: motion.steps, gait: motion.gait, pace: motion.pace },
    });
  }

  /** What the sea has left in their legs. */
  private steady(dt: number, mode: MovementMode, still: boolean, around: Surroundings): void {
    const { balance, body, hands } = this;
    const { sea, pace } = body.motion;
    balance.update({
      dt,
      afloat: around.afloat,
      wave: around.wave,
      stands: !still && (mode === 'walking' || mode === 'running' || mode === 'crouching'),
      pace,
      walled: around.walled,
      held: Math.max(...this.feeler.palms.map(({ amount }) => amount), hands?.full ?? 0),
    });
    sea.aside = still ? 0 : balance.sway.aside;
    sea.up = still ? 0 : balance.sway.up;
  }

  /**
   * What their hands do by themselves while nothing is going on. `may` is whether anything could.
   * As soon as somebody looks round or presses anything, it is over.
   */
  private idly(
    dt: number,
    around: Surroundings,
    may: boolean,
    spin: number,
    nod: number,
    holds: 'scanner' | 'tool' | null,
  ): void {
    const { services, hands, habits: chooser, wrist, body, options } = this;
    if (!services || !hands) return;
    const { input, survival } = services;
    const up = Math.hypot(spin, nod) > TURNS || ACTS.some((action) => input.isDown(action));
    if (!may || up) hands.unwind();
    this.sound();
    const { motion } = body;
    const { last, find } = this;
    const steers = motion.mode === 'piloting';
    const name = chooser.update({
      dt,
      calm:
        may && !up && !around.rapt && !this.still && !hands.job && !this.queued && !wrist?.raise,
      swims: motion.wet > 0.5,
      steers,
      masked: this.masked || this.wet,
      warmth: survival?.warmth ?? 1,
      fear: around.fear,
      effort: motion.effort,
      rain: around.rain,
      found:
        last && find && around.carries(last) ? (find.shape === 'stone' ? 'stone' : 'thing') : null,
      bandaged: !!this.marks?.has('bandage'),
      holds: options.bare?.() ? null : holds,
      sinks: () => !!this.dusk(around.dusk),
    });
    if (!name) return;
    if (name === 'glance') wrist?.glance();
    else if (name === 'stretch') this.play('stretch');
    else if (name === 'drum') hands.drum();
    else {
      const habit = name === 'sundown' ? this.dusk(around.dusk) : habits[name];
      if (name === 'keepsake' || name === 'toss') this.takeUp();
      if (habit) this.fidget(habit);
    }
  }

  /** What there is to be heard of it. */
  private sound(): void {
    const { habit, hands, options } = this;
    if (!habit) return;
    if (!hands?.does(habit.gesture)) {
      this.habit = null;
      return;
    }
    const time = hands.job?.time ?? 0;
    for (let next = habit.cues[this.said]; next && time >= next[0]; next = habit.cues[this.said]) {
      const [, cue, volume = 1] = next;
      options.sound?.(cue, volume);
      this.said++;
    }
  }

  /** How many fingers fit between the sun and the sea, if that is what is before them. */
  private dusk(way: Vec3 | null): ReturnType<typeof sundown> {
    const { services, look, thing } = this;
    if (!way || way[1] <= 0.01 || !services?.world) return null;
    const { position } = services.render.camera;
    const flat = Math.hypot(way[0], way[2]);
    if (flat < 0.5) return null;
    const [dx, dz] = [way[0] / flat, way[2] / flat];
    this.toView(look.fromArray(way).multiplyScalar(100).add(position), thing);
    this.toView(look.set(dx * 100, 0, dz * 100).add(position), look);
    const counted = sundown(thing, look);
    if (!counted) return null;
    // It has to be the sea that it goes down into, with nothing of the land before it.
    const eye: Vec3 = [position.x, position.y, position.z];
    if (services.physics?.raycast(eye, way, 90, SOLID)) return null;
    for (const far of HORIZON) {
      const ground = services.world.heightAt(position.x + dx * far, position.z + dz * far);
      if (ground !== null && ground > position.y + 0.02 * far) return null;
      if (far > OUT_AT_SEA && ground !== null && ground > 0) return null;
    }
    return counted;
  }

  /** With both hands on the drive nobody sees their wrist, so its screen says what that knows. */
  private tell(charge: number | null, legwork = 0): void {
    const { services, wrist, driveScreen } = this;
    if (!services || !wrist) return;
    const { clock, render, survival } = services;
    const { air, gasping, depth } = wrist.lungs;
    driveScreen.update(
      {
        now: clock.elapsed,
        still: this.still,
        bearing: -render.camera.rotation.y,
        depth,
        charge,
        air: { level: air, low: gasping },
        health: survival?.condition ?? 1,
        legwork,
        rush: survival?.bends.rush ?? null,
        suit: { rated: survival?.rated ?? Infinity, crushing: survival?.crushing ?? false },
      },
      this.drive,
    );
  }

  private pull(model: Object3D | null, towing: number): void {
    if (model && model !== this.drive && (!this.drive || towing <= 0.02)) {
      this.drive?.removeFromParent();
      this.drive = model;
      this.kit?.hands.add(model);
    }
    if (!model && this.drive) {
      if (towing < 0.01) {
        this.drive.removeFromParent();
        this.drive = null;
      }
    }
  }

  private shapeOf(shape: Find['shape']): BufferGeometry {
    let made = this.finds.get(shape);
    if (!made) this.finds.set(shape, (made = findShape(shape)));
    return made;
  }
  /** The next thing that goes into the pack, made ready for the hand. */
  private takeUp(): void {
    const { props, find } = this;
    if (!props || !find) return;
    props.find.geometry = this.shapeOf(find.shape);
    props.find.material.color.set(find.tint);
  }

  /** What the left hand has in it, from when it takes it to when it lets go. */
  private carry(): void {
    const { props, hands } = this;
    if (!props || !hands) return;
    const [held, from, to] = hands.holds ?? [null, 0, 0];
    const time = hands.job?.time ?? 0;
    for (const name of ['cell', 'find'] as const)
      props[name].visible =
        held === name && time > from && time < to && (name !== 'find' || !!this.find);
    const up = hands.does(habits.toss.gesture) ? tossed(time) : 0;
    const { position, rotation } = props.find;
    position.fromArray(IN_PALM);
    rotation.x = 0;
    if (!up) return;
    // Straight up in the world, whichever way they look and the hand is turned.
    const { level, look, services } = this;
    look.set(0, up, 0);
    if (services) look.applyQuaternion(level.copy(services.render.camera.quaternion).invert());
    hands.arms[0].model.palm.getWorldQuaternion(level).invert();
    position.add(look.applyQuaternion(level));
    rotation.x = 9 * up;
  }

  /** What the glove does to the glass, and what the eyes see of that. */
  private wiping(): void {
    const { motion } = this.body;
    motion.wipe = null;
    const { hands, services } = this;
    const job = hands?.job;
    if (!services || !hands || job?.name !== 'wipe') return;
    if (job.time < WIPES[0] || job.time > WIPES[1]) return;
    const { palm } = hands.arms[0].model;
    const { aspect } = services.render.camera;
    palm.updateWorldMatrix(true, false);
    const [heel, tips] = HAND.map((z): Vec2 => {
      const { x, y, z: far } = palm.localToWorld(this.look.set(0, 0, z));
      return [x / (-far * LENS * aspect), y / (-far * LENS)];
    });
    if (heel && tips) motion.wipe = [heel, tips];
  }

  /** Their mask: on for the water, and off again some time after it. True while hands are on it. */
  private dress(dt: number, swims: boolean, free: boolean, pressed: boolean): boolean {
    const { mask, services, path, hands, wrist, options, body } = this;
    if (!mask || !services || !hands) return false;
    const { camera } = services.render;
    const { from, speed } = path;
    let carried = false;
    if (dt > 0) {
      speed.subVectors(camera.position, from).divideScalar(dt);
      // Nobody goes this fast, except by being put down somewhere else.
      carried = path.known && speed.length() > LEAP;
      if (!path.known || carried) speed.set(0, 0, 0);
      from.copy(camera.position);
      path.known = true;
    }
    const { mode } = body.motion;
    const feet = options.own?.().feet;
    const depth = (x: number, y: number, z: number) =>
      services.world?.sampleWater([x, y, z]).depth ?? 0;
    const { x, y, z } = camera.position;
    // Somebody who falls or jumps into the water has it on before they get there.
    const { world } = services;
    const soon =
      mode === 'airborne' && !!world && diving([x, y, z], [speed.x, speed.y, speed.z], world);
    const shore: Shore = {
      under: this.wet,
      swims,
      depth: feet ? depth(feet[0], feet[1] + 0.02, feet[2]) : 0,
      soon,
      aboard: false,
      free:
        // What they do for no reason ends for it.
        free &&
        !wrist?.raise &&
        mode !== 'airborne' &&
        (!hands.job || hands.job.name === 'wipe' || hands.job.name === 'habit'),
      pressed: pressed || mode === 'climbing',
      called: !!wrist?.called,
      still: this.still,
    };
    const before = mask.phase;
    if (carried || (!this.placed && dt > 0)) {
      // Wherever they turn up, they have been there for a while. The mask is off if that is dry.
      this.placed = true;
      mask.wearing.settle(shore.under || swims);
    }
    mask.update(dt, shore, camera.aspect);
    const { phase } = mask;
    if (phase === 'wipe' && before !== 'wipe' && !this.play('wipe', true)) mask.wearing.skip();
    if (before === 'wipe' && phase !== 'wipe' && hands.job?.name === 'wipe' && hands.job.time < 1.3)
      hands.drop();
    body.motion.bow = mask.bow;
    return phase === 'wipe' || !!mask.work;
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
    const [yaw, pitch] = this.stayed();
    kit.hands.rotation.set(y * amount + pitch, x * amount + yaw, x * 0.4 * amount);
    const { mask, hands, wrist, options } = this;
    // The mask does not go down with them, so nothing keeps them from it.
    const needed =
      using || !!wrist?.raise || !!mask?.work || mask?.phase === 'wipe' || rouses(hands);
    const away = (!!options.lowered?.() || !!options.abed?.()) && !needed;
    this.low += (Number(away) - this.low) * (still ? 1 : 1 - Math.exp(-7 * dt));
    const down = LOWERED * this.low * (1 - Math.max(...(hands?.grips ?? [0])));
    kit.hands.position.set(0, z * amount - down, 0);
  }

  /** How far the arms are left behind when the head turns to something on the bracelet's sheet. */
  private stayed(): readonly [yaw: number, pitch: number] {
    const [yaw, pitch] = this.options.senses?.glance?.() ?? [0, 0];
    return [-yaw * STAYS, -pitch * STAYS];
  }

  /** The rest of the suit, for somebody who looks down. */
  private stand(dt: number, feet: Vec3 | null, within: boolean): void {
    const { kit, legs, services, body } = this;
    if (!kit || !legs || !services) return;
    const { camera } = services.render;
    const { motion } = body;
    kit.body.visible = camera.rotation.x < DOWN && this.seen && !this.options.abed?.();
    if (!kit.body.visible) return;
    legs.course.copy(body.course);
    // In the water the body trails behind, and on their knees they bend over from the hips.
    const { wet, stroke, way } = motion;
    const trails = (0.08 + 0.75 * stroke * clamp(way[2] + 0.2, 0, 1)) * smooth(wet);
    const lies = Math.max(trails, this.toil?.bends ?? 0);
    kit.body.position.copy(camera.position);
    kit.body.rotation.set(-lies, legs.yaw, 0, 'YXZ');
    this.legsOut.makeRotationFromEuler(kit.body.rotation).setPosition(kit.body.position);
    this.legsIn.copy(this.legsOut).invert();
    legs.update({
      dt,
      now: services.clock.elapsed,
      still: this.still,
      body: motion,
      height: feet && !within ? clamp(camera.position.y - feet[1], 0.7, 1.75) : 1.62,
      yaw: camera.rotation.y,
      fins: !!this.options.fins?.(),
      bends: lies - trails,
      boot: this.toil?.by === 'stomp' ? this.boot : null,
    });
    kit.body.rotation.set(-lies, legs.yaw, 0, 'YXZ');
  }

  dispose(): void {
    for (const stop of this.off.splice(0)) stop();
    this.driveScreen.dispose();
    this.drive?.removeFromParent();
    this.drive = null;
    this.instruments?.dispose();
    this.change?.finish();
    this.byHand?.forget();
    this.rinse?.dispose();
    this.rinse = null;
    this.heap?.dispose();
    this.heap = this.toil = null;
    this.heave?.dispose();
    this.heave = this.lifts = null;
    this.drips.dispose();
    this.prints?.dispose();
    this.prints = null;
    if (this.options.heavy) this.services?.render.remove(this.options.heavy.sample);
    this.marks?.dispose();
    if (this.options.supplies) this.services?.render.remove(this.options.supplies.sample);
    this.wrist?.dispose();
    this.stowaway.dispose();
    this.hands?.dispose();
    this.legs?.dispose();
    this.trunk?.removeFromParent();
    this.trunk?.geometry.dispose();
    for (const prop of Object.values(this.props ?? {})) {
      prop.removeFromParent();
      prop.geometry.dispose();
    }
    this.props?.find.material.dispose();
    for (const shape of this.finds.values()) shape.dispose();
    this.finds.clear();
    for (const made of this.cut.splice(0)) made.dispose();
    this.cloth?.dispose();
    this.cloth = this.fresh = null;
    this.sleeve?.dispose();
    this.veil.removeFromParent();
    this.veil.material.dispose();
    if (this.mask) this.services?.render.remove(this.mask.root);
    this.mask?.dispose();
    this.mask = null;
    this.bench.removeFromParent();
    this.cabin?.dispose();
    this.cabin = this.seat = null;
    this.instruments =
      this.wrist =
      this.hands =
      this.legs =
      this.trunk =
      this.props =
      this.sleeve =
        null;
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
