import {
  Group,
  MathUtils,
  Mesh,
  Vector3,
  Matrix4,
  type BufferGeometry,
  type MeshBasicMaterial,
  type MeshLambertMaterial,
} from 'three';
import {
  SYSTEM_ORDER,
  audioCueId,
  entityId,
  type EntityId,
  type GameServices,
  type GameSystem,
  type InteractionVerb,
  type MovementMode,
  type NearPhoto,
  type Sight,
  type Unsubscribe,
  type Vec3,
} from '../contracts';
import { MENU } from '../core';
import { BEAT } from './bellows';
import type { Darkroom, Loan } from './darkroom';
import type { Expedition } from './expedition';
import type { Home } from './habitats';
import type { HomeView } from './habitat-view';
import { cardShape, HANGING, heldPaint, HOOK, hungPaint } from './photo-card';
import { frameOf, HUNG, type Photo } from './photos';
import { CARD } from './printed/photo';
import { WallShape, type Fit, type Panel } from './wall-shape';

/** Seconds until a print has all of its colours, and how far they are when it comes to the hand. */
const [GROWS, BEGUN] = [16, 0.42];
/** Seconds for which somebody looks at a print before they let it sink: a new one, and any other. */
const [ADMIRES, LOOKS] = [7, 3];
/** Metres from which one is hung up or taken down. */
const REACH = 2.9;
/** Metres beside the look that one still goes to on a locker, past its handles. */
const ASIDE = 0.42;
/** Metres round the eyes for which the walls are kept, and that they move before that is renewed. */
const [ROUND, MOVES] = [REACH + 0.7, 0.6];
/** Metres from a home at which its photos are fetched, and at which they are let go. */
const [NEAR, FAR] = [26, 34];
/** Seconds after a home was built on before its walls are looked at again. A room goes up in three. */
const SETTLES = 3.6;
/** Radians that a photo hangs askew at the most. Nobody has a level with them. */
const ASKEW = 0.028;
/** Nothing hangs closer to the next one than this, in parts of a card. */
const APART = 0.97;
/** Metres at which one can just be heard, and from which it is as loud as it gets. */
const HEARD = [2.4, 1.4] as const;
/** The cosine of how far to the side of their look it may be, and how much the one that is heard has over others. */
const [BESIDE, KEEPS] = [Math.cos((36 * Math.PI) / 180), 0.72];

const PLACE = entityId('photo_place');
const HANGS = entityId('photo_hanging');
/** The hands at the two sides of a card. */
const gripOf = (side: -1 | 1) =>
  new Matrix4()
    .makeRotationY(0.5 * side)
    .setPosition(side * (CARD.wide / 2 + 0.006), -0.075, -0.012);
const GRIPS = [gripOf(-1), gripOf(1)] as const;

/** How far it leans to one side. It is the same every time that it is seen. */
export const askew = (id: number): number => {
  const n = Math.sin(id * 127.1) * 43758.5453;
  return (n - Math.floor(n) - 0.5) * 2 * ASKEW;
};
/** The beat goes through everything that hangs loosely. Radians, so many seconds after it. */
export const swings = (since: number, id: number): number =>
  since < 3.4 ? 0.0105 * Math.exp(-1.5 * since) * Math.sin(since * (8.6 + (id % 5) * 0.37)) : 0;

interface Hanging {
  readonly mesh: Mesh<BufferGeometry, MeshBasicMaterial>;
  readonly loan: Loan;
  readonly rest: number;
}
interface Wall {
  readonly view: HomeView;
  readonly group: Group;
  readonly photos: Map<number, Hanging>;
}
interface Registrar {
  register(
    id: EntityId,
    verb: InteractionVerb,
    site?: {
      readonly position: Vec3;
      readonly radius: number;
      readonly aim?: number;
      readonly girth?: number;
      readonly first?: boolean;
    },
    label?: () => { readonly text: string; readonly blocked?: boolean; readonly name?: string },
  ): Unsubscribe;
  relabel(): void;
}

