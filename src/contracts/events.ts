/**
 * The typed event map: the only way systems tell each other that something HAPPENED.
 *
 * Event names are `<domain>:<past-tense-fact>` and payloads are readonly, serialisable plain data.
 * Requests for another system to DO something go through its service interface instead.
 */
import type { InsightTriggerKind } from './content';
import type { FindingAdded } from './findings';
import type {
  AudioCueId,
  DiscoveryId,
  EntityId,
  InsightId,
  ItemId,
  PuzzleId,
  RecipeId,
  RegionId,
  SaveSlotId,
  VehicleId,
} from './ids';
import type { Vec2, Vec3 } from './math';
import type { Call, InteractionVerb, Medium, MovementMode, Whistle } from './player';
import type { QualityPreset } from './quality';
import type { InputDevice, SkyPhase, Speaker, Strain, WeatherKind } from './services';

export type ChunkLod = 'full' | 'low';
export type SaveReason = 'manual' | 'auto' | 'checkpoint';
export type PuzzleState = 'dormant' | 'active' | 'solved';
/**
 * An `alert` is about the player's saves and an `answer` is about the key they just pressed. Both
 * always show. The rest is commentary.
 */
/**
 * A `note` is something that the player chose to read, so it shows with the captions off. A `sound`
 * is what can be heard, in words, and is only sent to somebody who has asked for that.
 */
export type NotificationKind = 'answer' | 'system' | 'alert' | 'note' | 'sound';
/** Where a sound comes from, for somebody who looks the way that they do. */
export type Whence = 'ahead' | 'behind' | 'left' | 'right';

export interface GameEventMap {
  // Engine
  'engine:ready': { readonly startedAt: number };
  'engine:paused': { readonly paused: boolean };
  'engine:quality-changed': { readonly preset: QualityPreset };
  /** They put down the mouse and took up a controller, touched the screen, or went back again. */
  'input:device-changed': { readonly device: InputDevice };

  // World
  'world:region-entered': { readonly region: RegionId; readonly previous: RegionId | null };
  'world:chunk-loaded': { readonly chunk: string; readonly lod: ChunkLod };
  'world:chunk-unloaded': { readonly chunk: string };
  /** The hour moved on. `slept` when the player was not there to see it. */
  'sky:phase-changed': { readonly phase: SkyPhase; readonly slept: boolean };
  /** A front can be seen coming, or the weather overhead has changed. */
  'weather:changed': {
    readonly weather: WeatherKind;
    readonly stage: 'approaching' | 'arrived';
    /** Where it comes from, as a unit XZ vector. */
    readonly from: Vec2;
  };
  /** Weather that belongs to one region is on its way to the player. `from` is null for mist. */
  'weather:local': {
    readonly kind: 'dust' | 'swell' | 'breath';
    readonly from: Vec2 | null;
  };
  /** Thunder reaches the player some time after the light does. 0 is overhead, 1 is far away. */
  'weather:thunder': {
    readonly distance: number;
    /** Kilometres to a storm that is still on its way, and where that is, on XZ. */
    readonly away?: number;
    readonly from?: Vec2;
  };

  // Survival
  /** An instrument moved by a readable amount. Levels run from 1 to 0. */
  'survival:changed': {
    readonly warmth: number;
    readonly condition: number;
    readonly food: number;
    readonly water: number;
    /** What it feels like, in whole degrees. */
    readonly temperature: number;
    readonly strain: Strain | null;
  };
  /** The explorer could not go on. The suit is taking them somewhere safe. */
  'survival:collapsed': { readonly strain: Strain; readonly position: Vec3 };
  /** They had only one life, and nobody is coming. The save goes at once, and nothing follows it. */
  'survival:ended': { readonly words: string };

  // Wildlife
  /** An animal gave the alarm, and others within so many metres of it take the hint. */
  'wildlife:alarm': { readonly position: Vec3; readonly metres: number };
  /** What the most watchful animal nearby makes of the explorer. Sent when that changes. */
  'wildlife:attention': {
    readonly where: 'sea' | 'land';
    readonly stage: 'none' | 'wary' | 'warning' | 'charging';
    /** What kind of animal it is. */
    readonly name: string;
    /** How sure it is, from 0 to 1. */
    readonly notice: number;
    /** It has seen the explorer turn to go, and is letting them. */
    readonly eased: boolean;
    /** The explorer is in cover. */
    readonly hidden: boolean;
    /** A cold layer lies between them, and it can't hear the explorer any more. */
    readonly cold?: boolean;
  };

