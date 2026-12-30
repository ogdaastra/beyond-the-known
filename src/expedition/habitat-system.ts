import {
  Color,
  InstancedMesh,
  IcosahedronGeometry,
  Matrix4,
  MeshBasicMaterial,
  Quaternion,
  Vector3,
} from 'three';
import {
  audioCueId,
  entityId,
  SYSTEM_ORDER,
  type AirPocket,
  type AirSample,
  type ColliderHandle,
  type EntityId,
  type GameServices,
  type Grasp,
  type Grasping,
  type GameSystem,
  type SeaRoom,
  type Shower,
  type Unsubscribe,
  type Vec3,
} from '../contracts';
import { keyName } from '../core';
import type { Pane } from '../core/panes';
import { afterMenu } from './after-menu';
import type { Swinging } from './chime-swing';
import { lieOf, type Bed, type Bunk, type Nights } from './waking';
import { Airlock } from './airlock';
import type { Expedition } from './expedition';
import type { Litter } from './sinking/litter';
import { feltGlass, type OnGlass } from './felt-glass';
import { legsOf } from './habitat-legs';
import { ModelShop } from './habitat-models';
import { LADDER, spin, turnPoint, type Shape } from './habitat-shapes';
import { coverSolid, doorSolid, rampSolid, solidsOf, type Solid } from './habitat-solids';
import { HabitatPaint, HomeView, type Glow } from './habitat-view';
import type { Glazing } from './window-self';
import type { Menagerie } from './home-figures';
import { panesOf } from './home-panes';
import { doorHold, holdOf, placeOf, type Hold } from './home-grasps';
import type { OwnSongs } from './own-songs';
import { breathSeconds } from './held-breath';
import { HomeLife, restMinutes, type NestKeeper, type Spot } from './home-life';
import type { Chair } from './seat';
import { berthKey, HOME_LIMIT, type Home, type Piece, type Pose } from './habitats';
import type { Maker, OpenBench } from './bench-menu';
import { outlook, perMinute, SourcePage, StorePage } from './power-page';
import { fabricatorSite, type Site } from './wall-projector';
import { minutes } from './minutes';
import { CELL_POWER, emptyBays, feeds } from './charger';
import type { Reserve } from './reserve';
import { hasShower, showerHangs, showerPlace } from './shower';

const VIEW = { low: 150, medium: 210, high: 280 } as const;
/** Doors, fish and plants only move when they are close enough to be seen moving. */
export const LIVELY = 45;
/** Metres from the eye to the ankles of somebody on their feet. */
const EYE = 1.5;
/** A cradle charges anything within this many metres of it. */
const CRADLE = 6;
/** Metres over the ground from the middle of a room to a vehicle that it can charge. */
const CABLE = 13;
/** What a rest gives the world time to do. */
export const REST_SECONDS = 300;
/** Seconds that go by at once for somebody in a chair who lets them. */
const SIT_SECONDS = 180;
const REST = {
  light: 'Rest until first light',
  calm: 'Rest until it clears',
  rested: 'Rest a while',
} as const;
const VEIL_MS = 1100;
/** The bunk of a home, from the foot of it: its pillow is at one end, and the room is beside it. */
const BED: Bed = {
  lying: [-0.05, 0.8, -0.56],
  sitting: [0.06, 1.3, -0.3],
  foot: [0, 0, 1],
  room: [1, 0, 0],
};
const LOW = 0.2;
/** Charge at which everything that was shut down comes back on. */
const PLENTY = 0.4;
/** What one turn of an airlock by hand puts into the emergency cell. */
const WOUND = 5;
/** Metres of water in a full lock. */
const LOCK_HIGH = 2.42;
/** Where the grating in the floor of a pod is, along it. Other locks have theirs in the middle. */
const GRATING = 0.7;
const NO_ROOM: Partial<Shape> = {};

interface Label {
  readonly text: string;
  readonly blocked?: boolean;
}
/** Whatever comes and goes at the docks. */
export interface Harbour {
  dockLabel(berth: string): Label;
  useDock(berth: string): void;
  /** A dock was built or taken away. */
  moor(): void;
}
interface Registrar {
  register(
    id: EntityId,
    verb: 'use',
    site?: undefined,
    label?: () => Label | null,
    handling?: Grasping,
  ): Unsubscribe;
  relabel(): void;
}

interface Door {
  readonly piece: Piece;
  readonly side: 'inner' | 'outer';
  readonly target: EntityId;
  handle: ColliderHandle | null;
}

interface Standing {
  readonly home: Home;
  readonly view: HomeView;
  readonly solids: ColliderHandle[];
  readonly doors: Door[];
  readonly locks: Map<number, Airlock>;
  readonly off: Unsubscribe[];
  readonly at: Map<EntityId, { readonly piece: Piece; readonly side?: 'inner' | 'outer' }>;
  glow: Glow;
}

/** What somebody inside can see out of, and be seen through. */
export interface Outlook {
  readonly panes: readonly Pane[];
  /** The lights are low, whether or not anybody chose that. */
  dim: boolean;
}

/** A home on its way through the sea. While it is, nobody uses anything in it. */
export interface Adrift {
  readonly home: Home;
  /** What its lamps do, whatever charge it has. Null leaves them as they are. */
  glow: Glow | null;
  /** Metres that it is drawn away from the place that it stands at. */
  readonly off: [number, number, number];
  /** What slides about in it. */
  readonly litter: Litter | null;
  /** It has come to rest, and only its lamps are not what they were. */
  rests: boolean;
}
/** Said by whatever they reach for in the meantime. */
const HOLD_ON = 'Not while your home is moving.';

export function growthKey(home: Home, piece: Piece): string {
  return `hab:${String(home.id)}:${String(piece.id)}`;
}

/** Turns the player's habitats into places: walls, air, light, doors, and things that work. */
export class HabitatSystem implements GameSystem, AirPocket {
  readonly id = 'habitats';
  // After the controller has moved, so doors answer to where the player is now.
  readonly order = SYSTEM_ORDER.gameplay + 1;
  private services: GameServices | null = null;
  harbour: Harbour | null = null;
  /** What a night is, beyond the hours that go by. */
  nights: Nights | null = null;
  /** What hangs outside and rings, once there is something to move it. */
  chimes: { swing(piece: Piece): Swinging | null; brush(piece: Piece): void } | null = null;
  /** The music that the player brought along. */
  songs: OwnSongs | null = null;
  /** Whoever looks after what lies in the warm nests. */
  nests: NestKeeper | null = null;
  /** How somebody sits down. */
  seat: { take(chair: Chair): boolean } | null = null;
  /** How somebody rinses their suit with the hand shower in an airlock. */
  basin: { wash(at: Shower): boolean; readonly washing: Shower | null } | null = null;
  /** What lets go of the bottom of the sea, and whatever is let go. */
  plug: ((home: Home, piece: Piece) => void) | null = null;
  adrift: Adrift | null = null;
  private readonly dryRooms: SeaRoom[] = [];
  private bath: { readonly piece: Piece; readonly at: Shower } | null = null;
  readonly shop = new ModelShop();
  private readonly paint = new HabitatPaint();
  /** The hour by which the hulls are grown over. */
  private readonly weather = this.paint.hour;
  private readonly standing = new Map<Home, Standing>();
  private readonly off: Unsubscribe[] = [];
  private readonly feet: [number, number, number] = [0, 0, 0];
  private beacons: InstancedMesh<IcosahedronGeometry, MeshBasicMaterial> | null = null;
  private refreshIn = 0;
  /** Every machine outside, which plants make way for. */
  readonly yard: { readonly position: Vec3; readonly size: number }[] = [];
  /** The rooms as anything outside finds them: solid, and shining while there is power. */
  readonly windows: {
    readonly position: Vec3;
    readonly metres: number;
    readonly size: number;
    readonly reach: number;
    readonly lived: true;
  }[] = [];
  private relabelIn = 0;
  private inside: Home | null = null;
  private dry = false;
  private powered = true;
  private known = false;
  /** They have been told how a ladder works. */
  private shown = false;
  private resting = 0;
  private readonly veil = document.createElement('div');