/** A place that the look is offered, which is there or not. */
class Offer {
  readonly position: [number, number, number] = [0, 0, 0];
  private release: Unsubscribe | null = null;
  constructor(
    private readonly interactions: Registrar,
    private readonly id: EntityId,
    private readonly label: Parameters<Registrar['register']>[3],
    /** Whether it comes before what it hangs on, such as a locker. */
    private readonly first: () => boolean = () => true,
  ) {}
  /** Where the look meets it. */
  show(at: Vec3 | null): void {
    if (!at) {
      this.release?.();
      this.release = null;
      return;
    }
    [this.position[0], this.position[1], this.position[2]] = at;
    const { position, first } = this;
    this.release ??= this.interactions.register(
      this.id,
      'use',
      {
        ...{ position, radius: REACH + 0.4, aim: 0, girth: HANGING.high / 2 },
        get first() {
          return first();
        },
      },
      this.label,
    );
  }
}

/**
 * Prints, from the moment that they are handed over: in both hands, where the picture comes up, and
 * then on the walls of any home, where they stay. Those that are neither here nor there lie in a
 * sleeve, which is a page of the jotter.
 */
export class PhotoWall implements GameSystem {
  readonly id = 'photo-wall';
  // Before the look is sorted out, because where a print would hang goes with the look.
  readonly order = SYSTEM_ORDER.gameplay - 2;
  private services: GameServices | null = null;
  private readonly off: Unsubscribe[] = [];
  private readonly walls = new Map<Home, Wall>();
  private readonly card = cardShape(true);
  /** When each of those that are not done yet came out of the machine. */
  private readonly born = new Map<number, { at: number; grown: { value: number } }>();
  private static readonly DONE = { value: 1 };

  /** What is in their hands, and those that wait behind it. */
  private held: { photo: Photo; loan: Loan; looks: number } | null = null;
  private queue: number[] = [];
  private readonly model = new Group();
  private readonly sheet: Mesh<BufferGeometry, MeshLambertMaterial>;
  private lift = 0;

  /** The walls round them, and where and of what those were taken. */
  private readonly shape = new WallShape();
  private panels: readonly Panel[] = [];
  private from: { home: Home; key: string; at: Vector3 } | null = null;
  private place: Fit | null = null;
  private ghost: Mesh<BufferGeometry, MeshBasicMaterial> | null = null;
  private seen: Photo | null = null;
  private heard: Photo | null = null;
  private readonly offers: { readonly put: Offer; readonly take: Offer };
  private check = Infinity;
  private stale = true;
  private readonly told = new Set<string>();
  private readonly eye = new Vector3();
  private readonly way = new Vector3();
  private readonly spot = new Vector3();

  constructor(
    private readonly root: HTMLElement,
    private readonly kit: Expedition,
    private readonly darkroom: Darkroom,
    interactions: Registrar,
    private readonly homes: {
      readonly here: () => Home | null;
      readonly viewOf: (home: Home) => HomeView | null;
      /** Whether this is a locker, by what its shape is known as. */
      readonly locker: (target: string) => boolean;
      readonly movement: () => MovementMode;
      readonly barred: () => boolean;
      readonly still: () => boolean;
      /** The photo that they stand before, with every frame, for what can be heard of it. */
      readonly before: (photo: NearPhoto | null) => void;
    },
  ) {
    this.sheet = new Mesh(cardShape(false), heldPaint(PhotoWall.DONE));
    this.sheet.name = 'print';
    this.sheet.position.y = HOOK;
    this.model.name = 'print-in-hand';
    this.model.add(this.sheet);
    this.offers = {
      put: new Offer(
        interactions,
        PLACE,
        () =>
          this.full
            ? { text: 'There is no room left on these walls', blocked: true }
            : { text: 'Hang it here' },
        () => !this.full,
      ),
      take: new Offer(interactions, HANGS, () => {
        const { seen } = this;
        const name = seen ? this.darkroom.title(seen) : '';
        return { text: `Take down ${name}`, name };
      }),
    };
  }

  init(services: GameServices): void {
    this.services = services;
    const { bus } = services;
    const { photos } = this.darkroom;
    this.off.push(
      photos.watch(() => {
        this.stale = true;
      }),
      bus.on('save:loaded', () => {
        this.born.clear();
        this.queue = [];
        this.drop();
        this.clear();
        this.check = SETTLES;
      }),
      bus.on('habitat:changed', () => {
        this.check = SETTLES;
      }),
      bus.on('interaction:performed', ({ target }) => {
        if (target === PLACE) this.hang();
        else if (target === HANGS && this.seen) this.fetch(this.seen);
      }),
    );
  }

  private get full(): boolean {
    const home = this.homes.here();
    return !!home && this.darkroom.photos.on(home.id).length >= HUNG;
  }

  // --------------------------------------------------------------------------- In the hands

