import {
  AdditiveBlending,
  Color,
  DataTexture,
  Group,
  LinearFilter,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  RGBAFormat,
  Sprite,
  SpriteMaterial,
  Vector3,
  type BufferGeometry,
} from 'three';
import {
  SYSTEM_ORDER,
  audioCueId,
  entityId,
  type EntityId,
  type GameServices,
  type GameSystem,
  type InteractionVerb,
  type ItemDefinition,
  type Unsubscribe,
  type Vec3,
} from '../contracts';
import type { Expedition } from './expedition';
import { Forge } from './forge';

type Kind = NonNullable<NonNullable<ItemDefinition['use']>['lure']>;
type Spot = [number, number, number];

/** Seconds that one runs for, and how many can be out at once. */
const RUNS = 300;
const MOST = 4;
/** It can still be picked up and used again while it has this many seconds left. */
const FRESH = 200;
const DIMS = 25;
/** Seconds between two rounds of a thumper. */
const ROUND = 4.2;
/** Metres from which an animal takes an interest. Sound goes further than light. */
const REACH: Readonly<Record<Kind, number>> = { light: 12, hum: 26 };

const models: Readonly<Record<Kind, () => BufferGeometry>> = {
  // A caged bulb with a weight on a short cord. The bulb is drawn apart from it.
  light: () =>
    new Forge(0.3)
      .tube(0x43545c, 0.1, 0.12, 0.07, 10, { at: [0, 0.035, 0] })
      .tube(0xd9b35a, 0.03, 0.03, 0.12, 6, { at: [0, 0.12, 0] })
      .hoop(0xb9c4c8, 0.105, 0.011, 12, { at: [0, 0.29, 0] })
      .hoop(0xb9c4c8, 0.105, 0.011, 12, { at: [0, 0.29, 0], turn: [0, Math.PI / 2, 0] })
      .tube(0x43545c, 0.02, 0.05, 0.05, 8, { at: [0, 0.41, 0] })
      .build(0.2),
  // A squat drum on three pegs, with a pale skin stretched over the top.
  hum: () => {
    const drum = new Forge(0.3)
      .tube(0x8b4f2f, 0.17, 0.2, 0.2, 12, { at: [0, 0.2, 0] })
      .tube(0xe6d3a4, 0.15, 0.17, 0.03, 12, { at: [0, 0.31, 0] })
      .hoop(0x3a4a52, 0.185, 0.016, 14, { at: [0, 0.29, 0], turn: [Math.PI / 2, 0, 0] })
      .hoop(0x3a4a52, 0.2, 0.016, 14, { at: [0, 0.12, 0], turn: [Math.PI / 2, 0, 0] });
    for (let i = 0; i < 3; i++) {
      const turn = (i * Math.PI * 2) / 3;
      drum.box(0x3a4a52, [0.04, 0.14, 0.04], {
        at: [Math.sin(turn) * 0.17, 0.06, Math.cos(turn) * 0.17],
      });
    }
    return drum.build(0.2);
  },
};

interface Decoy {
  readonly kind: Kind;
  readonly item: string;
  readonly id: EntityId;
  readonly position: Spot;
  readonly place: Group;
  readonly shine: Mesh<BufferGeometry, MeshBasicMaterial>;
  readonly halo: Sprite | null;
  readonly wet: boolean;
  /** Where it comes to rest. */
  readonly rest: number;
  fall: number;
  left: number;
  round: number;
  readonly release: Unsubscribe;
}

interface Registrar {
  register(
    id: EntityId,
    verb: InteractionVerb,
    site?: { readonly position: Vec3; readonly radius: number; readonly aim?: number },
    label?: () => { readonly text: string; readonly blocked?: boolean },
  ): Unsubscribe;
}

/** A soft round glow, brightest in the middle. */
export function haze(): DataTexture {
  const wide = 32;
  const data = new Uint8Array(wide * wide * 4);
  for (let i = 0; i < wide * wide; i++) {
    const x = ((i % wide) + 0.5) / (wide / 2) - 1;
    const y = (Math.floor(i / wide) + 0.5) / (wide / 2) - 1;
    const level = Math.max(0, 1 - Math.hypot(x, y)) ** 2.4;
    data.fill(255 * level, i * 4, i * 4 + 4);
  }
  const map = new DataTexture(data, wide, wide, RGBAFormat);
  map.magFilter = map.minFilter = LinearFilter;
  map.needsUpdate = true;
  return map;
}