  /** Furniture, animals and benches that are there to be used and looked after. */
  private readonly life: HomeLife;

  constructor(
    private readonly interactions: Registrar,
    private readonly kit: Expedition,
    private readonly root: HTMLElement,
    private readonly open: OpenBench,
    private readonly still: () => boolean = () => false,
  ) {
    this.paint.dressing.items = kit.items;
    this.paint.dressing.experiments = kit.experiments;
    this.veil.className = 'rest-veil';
    this.veil.hidden = true;
    this.life = new HomeLife(kit, {
      notify: (text) => {
        this.notify(text);
      },
      refuse: (text) => {
        this.refuse(text);
      },
      cue: (name, position) => {
        this.cue(name, position);
      },
      open: (bench, tab) => {
        this.open(bench, tab);
      },
      now: () => this.services?.clock.elapsed ?? 0,
      left: (home, piece) => this.left(home, piece),
      lit: (home) => this.lit(home) && !home.rationed,
      wait: (home, piece, seconds) => {
        kit.resting.set(growthKey(home, piece), (this.services?.clock.elapsed ?? 0) + seconds);
      },
      sit: (home, piece, spot) => {
        this.sit(home, piece, spot);
      },
      menagerie: () => this.paint.menagerie,
      songs: () => this.songs,
      nests: () => this.nests,
      startle: (home) => {
        this.standing.get(home)?.view.startle();
      },
      altered: (home) => {
        this.standing.get(home)?.view.dress();
        this.interactions.relabel();
        this.services?.bus.emit('save:requested', { reason: 'checkpoint' });
      },
    });
  }

  init(services: GameServices): void {
    if (this.services) throw new Error('Habitats already active');
    this.services = services;
    const { bus, render, world } = services;
    this.root.append(this.veil);
    const beacons = new InstancedMesh(
      new IcosahedronGeometry(1, 1),
      new MeshBasicMaterial({ fog: false }),
      HOME_LIMIT,
    );
    beacons.name = 'habitat-beacons';
    beacons.frustumCulled = false;
    beacons.count = 0;
    beacons.visible = false;
    this.beacons = beacons;
    render.add(beacons, 'effects');
    const release = world.addAirPocket?.(this);
    if (release) this.off.push(release);
    this.off.push(
      bus.on('save:loaded', () => {
        this.known = false;
        this.clear();
        // Before the player's next step. A loaded save can stand on one of these floors.
        this.refreshAll(services);
      }),
      bus.on('interaction:performed', ({ target }) => {
        for (const entry of this.standing.values()) {
          const thing = entry.at.get(target);
          if (thing) this.work(services, entry, thing.piece, thing.side);
        }
      }),
    );
  }

  /** Take every home out of the scene. The next save to load puts its own there. */
  clear(): void {
    for (const entry of [...this.standing.values()]) this.lift(entry);
  }

  // --------------------------------------------------------------------------------- Air

  private readonly air: { -readonly [K in keyof AirSample]: AirSample[K] } = {
    level: -Infinity,
    stale: false,
  };
  /** The world asks this about every point it samples below the waterline. */
  sample(position: Vec3): AirSample | null {
    if (!this.standing.size) return null;
    const found = this.kit.habitats.roomAt(position);
    const entry = found && this.standing.get(found.home);
    if (!entry) return null;
    const lock = entry.locks.get(found.piece.id);
    if (lock?.flooded) return null;
    this.air.stale = !this.lit(found.home);
    this.air.level = lock?.water
      ? found.home.origin[1] + found.piece.y + lock.water * LOCK_HIGH
      : -Infinity;
    return this.air;
  }

  /** A home as it is drawn. Null while it is not. */
  viewOf(home: Home): HomeView | null {
    const view = this.standing.get(home)?.view;
    return view?.root.visible ? view : null;
  }

  /** Has it any power at all? */
  lit({ power }: Home): boolean {
    return power.charge > 0.01 || power.perSecond > 0;
  }

  /** Whoever knows every animal that was scanned. */
  set menagerie(menagerie: Menagerie | null) {
    this.paint.menagerie = menagerie;
  }

  /** The windows round whoever is indoors, and how far the lamps outshine what is behind them. */
  get mirror(): { readonly glazing: Glazing; readonly shines: number } | null {
    const entry = this.inside && this.standing.get(this.inside);
    // They hold on to something, and the lamps go on and off.
    if (!entry || !this.services || this.adrift) return null;
    const shines = { steady: 1, low: 0.5, out: 0, dead: 0 }[entry.glow];
    const { sky, render } = this.services;
    const day = (sky?.daylight ?? 1) * Math.exp(0.05 * Math.min(0, render.camera.position.y));
    return { glazing: entry.view.glazing, shines: shines * Math.max(0, 1 - 2.2 * day) };
  }

  /** The habitat the player is in, if any. */
  here(): Home | null {
    return this.stood()?.home ?? null;
  }
  /** The room round their knees, or round the eye of somebody lying in the water low over a floor. */
  private stood() {
    const [x, y, z] = this.feet;
    const { habitats } = this.kit;
    return habitats.roomAt([x, y + 0.2, z]) ?? habitats.roomAt([x, y + EYE, z]);
  }

  private readonly glass = new WeakMap<Home['pieces'], Outlook>();
  /** The windows of the dry home that the player is in, or null anywhere else. */
  get outlook(): Outlook | null {
    const { inside: home } = this;
    if (!home || !this.dry) return null;
    let view = this.glass.get(home.pieces);
    if (!view) {
      view = { panes: panesOf(this.kit.habitats, home), dim: false };
      this.glass.set(home.pieces, view);
    }
    view.dim = home.dim || home.rationed || !this.lit(home);
    return view;
  }

  private readonly rained = new WeakMap<Home['pieces'], readonly Pane[]>();
  /** The windows of the home that the player is in, where those have the weather behind them. */
  get weathered(): readonly Pane[] {
    const { inside: home } = this;
    if (!home) return [];
    const known = this.rained.get(home.pieces);
    const panes = known ?? panesOf(this.kit.habitats, home, 'weather');
    if (!known) this.rained.set(home.pieces, panes);
    return panes;
  }

  /** The glass of the home that they are in, right behind whatever is solid about its windows. */
  felt(from: Vec3, way: Vec3, metres: number): OnGlass | null {
    const { root, glass } = (this.inside && this.standing.get(this.inside))?.view.glazing ?? {};
    return root && glass ? feltGlass(root, glass.geometry, from, way, metres) : null;
  }

  /** The nearest wall, floor or ceiling that way from a point in the home that they are in. */
  wall(from: Vec3, way: Vec3, metres: number): OnGlass | null {
    const { root, cabin } = (this.inside && this.standing.get(this.inside))?.view.glazing ?? {};
    return root && cabin ? feltGlass(root, cabin.geometry, from, way, metres) : null;
  }