  /** Straight out of the machine, with its colours still to come. */
  fresh(photo: Photo): void {
    const at = this.services?.clock.elapsed ?? 0;
    this.born.set(photo.id, { at, grown: { value: BEGUN } });
    this.carry(photo.id, ADMIRES);
  }

  /** Take one in hand and look at it. Whatever is there already comes after it. */
  carry(id: number, looks = LOOKS): void {
    const photo = this.darkroom.photos.get(id);
    if (!photo) return;
    this.queue = this.queue.filter((other) => other !== id);
    const { held } = this;
    if (held && held.photo.id !== id) this.queue.unshift(held.photo.id);
    held?.loan.give();
    const loan = this.darkroom.borrow(photo);
    this.held = { photo, loan, looks };
    this.kit.holdBoth('print');
    const { sheet } = this;
    sheet.material.dispose();
    sheet.material = heldPaint(this.grown(id));
    sheet.visible = false;
    void loan.texture.then((texture) => {
      if (this.held?.loan !== loan) return;
      sheet.material.map = texture;
      sheet.visible = true;
    });
    this.ghost?.material.dispose();
    this.ghost?.removeFromParent();
    this.ghost = null;
  }
  /** It goes into the sleeve with the others. */
  private drop(): void {
    this.held?.loan.give();
    this.held = null;
    this.ghost?.material.dispose();
    this.ghost?.removeFromParent();
    this.ghost = null;
    this.place = null;
    this.offers.put.show(null);
  }
  private grown(id: number): { value: number } {
    return this.born.get(id)?.grown ?? PhotoWall.DONE;
  }

  /** For the hands. Null while there is none in them. */
  get view(): { model: Group; load: number; charge: number; sight: Sight } | null {
    if (!this.held || !this.shown || !this.sheet.visible) return null;
    return {
      ...{ model: this.model, load: 0, charge: 1 },
      sight: {
        ...{ lift: this.lift, finder: [0, -0.03, 0], far: 0.56, grips: GRIPS, thick: 0.0168 },
        ...{ press: 1, wind: 0 },
      },
    };
  }
  private get shown(): boolean {
    return !this.homes.barred() && !this.root.querySelector(MENU);
  }

  private say(text: string): void {
    this.services?.bus.emit('ui:notification', { kind: 'system', text });
  }
  private play(cue: string, where: Vec3 | null = null): void {
    this.services?.bus.emit('audio:cue', { cue: audioCueId(cue), position: where });
  }

  private hang(): void {
    const { held, place, services } = this;
    const home = this.homes.here();
    if (!held || !place || !home || !services) return;
    const { photo } = held;
    const { at, out } = place;
    const hung = { home: home.id, at: at.toArray(), out: out.toArray() };
    if (!this.darkroom.photos.hang(photo.id, hung)) {
      this.play('denied');
      return;
    }
    this.play('photo_pin', home.toWorld(at.x, at.y, at.z));
    this.drop();
    services.bus.emit('save:requested', { reason: 'checkpoint' });
    const next = this.queue.shift();
    if (next === undefined) this.kit.holdBoth(null);
    else this.carry(next, 0);
  }
  private fetch(photo: Photo): void {
    if (!this.darkroom.photos.takeDown(photo.id)) return;
    this.play('photo_paper');
    this.carry(photo.id);
    this.services?.bus.emit('save:requested', { reason: 'checkpoint' });
  }

  private hold(dt: number): void {
    const { kit, held, homes } = this;
    if (!held) {
      if (kit.inBoth === 'print') kit.holdBoth(null);
      return;
    }
    const mode = homes.movement();
    const away = mode === 'swimming' || mode === 'diving' || mode === 'piloting';
    if (away && kit.inBoth === 'print') kit.holdBoth(null);
    if (kit.inBoth !== 'print' || !this.darkroom.photos.get(held.photo.id)) {
      this.queue = [];
      this.drop();
      this.play('photo_paper');
      if (!this.told.has('sleeve')) this.say('It is in your sleeve. The jotter has them all.');
      this.told.add('sleeve');
      return;
    }
    if (this.shown) held.looks -= dt;
    // Before a wall it is the wall that they look at.
    const up = held.looks > 0 && !this.place;
    this.lift = homes.still()
      ? Number(up)
      : MathUtils.clamp(this.lift + (up ? dt / 0.5 : -dt / 0.45), 0, 1);
  }

  // --------------------------------------------------------------------------- On the walls

