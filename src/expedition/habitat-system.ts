import { Color, InstancedMesh, IcosahedronGeometry, Matrix4, MeshBasicMaterial } from 'three';
import {
  audioCueId,
  entityId,
  SYSTEM_ORDER,
  type AirPocket,
  type AirSample,
  type ColliderHandle,
  type EntityId,
  type GameServices,
  type GameSystem,
  type SeaRoom,
  type Unsubscribe,
  type Vec3,
} from '../contracts';
import { afterMenu } from './after-menu';
import { Airlock } from './airlock';
import type { Bench, Expedition } from './expedition';
import { legsOf } from './habitat-legs';
import { ModelShop } from './habitat-models';
import { LADDER, spin, turnPoint } from './habitat-shapes';
import { coverSolid, doorSolid, rampSolid, solidsOf, type Solid } from './habitat-solids';
import { HabitatPaint, HomeView, type Glow } from './habitat-view';
import { berthKey, HOME_LIMIT, type Home, type Piece, type Pose } from './habitats';
import type { KitTab } from './kit-menu';
import type { Reserve } from './reserve';

const VIEW = { low: 150, medium: 210, high: 280 } as const;
/** Doors, fish and plants only move when they are close enough to be seen moving. */
const LIVELY = 45;
/** A cradle charges anything within this many metres of it. */
const CRADLE = 6;
/** What a rest gives the world time to do. */
export const REST_SECONDS = 300;
const REST = {
  light: 'Rest until first light',
  calm: 'Rest until it clears',
  rested: 'Rest a while',
} as const;
const VEIL_MS = 1100;
const LOW = 0.2;
/** Charge at which everything that was shut down comes back on. */
const PLENTY = 0.4;
/** What one turn of an airlock by hand puts into the emergency cell. */
const WOUND = 5;
/** What a spare power cell holds, in a habitat's terms. */
const SPARE = 45;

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
  register(id: EntityId, verb: 'use', site?: undefined, label?: () => Label): Unsubscribe;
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

export function growthKey(home: Home, piece: Piece): string {
  return `hab:${String(home.id)}:${String(piece.id)}`;
}

const minutes = (seconds: number): string => {
  if (seconds < 90) return `${String(Math.max(1, Math.ceil(seconds / 10) * 10))} seconds`;
  return `${String(Math.round(seconds / 60))} minutes`;
};