  /** The whole of the home that they are in has been shaken. What lives in there minds. */
  shaken(): { readonly panes: readonly Pane[]; readonly light: Color } | null {
    const entry = this.inside && this.standing.get(this.inside);
    if (!entry || !this.dry) return null;
    entry.view.startle();
    return { panes: panesOf(this.kit.habitats, entry.home, 'any'), light: entry.view.room.color };
  }

  /** Is the player standing in a room with no power left at all? */
  get dark(): boolean {
    const home = this.here();
    return !!home && !this.lit(home);
  }
  /** Is the player standing in a room that could use a spare cell? */
  get hungry(): boolean {
    const home = this.here();
    return !!home && home.power.charge < home.power.capacity * 0.5;
  }
  /** Fit a spare cell to the room the player is in. Says why when it cannot. */
  recharge(): string | null {
    const home = this.here();
    if (!home) return 'You are not at home.';
    const { power } = home;
    const given = this.kit.drain((power.capacity - power.charge) / CELL_POWER);
    if (typeof given === 'string') return given;
    power.charge += CELL_POWER * given;
    this.cue('cell_fit');
    this.notify(`The dry cell is drained into the room. ${this.report(home)}`);
    return null;
  }

  /** Is this point below the hatch of a ladder shaft, where a hand on the rungs slows a fall? */
  onLadder(feet: Vec3): boolean {
    if (!this.standing.size) return false;
    const { habitats } = this.kit;
    const found = habitats.roomAt([feet[0], feet[1] + 0.2, feet[2]]);
    const storey = found && habitats.shape(found.piece).storey;
    return !!storey && feet[1] < found.home.origin[1] + found.piece.y + storey;
  }

  /** Power for a skimmer held near one of the player's own cradles. */
  dock([x, y, z]: Vec3): Reserve | null {
    const { habitats } = this.kit;
    for (const home of this.standing.keys()) {
      if (!this.lit(home) || home.rationed) continue;
      for (const piece of home.pieces) {
        if (habitats.module(piece.module).shape !== 'cradle') continue;
        const pose = habitats.pose(home, piece);
        const at = home.toWorld(pose.x, pose.y + 1, pose.z);
        if (Math.hypot(at[0] - x, at[1] - y, at[2] - z) < CRADLE) return home.power;
      }
    }
    return null;
  }

  /** Power on a cable for something parked by a wall, from the first home near enough to run one. */
  cable([x, y, z]: Vec3): Reserve | null {
    const { habitats } = this.kit;
    for (const home of this.standing.keys()) {
      if (!this.lit(home) || home.rationed) continue;
      for (const piece of home.pieces) {
        if (!habitats.shape(piece).inside) continue;
        const pose = habitats.pose(home, piece);
        const at = home.toWorld(pose.x, pose.y, pose.z);
        if (Math.hypot(at[0] - x, at[2] - z) < CABLE && Math.abs(at[1] - y) < CABLE / 2)
          return home.power;
      }
    }
    return null;
  }

  // ------------------------------------------------------------------------------- Scene

  /** Somebody has just been set down in one. Its floor has to be there before they move. */
  arrive(at?: Vec3): void {
    const { services } = this;
    if (!services) return;
    if (at) for (const i of [0, 1, 2] as const) this.feet[i] = at[i];
    this.refreshAll(services);
    const found = at && this.stood();
    const entry = found && this.standing.get(found.home);
    const lock = entry?.locks.get(found?.piece.id ?? 0);
    if (!entry || !lock) return;
    // A chamber that was left open to the sea has been pumped out for them.
    lock.settle();
    this.hang(services, entry);
    this.interactions.relabel();
  }

  /** Is the ground it stands on loaded, so that it has walls and its own instruments run? */
  raised(home: Home): boolean {
    return this.standing.has(home);
  }

  /** Raise, lift and hide whatever the last change or the last few steps call for. */
  private refreshAll(services: GameServices): void {
    const { homes } = this.kit.habitats;
    const { camera } = services.render;
    this.date(services);
    for (const [home, entry] of this.standing) if (!homes.includes(home)) this.lift(entry);
    this.windows.length = this.yard.length = 0;
    const dry = this.dryRooms;
    dry.length = 0;
    for (const home of homes) {
      for (const room of this.kit.habitats.rooms(home)) {
        const { foot, top } = this.kit.habitats.shape(room);
        const half = Math.min(foot.x1 - foot.x0, foot.z1 - foot.z0) / 2;
        const [mx, mz] = turnPoint((foot.x0 + foot.x1) / 2, (foot.z0 + foot.z1) / 2, room.turn);
        // An airlock that is open to the sea has sea in it.
        if (!this.standing.get(home)?.locks.get(room.id)?.flooded)
          dry.push({
            at: home.toWorld(room.x + mx, room.y + top / 2, room.z + mz),
            half: [(foot.x1 - foot.x0) / 2, top / 2, (foot.z1 - foot.z0) / 2],
            turn: home.heading + (room.turn * Math.PI) / 2,
          });
        this.windows.push({
          position: home.toWorld(room.x, room.y + top / 2, room.z),
          metres: this.lit(home) ? half + (home.dim ? 3 : 9) : 0,
          size: half,
          reach: half + 1.4,
          lived: true,
        });
      }
      for (const { module, ...piece } of home.pieces) {
        const { socket, foot } = this.kit.habitats.shape({ module });
        if (socket === 'yard')
          this.yard.push({ position: home.toWorld(piece.x, piece.y, piece.z), size: foot.x1 });
      }
      const [x, , z] = home.origin;
      const entry = this.standing.get(home);
      const ready = services.world.heightAt(x, z) !== null;
      if (ready && !entry) this.raise(services, home);
      // The land under one that is on its way goes before it does, and it stays dry until then.
      else if (!ready && entry && !this.moves(home)) this.lift(entry);
      const shown = this.standing.get(home);
      if (shown) {
        const far = VIEW[services.render.quality.preset];
        const [cx, , cz] = home.toLocal([camera.position.x, 0, camera.position.z]);
        // An array can stand a long way out, and is there for whoever stands beside it.
        const near = Math.min(
          Math.hypot(cx, cz),
          ...home.pieces
            .filter(({ host }) => host === null)
            .map((piece) => Math.hypot(cx - piece.x, cz - piece.z)),
        );
        shown.view.root.visible = near < far;
        shown.view.from(near);
        // Nobody was there to see who picked them up.
        if (shown.view.litter && near > LIVELY && !this.adrift) {
          shown.view.tidy();
          this.redraw(home);
        }
      }
    }
    this.keepDry(services);
    this.mark(services);
  }

  /** Nothing that drifts in the sea goes through a room, wherever that is drawn. */
  private keepDry({ render }: GameServices): void {
    const { adrift, dryRooms } = this;
    const [dx, dy, dz] = adrift?.off ?? [0, 0, 0];
    render.setSeaRooms?.(
      adrift
        ? dryRooms.map(({ at: [x, y, z], ...room }) => ({
            ...room,
            at: [x + dx, y + dy, z + dz] as const,
          }))
        : dryRooms,
    );
  }

