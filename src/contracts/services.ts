/**
 * Service interfaces: how one system asks another to DO something.
 *
 * Each interface has exactly one owning agent who implements it. Everyone else codes against
 * the interface, never the implementation, so work proceeds in parallel against stubs.
 * Implementations are wired together only in the composition root (src/main.ts).
 */
import type { Cast } from './figure';
import type { FindingsService } from './findings';
import type {
  Matrix3,
  BufferGeometry,
  Camera,
  Color,
  Matrix4,
  Object3D,
  PerspectiveCamera,
  Scene,
  Texture,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import type {
  ContentBundle,
  CreatureDefinition,
  DiscoveryDefinition,
  FieldMotif,
  InsightDefinition,
  InsightTriggerKind,
  PatternDefinition,
  PuzzleDefinition,
  RegionDefinition,
  StorySliceDefinition,
  StructureDefinition,
} from './content';
import type { EventBus, SaveReason, Unsubscribe } from './events';
import type {
  AudioCueId,
  CreatureId,
  DiscoveryId,
  InsightId,
  PatternId,
  PuzzleId,
  RegionId,
  SaveSlotId,
  StoryId,
  StructureId,
} from './ids';
import type { Vec2, Vec3 } from './math';
import type { QualityPreset, QualitySettings } from './quality';
import type { Moment, SaveEnvelope, SaveSectionProvider, SaveSlotSummary } from './save';

// ---------------------------------------------------------------------------------------------
// Clock

export interface GameClock {
  /** Simulation time in seconds (excludes paused time). */
  readonly elapsed: number;
  /** Number of rendered frames. */
  readonly frame: number;
  readonly paused: boolean;
  setPaused(paused: boolean): void;
}

// ---------------------------------------------------------------------------------------------
// Rendering

/** View models use camera-local metres, +Y up, -Z forward, 58 degrees vertical FOV. */
/** Light from the sky, from the ground and from one side, each with its strength in it. */
export interface HeldLight {
  readonly sky: Color;
  readonly ground: Color;
  readonly key: Color;
  /** Where the last of them comes from, as whoever holds it sees that. */
  readonly toward: Vector3;
}

/** `signs` are only there for the player. Nobody in the world sees them, so their eyes keep none. */
export type RenderLayer = 'world' | 'effects' | 'debug' | 'signs' | 'viewmodel';

/**
 * Set in the `userData` of a material that shares its shader with others that may not be there yet.
 * That shader is only built once everything has been added.
 */
export const WAITS = 'waits';

export interface RenderStats {
  readonly drawCalls: number;
  readonly triangles: number;
  readonly geometries: number;
  readonly textures: number;
  /** The share of its full width and height that the picture is drawn at, to keep its pace. */
  readonly sharpness: number;
  /** Short shaders that are there, of how many that were wanted, and the seconds of loading they took. */
  readonly shorter?: {
    readonly count: number;
    readonly of: number;
    readonly seconds: number;
    /** What building some during play did to the picture. Only the speed test tries that. */
    readonly duringPlay: string;
  };
}

/**
 * A counted hold on a shared, immutable asset. Clone or instance it; never mutate or
 * dispose the source. `release()` is idempotent; the last release frees shared resources.
 */
export interface AssetLease<T> {
  readonly asset: T;
  release(): void;
}

/** Shared GLB and KTX2 loading owned by the renderer. Request on load, never per frame. */
export interface RenderAssets {
  loadModel(url: string): Promise<AssetLease<{ readonly scene: Object3D }>>;
  loadTexture(url: string): Promise<AssetLease<Texture>>;
}

/** Something that shines in deep water. It lights the water and the rock round it. */
export interface SeaGlow {
  readonly at: Vec3;
  /** Linear colour times its strength. */
  readonly colour: Vec3;
  /** Metres at which half of its light is left. */
  readonly reach: number;
}
/** What lives in the deep lights up in waves: where they start, and how far through its beat it is. */
export interface SeaPulse {
  readonly from: Vec3;
  /** From 0 to 1. */
  readonly part: number;
}

export interface SeaLamp {
  readonly position: Vec3;
  /** Unit vector. */
  readonly direction: Vec3;
  readonly metres: number;
  /** Half of the cone, in radians. */
  readonly angle: number;
  /** 1 for a lamp worn on the head. */
  readonly power: number;
}

/** A closed box. `turn` is about the vertical, in radians. */
export interface SeaRoom {
  readonly at: Vec3;
  readonly half: Vec3;
  readonly turn: number;
}

/** Vertex code that bends something as the wind or the sea does. */
export interface Sway {
  /** The same for all that need the same program. */
  readonly key: string;
  readonly defines: Readonly<Record<string, string>>;
  readonly uniforms: Readonly<Record<string, { value: unknown }>>;
  /** What the vertex shader begins with, and what moves its `transformed` point. */
  readonly head: string;
  readonly move: string;
}

/** What the scanner is pointed at, and how brightly to show it. Whoever sets it may change it as they go. */
export interface ScanLight {
  /** Its shape as the scanner finds it. Only what is really drawn there is lit. */
  readonly shapes: readonly ColliderDesc[];
  /** Its shape as it is drawn, for something that has none of the others. */
  readonly form: {
    readonly geometry: BufferGeometry;
    readonly matrix: Matrix4;
    /** How the graphics card moves it, for something that the wind or the sea bends. */
    readonly sways?: Sway;
  } | null;
  /** The middle of something that moves about, and half as wide as it is. */
  readonly ball: { readonly at: Vec3; readonly radius: number } | null;
  /** From 0 to 1: half for something that can be scanned, and all of it for something that is. */
  readonly level: number;
  /** The light goes over it from this point, and has covered it all at 1. */
  readonly from: Vec3;
  readonly progress: number;
}

/** Water that stands in a room no larger than a cabin, or did a moment ago. */
export interface RoomWater {
  /** Another room starts dry. */
  readonly id: string;
  /** Turns a point in the world into one in a box round the room, whose walls are at 1. */
  readonly walls: Matrix4;
  /** Heights in the world of the water and of the floor. Without any, it is under the floor. */
  readonly level: number;
  readonly floor: number;
  /** Where it runs out, in metres from the middle of the room along its own X and Z. */
  readonly drain: Vec2;
  /** How much it is water of its own, from 0 for a room that is open to the sea to 1. */
  readonly murk: number;
  /** Nobody wears a mask in here, so it runs off a glass of its own as their eyes come free. */
  readonly bare?: boolean;
}

/** One look at the world, as it was. */
export interface Glimpse {
  readonly width: number;
  readonly height: number;
  /**
   * Four bytes a pixel, from the bottom left. Three are the colour on the screen, and the last says how
   * far off it is: 0 is `GLIMPSE_NEAR` metres, and 255 is `GLIMPSE_SPAN` times as far.
   */
  readonly pixels: Uint8Array;
  /** Degrees from the bottom to the top of it. */
  readonly fov: number;
}
export const GLIMPSE_NEAR = 0.3;
export const GLIMPSE_SPAN = 1000;

/** Drawn to the screen in place of the world. */
export interface Vision {
  draw(renderer: WebGLRenderer): void;
}

/** Something that is seen in a pane of glass. */
export interface Reflection {
  /** All of it, where it seems to be. None of it is a part of the world. */
  readonly root: Object3D;
  /** The picture of it that the pane shows, and the size in pixels of what the pane is drawn into. */
  readonly image: { value: Texture | null };
  readonly size: Vector2;
}

/** The lamp that shines the most into their eyes: how much, from 0 to 1, and where it is. */
export interface FaceLight {
  level: number;
  readonly from: Vector3;
}

/** Their own eyes, as the glass of their mask gives them back. */
export interface OwnEyes {
  /** Their face, and from where it is looked at. */
  readonly root: Object3D;
  readonly camera: Camera;
  /** The picture of it. */
  readonly image: { value: Texture | null };
  /** What `shine` has found since somebody last set it back to 0. */
  readonly light: FaceLight;
  /** Whether anything of it shows now. Otherwise it is not drawn. */
  readonly shown: boolean;
}

/** A picture of the world. Four bytes for each point, and the lowest row first. */
export interface Photograph {
  readonly width: number;
  readonly height: number;
  readonly pixels: Uint8Array;
}

/** A flat screen on the body of the player, where it is in the picture. */
export interface LitScreen {
  /** From three places on it, across and down from 0 to 1, to clip space without its depth. */
  readonly plane: Matrix3;
  /** How far it is up before their eyes, from 0 to 1. */
  readonly up: number;
  /** All of it is bright, and the page lays it over the picture. Otherwise only its signs are. */
  readonly sheet: boolean;
}

export interface RenderService {
  /** Callers fall back to placeholders when absent. */
  readonly assets?: RenderAssets;
  readonly scene: Scene;
  readonly camera: PerspectiveCamera;
  readonly quality: QualitySettings;
  /** Lines from the top to the bottom of the picture, where there is one. */
  readonly lines?: number;
  add(object: Object3D, layer?: RenderLayer): void;
  remove(object: Object3D): void;
  setQuality(preset: QualityPreset): void;
  /**
   * Draw the `viewmodel` layer with the world's own field of view, for a cockpit around the
   * camera. Off, it keeps the fixed view that suits held tools.
   */
  setCockpit?(on: boolean): void;
  /** The light on the `viewmodel` layer, for something held that has to stand in the world. */
  readonly heldLight?: HeldLight;
  /**
   * Everything that has been drawn of this frame so far, smaller and with softer copies of itself,
   * for a pane on the `viewmodel` layer that bends what is behind it. Its colours are those of the
   * screen. Only for `onBeforeRender` of that pane. Null where no graphics card can make it.
   */
  behindGlass?(): Texture | null;
  /**
   * Keep the next picture of the world as it is drawn, without anything that is held or worn: its
   * middle, `share` of its height. Null where there is no picture to be had.
   */
  photograph?(share: number): Promise<Photograph | null>;
  /** They look into the sun, from 0 to 1. Their eyes close down for it, and take a while to open up. */
  dazzle?(glare: number): void;
  /**
   * How afraid they are, which narrows what they see, and how far they look at something in their hand
   * and not at the world behind it. Both from 0 to 1.
   */
  feel?(fear: number, near: number): void;
  /** A lit screen that they hold before their eyes. It is read anew for every picture. */
  setScreen?(screen: LitScreen | null): void;
  /** How far they are dazzled by coming out of the dark, from 0 to 1. */
  readonly dazed?: number;
  /**
   * Their eyes no longer agree. The colours come apart by `split` and the picture sways by `swim`, both
   * from 0 to 1, on everything that is seen, their own hands included.
   */
  reel?(split: number, swim: number, seconds: number): void;
  /**
   * The shadow on the sea bed of one long body between it and the light. Three points from front
   * to back, and half its width in metres. Null takes it away.
   */
  setSeaShade?(spine: readonly [Vec3, Vec3, Vec3] | null, half?: number, depth?: number): void;
  /** The beam that the player carries or drives. It lights up whatever drifts through it. */
  setSeaLamp?(lamp: SeaLamp | null): void;
  /** Every light that hangs in the deep. Only those that matter from where the camera is count. */
  setSeaGlows?(glows: readonly SeaGlow[], pulse: SeaPulse): void;
  /** Fires that burn near the player in the open sea. They light the water and the bed as well. */
  setSeaFires?(fires: readonly SeaGlow[]): void;
  /** Dry rooms that stand in the sea. Nothing drifts through them. */
  setSeaRooms?(rooms: readonly SeaRoom[]): void;
  /**
   * The cabin that the player is in, while it may stand in water: turns a point in the world into
   * one in a box around it with its walls at 1. No surface is drawn in there. Null lets it back.
   * `roofed` is the same for all of a large vessel's rooms, with no rain in them and no specks.
   */
  setDryRoom?(frame: Matrix4 | null, roofed?: Matrix4 | null): void;
  /**
   * Water in a small room round the player, which fills or empties. Call every frame for as long as
   * they are in that room, and then with null. False where no graphics card can draw it.
   */
  setRoomWater?(room: RoomWater | null): boolean;
  /**
   * The picture is taken from somewhere other than the player's own eyes, under this many metres of
   * sea, or 0 in the air. Whatever sits on their face or in their hands is left out. Null goes back.
   */
  setOutside?(depth: number | null): void;
  /**
   * The room round the player is on its way down through the sea, and is drawn so many metres over
   * the place that it stands at. `murk` shuts the light out of the water, from 0 to 1.
   */
  setDescent?(descent: { readonly over: number; readonly murk: number } | null): void;
  /** How far the open sea has closed in, from 0 to 1. Then whatever is a few metres off is a shadow. */
  setGloom?(share: number): void;
  /** What a window gives back of a lit room. Drawn before the world, for the pane to lay over it. */
  setReflection?(reflection: Reflection | null): void;
  /** Their own eyes in the glass of their mask, or null while they do not wear it. */
  setOwnEyes?(eyes: OwnEyes | null): void;
  /**
   * A lamp at `at` that points along `way`, a unit vector, for as long as somebody says so in every
   * frame. Whoever it points at has it in their eyes.
   */
  shine?(at: Vec3, way: Vec3, power: number): void;
  /** The camera is in a space with its own sea, air and light, or back under the sky with null. */
  setRealm?(realm: Realm | null): void;
  /** Light up what the scanner is on, and nothing round it. Null takes the light away. */
  setScanLight?(light: ScanLight | null): void;
  /** Whatever moves like this can be lit up later on, so get the programs for it ready with the rest. */
  readyScanLight?(ways: readonly Sway[]): void;
  /**
   * What they see in the next frame, small, without their own hands. Resolves to null where no graphics
   * card draws it. It costs one frame a little, so ask for it seldom.
   */
  takeGlimpse?(): Promise<Glimpse | null>;
  /** Something else than the world is before their eyes, and draws itself. Null goes back to the world. */
  setVision?(vision: Vision | null): void;
  /**
   * Somebody looks at a loading screen that moves, until the game begins. So the graphics card gets
   * its work in small pieces, which takes a little longer.
   */
  loadGently?(): void;
  /** Prepare everything now in the scene, so that seeing it for the first time costs nothing. */
  warm?(): Promise<void>;
  /** The same for what has come since, once more before anybody plays. */
  warmRest?(): Promise<void>;
  stats(): RenderStats;
  /** Find out what takes the time in this view. Takes about a quarter of a minute. */
  measure?(): Promise<string>;
  /** Draw every point of the picture, however long it takes, so that two tests can be compared. */
  keepSharp?(on: boolean): void;
  /**
   * Write down from now on how long the graphics card takes for each frame, in milliseconds. A number
   * follows a few frames after its frame, and is missing where the card does not tell. Undefined if
   * it never does.
   */
  timeCard?(): { readonly ms: readonly (number | undefined)[]; stop(): void } | undefined;
}

// ---------------------------------------------------------------------------------------------
// Physics

export type CollisionGroup =
  'terrain' | 'static' | 'growth' | 'dynamic' | 'player' | 'creature' | 'trigger';

/**
 * What a ray can be after. `static` is everything that stays where it is: what was built, and with it
 * the stones and plants of `growth`. `built` leaves those out. A hit on any of them says `static`.
 */
export type RayGroup = CollisionGroup | 'built';

export interface RaycastHit {
  readonly point: Vec3;
  readonly normal: Vec3;
  readonly distance: number;
  readonly group: CollisionGroup;
  /** Optional link back to a gameplay entity. */
  readonly userData: string | null;
}

export interface CharacterDesc {
  /** FEET position (bottom of the capsule). The player controller adds eye height. */
  readonly position: Vec3;
  readonly radius: number;
  readonly height: number;
  /** Highest step the character climbs automatically, in metres. */
  readonly stepHeight: number;
  /** Steepest walkable slope, in radians. */
  readonly maxSlope: number;
  /**
   * A vehicle that carries the player: it passes through them, never looks for a step and never
   * settles onto the ground below it.
   */
  readonly vessel?: boolean;
}

export interface CharacterMoveResult {
  readonly position: Vec3;
  readonly grounded: boolean;
  /** Movement actually applied after collisions. */
  readonly applied: Vec3;
}

export interface CharacterBody {
  /** Feet position. */
  readonly position: Vec3;
  readonly grounded: boolean;
  /** Attempt to move by `delta` this fixed step; collisions are resolved by physics. */
  move(delta: Vec3): CharacterMoveResult;
  teleport(position: Vec3): void;
  /**
   * Optional: change the capsule's total height in metres, keeping feet, radius and identity.
   * Growing checks the added volume against blocking geometry (not sensors or self); on
   * obstruction, or for a non-finite height or one below the capsule's diameter, returns
   * false and changes nothing. Callers must handle implementations that omit it.
   *
   * `shift` moves the feet as well. Above 0 they come up that far while the body shrinks, at most
   * by what it loses. Below 0 the body grows downwards first, by up to that much and only as far
   * as there is room, and what is left of the growth goes up.
   */
  trySetHeight?(height: number, shift?: number): boolean;
  /**
   * Optional: hang in water. Nothing then holds the body to the ground or lifts it over a step,
   * and it slides along rock however steep that is.
   */
  setAfloat?(afloat: boolean): void;
  dispose(): void;
}

export type ColliderShape =
  | { readonly kind: 'box'; readonly halfExtents: Vec3 }
  | { readonly kind: 'sphere'; readonly radius: number }
  | { readonly kind: 'capsule'; readonly radius: number; readonly halfHeight: number }
  | {
      readonly kind: 'heightfield';
      readonly rows: number;
      readonly cols: number;
      readonly heights: Float32Array;
      readonly scale: Vec3;
    }
  | { readonly kind: 'trimesh'; readonly vertices: Float32Array; readonly indices: Uint32Array }
  /** Solid right through, and as large as it has to be to hold all of these points. */
  | { readonly kind: 'hull'; readonly points: Float32Array };

export interface ColliderDesc {
  readonly shape: ColliderShape;
  readonly position: Vec3;
  /** Radians about +Y, for anything built at an angle. */
  readonly turn?: number;
  /** Radians that its own +X is raised above level, for ramps and stairs. Applied before `turn`. */
  readonly lean?: number;
  /** For something that lies any way at all. Takes the place of both. */
  readonly rotation?: readonly [x: number, y: number, z: number, w: number];
  readonly group: CollisionGroup;
  readonly sensor?: boolean;
  readonly userData?: string;
}

export interface ColliderHandle {
  readonly id: number;
}

export interface PhysicsService {
  createCharacter(desc: CharacterDesc): CharacterBody;
  addCollider(desc: ColliderDesc): ColliderHandle;
  removeCollider(handle: ColliderHandle): void;
  /** Optional: puts something solid elsewhere, and lays it another way. */
  moveCollider?(
    handle: ColliderHandle,
    position: Vec3,
    rotation: NonNullable<ColliderDesc['rotation']>,
  ): void;
  raycast(
    origin: Vec3,
    direction: Vec3,
    maxDistance: number,
    groups?: readonly RayGroup[],
  ): RaycastHit | null;
  /** Every shape with this in its `userData`. It is the same list for as long as they are the same. */
  shapesOf?(userData: string): readonly ColliderDesc[];
}

// ---------------------------------------------------------------------------------------------
// World

export interface WaterSample {
  readonly submerged: boolean;
  /** Metres below the surface (0 when not submerged). */
  readonly depth: number;
  /** With waves on the sea this is where it stands now, right over this point. */
  readonly surfaceY: number | null;
  /** Current velocity in m/s, if any. */
  readonly current: Vec3 | null;
  /** That one sets back to the land from the end of the chart, and nobody may get past it. */
  readonly homeward?: boolean;
  /** Metres of sea above a dry point inside an air pocket. The view outside is still underwater. */
  readonly around?: number;
  /** Air that nothing is renewing. It refills a suit only slowly. */
  readonly stale?: boolean;
}

/** The surface of the open sea at one point, while there are waves on it. */
export interface WaveAt {
  /** Metres over the level of the sea, or under it. */
  readonly rise: number;
  /** Metres a second at which it goes up here, and metres that it climbs for each along x and z. */
  readonly rate: number;
  readonly slope: Vec2;
  /** How much a crest breaks here, from 0 to 1. */
  readonly breaks: number;
}

/** A hollow in the open sea with air in it. */
export interface SeaWell {
  readonly open: boolean;
  /** Where the surface stands over this point, seen from its usual level. */
  level(x: number, z: number): number;
}

/** Waves on the open sea. The same ones are drawn, sampled and felt. */
export interface SeaWaves {
  /** How high they are, as a share of a full storm. 0 is a flat sea. */
  readonly height: number;
  /** The answer is written over by the next call. */
  at(x: number, z: number): WaveAt;
  /**
   * How they move the water at a point this far under the surface, in m/s. Returns how hard a crest
   * is breaking there, from 0 to 1.
   */
  flow(at: Vec3, depth: number, out: [number, number, number]): number;
}

/** A space so large that it has a sea and a light of its own, shut off from the ones outside. */
export interface Realm {
  readonly surfaces: readonly WaterSurface[];
  readonly light: {
    readonly at: Vec3;
    /** Seconds from one swell of it to the next, and how much it swells. */
    readonly beat: number;
    readonly swing: number;
    /** 1 is how it was found. It may be made to change. */
    readonly power: number;
  };
}

/** A dry space below the waterline: a habitat room, an airlock or a cabin. */
export interface AirPocket {
  /** The air at this point, or null outside. Called for every sample, so keep it cheap. */
  sample(position: Vec3): AirSample | null;
}
export interface AirSample {
  /** Height of any water inside. `-Infinity` where it is dry. */
  readonly level: number;
  readonly stale: boolean;
  /** The water in here is a sea of its own. The one outside does not press on this air. */
  readonly apart?: boolean;
}

/**
 * Writes the flow at this point into `out`, in m/s, or returns false where there is none. Called
 * for every sample, so keep it cheap.
 */
export type WaterMover = (position: Vec3, out: [number, number, number]) => boolean;

/**
 * A validated water footprint for rendering: XZ metres, `min` inclusive, `max`
 * exclusive, Y up. Gameplay still uses `sampleWater`, which stays authoritative.
 */
export interface WaterSurface {
  readonly min: Vec2;
  readonly max: Vec2;
  readonly surfaceY: number;
}

/** How much of a place is around somebody, from 0 before it can be felt to 1 at its heart. */
export interface Presence {
  readonly region: RegionId;
  readonly weight: number;
}

/** How much of the water round a point belongs to one of the smaller places inside a region. */
export interface Reach {
  readonly place: string;
  readonly weight: number;
}

/** Something alive that is a great deal larger or more dangerous than the explorer. */
export interface Looming {
  readonly at: Vec3;
  /** Metres to the nearest part of it. */
  readonly far: number;
  /** Metres at which the water round it begins to go quiet, and at which it is as quiet as it gets. */
  readonly hush: readonly [from: number, to: number];
  /** What it makes of the explorer. One that means no harm is always calm. */
  readonly mood: 'calm' | 'wary' | 'warning' | 'striking' | 'spent';
  /** It minds somebody being there. */
  readonly minds: boolean;
  /**
   * For one that means no harm and is met again and again: 1 is the very first time, and 0 an old
   * friend. Left out by those that are always the same.
   */
  readonly strange?: number;
}

/** Writes where a part of something is now. */
export type Whereabout = (out: [number, number, number]) => void;

/**
 * Something so large that its parts are heard one by one, just because it is there: a heart in one
 * place, and the water that a tail or a fin moves in others.
 */
export interface LargeBody {
  /** Metres to the nearest part of it, or Infinity while there is nobody to hear it. */
  readonly far: number;
  /** How far it holds itself still because it is about to open its mouth, from 0 to 1. */
  readonly still: number;
  /** Seconds from one beat of its heart to the next, and how fast each is played. Larger is slower. */
  readonly beats: number;
  readonly pace: number;
  readonly chest: Whereabout;
  /** What pushes water, and the one that says most about its length first. */
  readonly limbs: readonly Whereabout[];
}

/** Something so heavy that rock carries it further than water does, to a hand on that rock. */
export interface Shaker {
  readonly at: Vec3;
  /** Metres to the nearest part of it. */
  readonly far: number;
  /** Metres after which nothing is left of it in the rock. */
  readonly carries: number;
  /** How hard it shoves itself along at this moment, from 0 to 1. */
  readonly moves: number;
  /** Feet that came down in this frame, or null while it is too far off to count them. Only for one that has any. */
  readonly feet?: readonly Vec3[] | null;
}

/** Teeth, claws, a blunt blow, or something that leaves no mark on anybody. */
export type Blow = 'bite' | 'rake' | 'knock' | 'numb';

/** The ground at one point. */
export interface GroundSample {
  readonly y: number;
  /** Upward part of the direction it faces: 1 is level. */
  readonly up: number;
  /** The rest of that direction, along x and z. It points downhill. */
  readonly toward: readonly [x: number, z: number];
  readonly kind:
    'rock' | 'sand' | 'gravel' | 'soil' | 'moss' | 'salt' | 'ash' | 'mud' | 'cave' | 'cut';
  /** 0 is dry, and 1 is where water runs or stands. */
  readonly damp: number;
  /** How much of the open sky it can see: 1 in the open, and 0 deep in a cave. */
  readonly open: number;
}

export interface WorldService {
  /** Optional; stable for the world's lifetime. Missing means no visible water surfaces. */
  readonly waterSurfaces?: readonly WaterSurface[];
  /**
   * Height of the highest ground at (x, z), or null where no terrain is loaded. There can be caves
   * under it: pass `below` to get the highest ground that is not above that height.
   */
  heightAt(x: number, z: number, below?: number): number | null;
  /** The same ground, with what it is made of. The object is rewritten by the next call. */
  groundAt?(x: number, z: number, below?: number): Readonly<GroundSample> | null;
  /** Whether all of the ground round here is solid yet. Until then a ray can go through some of it. */
  firmAt?(x: number, z: number): boolean;
  /** `still` asks for the level that the sea keeps, whatever its waves do. For building, say. */
  sampleWater(position: Vec3, still?: boolean): WaterSample;
  /** Holds back the sea inside a built or moving space. `sampleWater` answers for it. */
  addAirPocket?(pocket: AirPocket): Unsubscribe;
  /** Something large enough to move the sea around it. Added to the current of open water. */
  addWaterMover?(mover: WaterMover): Unsubscribe;
  /** Puts waves on the open sea from now on. `sampleWater` answers for them. */
  raiseSea?(waves: SeaWaves): void;
  readonly waves?: SeaWaves | undefined;
  /** The one place where the open sea may be lower than it is. `sampleWater` answers for it. */
  partSea?(well: SeaWell): void;
  regionAt(position: Vec3): RegionId | null;
  /** Every place there is, by how much of it is around. The list is rewritten by the next call. */
  presenceAt?(position: Vec3): readonly Presence[];
  /** The smaller places near the shore, by how much of each is around. Empty anywhere else. */
  reachesAt?(position: Vec3): readonly Reach[];
  /** Streaming focus, normally the player position; called every frame. */
  setFocus(position: Vec3): void;
  spawnPoint(): Vec3;
}

// ---------------------------------------------------------------------------------------------
// Sky

/** `dawn` and `dusk` are the coloured hours either side of the night. */
export type SkyPhase = 'dawn' | 'day' | 'dusk' | 'night';
export type WeatherKind = 'clear' | 'mist' | 'overcast' | 'rain' | 'storm';

/**
 * The hour and the weather over the whole planet: one record for everything that shines, blows,
 * charges or keeps hours. Levels run from 0 to 1 and never jump, except when time is slept away.
 */
/** Weather that belongs to one region: as much of it as reaches the player, from 0 to 1. */
export interface LocalWeather {
  /** Red dust in the air over the broken highland, and what of it is in the water round the eye. */
  readonly dust: number;
  readonly silt: number;
  /** How much of a front that is still coming is dust. */
  readonly wall: number;
  /** A slow storm over the deep, and where the player is in its waves: 1 is a crest, -1 a trough. */
  readonly swell: number;
  readonly heave: number;
  /** Mist off the lake under the land, and the warm rain that it comes down as. */
  readonly breath: number;
  /** Which way all of that moves the water round the eye, in metres a second. */
  readonly flow: Vec3;
}

/** The next world in towards the sun. Once in a long while it passes in front of it. */
export interface Neighbour {
  /** Unit vector towards it. */
  readonly way: Vec3;
  /** How far it is, with the sun at 1, and half of what it covers in the sky, in radians. */
  readonly away: number;
  readonly size: number;
  /** How much of the sun it leaves uncovered. */
  readonly left: number;
  /** From -1 at the first bite out of the sun to 1 at the last, and beyond that on any other day. */
  readonly along: number;
  /** Unit XZ. The side from which it comes, and its shadow with it. */
  readonly comes: Vec2;
}

export interface SkyService {
  /** Unit vector towards the sun. It points below the horizon at night. */
  readonly sun: Vec3;
  /** The point the whole sky turns around, and how far it has turned since the landing. */
  readonly pole: Vec3;
  readonly turn: number;
  readonly phase: SkyPhase;
  /** Sunlight on open ground, after cloud. */
  readonly daylight: number;
  /** The same if there were no cloud: only the hour counts. */
  readonly clearlight?: number;
  /** 0 on nearly every day. Up to 1 while another world hides the sun, and the light above has it in it. */
  readonly eclipse?: number;
  readonly neighbour?: Neighbour;
  /** The weather overhead now, by name. The levels below lead and trail it. */
  readonly weather: WeatherKind;
  readonly cloud: number;
  /** How dark that cloud is. */
  readonly gloom: number;
  readonly mist: number;
  readonly rain: number;
  readonly wind: number;
  /** The wind of this second, and how much stronger it is for each metre downwind of the player. */
  readonly gust?: number;
  readonly gustSlope?: number;
  /** How far the wind has carried the cloud so far, on XZ. It is quick aloft before it is below. */
  readonly travel?: Vec2;
  /** How rough the sea is. It gets up after the wind does, and lies down long after it. */
  readonly sea?: number;
  /** Unit XZ. Where the wind is going. Weather arrives from the opposite side. */
  readonly drift: Vec2;
  /** Seconds of sky since the landing, waking and sleeping. */
  readonly seconds: number;
  /** How far a front has climbed up the sky it comes from, before it is overhead. */
  readonly front: number;
  /** How far the edge of the front has gone over the player, from 0 to 1. */
  readonly over?: number;
  /** From 0 to 1 through the lull before a storm, when animals know of it, and 1 until it is over. */
  readonly omen?: number;
  /** Up to 1 and down again in the minutes after a storm, while what it stirred up is still about. */
  readonly stirred?: number;
  /** Light inside a front that is still coming: where along it, how wide and how strong. */
  readonly glow?: { readonly along: number; readonly wide: number; readonly light: number };
  /** The next weather, once there are signs of it in the sky. Fair weather is not announced. */
  readonly coming?: WeatherKind | null;
  /** Light inside the storm cloud. Leave it out under reduced motion. */
  readonly flash: number;
  /** What this region has of its own. The levels above already have it in them. */
  readonly local?: LocalWeather;
  /** What there is to wait for, and the seconds until then. */
  outlook(): {
    readonly seconds: number;
    readonly until: 'light' | 'calm' | 'rested';
  };
  /** Mean daylight over the coming seconds. */
  ahead(seconds: number): number;
  /** Time goes by unseen, as it does for a sleeper. */
  pass(seconds: number): void;
}

// ---------------------------------------------------------------------------------------------
// Survival

/** Explorer is relaxed, Expedition is the intended game, and Survival adds food and water. */
export type SurvivalMode = 'explorer' | 'expedition' | 'survival';
/** What is wearing the explorer down. */
export type Strain = 'cold' | 'heat' | 'pressure' | 'air' | 'bends' | 'hunger' | 'thirst';

/** How the explorer is doing. Levels run from 1, which is well, to 0. */
export interface SurvivalService {
  readonly mode: SurvivalMode;
  /** Permanent death: chosen when the journey began, and never open to change after that. */
  readonly oneLife: boolean;
  readonly warmth: number;
  /** The explorer and the suit together. At 0 the suit takes over and goes home, unless they have only one life. */
  readonly condition: number;
  /** Always 1 outside the Survival mode. */
  readonly food: number;
  readonly water: number;
  /** What it feels like where the player is, in degrees Celsius. */
  readonly temperature: number;
  /** How well they have slept, from 0 to 1 after the best of beds. It is 0 again once that wears off. */
  readonly fresh?: number;
  /** Metres of water that the suit is made for. */
  readonly rated: number;
  /** The worst thing happening now, or null. */
  readonly strain: Strain | null;
  /** Deeper than the suit can bear. */
  readonly crushing: boolean;
  /** What going up or down too fast has done to them. It passes once they slow down. */
  readonly bends: {
    /** From 0, which is well, to 1, which nobody lives through for long. */
    readonly level: number;
    /** The way that they are going too fast now, or null. */
    readonly rush: 'up' | 'down' | null;
    /** Times that they have been warned. */
    readonly warnings: number;
    /** How much of their sight is gone when they are that well, both from 0 to 1. */
    dark(condition: number): number;
  };
}

// ---------------------------------------------------------------------------------------------
// Input

export type InputAction =
  | 'move_forward'
  | 'move_back'
  | 'move_left'
  | 'move_right'
  | 'jump'
  | 'sprint'
  | 'crouch'
  | 'swim_up'
  | 'swim_down'
  | 'interact'
  | 'scan'
  | 'use_equipment'
  /** Take the camera out, or put it away. */
  | 'camera'
  /** Take the picture that stands in its finder. */
  | 'shutter'
  | 'journal'
  | 'inventory'
  | 'lamp'
  | 'quick_use'
  | 'recharge'
  | 'build'
  /** Put away whatever is in the hands, or take it up again. */
  | 'bare_hands'
  /** Run a vehicle's motors slowly, so that little can hear it. */
  | 'quiet'
  /** Hold their breath, so that little can hear or find them. */
  | 'hold_breath'
  /** Whistle: a tap goes up, holding it goes down, and a few in a row are something else again. */
  | 'whistle'
  /** Shut their eyes and listen, for as long as it is held. */
  | 'close_eyes'
  /** See the vehicle from outside, or from its seat again. */
  | 'outside_view'
  /**
   * Fly a vehicle by hand: a throttle that stays where it is left, and the hull round its three
   * axes. They mean something only in the seat, and there they come before whatever else is on
   * the same key (`InputService.arrange`).
   */
  | 'throttle_up'
  | 'throttle_down'
  | 'yaw_left'
  | 'yaw_right'
  | 'pitch_up'
  | 'pitch_down'
  | 'roll_left'
  | 'roll_right'
  /** Look round with the mouse for as long as it is held, instead of flying with it. */
  | 'free_look'
  /** Sound the horn of a vessel that has one. */
  | 'horn'
  /** Turn the bracelet to the face, for as long as it is held. */
  | 'glance'
  /** Turn the view with keys, for whoever has no use of a mouse. */
  | 'look_up'
  | 'look_down'
  | 'look_left'
  | 'look_right'
  | 'pause'
  | 'debug_menu';

/** What the explorer has their hands on: the keyboard and mouse, a controller, or the screen itself. */
export type InputDevice = 'keys' | 'pad' | 'touch';

export interface InputService {
  isDown(action: InputAction): boolean;
  /** How far it is pressed, from 0 to 1. A key is all or nothing. The stick of a pad is not. */
  amount(action: InputAction): number;
  /** True only on the frame the action was pressed. */
  wasPressed(action: InputAction): boolean;
  /** Mouse look delta accumulated since the last frame, in pixels. */
  lookDelta(): Vec2;
  /** The same from the stick of a pad. `lookDelta` of the game's own input already has it. */
  stickDelta(): Vec2;
  /** Whichever was used last. `keyName` in src/core says what to press on it. */
  readonly device: InputDevice;
  /**
   * Turn the motors of the controller in their hands, each from 0 to 1: the heavy one, the light one and
   * the one in the right trigger. It ends by itself in an eighth of a second. All at 0 ends it now.
   */
  shake?(low: number, high: number, pull?: number): void;
  /** What is held is pressed once instead, and stays down by itself. No prompt says "hold" then. */
  readonly once?: boolean;
  readonly pointerLocked: boolean;
  requestPointerLock(): void;
  /** Take the mouse as it moves, without what the system adds to a fast one. For the next lock. */
  rawMouse?(on: boolean): void;
  /**
   * Keyboard `KeyboardEvent.code` values bound to each action (rebindable for accessibility), and
   * the buttons of a controller, which are codes such as `PadA`. The left stick always moves.
   */
  bindings(): Readonly<Record<InputAction, readonly string[]>>;
  rebind(action: InputAction, codes: readonly string[]): void;
  /** Somebody starts to fly a vehicle by hand, or stops. Some keys do something else for as long. */
  arrange?(flying: boolean): void;
  readonly flying?: boolean;
  /** What each key does right now. The same as `bindings` for whoever isn't flying. */
  inUse?(): Readonly<Record<InputAction, readonly string[]>>;
}

// ---------------------------------------------------------------------------------------------
// Audio

/** Whoever makes a sound. Each of its kind has a voice of its own, and a large one is deeper. */
export interface Speaker {
  /** Which of its kind. Always the same whole number for the same animal. */
  readonly who: number;
  /** How large it is, where 1 is usual for its kind. */
  readonly size?: number;
}

export interface PlayOptions {
  readonly motif?: FieldMotif;
  readonly position?: Vec3;
  /**
   * One or more directions from the head, for what is close to the explorer or all over the sky. It is
   * as loud from any of them. From the second on it comes `apart` seconds after the one before.
   */
  readonly toward?: readonly Vec3[];
  readonly apart?: number;
  /** Inside one ear, and not to be heard with the other: the left one is -1, and the right one 1. */
  readonly ear?: -1 | 1;
  readonly volume?: number;
  /** How fast it is played, and so how high. 1 is as it was recorded. */
  readonly pace?: number;
  /** Hertz above which a wall lets none of it through. */
  readonly dull?: number;
  readonly loop?: boolean;
  /** The water itself brings it here, over any distance. Rock on the way is nothing to it. */
  readonly direct?: boolean;
  readonly voice?: Speaker;
  /** Where whoever made it is from then on. A long call moves along with the mouth that it leaves. */
  readonly along?: () => Vec3;
}

export interface AudioHandle {
  stop(fadeSeconds?: number): void;
}

/** What somebody listens with. The first is Sony's INZONE H6 Air, which has a tuning of its own. */
export type Listening = 'inzone' | 'headphones' | 'speakers';

/** Somebody's ears, by name. The `usual` ones are those of the browser, for which the game was tuned. */
export type Ears = string;

/** One sound that runs round somebody's head, heard through one pair of ears or another. */
export interface Audition {
  readonly names: readonly Ears[];
  /** How differently two of them hear, in decibels. */
  unlike(one: Ears, other: Ears): number;
  /** These can be listened to once it is done, and no others. */
  ready(ears: readonly Ears[]): Promise<void>;
  /** Null for none of them. */
  listen(ears: Ears | null): void;
  again(): void;
  /** Degrees clockwise from straight ahead, and degrees up. */
  where(): readonly [turn: number, lift: number];
  /** Call it with every frame. */
  update(): void;
  stop(): void;
}

export interface AudioService {
  /** Browsers block audio until a user gesture; `resume` is called from the first input. */
  readonly unlocked: boolean;
  resume(): Promise<void>;
  play(cue: AudioCueId, options?: PlayOptions): AudioHandle | null;
  setListener(position: Vec3, forward: Vec3): void;
  setAmbience(cue: AudioCueId | null): void;
  setMasterVolume(volume: number): void;
  /** These will be wanted before long, and are not worth keeping ready all the time. */
  expect?(cues: readonly AudioCueId[]): void;
  /** As long as this is set, only these are heard out of all that has a place in the world. */
  only?(cues: ReadonlySet<AudioCueId> | null): void;
  /** Take the fright out of what is sudden and loud. */
  soften?(on: boolean): void;
  /** What the sound is made for. All of it that has a direction is made anew. */
  listenOn?(listening: Listening): void;
  /** Whose ears everything with a place is heard through. */
  wear?(ears: Ears): void;
  /** Everything else goes quiet until it is stopped. Null where nothing can be heard. */
  audition?(): Promise<Audition | null>;
}

/** `lost` is one that was unplugged, and `refused` one that the browser or its user keeps shut. */
export type MicState = 'off' | 'asking' | 'on' | 'refused' | 'missing' | 'lost';

/** The real microphone of whoever plays. It is off until they turn it on. */
export interface Microphone {
  readonly state: MicState;
  /** How loud it is there now, from 0 to 1, and what that is taken for. */
  readonly level: number;
  readonly heard: 'voice' | 'whistle' | 'knock' | null;
  /** In percent. The middle is right for most. */
  readonly sensitivity: number;
  /** Their voice, as it would sound where the explorer is. */
  readonly echo?: VoiceEcho | undefined;
  turnOn(): Promise<void>;
  turnOff(): void;
  tune(sensitivity: number): void;
}

/** What the place gives back of the voice of whoever plays. It is off until they turn it on. */
export interface VoiceEcho {
  readonly on: boolean;
  /** In percent. */
  readonly loud: number;
  /** Seconds from their mouth to their ears, while there is one. */
  readonly late: number | null;
  /** They listen through headphones. Without them it stays silent. */
  readonly worn: boolean;
  turn(on: boolean): void;
  tune(loud: number): void;
}

// ---------------------------------------------------------------------------------------------
// Content database

export interface ContentService {
  readonly bundle: ContentBundle;
  region(id: RegionId): RegionDefinition | undefined;
  discovery(id: DiscoveryId): DiscoveryDefinition | undefined;
  pattern(id: PatternId): PatternDefinition | undefined;
  insight(id: InsightId): InsightDefinition | undefined;
  puzzle(id: PuzzleId): PuzzleDefinition | undefined;
  creature(id: CreatureId): CreatureDefinition | undefined;
  structure(id: StructureId): StructureDefinition | undefined;
  story(id: StoryId): StorySliceDefinition | undefined;
}

// ---------------------------------------------------------------------------------------------
// Discovery

export interface DiscoveryRecord {
  readonly discovery: DiscoveryId;
  readonly playtimeSeconds: number;
}

export interface InsightRecord {
  readonly insight: InsightId;
  readonly via: InsightTriggerKind;
  readonly playtimeSeconds: number;
}

export interface DiscoveryService {
  /** Record evidence. Returns false if already recorded or prerequisites are not yet met. */
  record(id: DiscoveryId): boolean;
  isRecorded(id: DiscoveryId): boolean;
  recordedDiscoveries(): readonly DiscoveryRecord[];
  /** Called by gameplay when a puzzle is solved; earns any insight with a matching trigger. */
  notifyPuzzleSolved(puzzle: PuzzleId): readonly InsightId[];
  /**
   * For the RECORD and presentation only. Never gate a door, mechanism or route on this:
   * mechanisms respond to the correct action, regardless of what the game thinks the player knows.
   */
  hasInsight(id: InsightId): boolean;
  earnedInsights(): readonly InsightRecord[];
}

// ---------------------------------------------------------------------------------------------
// Persistence

export interface PersistenceService {
  register<T>(provider: SaveSectionProvider<T>): void;
  save(slot: SaveSlotId, reason: SaveReason): Promise<void>;
  /** Loads, migrates and restores every registered section. Returns false if the slot is empty. */
  load(slot: SaveSlotId): Promise<boolean>;
  list(): Promise<readonly SaveSlotSummary[]>;
  remove(slot: SaveSlotId): Promise<void>;
  /** Serialised envelope suitable for a downloadable file. */
  exportSlot(slot: SaveSlotId): Promise<string>;
  importSave(json: string): Promise<SaveEnvelope>;
  /** Keeps the game as it is now for a few minutes, beside the save and not in it. */
  remember(slot: SaveSlotId): Promise<void>;
  /** The moments that this game can go back to, the latest first. */
  moments(slot: SaveSlotId): Promise<readonly Moment[]>;
  /**
   * Puts a moment in the place of the save. The game that is running stays as it is and has to be
   * loaded again. Gives back the play time that was reached: a moment that cannot be read is
   * passed over for the one before it.
   */
  rewind(slot: SaveSlotId, to: Moment): Promise<number>;
}

// ---------------------------------------------------------------------------------------------

export interface GameServices {
  readonly bus: EventBus;
  readonly clock: GameClock;
  readonly content: ContentService;
  readonly render: RenderService;
  readonly physics: PhysicsService;
  readonly world: WorldService;
  readonly input: InputService;
  readonly audio: AudioService;
  readonly discovery: DiscoveryService;
  /** What the player knows, sorted. Absent in test scenes that have no record to show. */
  readonly findings?: FindingsService;
  readonly persistence: PersistenceService;
  /** Absent in test scenes, where it is always the same clear morning. */
  readonly sky?: SkyService;
  readonly survival?: SurvivalService;
  /** Draws the explorer for whatever they are seen in from outside. Absent in test scenes. */
  readonly cast?: Cast;
}

/** One animal, as somebody holding a sample kit sees it. */
export interface SampleSubject {
  /** Always the same number for the same animal. */
  readonly id: number;
  readonly at: Vec3;
  /** Metres from its place to the part that is touched. */
  readonly lift: number;
  /** It is out, grown or calm enough to be touched without harm. */
  readonly willing: boolean;
  /** Told every frame while a sample is being taken, so that it can keep still. */
  during?(): void;
  /** What it does about it afterwards. */
  after?(): void;
}

/** The animals of one kind near a place, which may leave out any that are plainly too far. */
export type SampleHerd = (near: Vec3) => Iterable<SampleSubject>;