  private clear(): void {
    for (const home of [...this.walls.keys()]) this.strip(home);
    this.from = null;
  }
  private strip(home: Home): void {
    const wall = this.walls.get(home);
    if (!wall) return;
    this.walls.delete(home);
    this.services?.render.remove(wall.group);
    for (const { mesh, loan } of wall.photos.values()) {
      mesh.material.dispose();
      loan.give();
    }
  }

  /** Every home that is close enough to be looked into has its photos up. */
  private furnish({ render }: GameServices): void {
    const { photos } = this.darkroom;
    const { camera } = render;
    for (const home of this.walls.keys())
      if (this.homes.viewOf(home) !== this.walls.get(home)?.view) this.strip(home);
    for (const home of this.kit.habitats.homes) {
      const [x, y, z] = home.origin;
      const far = camera.position.distanceTo(this.spot.set(x, y, z));
      const wall = this.walls.get(home);
      const view = this.homes.viewOf(home);
      const mine = photos.on(home.id);
      if (!view || !mine.length || far > (wall ? FAR : NEAR)) {
        if (wall) this.strip(home);
        continue;
      }
      if (wall && !this.stale) continue;
      const one = wall ?? { view, group: new Group(), photos: new Map<number, Hanging>() };
      if (!wall) {
        one.group.name = `photos-${String(home.id)}`;
        one.group.position.set(x, y, z);
        one.group.rotation.y = home.heading;
        render.add(one.group, 'world');
        this.walls.set(home, one);
      }
      for (const [id, { mesh, loan }] of one.photos) {
        if (mine.some((photo) => photo.id === id)) continue;
        mesh.removeFromParent();
        mesh.material.dispose();
        loan.give();
        one.photos.delete(id);
      }
      for (const photo of mine) if (!one.photos.has(photo.id)) this.put(one, photo);
    }
    this.stale = false;
  }

  private put({ group, photos, view }: Wall, photo: Photo): void {
    const { hung, id } = photo;
    if (!hung) return;
    const loan = this.darkroom.borrow(photo);
    const mesh: Hanging['mesh'] = new Mesh(this.card);
    mesh.name = 'photo';
    mesh.visible = false;
    const rest = askew(id);
    photos.set(id, { mesh, loan, rest });
    settle(mesh, hung.at, hung.out, rest);
    void loan.texture.then((texture) => {
      if (!texture || photos.get(id)?.loan !== loan) return;
      mesh.material = hungPaint(texture, view.room, this.grown(id));
      mesh.visible = true;
      group.add(mesh);
    });
  }

  /** Something was built on or taken away. What has no wall behind it any more comes down. */
  private inspect(): void {
    const { photos } = this.darkroom;
    const { homes } = this.kit.habitats;
    let fell = 0;
    for (const photo of [...photos.all]) {
      const { hung } = photo;
      if (!hung) continue;
      const home = homes.find(({ id }) => id === hung.home);
      const view = home && this.homes.viewOf(home);
      // Whatever is too far away to be drawn has not been changed either.
      if (home && !view) continue;
      if (view) {
        const place = { at: new Vector3(...hung.at), out: new Vector3(...hung.out) };
        this.shape.gather(view.panels(), place.at, 0.3);
        if (this.shape.holds(place)) continue;
      }
      photos.takeDown(photo.id);
      fell++;
    }
    this.from = null;
    if (!fell) return;
    this.say(
      fell === 1
        ? 'A photo has lost its wall. It is in your sleeve.'
        : `${String(fell)} photos have lost their wall. They are in your sleeve.`,
    );
  }

  /** What their look is on: a print, or a place for the one in their hands. */
  private look({ render, physics }: GameServices): void {
    const { eye, way, offers } = this;
    const home = this.shown ? this.homes.here() : null;
    const view = home && this.homes.viewOf(home);
    let place: Fit | null = null;
    let seen: { photo: Photo; met: Vector3 } | null = null;
    if (home && view) {
      render.camera.getWorldPosition(eye);
      render.camera.getWorldDirection(way);
      const from = new Vector3(...home.toLocal(eye.toArray()));
      const to = new Vector3(...home.toLocal(eye.clone().add(way).toArray()));
      const local = to.sub(from).normalize();
      if (this.held) place = this.aim(physics, home, view, from, local);
      else seen = this.under(home, from, local);
    }
    const photo = seen?.photo ?? null;
    if (photo !== this.seen) {
      this.seen = photo;
      this.root.toggleAttribute('data-at-photo', !!photo);
      offers.take.show(null);
    }
    offers.take.show(home && seen ? home.toWorld(...seen.met.toArray()) : null);
    this.place = place;
    offers.put.show(home && place ? home.toWorld(...place.met.toArray()) : null);
    this.shine(home, view);
  }