  /** Begins or ends a journey. Its rooms are drawn by themselves for as long as that takes. */
  setAdrift(adrift: Adrift | null): void {
    const { adrift: before, services } = this;
    const { homes } = this.kit.habitats;
    this.adrift = adrift;
    if (!services) return;
    for (const home of new Set([before?.home, adrift?.home])) {
      const view = home && this.standing.get(home)?.view;
      if (!view) continue;
      if (homes.includes(home)) this.redraw(home);
      // It has gone to another place by now, and what slides about in it went along.
      else if (view.litter === adrift?.litter) view.litter = null;
    }
    this.interactions.relabel();
  }
  /** It is on its way just now. */
  private moves(home: Home): boolean {
    return this.adrift?.home === home && !this.adrift.rests;
  }
  /** It has come to rest: its legs are drawn again, and everything in it can be used. */
  comeToRest(): void {
    const { adrift } = this;
    if (!adrift || adrift.rests) return;
    adrift.rests = true;
    adrift.off.fill(0);
    this.redraw(adrift.home);
    this.interactions.relabel();
  }
  private redraw(home: Home): void {
    const { services } = this;
    const part = this.moves(home) ? 'rooms' : 'whole';
    const view = this.standing.get(home)?.view;
    if (!services || !view) return;
    if (this.adrift?.home === home) view.litter = this.adrift.litter;
    view.rebuild(services.world, null, part);
  }
  /** What stays where it was when a home goes: its legs, its cables and its yard. */
  leavings(home: Home): HomeView | null {
    const { services } = this;
    if (!services) return null;
    const view = new HomeView(services.render, this.shop, this.paint, this.kit.habitats, home);
    view.rebuild(services.world, null, 'ground');
    return view;
  }
  /** Why a home cannot let go of the bottom just now, as far as its doors are concerned. */
  ajar(home: Home): string | null {
    const locks = [...(this.standing.get(home)?.locks.values() ?? [])];
    return locks.some(({ moving }) => moving) ? 'Wait for the airlock first.' : null;
  }
  /** Shuts every airlock to the sea, and leaves no water in any of them. */
  batten(home: Home): void {
    for (const lock of this.standing.get(home)?.locks.values() ?? []) lock.settle();
  }

  private raise(services: GameServices, home: Home): Standing {
    const entry: Standing = {
      home,
      view: new HomeView(services.render, this.shop, this.paint, this.kit.habitats, home),
      solids: [],
      doors: [],
      locks: new Map(),
      off: [],
      at: new Map(),
      glow: 'steady',
    };
    this.standing.set(home, entry);
    this.build(services, entry);
    return entry;
  }

  /** What is built without a date gets the present one, before anybody has to know how old it is. */
  private date({ sky, clock }: GameServices): void {
    const hour = (this.weather.value = sky?.seconds ?? clock.elapsed);
    this.kit.habitats.date(hour, Math.max(hour, clock.elapsed));
  }

  /** A habitat gained or lost a module. `without` is one that is still being assembled. */
  changed(home: Home, without: number | null = null): void {
    const { services } = this;
    if (!services) return;
    this.harbour?.moor();
    this.date(services);
    if (!this.kit.habitats.homes.includes(home)) {
      const entry = this.standing.get(home);
      if (entry) this.lift(entry);
      this.mark(services);
      return;
    }
    const entry = this.standing.get(home);
    if (entry) this.build(services, entry, without);
    else this.build(services, this.raise(services, home), without);
    this.mark(services);
  }

  /** The habitat builder has finished with a module. Only the picture changes. */
  finished(home: Home): void {
    const entry = this.standing.get(home);
    if (entry && this.services) this.redraw(home);
  }

  private build(services: GameServices, entry: Standing, without: number | null = null): void {
    const { habitats } = this.kit;
    const { home, locks } = entry;
    this.unload(services, entry);
    const stood = this.stood();
    const lights = entityId(`hab_${String(home.id)}_lights`);
    let switched = false;
    for (const piece of home.pieces) {
      const shape = habitats.shape(piece);
      const target = entityId(`hab_${String(home.id)}_${String(piece.id)}`);
      const shower = entityId(`${target}_shower`);
      const charging = entityId(`${target}_charging`);
      let aimed = false;
      for (const solid of solidsOf(habitats.module(piece.module).shape)) {
        const id = solid.target
          ? target
          : solid.lights
            ? lights
            : solid.climb
              ? entityId(LADDER)
              : solid.shower
                ? shower
                : solid.charging
                  ? charging
                  : undefined;
        aimed ||= !!solid.target;
        switched ||= !!solid.lights;
        entry.solids.push(this.solid(services, home, piece, solid, id));
      }
      if (aimed) {
        entry.at.set(target, { piece });
        entry.off.push(
          this.interactions.register(
            target,
            'use',
            undefined,
            () => this.label(entry, piece),
            (spot, eye) => this.grasp(entry, piece, spot, eye),
          ),
        );
      }
      if (hasShower(habitats.module(piece.module).shape))
        entry.off.push(this.plumb(services, entry, piece, shower));
      if (shape.berth) entry.off.push(this.switchDock(services, entry, piece, charging));
      // Only legs tall enough to walk between get in anybody's way.
      for (const leg of legsOf(habitats, home, piece, services.world)) {
        if (!leg || leg.top - leg.base < 1) continue;
        const half = (leg.top - leg.base) / 2;
        const pose = { x: leg.x, y: leg.base + half, z: leg.z, angle: 0 };
        entry.solids.push(
          this.box(services, home, pose, { at: [0, 0, 0], half: [0.09, half, 0.09], turn: 0 }),
        );
      }
      for (const port of habitats.ports(piece)) {
        if (habitats.beyond(home, port, piece.id)) continue;
        const { x, y, z } = port;
        const angle = (port.side * Math.PI) / 2;
        entry.solids.push(this.box(services, home, { x, y, z, angle }, coverSolid));
      }
      if (!shape.door) continue;
      if (piece.depth <= 0) {
        const ramp = habitats.ramp(home, habitats.pose(home, piece), services.world);
        if (typeof ramp !== 'string')
          entry.solids.push(this.solid(services, home, piece, rampSolid(shape.foot.x1, ramp)));
      }
      if (!locks.has(piece.id)) {
        // Whoever is inside keeps their air. From outside, it stands open to the sea.
        const flooded = piece.depth > 0 && stood?.home !== home;
        locks.set(piece.id, new Airlock(piece.depth > 0, flooded));
      }
      for (const side of ['inner', 'outer'] as const) {
        if (side === 'inner' && shape.door.single) continue;
        const id = entityId(`${target}_${side}`);
        entry.doors.push({ piece, side, target: id, handle: null });
        // On land the doors open for whoever walks up. There is nothing to work.
        if (piece.depth <= 0) continue;
        entry.at.set(id, { piece, side });
        entry.off.push(
          this.interactions.register(
            id,
            'use',
            undefined,
            () => this.doorLabel(entry, piece),
            (spot, eye) => this.grasp(entry, piece, spot, eye, side),
          ),
        );
      }
    }
    if (switched) entry.off.push(this.wire(services, entry, lights));
    for (const id of [...locks.keys()])
      if (!home.pieces.some((piece) => piece.id === id)) locks.delete(id);
    this.hang(services, entry);
    if (this.moves(home)) this.redraw(home);
    else entry.view.rebuild(services.world, without);
  }

  /** Every switch in a home works all of its lights. */
  private wire({ bus }: GameServices, { home, view }: Standing, lights: EntityId): Unsubscribe {
    const offer = this.interactions.register(
      lights,
      'use',
      undefined,
      () =>
        !this.moves(home) && this.lit(home) && !home.rationed
          ? { text: `Turn the lights ${home.dim ? 'up' : 'down'}` }
          : null,
      (spot) => view.switchBy(spot),
    );
    const work = bus.on('interaction:performed', ({ target }) => {
      if (target !== lights || !this.lit(home) || home.rationed || this.moves(home)) return;
      home.dim = !home.dim;
      this.cue('lamp_click');
      this.interactions.relabel();
      bus.emit('save:requested', { reason: 'checkpoint' });
    });
    return () => {
      offer();
      work();
    };
  }

