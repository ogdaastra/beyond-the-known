import { Group, Mesh, Vector3 } from 'three';
import { z } from 'zod';
import {
  SYSTEM_ORDER,
  audioCueId,
  entityId,
  type EntityId,
  type GameServices,
  type GameSystem,
  type InteractionVerb,
  type SaveSectionProvider,
  type Unsubscribe,
  type Vec3,
} from '../contracts';
import { Bubbles } from './bubbles';
import type { Expedition } from './expedition';
import type { DrawnName } from './printed/held';
import { BAG } from './printed/squeezebox';
import { setDown, sink, type Spot } from './set-down';

/** Seconds between two beats of the ground. Everything on this planet that keeps time keeps this. */
export const BEAT = 12;
/** How many can stand about at once. */
export const MOST = 3;
/** Metres of water over it down to which it fills, and at which it is held shut. */
export const [FULL, SHUT] = [12, 25];
/** It has to be covered, or there is only a wheeze. */
const COVERED = 1;
/** What is left of a breath at the deepest place where it still works. */
const LEAST = 0.25;
/** The part of all their air that one breath from it is. Not quite what the wait for it costs. */
export const BREATH = 0.45;
/** Metres round the horn, and over and under it, in which somebody gets the air. */
const [ROUND, OVER, UNDER] = [1.7, 4, 0.9];
/** Seconds in which the lid comes down, and the bag has filled again. */
const [DOWN, FILLED] = [0.32, 8.5];
/** How flat the bag is when the lid is down. */
const FLAT = 0.3;
/** Metres for one unit of the drawing, and from the sea bed to the horn. */
const SIZE = 0.052;
const HORN = (BAG.top + 4) * SIZE;
const VIEW = 70;

/** Which beat it is, counted from the first. */
export const beatOf = (seconds: number): number => Math.floor(seconds / BEAT);

/** How full the bag is so many seconds after a beat, from `FLAT` to 1. */
export function fill(since: number): number {
  if (since < DOWN) return 1 - (1 - FLAT) * (since / DOWN) ** 2;
  const t = Math.min(1, (since - DOWN) / FILLED);
  return FLAT + (1 - FLAT) * t * t * (3 - 2 * t);
}

/** The part of all their air that somebody gets from one under so many metres of water. */
export function breathAt(depth: number): number {
  if (depth < COVERED || depth > SHUT) return 0;
  const past = Math.max(0, depth - FULL) / (SHUT - FULL);
  return BREATH * (1 - (1 - LEAST) * past);
}

const saveSchema = z.object({
  at: z
    .array(z.tuple([z.number(), z.number(), z.number()]))
    .max(MOST)
    .default([]),
});
type BellowsSave = z.infer<typeof saveSchema>;

interface Registrar {
  register(
    id: EntityId,
    verb: InteractionVerb,
    site?: { readonly position: Vec3; readonly radius: number; readonly aim?: number },
    label?: () => { readonly text: string; readonly blocked?: boolean },
  ): Unsubscribe;
}

interface Box {
  readonly position: Spot;
  readonly rest: number;
  readonly wet: true;
  readonly id: EntityId;
  readonly place: Group;
  readonly foot: Mesh;
  readonly bag: Mesh;
  readonly lid: Mesh;
  readonly release: Unsubscribe;
  fall: number;
}

/**
 * Squeezeboxes: bags of air on the sea bed that the beat in the ground presses empty. Whoever is over
 * one at that moment gets a breath. They stand where they were put until somebody takes them away.
 */
export class Bellows implements GameSystem {
  readonly id = 'bellows';
  readonly order = SYSTEM_ORDER.gameplay - 6;
  readonly out: Box[] = [];
  private services: GameServices | null = null;
  private air: Bubbles | null = null;
  private readonly off: Unsubscribe[] = [];
  private readonly spot = new Vector3();
  private readonly push = new Vector3();
  /** The beat that was last. Null until the clock has been looked at. */
  private last: number | null = null;
  private made = 0;
  private told = false;
  private heard = false;