  /** Something is after the explorer, and there is a cold layer under them that would hide them. */
  'water:cold-layer': { readonly metres: number };

  // Player and interaction
  'player:spawned': { readonly position: Vec3 };
  'player:movement-mode-changed': { readonly mode: MovementMode; readonly previous: MovementMode };
  'player:medium-changed': {
    readonly medium: Medium;
    readonly depth: number;
    /** In a dry space below the waterline: metres of sea above it. The view outside stays wet. */
    readonly around?: number;
  };
  'player:dive-changed': {
    readonly depth: number;
    readonly breath: number;
    readonly phase: 'submerged' | 'low' | 'ascending' | 'recovering' | 'ready';
  };
  /** They hold their breath, or breathe again: `lost` when it was more than they could do. */
  'player:breath-held': {
    readonly held: boolean;
    readonly lost: boolean;
    /** How much of the air in their chest is gone, from 0 to 1. */
    readonly used: number;
  };
  /** They shut their eyes to listen, or open them again, by themselves or because of something. */
  'player:eyes-changed': { readonly shut: boolean };
  /** One whistle, as it begins. What it is a part of is only known once `player:called` says so. */
  'player:whistled': {
    readonly call: Whistle;
    readonly position: Vec3;
    /** It gets out, and is not kept in by the walls of a room. */
    readonly open: boolean;
    /** Into the water, through the mask. Otherwise it goes into the air. */
    readonly under: boolean;
  };
  /** All that they had to whistle. Whoever is out there hears it later, for as far off as they are. */
  'player:called': {
    readonly call: Call;
    readonly position: Vec3;
    readonly open: boolean;
    readonly under: boolean;
  };
  /** They have taken a picture, with a click that carries. */
  'player:photographed': { readonly position: Vec3 };
  /** Their cutter bites into something, or has let go of it. */
  'player:cutting': { readonly burning: boolean };
  'interaction:focus-changed': {
    readonly target: EntityId | null;
    /** Null also for a target that needs no key. */
    readonly verb: InteractionVerb | null;
    /** What the prompt says in place of the bare verb. */
    readonly label?: string;
    /** What the target is called, once it has been scanned. Shown also where the label is not. */
    readonly name?: string;
    /** The label explains why nothing happens yet, so no key is offered. */
    readonly blocked?: boolean;
    /** A second action offered on the scan key, for targets that also do something else. */
    readonly scan?: string;
  };
  'interaction:performed': { readonly target: EntityId; readonly verb: InteractionVerb };
  'scanner:scan-completed': {
    readonly target: EntityId;
    readonly discovery: DiscoveryId | null;
    /** Something new all the same: a piece of a blueprint. */
    readonly fresh?: true;
  };
  'puzzle:state-changed': { readonly puzzle: PuzzleId; readonly state: PuzzleState };

  // Discovery
  'discovery:recorded': {
    readonly discovery: DiscoveryId;
    readonly region: RegionId;
    readonly playtimeSeconds: number;
  };
  'insight:earned': {
    readonly insight: InsightId;
    readonly via: InsightTriggerKind;
    readonly playtimeSeconds: number;
  };

  /** Something new in the record. Never sent for a loaded save. */
  'findings:added': FindingAdded;