  /** The switch in a dock. It works without power too, so that what is left can be saved. */
  private switchDock(
    { bus }: GameServices,
    { home, view }: Standing,
    piece: Piece,
    charging: EntityId,
  ): Unsubscribe {
    const offer = this.interactions.register(
      charging,
      'use',
      undefined,
      () =>
        this.moves(home)
          ? null
          : { text: `Turn vehicle charging ${piece.uncharged ? 'on' : 'off'}` },
      () => view.lever(piece, 'dock'),
    );
    const work = bus.on('interaction:performed', ({ target }) => {
      if (target !== charging) return;
      piece.uncharged = !piece.uncharged;
      view.dress();
      this.cue('lamp_click');
      this.interactions.relabel();
      bus.emit('save:requested', { reason: 'checkpoint' });
    });
    return () => {
      offer();
      work();
    };
  }

  /** The hand shower in an airlock. There is nothing to rinse while they stand in the sea. */
  private plumb(
    { bus }: GameServices,
    { home, locks }: Standing,
    piece: Piece,
    shower: EntityId,
  ): Unsubscribe {
    const works = () => {
      const lock = locks.get(piece.id);
      return (
        !!lock && !lock.water && !lock.moving && home.pieces.includes(piece) && !this.moves(home)
      );
    };
    const offer = this.interactions.register(
      shower,
      'use',
      undefined,
      () => (works() && this.basin && !this.basin.washing ? { text: 'Rinse your suit' } : null),
      // They take it off its hook as a part of all the rest.
      () => null,
    );
    const use = bus.on('interaction:performed', ({ target }) => {
      if (target !== shower || !works()) return;
      const pose = this.kit.habitats.pose(home, piece);
      const place = showerPlace(this.kit.habitats.module(piece.module).shape, new Matrix4());
      const from = (point: Vec3): Vec3 => {
        const { x, y, z } = new Vector3(...point).applyMatrix4(place);
        const [dx, dz] = spin(x, z, pose.angle);
        return home.toWorld(pose.x + dx, pose.y + y, pose.z + dz);
      };
      const at = { hook: from(showerHangs.hook), outlet: from(showerHangs.outlet), works };
      if (!this.basin?.wash(at)) return;
      this.bath = { piece, at };
      this.interactions.relabel();
    });
    return () => {
      offer();
      use();
    };
  }

  private solid(
    services: GameServices,
    home: Home,
    piece: Piece,
    solid: Solid,
    target?: EntityId,
  ): ColliderHandle {
    return this.box(services, home, this.kit.habitats.pose(home, piece), solid, target);
  }

  private box(
    { physics }: GameServices,
    home: Home,
    pose: Pose,
    { at, half, turn, lean }: Solid,
    userData?: EntityId,
  ): ColliderHandle {
    const [x, z] = spin(at[0], at[2], pose.angle);
    return physics.addCollider({
      group: 'static',
      position: home.toWorld(pose.x + x, pose.y + at[1], pose.z + z),
      turn: home.heading + pose.angle + turn,
      ...(lean && { lean }),
      shape: { kind: 'box', halfExtents: half },
      ...(userData && { userData }),
    });
  }

  /** A shut door is solid. An open one is nothing at all. */
  private hang(services: GameServices, entry: Standing): void {
    for (const door of entry.doors) {
      const lock = entry.locks.get(door.piece.id);
      const place = this.kit.habitats.shape(door.piece).door;
      if (!lock || !place) continue;
      const shut = lock[door.side] < 0.5;
      if (shut === !!door.handle) continue;
      if (door.handle) {
        services.physics.removeCollider(door.handle);
        door.handle = null;
      } else
        door.handle = this.solid(
          services,
          entry.home,
          door.piece,
          doorSolid(place[door.side]),
          door.target,
        );
    }
  }

  private unload({ physics }: GameServices, entry: Standing): void {
    for (const off of entry.off.splice(0)) off();
    for (const solid of entry.solids.splice(0)) physics.removeCollider(solid);
    for (const { handle } of entry.doors.splice(0)) if (handle) physics.removeCollider(handle);
    entry.at.clear();
  }
  private lift(entry: Standing): void {
    if (this.services) this.unload(this.services, entry);
    entry.view.dispose();
    this.standing.delete(entry.home);
  }

  private readonly matrix = new Matrix4();
  private readonly tint = new Color();
  /** A lamp over every habitat that stays visible from far off, so that home can be found. */
  private mark(services: GameServices): void {
    const { beacons } = this;
    if (!beacons) return;
    const { camera } = services.render;
    let n = 0;
    for (const { home, glow } of this.standing.values()) {
      const [first] = this.kit.habitats.rooms(home);
      if (!first || n >= HOME_LIMIT || this.moves(home)) continue;
      const [x, y, z] = home.toWorld(
        first.x,
        first.y + this.kit.habitats.shape(first).top + 0.42,
        first.z,
      );
      const distance = Math.hypot(
        x - camera.position.x,
        y - camera.position.y,
        z - camera.position.z,
      );
      const beat = this.still() ? 0.7 : Math.max(0, Math.sin(services.clock.elapsed * 1.7)) ** 4;
      const size = Math.max(0.08, distance * 0.0032);
      beacons.setMatrixAt(n, this.matrix.makeScale(size, size, size).setPosition(x, y, z));
      this.tint.set(glow === 'out' ? 0xff4a2c : 0xffc06a).multiplyScalar(0.35 + beat);
      beacons.setColorAt(n, this.tint);
      n++;
    }
    beacons.count = n;
    beacons.visible = n > 0;
    beacons.instanceMatrix.needsUpdate = true;
    if (beacons.instanceColor) beacons.instanceColor.needsUpdate = true;
  }

  // ------------------------------------------------------------------------ Things to use

  private status(home: Home): string {
    const { charge, capacity } = home.power;
    return `${String(Math.floor(charge))} of ${String(capacity)}`;
  }

  private left(home: Home, piece: Piece): number {
    const until = this.kit.resting.get(growthKey(home, piece)) ?? 0;
    return Math.max(0, until - (this.services?.clock.elapsed ?? 0));
  }

  /** 0 just planted or just begun, 1 ready to pick or to look at. */
  growth(home: Home, piece: Piece): number {
    const { kit } = this;
    const { seconds } =
      kit.habitats.module(piece.module).grows ?? kit.experiments.get(piece.trial ?? '') ?? {};
    const until = kit.resting.get(growthKey(home, piece));
    if (!seconds || until === undefined) return 1;
    const left = until - (this.services?.clock.elapsed ?? 0);
    return Math.max(0, Math.min(1, 1 - left / seconds));
  }