/**
 * Lamps and thumpers left in place to be noticed instead of whoever left them. They harm nothing,
 * run down on their own, and can be picked up again while they are fresh.
 */
export class Decoys implements GameSystem {
  readonly id = 'decoys';
  readonly order = SYSTEM_ORDER.gameplay - 6;
  /** What animals find: how far off each one is worth going to see. */
  readonly lures: { readonly kind: Kind; readonly position: Vec3; readonly reach: number }[] = [];
  /** The light that they give, for anybody that likes light or keeps out of it. */
  readonly lamps: { readonly position: Vec3; readonly metres: number; readonly size: number }[] =
    [];
  private readonly out: Decoy[] = [];
  private readonly shapes = new Map<Kind, BufferGeometry>();
  private readonly shell = new MeshLambertMaterial({ vertexColors: true });
  private readonly bulb = new Forge(0).rock(0xffffff, 0.07, {}, 2).build(0.001);
  private readonly skin = new Forge(0).tube(0xffffff, 0.1, 0.1, 0.012, 14).build(0.001);
  private readonly haze = haze();
  private readonly colour = new Color();
  private readonly gaze = new Vector3();
  private readonly off: Unsubscribe[] = [];
  private services: GameServices | null = null;
  private made = 0;

  constructor(
    private readonly kit: Expedition,
    private readonly interactions: Registrar,
    /** Somewhere that nothing can be put down: at the controls, or indoors. */
    private readonly refuses: () => string | null,
    private readonly still: () => boolean,
  ) {}

  init(services: GameServices): void {
    if (this.services) throw new Error('Decoys already active');
    this.services = services;
    this.off.push(
      services.bus.on('interaction:performed', ({ target }) => {
        const one = this.out.find(({ id }) => id === target);
        if (one) this.recover(services, one);
      }),
      services.bus.on('save:loaded', () => {
        for (const one of this.out.splice(0)) this.lift(services, one);
        this.list();
      }),
    );
  }

  /** Put one down in front of the explorer. Returns why not, if it cannot be done. */
  drop(item: string, kind: Kind): string | null {
    const { services } = this;
    if (!services) return 'That cannot be used here.';
    const refusal = this.refuses();
    if (refusal) return refusal;
    if (this.out.length >= MOST) return 'You have enough of them out already. Pick one up first.';
    const { render, world, physics, bus } = services;
    const eye = render.camera.position;
    render.camera.getWorldDirection(this.gaze).setY(0);
    if (this.gaze.lengthSq() < 0.01) this.gaze.set(0, 0, -1);
    this.gaze.normalize();
    const way: Vec3 = [this.gaze.x, 0, this.gaze.z];
    const from: Vec3 = [eye.x, eye.y - 0.4, eye.z];
    // No further than the first thing in the way.
    const wall = physics.raycast(from, way, 2.4, ['terrain', 'static']);
    const far = Math.min(1.9, (wall?.distance ?? 2.4) - 0.35);
    if (far < 0.4) return 'There is no room for it there.';
    const position: Spot = [eye.x + way[0] * far, from[1], eye.z + way[2] * far];
    const below = physics.raycast(position, [0, -1, 0], 60, ['terrain', 'static']);
    const bed = below ? position[1] - below.distance : world.heightAt(position[0], position[2]);
    if (bed === null) return 'There is no ground to put it on.';
    const wet = world.sampleWater(position).submerged;
    // The lamp hangs in the water on its cord. Everything else goes to the bottom.
    const rest = wet && kind === 'light' ? Math.min(position[1], bed + 1.1) : bed;
    this.raise(services, { item, kind, position, rest, wet });
    this.list();
    bus.emit('audio:cue', { cue: audioCueId(`lure_${kind}`), position });
    return null;
  }