  /** The print that the look goes through, and where. */
  private under(home: Home, from: Vector3, way: Vector3): { photo: Photo; met: Vector3 } | null {
    let [best, least]: [Photo | null, number] = [null, REACH];
    const { spot } = this;
    for (const photo of this.darkroom.photos.on(home.id)) {
      const { hung } = photo;
      if (!hung) continue;
      const { right, up } = frameOf(hung.out);
      const [x, y, z] = hung.at;
      const facing = way.x * hung.out[0] + way.y * hung.out[1] + way.z * hung.out[2];
      if (facing > -0.1) continue;
      spot.set(x - from.x, y - from.y, z - from.z);
      const t = (spot.x * hung.out[0] + spot.y * hung.out[1] + spot.z * hung.out[2]) / facing;
      if (t <= 0 || t >= least) continue;
      spot.set(way.x * t - spot.x, way.y * t - spot.y, way.z * t - spot.z);
      const across = spot.x * right[0] + spot.y * right[1] + spot.z * right[2];
      const high = spot.x * up[0] + spot.y * up[1] + spot.z * up[2];
      if (Math.abs(across) > HANGING.wide / 2 || Math.abs(high) > HANGING.high / 2) continue;
      [best, least] = [photo, t];
    }
    return best && { photo: best, met: from.clone().addScaledVector(way, least) };
  }

  /** The print that they stand before, for its sound. It need not be in the very middle of the look. */
  private listen({ render, physics }: GameServices): void {
    const { eye, way, spot } = this;
    const home = this.homes.barred() ? null : this.homes.here();
    let [best, least]: [Photo | null, number] = [null, Infinity];
    let from: Vec3 = [0, 0, 0];
    render.camera.getWorldPosition(eye);
    render.camera.getWorldDirection(way);
    for (const photo of home ? this.darkroom.photos.on(home.id) : []) {
      const { hung } = photo;
      if (!home || !hung) continue;
      spot.set(...home.toWorld(...hung.at));
      const toward = spot.sub(eye);
      const far = toward.length();
      if (far > HEARD[0]) continue;
      const straight = toward.dot(way) / (far || 1);
      if (straight < BESIDE) continue;
      const kept = photo.id === this.heard?.id;
      const much = far * (2 - straight) * (kept ? KEEPS : 1);
      if (much >= least) continue;
      // From behind its wall nobody can see it either.
      const [x, y, z] = home.toLocal(eye.toArray());
      const [[ax, ay, az], [ox, oy, oz]] = [hung.at, hung.out];
      if ((x - ax) * ox + (y - ay) * oy + (z - az) * oz < 0.1) continue;
      [best, least, from] = [photo, much, toward.toArray()];
    }
    if (best && best.id !== this.heard?.id) {
      const far = Math.max(0.01, Math.hypot(...from) - 0.3);
      const toward = spot
        .set(...from)
        .normalize()
        .toArray();
      if (physics.raycast(eye.toArray(), toward, far, ['static'])) best = null;
    }
    this.heard = best;
    const far = Math.hypot(...from);
    const near = 1 - MathUtils.smoothstep(far, HEARD[1], HEARD[0]);
    const { photos } = this.darkroom;
    this.homes.before(best && { name: best.picture, sound: () => photos.sound(best), from, near });
  }