  private label(entry: Standing, piece: Piece): Label | null {
    const { home } = entry;
    const module = this.kit.habitats.module(piece.module);
    const { shape, name, grows } = module;
    if (this.moves(home)) return { text: HOLD_ON, blocked: true };
    if (this.floods(piece)) return this.doorLabel(entry, piece);
    if (grows) {
      const grown = this.growth(home, piece);
      if (grown >= 1) return { text: `Pick from the ${name.toLowerCase()}` };
      const wait = this.lit(home)
        ? `ready in ${minutes((1 - grown) * grows.seconds)}`
        : 'waiting for power';
      return { text: `${name} · ${wait}`, blocked: true };
    }
    const offer = this.life.label(home, piece);
    if (offer) return { text: offer };
    if (shape === 'charger')
      return this.kit.chargerLabel(piece.cells ?? emptyBays, home.power, home.rationed);
    if (shape === 'battery') return { text: `${name} · ${this.status(home)}` };
    if (module.sunlit && this.kit.habitats.light < 0.02) return { text: `${name} · no sun` };
    if (module.power > 0)
      return {
        text: `${name} · making ${perMinute(this.kit.habitats.output(piece))} a minute`,
      };
    if (shape === 'bunk') return { text: REST[this.services?.sky?.outlook().until ?? 'rested'] };
    if (shape === 'dock' && this.harbour) return this.harbour.dockLabel(berthKey(home, piece));
    if (shape === 'plug') return { text: `${name} · sink your home` };
    if (shape === 'chime') return { text: `Run a hand along the ${name.toLowerCase()}` };
    // Its menu opens by itself, unless it stands in water.
    if (shape === 'fabricator')
      return this.soaked(entry, piece) ? { text: 'Pump the water out first', blocked: true } : null;
    return { text: name };
  }

  /** The airlock that it stands in is full of water. */
  private soaked({ locks }: Pick<Standing, 'locks'>, { host }: Piece): boolean {
    return host !== null && !!locks.get(host)?.water;
  }

  /** The whole of it is one airlock, and it stands in the sea. */
  private floods(piece: Piece): boolean {
    return piece.depth > 0 && !!this.kit.habitats.shape(piece).door?.single;
  }