  private raise(
    services: GameServices,
    {
      item,
      kind,
      position,
      rest,
      wet,
    }: { item: string; kind: Kind; position: Spot; rest: number; wet: boolean },
  ): void {
    let body = this.shapes.get(kind);
    if (!body) this.shapes.set(kind, (body = models[kind]()));
    const place = new Group();
    place.name = `decoy-${kind}`;
    const shine = new Mesh(
      kind === 'light' ? this.bulb : this.skin,
      new MeshBasicMaterial({ fog: false }),
    );
    shine.position.y = kind === 'light' ? 0.29 : 0.33;
    const halo =
      kind === 'light'
        ? new Sprite(
            new SpriteMaterial({
              map: this.haze,
              blending: AdditiveBlending,
              depthWrite: false,
              transparent: true,
              fog: false,
            }),
          )
        : null;
    place.add(new Mesh(body, this.shell), shine);
    if (halo) {
      halo.position.y = 0.29;
      halo.scale.setScalar(2.6);
      place.add(halo);
    }
    place.position.set(...position);
    place.rotation.y = position[0] * 2.3;
    services.render.add(place, 'world');
    const id = entityId(`decoy_${String(this.made++)}`);
    const one: Decoy = {
      ...{ kind, item, id, position, place, shine, halo, wet, rest },
      ...{ fall: 0, left: RUNS, round: 0.8 },
      release: this.interactions.register(id, 'use', { position, radius: 2.6, aim: 0.3 }, () =>
        one.left > FRESH
          ? { text: kind === 'light' ? 'Pick up the decoy lamp' : 'Pick up the decoy drum' }
          : { text: 'Switch it off. It is nearly spent.' },
      ),
    };
    this.out.push(one);
  }

  private recover(services: GameServices, one: Decoy): void {
    if (one.left > FRESH && !this.kit.reclaim([{ item: one.item, count: 1 }])) {
      services.bus.emit('ui:notification', { kind: 'system', text: 'There is no room for it.' });
      return;
    }
    this.out.splice(this.out.indexOf(one), 1);
    this.lift(services, one);
    this.list();
  }

  private lift({ render }: GameServices, one: Decoy): void {
    one.release();
    render.remove(one.place);
    one.shine.material.dispose();
    one.halo?.material.dispose();
  }

  /** Only what is still running is worth anybody's attention. */
  private list(): void {
    this.lures.length = this.lamps.length = 0;
    for (const { kind, position, left } of this.out) {
      if (left < 6) continue;
      this.lures.push({ kind, position, reach: REACH[kind] });
      if (kind === 'light') this.lamps.push({ position, metres: 9, size: 0.15 });
    }
  }

  update(dt: number): void {
    const { services } = this;
    if (!services || services.clock.paused || !this.out.length) return;
    const still = this.still();
    for (const one of [...this.out]) {
      const before = one.left;
      one.left -= dt;
      const { position, place } = one;
      if (position[1] > one.rest) {
        one.fall = one.wet ? Math.min(1.1, one.fall + 2.4 * dt) : one.fall + 14 * dt;
        position[1] = Math.max(one.rest, position[1] - one.fall * dt);
      }
      const { elapsed } = services.clock;
      const sway = one.wet && one.kind === 'light' && !still ? 0.05 * Math.sin(elapsed * 0.9) : 0;
      place.position.set(position[0], position[1] + sway, position[2]);
      place.rotation.z = sway * 2;

      const life = Math.max(0, Math.min(1, one.left / DIMS));
      one.round -= dt;
      if (one.kind === 'hum' && one.round <= 0 && life > 0) {
        one.round = ROUND;
        services.bus.emit('audio:cue', { cue: audioCueId('lure_hum_on'), position });
      }
      // The drum shows each beat as well as sounding it.
      const beat = one.kind === 'light' ? 1 : Math.max(0, one.round - ROUND + 1.6) / 1.6;
      const level = life * (one.kind === 'light' ? 1 : 0.25 + 0.75 * (still ? 0.5 : beat));
      this.colour.set(one.kind === 'light' ? 0xffd98a : 0xff9a5c);
      one.shine.material.color.copy(this.colour).multiplyScalar(0.12 + 1.3 * level);
      one.halo?.material.color.copy(this.colour).multiplyScalar(0.55 * level);
      // Spent, it goes down into the silt, and there is nothing left to tidy up.
      if (one.left < 0) place.position.y += one.left * 0.2;
      if (one.left < -3) {
        this.out.splice(this.out.indexOf(one), 1);
        this.lift(services, one);
      }
      if ((before >= 6 && one.left < 6) || one.left < -3) this.list();
    }
  }

  dispose(): void {
    const { services } = this;
    if (!services) return;
    for (const off of this.off.splice(0).reverse()) off();
    for (const one of this.out.splice(0)) this.lift(services, one);
    this.list();
    for (const shape of this.shapes.values()) shape.dispose();
    this.shapes.clear();
    this.bulb.dispose();
    this.skin.dispose();
    this.shell.dispose();
    this.haze.dispose();
    this.services = null;
  }
}