  // Field presentation. Only physical actions change mechanisms.
  'story:moment-experienced': {
    readonly discovery: DiscoveryId;
    readonly kind: 'read' | 'listen' | 'witness';
    readonly title: string;
    readonly text: string;
    readonly replay: boolean;
  };
  'equipment:changed': {
    readonly reserve: boolean;
    readonly light: boolean;
    readonly restored: boolean;
  };
  /** Items moved in or out of the player's own pack. `total` is what the pack now holds. */
  'inventory:changed': {
    readonly item: ItemId;
    readonly delta: number;
    /** How many there are now where it went. */
    readonly total: number;
    /** It went into the hold of a vehicle, and not into the pack. */
    readonly hold?: boolean;
    /** `charged` is a battery that went into a charger, or came out of one. */
    readonly reason: 'gathered' | 'crafted' | 'used' | 'moved' | 'discarded' | 'charged';
  };
  'inventory:full': { readonly item: ItemId };
  'item:handled': { readonly item: ItemId };
  'item:crafted': { readonly recipe: RecipeId; readonly item: ItemId; readonly count: number };
  /** `recipe` is the vehicle's own ID when that is what the blueprint makes. */
  'recipe:learned': { readonly recipe: RecipeId | VehicleId };
  /** Somebody looked a gathering site over. `nearby` is how many more of the same are marked round it. */
  'site:surveyed': {
    readonly name: string;
    /** The scientific name, for a plant or an animal. */
    readonly species?: string;
    readonly item: ItemId;
    readonly nearby: number;
  };
  /** A broken piece was scanned. With `found` at `needed`, the blueprint is complete. */
  'blueprint:recovered': {
    readonly recipe: RecipeId | VehicleId;
    readonly name: string;
    readonly found: number;
    readonly needed: number;
  };
  /** A handheld drive or a vehicle: what its instruments show. Sent on visible changes only. */
  'drive:changed': {
    readonly name: string;
    /** 0 to 1. */
    readonly charge: number;
    readonly state: 'ready' | 'running' | 'flat' | 'charging' | 'stowed';
  };
  /** Motor load from 0 to 1, for engine sound and for anything that can hear it. */
  'engine:load': {
    readonly engine: 'skimmer' | 'manta' | 'strider' | 'atlas' | 'horizon' | 'drill';
    readonly load: number;
    /** How far it carries, from 0 to 1. The same as the load when absent. */
    readonly noise?: number;
  };
  'vehicle:changed': {
    readonly vehicle: VehicleId;
    readonly change:
      | 'built'
      | 'removed'
      | 'boarded'
      | 'left'
      | 'docked'
      | 'released'
      | 'disabled'
      | 'repaired'
      | 'leaking'
      | 'sealed';
  };
  /**
   * What a piloted vehicle's instruments show, sent on visible changes only. `null` when nobody
   * is at the controls.
   */
  'vehicle:instruments': {
    readonly name: string;
    /** Metres of water above the vessel, and how much of it the hull is rated for. */
    readonly depth: number;
    readonly rated: number;
    /** Metres per second over the ground. Something that rolls shows this and not its depth. */
    readonly speed?: number;
    /** 0 to 1. */
    readonly charge: number;
    readonly hull: number;
    /** What a blow damages. Left out, it is the frame of whatever rolls and the hull of the rest. */
    readonly body?: 'Hull' | 'Frame';
    readonly state: 'ready' | 'quiet' | 'pressure' | 'flat' | 'disabled' | 'docked' | 'charging';
  } | null;
  'loadout:changed': { readonly restored: boolean };
  /** A habitat module was assembled or taken apart. */
  'habitat:changed': {
    readonly module: string;
    readonly change: 'built' | 'removed';
    /** Modules in that habitat now. */
    readonly pieces: number;
  };
  /** The player went in or out of a habitat, or its power failed or came back. */
  'shelter:changed': { readonly inside: boolean; readonly powered: boolean };
  'passage:opened': { readonly puzzle: PuzzleId; readonly position: Vec3 };
  'revelation:staged': { readonly puzzle: PuzzleId; readonly position: Vec3 };

  // Interface
  'journal:opened': Record<string, never>;
  'journal:closed': Record<string, never>;
  'ui:notification': {
    readonly kind: NotificationKind;
    readonly text: string;
    readonly from?: Whence;
    /** It is large, it is close, and it is what everything else fell silent for. */
    readonly loud?: boolean;
  };

  // Persistence
  'save:requested': { readonly reason: SaveReason };
  'save:completed': { readonly slot: SaveSlotId; readonly reason: SaveReason };
  'save:failed': { readonly slot: SaveSlotId; readonly error: string };
  'save:loaded': { readonly slot: SaveSlotId };

  // Audio requests are fire-and-forget facts ("this cue should be heard").
  'audio:cue': {
    readonly cue: AudioCueId;
    readonly position: Vec3 | null;
    /** Which animal that was, where there are several with voices of their own. */
    readonly voice?: Speaker;
    /** How fast it is played, and so how high. 1 is as it was recorded. */
    readonly pace?: number;
    /** Where its mouth is from then on, if that is on its way somewhere. */
    readonly along?: () => Vec3;
  };
  /** The tape player at home has begun with the player's own songs, or has stopped. */
  'music:own': { readonly playing: boolean };

  // Developer tools
  'debug:teleport-requested': { readonly position: Vec3 };
}

export type GameEventType = keyof GameEventMap;
export type GameEventHandler<K extends GameEventType> = (payload: GameEventMap[K]) => void;
export type Unsubscribe = () => void;

export interface EventBus<M extends object = GameEventMap> {
  on<K extends keyof M>(type: K, handler: (payload: M[K]) => void): Unsubscribe;
  once<K extends keyof M>(type: K, handler: (payload: M[K]) => void): Unsubscribe;
  emit<K extends keyof M>(type: K, payload: M[K]): void;
}