  private aim(
    physics: GameServices['physics'],
    home: Home,
    view: HomeView,
    from: Vector3,
    way: Vector3,
  ): Fit | null {
    const key = view.root.children.map(({ uuid }) => uuid).join('');
    const { from: last, eye } = this;
    if (last?.home !== home || last.key !== key) this.panels = view.panels();
    if (last?.home !== home || last.key !== key || last.at.distanceTo(from) > MOVES) {
      this.shape.gather(this.panels, from, ROUND);
      this.from = { home, key, at: from.clone() };
    }
    const solid = physics.raycast(eye.toArray(), this.way.toArray(), REACH, ['static', 'dynamic']);
    const locker = solid?.userData && this.homes.locker(solid.userData) ? solid : null;
    const size = [HANGING.wide, HANGING.high] as const;
    let place: Fit | null;
    if (locker) {
      const [x, y, z] = locker.normal;
      const front = new Vector3(...home.toLocal([eye.x + x, eye.y + y, eye.z + z])).sub(from);
      place = this.shape.fit(from, way, REACH, size, ASIDE, front.normalize());
    } else place = this.shape.fit(from, way, REACH, size);
    if (!place) return null;
    // Nobody hangs one behind a table, or on top of another.
    const far = place.met.distanceTo(from);
    if (solid && solid.distance < far - 0.3) return null;
    const { right, up } = frameOf(place.out.toArray());
    for (const { hung } of this.darkroom.photos.on(home.id)) {
      if (!hung) continue;
      const off = this.spot.set(...hung.at).sub(place.at);
      if (Math.abs(off.dot(place.out)) > 0.12) continue;
      const across = off.x * right[0] + off.y * right[1] + off.z * right[2];
      const high = off.x * up[0] + off.y * up[1] + off.z * up[2];
      if (Math.abs(across) < HANGING.wide * APART && Math.abs(high) < HANGING.high * APART)
        return null;
    }
    return place;
  }

  /** The print as it would hang there, half there itself. */
  private shine(home: Home | null, view: HomeView | null): void {
    const { held, place, services } = this;
    const show = !!held && !!place && !!home && !!view && !this.full;
    if (!show) {
      if (this.ghost) this.ghost.visible = false;
      return;
    }
    if (!this.ghost) {
      const { map } = this.sheet.material;
      if (!map) return;
      const paint = hungPaint(
        map,
        { ...view.room, color: view.room.color.clone() },
        PhotoWall.DONE,
      );
      paint.opacity = 0.55;
      paint.depthWrite = false;
      this.ghost = new Mesh(this.card, paint);
      this.ghost.name = 'photo-place';
      services?.render.add(this.ghost, 'world');
    }
    const { ghost } = this;
    ghost.visible = true;
    settle(ghost, place.at.toArray(), place.out.toArray(), askew(held.photo.id));
    ghost.position.set(...home.toWorld(...ghost.position.toArray()));
    ghost.quaternion.premultiply(view.root.quaternion);
  }

  update(dt: number): void {
    const { services, darkroom } = this;
    if (!services || services.clock.paused) return;
    const now = services.clock.elapsed;
    for (const [id, { at, grown }] of this.born) {
      grown.value = MathUtils.clamp(BEGUN + ((now - at) / GROWS) * (1 - BEGUN), 0, 1);
      if (grown.value === 1) this.born.delete(id);
    }
    if (this.check !== Infinity) {
      this.check -= dt;
      if (this.check <= 0) {
        this.check = Infinity;
        this.inspect();
      }
    }
    this.listen(services);
    if (!darkroom.photos.all.length && !this.walls.size) return;
    this.furnish(services);
    this.look(services);
    this.hold(dt);
    const here = this.homes.here();
    const wall = here && this.walls.get(here);
    if (!wall || this.homes.still()) return;
    const since = now % BEAT;
    for (const [id, { mesh, rest }] of wall.photos) lean(mesh, rest + swings(since, id));
  }

  dispose(): void {
    this.root.removeAttribute('data-at-photo');
    this.homes.before(null);
    for (const stop of this.off.splice(0)) stop();
    this.offers.put.show(null);
    this.offers.take.show(null);
    this.drop();
    this.clear();
    this.card.dispose();
    this.sheet.geometry.dispose();
    this.sheet.material.dispose();
    this.services = null;
  }
}

const leaning = new WeakMap<Mesh, number>();
const lean = (mesh: Mesh, turned: number): void => {
  const before = leaning.get(mesh) ?? 0;
  if (turned === before) return;
  mesh.rotateZ(turned - before);
  leaning.set(mesh, turned);
};
const basis = new Matrix4();
const [across, over, forth] = [new Vector3(), new Vector3(), new Vector3()];

/** Hang something with its middle at a place on a wall, from the magnet at its head. */
function settle(mesh: Mesh, at: Vec3, out: Vec3, turned: number): void {
  const { right, up } = frameOf(out);
  basis.makeBasis(across.set(...right), over.set(...up), forth.set(...out));
  mesh.quaternion.setFromRotationMatrix(basis);
  mesh.position.set(...at).addScaledVector(over, HOOK * HANGING.scale);
  mesh.scale.setScalar(HANGING.scale);
  mesh.rotateZ(turned);
  leaning.set(mesh, turned);
}