  constructor(
    private readonly kit: Expedition,
    private readonly interactions: Registrar,
    /** Why it can be neither put down nor breathed from: at the controls, or indoors. */
    private readonly refuses: () => string | null,
    /** False if they have all the air that they can hold. */
    private readonly breathe: (share: number) => boolean,
    private readonly still: () => boolean,
    /** Its parts, which are drawn beside the game and may take a moment to come. */
    private readonly part: (name: DrawnName) => Pick<Mesh, 'geometry' | 'material'> | undefined,
    private readonly item = 'itm_squeezebox',
  ) {}

  init(services: GameServices): void {
    if (this.services) throw new Error('Bellows already active');
    this.services = services;
    this.air = new Bubbles(services.render, 140, 'squeezebox-air');
    this.off.push(
      services.bus.on('interaction:performed', ({ target }) => {
        const one = this.out.find(({ id }) => id === target);
        if (one) this.recover(services, one);
      }),
    );
  }

  /** Stand one in front of the explorer. Returns why not, if it cannot be done. */
  stand(): string | null {
    const { services } = this;
    if (!services) return 'That cannot be used here.';
    const refusal = this.refuses();
    if (refusal) return refusal;
    if (this.out.length >= MOST) return 'You have three of them out already. Pick one up first.';
    const spot = setDown(services);
    if (typeof spot === 'string') return spot;
    const { position, bed } = spot;
    const depth = this.over(services, [position[0], bed, position[2]]);
    if (depth < COVERED) return 'It has to stand under water.';
    if (depth > SHUT) return 'Too deep. The water would hold it shut.';
    this.raise(services, position, bed);
    const { bus } = services;
    bus.emit('audio:cue', { cue: audioCueId('squeezebox_down'), position });
    if (!this.told)
      bus.emit('ui:notification', {
        kind: 'system',
        text: 'It gives one breath on every beat. Be over the horn when the ground thumps.',
      });
    this.told = true;
    return null;
  }

  /** Metres of water over a place on the bed. */
  private over({ world }: GameServices, [x, y, z]: Vec3): number {
    const { surfaceY, submerged } = world.sampleWater([x, y + 0.3, z], true);
    return submerged && surfaceY !== null ? surfaceY - y : 0;
  }

  private raise(services: GameServices, position: Spot, rest: number): void {
    const place = new Group();
    place.name = 'squeezebox';
    const [foot, bag, lid] = [new Mesh(), new Mesh(), new Mesh()];
    bag.position.y = BAG.foot;
    lid.position.y = BAG.top;
    place.add(foot, bag, lid);
    place.scale.setScalar(SIZE);
    place.position.set(...position);
    place.rotation.y = position[0] * 2.3;
    services.render.add(place, 'world');
    const id = entityId(`squeezebox_${String(this.made++)}`);
    this.out.push({
      ...{ position, rest, wet: true, id, place, foot, bag, lid, fall: 0 },
      release: this.interactions.register(id, 'use', { position, radius: 2.6, aim: 0.35 }, () => ({
        text: 'Pick up the squeezebox',
      })),
    });
  }

  private recover(services: GameServices, one: Box): void {
    if (!this.kit.reclaim([{ item: this.item, count: 1 }])) {
      services.bus.emit('ui:notification', { kind: 'answer', text: 'There is no room for it.' });
      return;
    }
    this.lift(services, one);
  }

  private lift({ render }: GameServices, one: Box): void {
    one.release();
    render.remove(one.place);
    this.out.splice(this.out.indexOf(one), 1);
  }