/** Turns the player's habitats into places: walls, air, light, doors, and things that work. */
export class HabitatSystem implements GameSystem, AirPocket {
  readonly id = 'habitats';
  // After the controller has moved, so doors answer to where the player is now.
  readonly order = SYSTEM_ORDER.gameplay + 1;
  private services: GameServices | null = null;
  harbour: Harbour | null = null;
  readonly shop = new ModelShop();
  private readonly paint = new HabitatPaint();
  private readonly standing = new Map<Home, Standing>();
  private readonly off: Unsubscribe[] = [];
  private readonly feet: [number, number, number] = [0, 0, 0];
  private beacons: InstancedMesh<IcosahedronGeometry, MeshBasicMaterial> | null = null;
  private refreshIn = 0;
  /** The rooms as anything outside finds them: solid, and shining while there is power. */
  readonly windows: {
    readonly position: Vec3;
    readonly metres: number;
    readonly size: number;
    readonly reach: number;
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

  constructor(
    private readonly interactions: Registrar,
    private readonly kit: Expedition,
    private readonly root: HTMLElement,
    private readonly open: (bench: Bench, tab: KitTab) => void,
    private readonly still: () => boolean = () => false,
  ) {
    this.veil.className = 'rest-veil';
    this.veil.hidden = true;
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
        for (const entry of [...this.standing.values()]) this.lift(entry);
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
      ? found.home.origin[1] + found.piece.y + lock.water * 2.42
      : -Infinity;
    return this.air;
  }

  /** Has it any power at all? */
  lit({ power }: Home): boolean {
    return power.charge > 0.01 || power.perSecond > 0;
  }

  /** The habitat the player is in, if any. */
  here(): Home | null {
    return this.kit.habitats.roomAt(this.standAt())?.home ?? null;
  }
  private standAt(): Vec3 {
    const { feet } = this;
    return [feet[0], feet[1] + 0.2, feet[2]];
  }

  /** Is the player standing in a room that could use a spare cell? */
  get hungry(): boolean {
    const home = this.here();
    return !!home && home.power.charge < home.power.capacity * 0.5;
  }
  /** Fit a spare cell to the room the player is in. Says why when it cannot. */
  recharge(amount: number): string | null {
    const home = this.here();
    if (!home) return 'You are not in a habitat.';
    home.power.charge += SPARE * amount;
    this.cue('cell_fit');
    this.notify(`Spare cell fitted. ${this.report(home)}`);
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

  // ------------------------------------------------------------------------------- Scene

  /** Raise, lift and hide whatever the last change or the last few steps call for. */
  /** Somebody has just been set down in one. Its floor has to be there before they move. */
  arrive(): void {
    if (this.services) this.refreshAll(this.services);
  }

  private refreshAll(services: GameServices): void {
    const { homes } = this.kit.habitats;
    const { camera } = services.render;
    for (const [home, entry] of this.standing) if (!homes.includes(home)) this.lift(entry);
    this.windows.length = 0;
    const dry: SeaRoom[] = [];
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
          metres: this.lit(home) ? half + 9 : 0,
          size: half,
          reach: half + 1.4,
        });
      }
      const [x, , z] = home.origin;
      const entry = this.standing.get(home);
      const ready = services.world.heightAt(x, z) !== null;
      if (ready && !entry) this.raise(services, home);
      else if (!ready && entry) this.lift(entry);
      const shown = this.standing.get(home);
      if (shown)
        shown.view.root.visible =
          Math.hypot(camera.position.x - x, camera.position.z - z) <
          VIEW[services.render.quality.preset];
    }
    services.render.setSeaRooms?.(dry);
    this.mark(services);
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

  /** A habitat gained or lost a module. `without` is one that is still being assembled. */
  changed(home: Home, without: number | null = null): void {
    const { services } = this;
    if (!services) return;
    this.harbour?.moor();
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

  /** The assembler has finished with a module. Only the picture changes. */
  finished(home: Home): void {
    const entry = this.standing.get(home);
    if (entry && this.services) entry.view.rebuild(this.services.world);
  }

  private build(services: GameServices, entry: Standing, without: number | null = null): void {
    const { habitats } = this.kit;
    const { home, locks } = entry;
    this.clear(services, entry);
    const stood = habitats.roomAt([this.feet[0], this.feet[1] + 0.2, this.feet[2]]);
    for (const piece of home.pieces) {
      const shape = habitats.shape(piece);
      const target = entityId(`hab_${String(home.id)}_${String(piece.id)}`);
      let aimed = false;
      for (const solid of solidsOf(habitats.module(piece.module).shape)) {
        const id = solid.target ? target : solid.climb ? entityId(LADDER) : undefined;
        aimed ||= !!solid.target;
        entry.solids.push(this.solid(services, home, piece, solid, id));
      }
      if (aimed) {
        entry.at.set(target, { piece });
        entry.off.push(
          this.interactions.register(target, 'use', undefined, () => this.label(entry, piece)),
        );
      }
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
        const id = entityId(`${target}_${side}`);
        entry.doors.push({ piece, side, target: id, handle: null });
        // On land the doors open for whoever walks up. There is nothing to work.
        if (piece.depth <= 0) continue;
        entry.at.set(id, { piece, side });
        entry.off.push(
          this.interactions.register(id, 'use', undefined, () => this.doorLabel(entry, piece)),
        );
      }
    }
    for (const id of [...locks.keys()])
      if (!home.pieces.some((piece) => piece.id === id)) locks.delete(id);
    this.hang(services, entry);
    entry.view.rebuild(services.world, without);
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

  private clear({ physics }: GameServices, entry: Standing): void {
    for (const off of entry.off.splice(0)) off();
    for (const solid of entry.solids.splice(0)) physics.removeCollider(solid);
    for (const { handle } of entry.doors.splice(0)) if (handle) physics.removeCollider(handle);
    entry.at.clear();
  }
  private lift(entry: Standing): void {
    if (this.services) this.clear(this.services, entry);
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
      if (!first || n >= HOME_LIMIT) continue;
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

  /** 0 just planted, 1 ready to pick. */
  growth(home: Home, piece: Piece): number {
    const { grows } = this.kit.habitats.module(piece.module);
    const until = this.kit.resting.get(growthKey(home, piece));
    if (!grows || until === undefined) return 1;
    const left = until - (this.services?.clock.elapsed ?? 0);
    return Math.max(0, Math.min(1, 1 - left / grows.seconds));
  }

  private label({ home }: Standing, piece: Piece): Label {
    const module = this.kit.habitats.module(piece.module);
    const { shape, name, grows } = module;
    if (grows) {
      const grown = this.growth(home, piece);
      if (grown >= 1) return { text: `Pick from the ${name.toLowerCase()}` };
      const wait = this.lit(home)
        ? `ready in ${minutes((1 - grown) * grows.seconds)}`
        : 'waiting for power';
      return { text: `${name} · ${wait}`, blocked: true };
    }
    if (shape === 'battery') return { text: `${name} · ${this.status(home)}` };
    if (module.sunlit && this.kit.habitats.light < 0.02) return { text: `${name} · no sun` };
    if (module.power > 0)
      return {
        text: `${name} · making ${String(
          Math.round(this.kit.habitats.output(piece) * 600) / 10,
        )} a minute`,
      };
    if (shape === 'bunk') return { text: REST[this.services?.sky?.outlook().until ?? 'rested'] };
    if (shape === 'tank') return { text: 'Tap the glass' };
    if (shape === 'dock' && this.harbour) return this.harbour.dockLabel(berthKey(home, piece));
    return { text: name };
  }

  private doorLabel(entry: Standing, piece: Piece): Label {
    const lock = entry.locks.get(piece.id);
    if (!lock) return { text: 'Airlock' };
    if (lock.moving) return { text: 'Airlock working', blocked: true };
    const cranked = this.lit(entry.home) ? '' : ' by hand';
    return { text: `${lock.water ? 'Drain' : 'Flood'} the airlock${cranked}` };
  }

  private cue(name: string, position: Vec3 | null = null): void {
    this.services?.bus.emit('audio:cue', { cue: audioCueId(name), position });
  }
  private notify(text: string): void {
    this.services?.bus.emit('ui:notification', { kind: 'system', text });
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
    if (side) {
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
    switch (module.shape) {
      case 'fabricator':
        this.open(home, 'make');
        return;
      case 'locker':
        this.open(home, 'pack');
        return;
      case 'planter':
        this.pick(services, home, piece, at);
        return;
      case 'bunk':
        this.rest(services, home);
        return;
      case 'dock':
        this.harbour?.useDock(berthKey(home, piece));
        return;
      case 'tank':
        this.cue('glass_tap', at);
        entry.view.startle();
        return;
      case 'cradle':
        this.notify(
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

  /** The state of the power, in one sentence. */
  report(home: Home): string {
    const { made, used } = this.kit.habitats.flow(home);
    const { charge, capacity } = home.power;
    const net = made - used;
    const rate = (value: number) => String(Math.round(value * 600) / 10);
    const outlook =
      net > 0.001
        ? charge >= capacity - 0.5
          ? 'Fully charged.'
          : `Full in about ${minutes((capacity - charge) / net)}.`
        : net < -0.001
          ? charge > 0.01
            ? `Runs out in about ${minutes(charge / -net)}.`
            : 'Nothing is left.'
          : 'Holding steady.';
    return `${home.rationed ? 'On rations. ' : ''}Charge ${this.status(home)}. Making ${rate(made)} and using ${rate(used)} a minute. ${outlook}`;
  }

  private pick(services: GameServices, home: Home, piece: Piece, at: Vec3): void {
    const { grows } = this.kit.habitats.module(piece.module);
    if (!grows || this.growth(home, piece) < 1) {
      this.cue('denied');
      return;
    }
    if (!this.kit.gather(grows.yields)) {
      this.cue('denied');
      return;
    }
    this.kit.resting.set(growthKey(home, piece), services.clock.elapsed + grows.seconds);
    this.cue('gather_plant', at);
    this.interactions.relabel();
    services.bus.emit('save:requested', { reason: 'checkpoint' });
  }

  /** The lights go down, time passes for everything that grows or charges, and they come up. */
  private rest(services: GameServices, home: Home): void {
    if (this.resting || services.clock.paused) return;
    const { veil } = this;
    services.clock.setPaused(true);
    services.bus.emit('engine:paused', { paused: true });
    veil.hidden = false;
    veil.textContent = 'Resting';
    veil.dataset['still'] = String(this.still());
    requestAnimationFrame(() => veil.toggleAttribute('data-down', true));
    this.cue('rest_down');
    this.resting = window.setTimeout(() => {
      const { sky } = services;
      const seconds = sky?.outlook().seconds ?? REST_SECONDS;
      this.kit.pass(seconds, sky?.ahead(seconds));
      sky?.pass(seconds);
      if (sky) this.kit.habitats.shine(sky.daylight);
      this.kit.survival.rest(seconds, this.lit(home));
      veil.toggleAttribute('data-down', false);
      this.resting = window.setTimeout(() => {
        this.resting = 0;
        veil.hidden = true;
        afterMenu(this.root, () => {
          services.clock.setPaused(false);
          services.bus.emit('engine:paused', { paused: false });
        });
        this.notify(
          this.lit(home)
            ? 'Rested. Worked sites have had time to recover.'
            : 'Rested, in the cold. The power is still out.',
        );
        services.bus.emit('save:requested', { reason: 'checkpoint' });
      }, VEIL_MS / 2);
    }, VEIL_MS + 700);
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
    this.feet[1] = camera.position.y - 1.5;
    this.feet[2] = camera.position.z;
    this.refreshIn -= dt;
    if (this.refreshIn <= 0) {
      this.refreshIn = 0.3;
      this.refreshAll(services);
    }
    if (!this.standing.size) {
      if (this.inside) this.shelter(services, null, false);
      return;
    }
    const eye: Vec3 = [camera.position.x, camera.position.y, camera.position.z];
    const room = kit.habitats.roomAt(eye);
    const lock = room && this.standing.get(room.home)?.locks.get(room.piece.id);
    this.shelter(services, room?.home ?? null, !lock?.flooded);
    if (room && !this.shown && kit.habitats.shape(room.piece).storey) {
      this.shown = true;
      const [jump = ''] = services.input.bindings().jump;
      this.notify(`Hold ${jump.replace(/^Key/, '')} and walk into the ladder to climb.`);
    }
    for (const entry of this.standing.values()) {
      this.supply(services, entry, dt);
      this.cycle(services, entry, eye, dt);
      const [x, , z] = entry.home.origin;
      const lively = Math.hypot(x - eye[0], z - eye[2]) < LIVELY;
      if (lively && entry.view.root.visible)
        entry.view.update(dt, services.clock.elapsed, {
          glow: entry.glow,
          inside: this.inside === entry.home,
          still: this.still(),
          lock: (piece) => entry.locks.get(piece.id),
          growth: (piece) => this.growth(entry.home, piece),
        });
    }
    this.mark(services);
    this.relabelIn -= dt;
    if (this.relabelIn <= 0) {
      this.relabelIn = 1;
      if (this.inside) this.interactions.relabel();
    }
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

  /** Follow each habitat's charge, and say so before it runs out rather than after. */
  private supply(services: GameServices, entry: Standing, dt: number): void {
    const { kit } = this;
    const { home } = entry;
    const { charge, capacity } = home.power;
    const lit = this.lit(home);
    const { made, used } = kit.habitats.flow(home);
    if (home.rationed ? charge > capacity * PLENTY : charge < capacity * LOW && made < used)
      kit.habitats.ration(home, !home.rationed);
    if (!lit || home.rationed) {
      // Nothing grows in the dark.
      for (const piece of home.pieces) {
        const key = growthKey(home, piece);
        const until = this.kit.resting.get(key);
        if (until !== undefined && until > services.clock.elapsed)
          this.kit.resting.set(key, until + dt);
      }
    }
    const glow: Glow = !lit ? 'out' : home.rationed ? 'low' : 'steady';
    if (glow === entry.glow) return;
    const before = entry.glow;
    entry.glow = glow;
    const [x, y, z] = home.origin;
    const close = Math.hypot(x - this.feet[0], z - this.feet[2]) < LIVELY;
    if (!close) return;
    const at: Vec3 = [x, y + 2, z];
    if (glow === 'out') {
      this.cue('power_out', at);
      this.notify(
        `Habitat power is out, and the air is going stale. ${
          kit.habitats.wet(home) ? 'Work the airlock by hand, or fit' : 'Fit'
        } a spare cell.`,
      );
    } else if (glow === 'low' && before === 'steady') {
      this.cue('power_low', at);
      this.notify('Habitat power is low. Everything but the air and one lamp is off to save it.');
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
        inDoorway: at(place.inner, 0.5, 1.1) || at(place.outer, 0.5, 1.1),
        near: { inner: at(place.inner, 2.3, 1.7), outer: at(place.outer, 2.6, 1.9) },
      });
      if (sound) {
        const spot = home.toWorld(piece.x, piece.y + 1.2, piece.z);
        this.cue(`lock_${sound}`, spot);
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