  private doorLabel(entry: Standing, piece: Piece): Label {
    if (this.moves(entry.home)) return { text: HOLD_ON, blocked: true };
    const lock = entry.locks.get(piece.id);
    if (!lock) return { text: 'Airlock' };
    if (lock.moving) return { text: 'Airlock working', blocked: true };
    const cranked = this.lit(entry.home) ? '' : ' by hand';
    const { shape } = this.kit.habitats.module(piece.module);
    const chamber = this.floods(piece) ? shape : 'airlock';
    return { text: `${lock.water ? 'Drain' : 'Flood'} the ${chamber}${cranked}` };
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

  private makerSite(home: Home, piece: Piece): Site {
    const pose = this.kit.habitats.pose(home, piece);
    const frame = {
      position: new Vector3(...home.toWorld(pose.x, pose.y, pose.z)),
      turn: new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), home.heading + pose.angle),
    };
    return fabricatorSite(frame, [0, 0, 0], 0);
  }
  /** The fabricator with this name, if there is one and it can be used now. */
  maker(target: EntityId): Maker | null {
    for (const entry of this.standing.values()) {
      const { home, at } = entry;
      const piece = at.get(target)?.piece;
      if (!piece) continue;
      const { shape } = this.kit.habitats.module(piece.module);
      if (shape !== 'fabricator' || this.soaked(entry, piece) || this.moves(home)) return null;
      return { bench: home, site: this.makerSite(home, piece) };
    }
    return null;
  }

  /** Whether this is what a locker's shape is known as. */
  isLocker(target: string): boolean {
    for (const { at } of this.standing.values()) {
      const piece = at.get(entityId(target))?.piece;
      if (piece) return this.kit.habitats.module(piece.module).shape === 'locker';
    }
    return false;
  }

  private work(
    services: GameServices,
    entry: Standing,
    piece: Piece,
    side?: 'inner' | 'outer',
  ): void {
    const { kit } = this;
    const { home } = entry;
    const module = kit.habitats.module(piece.module);
    const pose = kit.habitats.pose(home, piece);
    const at = home.toWorld(pose.x, pose.y + 1.1, pose.z);
    if (this.moves(home)) {
      this.refuse(HOLD_ON);
      this.cue('denied');
      return;
    }
    if (side || this.floods(piece)) {
      if (!entry.locks.get(piece.id)?.cycle()) {
        this.cue('denied');
        return;
      }
      this.interactions.relabel();
      // Turning the pump by hand turns the generator with it. Nobody is ever left in the dark.
      if (this.lit(home)) return;
      home.power.charge += WOUND;
      this.notify('Cranking the pump winds the emergency cell. The air is moving again.');
      return;
    }
    if (this.soaked(entry, piece)) {
      this.refuse('Pump the water out first.');
      this.cue('denied');
      return;
    }
    if (this.life.work(home, piece, at)) return;
    if (module.group === 'power') {
      this.meter(home, piece);
      return;
    }
    switch (module.shape) {
      case 'locker':
        this.open(home, 'pack');
        return;
      case 'planter':
      case 'garden':
        this.pick(services, home, piece, at);
        return;
      case 'bunk':
        this.sleep(
          () => this.lit(home),
          restMinutes(kit.habitats.comfort(home)),
          this.bunk(home, piece),
        );
        return;
      case 'dock':
        this.harbour?.useDock(berthKey(home, piece));
        return;
      case 'chime':
        this.chimes?.brush(piece);
        return;
      case 'plug':
        this.plug?.(home, piece);
        return;
      case 'charger':
        this.tend(services, piece, at);
        return;
      case 'cradle':
        this.refuse(
          kit.loadout.driveSpeed
            ? kit.drive >= 1
              ? 'Your skimmer is fully charged.'
              : 'Your skimmer is charging.'
            : 'Bring a fitted skimmer near and it charges by itself.',
        );
        return;
      default:
        this.notify(this.report(home));
        this.cue('kit_move');
    }
  }

  /** Where a hand goes that uses it. */
  private grasp(
    { home, view, locks }: Standing,
    piece: Piece,
    spot: Vec3,
    eye: Vec3,
    side?: 'inner' | 'outer',
  ): Grasp | null | undefined {
    const { habitats } = this.kit;
    const { x, y, z, angle } = habitats.pose(home, piece);
    const place = new Matrix4()
      .makeRotationY(home.heading + angle)
      .setPosition(...home.toWorld(x, y, z));
    const back = place.clone().invert();
    const local = (point: Vec3): Vec3 => new Vector3(...point).applyMatrix4(back).toArray();
    const [at, from] = [local(spot), local(eye)];
    const { shape } = habitats.module(piece.module);
    if (shape === 'nest' && this.nests?.lifts(home, piece)) return null;
    const lock = locks.get(piece.id);
    const door = habitats.shape(piece).door;
    if (side && lock && door) return this.held(place, () => doorHold(door[side], lock[side], from));
    if (this.floods(piece)) return view.lever(piece, 'pump');
    const hold = holdOf(shape, at, from, this.life.fed(home, piece));
    return hold ? this.held(place, () => hold) : undefined;
  }
  private held(place: Matrix4, hold: () => Hold): Grasp {
    return { ...hold(), at: (out) => (out.multiplyMatrices(place, placeOf(hold())), true) };
  }

  /** The instruments of whatever makes power for a home, or keeps it. */
  private meter(home: Home, piece: Piece): void {
    const { habitats } = this.kit;
    const { name, power } = habitats.module(piece.module);
    const now = () => this.services?.clock.elapsed ?? 0;
    const sky = () => this.services?.sky ?? null;
    const page =
      power > 0
        ? new SourcePage({ habitats, home, piece, sky }, now)
        : new StorePage({ habitats, home }, now);
    const { storage, power: reserve } = home;
    // Only what holds the charge of the whole home says how much of it there is.
    this.open({ name, storage, power: reserve, page, beside: power > 0 ? '' : home.name }, 'make');
  }

  /** Put batteries into a charger, or take them out. */
  private tend(services: GameServices, piece: Piece, at: Vec3): void {
    const done = this.kit.tend(piece.cells ?? emptyBays);
    if (typeof done === 'string') {
      this.refuse(done);
      this.cue('denied');
      return;
    }
    piece.cells = done.cells;
    this.cue(done.gained > 0 ? 'cell_out' : 'cell_fit', at);
    this.interactions.relabel();
    services.bus.emit('save:requested', { reason: 'checkpoint' });
  }

  /** The state of the power, in one sentence. */
  report(home: Home): string {
    const { made, used } = this.kit.habitats.flow(home);
    const { charge, capacity } = home.power;
    return `${home.rationed ? 'On rations. ' : ''}Charge ${this.status(home)}. Making ${perMinute(made)} and using ${perMinute(used)} a minute. ${outlook(charge, capacity, made - used)}`;
  }

  private pick(services: GameServices, home: Home, piece: Piece, at: Vec3): void {
    const { grows } = this.kit.habitats.module(piece.module);
    if (!grows || this.growth(home, piece) < 1) {
      this.cue('denied');
      return;
    }
    if (!this.kit.gather(this.kit.haul(grows.yields))) {
      this.cue('denied');
      return;
    }
    this.kit.resting.set(
      growthKey(home, piece),
      services.clock.elapsed + this.kit.ripening(grows.yields, grows.seconds),
    );
    this.cue('gather_plant', at);
    this.interactions.relabel();
    services.bus.emit('save:requested', { reason: 'checkpoint' });
  }

  /**
   * The lights go down, time passes for everything that grows or charges, and they come up. A bed
   * in a vehicle does as well as one at home. `minutes` is how long a good night is felt.
   */
  sleep(warm: () => boolean, minutes: number, bunk: Bunk | null, sitting = 0): void {
    const { services } = this;
    if (!services || this.resting || services.clock.paused) return;
    const { veil } = this;
    services.clock.setPaused(true);
    services.bus.emit('engine:paused', { paused: true });
    veil.hidden = false;
    veil.textContent = sitting ? 'Sitting for a while' : 'Resting';
    veil.dataset['still'] = String(this.still());
    requestAnimationFrame(() => veil.toggleAttribute('data-down', true));
    this.cue('rest_down');
    if (!sitting) this.nights?.fall();
    this.resting = window.setTimeout(() => {
      const { sky } = services;
      const ahead = sky?.outlook();
      // Something in the sky may be worth looking up for sooner.
      const seconds = !sitting
        ? (ahead?.seconds ?? REST_SECONDS)
        : ahead?.until === 'rested'
          ? Math.min(sitting, ahead.seconds)
          : sitting;
      this.kit.pass(seconds, sky?.ahead(seconds));
      sky?.pass(seconds);
      if (sky) this.kit.habitats.shine(sky.daylight);
      const { survival } = this.kit;
      const lit = warm();
      const good = lit && !sitting ? minutes : 0;
      if (sitting) survival.sit(seconds, lit);
      else survival.rest(seconds, lit);
      if (good) survival.refresh(good);
      const tell = () => {
        if (sitting)
          this.notify(warm() ? 'A few minutes well spent.' : 'A few minutes, in the cold.');
        else if (good)
          this.notify(
            `You slept well. For ${String(Math.ceil(survival.rested / 60))} minutes you can hold your breath for ${String(breathSeconds(survival.fresh))} seconds, a scare wears off sooner, the cold bites less and you mend faster.`,
          );
        else
          this.notify(
            warm()
              ? 'Rested. Worked sites have had time to recover.'
              : 'Rested, in the cold. The power is still out.',
          );
      };
      const wake = (bad = false) => {
        this.resting = 0;
        veil.hidden = true;
        afterMenu(this.root, () => {
          const up = sitting ? undefined : this.nights?.rise(bunk, bad);
          services.clock.setPaused(false);
          services.bus.emit('engine:paused', { paused: false });
          // Nobody reads anything before they are out of bed.
          if (up) void up.then(tell);
          else tell();
        });
        services.bus.emit('save:requested', { reason: 'checkpoint' });
      };
      const lift = () => {
        veil.toggleAttribute('data-down', false);
      };
      const ordinary = () => {
        lift();
        this.resting = window.setTimeout(wake, VEIL_MS / 2);
      };
      const { nights } = this;
      if (sitting || !nights) {
        ordinary();
        return;
      }
      void nights.dream().then((dreaming) => {
        if (!this.services) return;
        if (!dreaming) {
          ordinary();
          return;
        }
        lift();
        void dreaming().then((bad) => {
          if (this.services) wake(bad);
        });
      });
    }, VEIL_MS + 700);
  }

  /** The bunk at home, as it lies in the world. */
  private bunk(home: Home, piece: Piece): Bunk {
    return {
      lie: () => {
        if (!this.standing.has(home) || !home.pieces.includes(piece)) return null;
        const { x, y, z, angle } = this.kit.habitats.pose(home, piece);
        return lieOf(([bx, by, bz]) => {
          const [dx, dz] = spin(bx, bz, angle);
          return home.toWorld(x + dx, y + by, z + dz);
        }, BED);
      },
    };
  }

  // ------------------------------------------------------------------------------- Frames

  update(dt: number): void {
    const { services, kit } = this;
    if (!services || services.clock.paused) return;
    const { camera } = services.render;
    const light = services.sky?.daylight ?? 1;
    // The light changes slowly. The sums behind it need not run every frame.
    if (Math.abs(light - kit.habitats.light) > (light > 0 && light < 1 ? 0.01 : 0))
      kit.habitats.shine(light);
    this.feet[0] = camera.position.x;
    this.feet[1] = camera.position.y - EYE;
    this.feet[2] = camera.position.z;
    this.refreshIn -= dt;
    if (this.refreshIn <= 0) {
      this.refreshIn = 0.3;
      this.refreshAll(services);
    }
    if (!this.standing.size) {
      if (this.inside) this.shelter(services, null, false);
      this.fill(services, null, undefined);
      return;
    }
    const eye: Vec3 = [camera.position.x, camera.position.y, camera.position.z];
    const room = kit.habitats.roomAt(eye);
    const lock = room && this.standing.get(room.home)?.locks.get(room.piece.id);
    this.shelter(services, room?.home ?? null, !lock?.flooded);
    const filling = this.fill(services, room, lock) ? room?.piece : undefined;
    if (room && !this.shown && kit.habitats.shape(room.piece).storey) {
      this.shown = true;
      this.notify(`Hold ${keyName(services.input, 'jump')} and walk into the ladder to climb.`);
    }
    for (const entry of this.standing.values()) {
      this.supply(entry, dt);
      this.cycle(services, entry, eye, dt);
      const [x, , z] = entry.home.origin;
      const lively = Math.hypot(x - eye[0], z - eye[2]) < LIVELY;
      if (lively && entry.view.root.visible)
        entry.view.update(dt, services.clock.elapsed, {
          glow: (this.adrift?.home === entry.home && this.adrift.glow) || entry.glow,
          dim: entry.home.dim,
          inside: this.inside === entry.home,
          still: this.still(),
          eye,
          lock: (piece) => entry.locks.get(piece.id),
          filling,
          bathing: this.bath && this.bath.at === this.basin?.washing ? this.bath.piece : null,
          growth: (piece) => this.growth(entry.home, piece),
          swing: (piece) => this.chimes?.swing(piece) ?? null,
          charging: ({ cells = emptyBays }) => ({
            cells,
            fed: !entry.home.rationed && feeds(entry.home.power),
          }),
        });
      else entry.view.rest();
    }
    if (this.adrift) this.keepDry(services);
    this.mark(services);
    this.relabelIn -= dt;
    if (this.relabelIn <= 0) {
      this.relabelIn = 1;
      if (this.inside) this.interactions.relabel();
    }
  }

  /** Down into a chair. They stay in it for as long as they like. */
  private sit(home: Home, piece: Piece, { eye, glass, lap }: Spot): void {
    const pose = this.kit.habitats.pose(home, piece);
    const [x, z] = spin(eye[0], eye[2], pose.angle);
    const warm = () => this.lit(home);
    const chair: Chair = {
      eye: home.toWorld(pose.x + x, pose.y + eye[1], pose.z + z),
      angle: home.heading + pose.angle,
      ...(glass && { glass }),
      lap,
      stands: () => this.standing.has(home) && home.pieces.includes(piece),
      ease: (dt) => {
        this.kit.survival.settle(dt, warm());
      },
      linger: () => {
        this.sleep(warm, 0, null, SIT_SECONDS);
      },
    };
    if (this.seat?.take(chair)) this.cue('kit_move');
  }

  private readonly walls = new Matrix4();
  private readonly part = new Matrix4();
  private bathed = false;
  /** Whoever stands in a lock sees the water in it from as close as it gets. Says if they do. */
  private fill(
    { render }: GameServices,
    room: { readonly home: Home; readonly piece: Piece } | null,
    lock: Airlock | null | undefined,
  ): boolean {
    const { habitats } = this.kit;
    const { inside, door, ceiling = LOCK_HIGH } = room ? habitats.shape(room.piece) : NO_ROOM;
    if (!room || !inside || !door || !lock?.submerged) {
      if (this.bathed) render.setRoomWater?.(null);
      return (this.bathed = false);
    }
    this.bathed = true;
    const { home, piece } = room;
    const { x, y, z, angle } = habitats.pose(home, piece);
    const middle = [(inside.x0 + inside.x1) / 2, (inside.z0 + inside.z1) / 2] as const;
    this.walls
      .makeRotationY(home.heading)
      .setPosition(...home.origin)
      .multiply(this.part.makeRotationY(angle).setPosition(x, y, z))
      .multiply(this.part.makeTranslation(middle[0], ceiling / 2, middle[1]))
      .multiply(
        this.part.makeScale((inside.x1 - inside.x0) / 2, ceiling / 2, (inside.z1 - inside.z0) / 2),
      )
      .invert();
    const floor = home.origin[1] + piece.y;
    return (
      render.setRoomWater?.({
        id: growthKey(home, piece),
        walls: this.walls,
        level: floor + lock.water * LOCK_HIGH,
        floor,
        drain: [(door.single ? GRATING : 0) - middle[0], -middle[1]],
        // With the outer door open it is the sea.
        murk: 1 - lock.outer,
      }) ?? false
    );
  }

  /** A flooded airlock is inside the habitat, but it is no shelter until it has drained. */
  private shelter(services: GameServices, home: Home | null, drained: boolean): void {
    this.inside = home;
    const dry = !!home && drained;
    const powered = !dry || this.lit(home);
    if (dry === this.dry && powered === this.powered) return;
    const entered = dry && !this.dry;
    this.dry = dry;
    this.powered = powered;
    services.bus.emit('shelter:changed', { inside: dry, powered });
    if (!entered || this.known) return;
    this.known = true;
    this.notify(
      powered
        ? 'Dry, warm air. Your suit refills here.'
        : 'Dry, but the air is stale. It needs power.',
    );
  }

  /** Nothing grows in the dark. */
  hold(home: Home, dt: number): void {
    const now = this.services?.clock.elapsed ?? 0;
    for (const piece of home.pieces) {
      const key = growthKey(home, piece);
      const until = this.kit.resting.get(key);
      if (until !== undefined && until > now) this.kit.resting.set(key, until + dt);
    }
  }

  /** Follow each habitat's charge, and say so before it runs out rather than after. */
  private supply(entry: Standing, dt: number): void {
    const { kit } = this;
    const { home } = entry;
    const { charge, capacity } = home.power;
    const lit = this.lit(home);
    const { made, used } = kit.habitats.flow(home);
    if (home.rationed ? charge > capacity * PLENTY : charge < capacity * LOW && made < used)
      kit.habitats.ration(home, !home.rationed);
    if (!lit || home.rationed) this.hold(home, dt);
    const glow: Glow = !lit ? 'out' : home.rationed ? 'low' : 'steady';
    if (glow === entry.glow || this.adrift?.home === home) return;
    const before = entry.glow;
    entry.glow = glow;
    const [x, y, z] = home.origin;
    const close = Math.hypot(x - this.feet[0], z - this.feet[2]) < LIVELY;
    if (!close) return;
    const at: Vec3 = [x, y + 2, z];
    if (glow === 'out') {
      this.cue('power_out', at);
      this.notify(
        `Your home has no power, and the air is going stale. ${
          kit.habitats.wet(home) ? 'Work the airlock by hand, or fit' : 'Fit'
        } a spare cell.`,
      );
    } else if (glow === 'low' && before === 'steady') {
      this.cue('power_low', at);
      this.notify(
        'Your home is low on power. Everything but the air and one lamp is off to save it.',
      );
    } else if (before === 'out') this.cue('power_on', at);
  }

  private cycle(services: GameServices, entry: Standing, eye: Vec3, dt: number): void {
    if (!entry.locks.size) return;
    const { habitats } = this.kit;
    const { home } = entry;
    const [x, y, z] = home.toLocal(eye);
    for (const piece of home.pieces) {
      const lock = entry.locks.get(piece.id);
      const place = habitats.shape(piece).door;
      if (!lock || !place) continue;
      const [lx, lz] = turnPoint(x - piece.x, z - piece.z, -piece.turn);
      const level = y > piece.y - 1.2 && y < piece.y + 3.4;
      const at = (door: number, reach: number, across: number) =>
        level && Math.abs(lx - door) < reach && Math.abs(lz) < across;
      const { moving } = lock;
      const sound = lock.step(dt, {
        powered: this.lit(home),
        // Standing against the other door is no reason to wait: that one is shut already.
        inDoorway:
          !(place.single && lock.shutting === 'inner') && at(place[lock.shutting], 0.5, 1.1),
        near: {
          inner: !place.single && at(place.inner, 2.3, 1.7),
          outer: at(place.outer, 2.6, 1.9),
        },
      });
      if (sound) {
        const spot = home.toWorld(piece.x, piece.y + 1.2, piece.z);
        this.cue(`lock_${sound}`, spot);
        if (sound !== 'door' && lock.shutting === 'outer') this.cue('water_out', spot);
      }
      if (moving && !lock.moving) this.interactions.relabel();
    }
    this.hang(services, entry);
  }

  dispose(): void {
    const { services } = this;
    window.clearTimeout(this.resting);
    this.veil.remove();
    for (const entry of [...this.standing.values()]) this.lift(entry);
    for (const off of this.off.splice(0)) off();
    if (this.beacons) {
      services?.render.remove(this.beacons);
      this.beacons.geometry.dispose();
      this.beacons.material.dispose();
      this.beacons.dispose();
      this.beacons = null;
    }
    this.paint.dispose();
    this.shop.dispose();
    this.services = null;
  }
}