  update(dt: number): void {
    const { services, air } = this;
    if (!services || !air || services.clock.paused) return;
    const { elapsed } = services.clock;
    const beat = beatOf(elapsed);
    // Only a beat that has just been. A save that is loaded, or a night slept through, brings none.
    const struck = this.last !== null && beat === this.last + 1;
    this.last = beat;
    if (!this.out.length) {
      air.update(dt);
      return;
    }
    const { position: eye } = services.render.camera;
    const surface = services.world.sampleWater([eye.x, eye.y, eye.z]).surfaceY ?? Infinity;
    air.update(dt, surface);
    const swing = this.still() ? 0.35 : 1;
    const full = 1 - (1 - fill(elapsed - beat * BEAT)) * swing;
    for (const one of this.out) {
      const { position, place, bag, lid } = one;
      sink(one, dt);
      const [x, y, z] = position;
      const far = Math.hypot(x - eye.x, y - eye.y, z - eye.z);
      place.visible = far < VIEW && this.dress(one);
      place.position.set(x, y, z);
      const stands = y <= one.rest;
      bag.scale.y = stands ? full : 1;
      lid.position.y = BAG.foot + (BAG.top - BAG.foot) * bag.scale.y;
      if (struck && stands && far < VIEW) this.squeeze(services, air, one, eye);
    }
  }

  /** Gives it its shapes, once there are any. */
  private dress({ foot, bag, lid }: Box): boolean {
    const parts = [foot, bag, lid] as const;
    return (['squeeze-foot', 'squeeze-bag', 'squeeze-lid'] as const).every((name, i) => {
      const [mesh, drawn] = [parts[i], this.part(name)];
      if (!mesh || !drawn) return false;
      mesh.geometry = drawn.geometry;
      mesh.material = drawn.material;
      return true;
    });
  }

  /** The ground has thumped, and out it comes. */
  private squeeze(services: GameServices, air: Bubbles, { position }: Box, eye: Vector3): void {
    const share = breathAt(this.over(services, position));
    if (!share) return;
    const { bus } = services;
    const [x, y, z] = position;
    const horn: Vec3 = [x, y + HORN, z];
    bus.emit('audio:cue', {
      cue: audioCueId(this.heard ? 'squeezebox_blows_on' : 'squeezebox_blows'),
      position: horn,
    });
    this.heard = true;
    const { spot, push } = this;
    const many = Math.round((this.still() ? 10 : 34) * (0.4 + (0.6 * share) / BREATH));
    for (let i = 0; i < many; i++) {
      const [turn, out] = [Math.random() * Math.PI * 2, Math.random() * 0.09];
      spot.set(x + Math.cos(turn) * out, horn[1] + Math.random() * 0.3, z + Math.sin(turn) * out);
      push.set(Math.cos(turn) * 0.3, 0.8 + Math.random() * 1.6, Math.sin(turn) * 0.3);
      // One that would fill a mask, and the small ones that come with it.
      air.add(spot, push, i ? 0.006 + Math.random() ** 2.2 * 0.045 : 0.1, 2.6 + Math.random());
    }
    const lift = eye.y - horn[1];
    const near = Math.hypot(eye.x - x, eye.z - z) < ROUND && lift < OVER && lift > -UNDER;
    if (near && !this.refuses() && this.breathe(share))
      bus.emit('audio:cue', { cue: audioCueId('squeezebox_breath'), position: null });
  }

  saveProvider(): SaveSectionProvider<BellowsSave> {
    const clear = () => {
      const { services } = this;
      this.last = null;
      if (services) for (const one of [...this.out]) this.lift(services, one);
    };
    return {
      key: 'bellows',
      version: 1,
      migrations: [],
      parse: (data) => saveSchema.parse(data),
      // One that is still on its way down is saved where it will stand.
      capture: () => ({ at: this.out.map(({ position: [x, , z], rest }): Spot => [x, rest, z]) }),
      restore: ({ at }) => {
        clear();
        const { services } = this;
        if (services) for (const [x, y, z] of at) this.raise(services, [x, y, z], y);
      },
      reset: clear,
    };
  }

  dispose(): void {
    const { services } = this;
    if (!services) return;
    for (const off of this.off.splice(0)) off();
    for (const one of [...this.out]) this.lift(services, one);
    this.air?.dispose();
    this.air = null;
    this.services = null;
  }
}
