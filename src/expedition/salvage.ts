import type { Matrix4 } from 'three';
import {
  Color,
  DoubleSide,
  Euler,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Quaternion,
  Vector3,
  type BufferGeometry,
} from 'three';
import {
  audioCueId,
  entityId,
  SYSTEM_ORDER,
  type ColliderHandle,
  type EntityId,
  type GameServices,
  type GameSystem,
  type InteractionVerb,
  type SalvageDefinition,
  type SalvagePart,
  type ToolNeed,
  type Unsubscribe,
  type Vec3,
} from '../contracts';
import { CuttingArc } from './cutting-arc';
import { missingTool } from './deposits';
import type { Expedition } from './expedition';
import { emptyWords } from './tool-cell';
import { lookedAt, type Prize } from './prize';
import { fallenCanopy, floatingCanopy } from './sled-model';
import { wreckModel, type Fixing, type WreckModel } from './wreck-models';
import type { Answerer } from './rock-rings';
import { uneven } from '../core/uneven';

const VIEW = { low: 160, medium: 400, high: 700 } as const;
const HEARD = 46;
const PING_SECONDS = 5;
const up = new Vector3(0, 1, 0);

interface Registrar {
  register(
    id: EntityId,
    verb: InteractionVerb,
    site?: undefined,
    label?: () => { readonly text: string; readonly blocked?: boolean },
    handling?: () => null,
  ): Unsubscribe;
  relabel(): void;
}

interface Fixture {
  readonly key: string;
  readonly target: EntityId;
  readonly part: SalvagePart;
  readonly wreck: Wreck;
  readonly fixing: Fixing;
  /** The piece that opens, turns or comes away. */
  readonly lid: Mesh | null;
  /** Where sparks and sound come from, in the world. */
  readonly at: Vector3;
  open: number;
  solid: ColliderHandle | null;
  release: Unsubscribe | null;
}

interface Wreck {
  readonly definition: SalvageDefinition;
  readonly model: WreckModel;
  readonly root: Group;
  readonly lamp: Mesh<IcosahedronGeometry, MeshBasicMaterial> | null;
  readonly fixtures: Fixture[];
  readonly colliders: ColliderHandle[];
  canopy: Mesh | null;
  floating: boolean;
  placed: boolean;
}

/** What the hands are doing, for the first-person kit. */
export interface SalvagePose {
  readonly stroke: number | null;
  readonly cutting: boolean;
  readonly needs?: ToolNeed | undefined;
}

/** Wrecked equipment: hatches to open, bays to cut, parts to take, plates to read. Each once. */
export class Salvage implements GameSystem {
  readonly id = 'salvage';
  readonly order = SYSTEM_ORDER.gameplay + 1;
  private services: GameServices | null = null;
  private readonly wrecks: Wreck[] = [];
  private readonly fixtures = new Map<EntityId, Fixture>();
  private readonly off: Unsubscribe[] = [];
  private readonly paint = new MeshLambertMaterial({ vertexColors: true });
  private readonly cloth = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide });
  private readonly shapes: BufferGeometry[] = [];
  private arc: CuttingArc | null = null;
  private focus: Fixture | null = null;
  private worked = 0;
  private struck = 0;
  private refused = false;
  private refreshIn = 0;
  private pingIn = 0;
  private readonly heard = new Set<string>();

  constructor(
    private readonly interactions: Registrar,
    private readonly kit: Expedition,
    private readonly still: () => boolean = () => false,
  ) {
    this.cloth.emissive.set(0x3a2f24);
  }

  get progress(): number {
    return Math.min(1, this.worked);
  }

  get pose(): SalvagePose {
    const fixture = this.focus;
    if (!fixture || this.worked <= 0) return { stroke: null, cutting: false };
    const { needs } = fixture.part;
    const cutting = cuts(fixture);
    return {
      // A cutter is held steady against the seam. A hatch is pulled.
      stroke: cutting
        ? 0.28 + 0.05 * Math.sin(this.worked * 40)
        : needs
          ? 0.2 + 0.3 * this.worked
          : (this.worked * 3) % 1,
      cutting,
      needs,
    };
  }

  init(services: GameServices): void {
    if (this.services) throw new Error('Salvage already active');
    this.services = services;
    const { bus, content, render } = services;
    this.arc = new CuttingArc(services);
    const bulb = new IcosahedronGeometry(0.085, 1);
    this.shapes.push(bulb);
    // Wrecks of one kind share their shapes.
    const drawn = new Map<string, BufferGeometry>();
    const shape = (key: string, make: () => BufferGeometry) => {
      let geometry = drawn.get(key);
      if (!geometry) {
        drawn.set(key, (geometry = make()));
        this.shapes.push(geometry);
      }
      return geometry;
    };
    for (const definition of content.bundle.salvage ?? []) {
      if (definition.deprecated) continue;
      const model = wreckModel(definition.model);
      const root = new Group();
      root.name = definition.id;
      root.visible = false;
      root.rotation.order = 'YXZ';
      root.add(new Mesh(shape(definition.model, model.body), this.paint));
      const lamp = model.lamp ? new Mesh(bulb, new MeshBasicMaterial({ color: 0xffa24a })) : null;
      if (lamp && model.lamp) {
        lamp.position.fromArray(model.lamp);
        root.add(lamp);
      }
      const wreck: Wreck = {
        definition,
        model,
        root,
        lamp,
        fixtures: [],
        colliders: [],
        canopy: null,
        floating: false,
        placed: false,
      };
      for (const part of definition.parts) {
        const fixing = model.fixings[part.part];
        if (!fixing) throw new Error(`${definition.model} has no ${part.part}`);
        const make = fixing.shape;
        const lid = make
          ? new Mesh(shape(`${definition.model}:${part.part}`, make), this.paint)
          : null;
        if (lid) {
          lid.position.fromArray(fixing.hinge ?? [0, 0, 0]);
          root.add(lid);
        }
        const fixture: Fixture = {
          key: `${definition.id}:${part.part}`,
          target: entityId(`${definition.id}_${part.part}`),
          part,
          wreck,
          fixing,
          lid,
          at: new Vector3(),
          open: 0,
          solid: null,
          release: null,
        };
        wreck.fixtures.push(fixture);
        this.fixtures.set(fixture.target, fixture);
      }
      this.wrecks.push(wreck);
      render.add(root, 'world');
    }
    this.off.push(
      bus.on('interaction:focus-changed', ({ target }) => {
        const next = (target && this.fixtures.get(target)) ?? null;
        if (next === this.focus) return;
        this.focus = next;
        this.worked = this.struck = 0;
        this.refused = false;
      }),
      bus.on('loadout:changed', () => {
        this.interactions.relabel();
      }),
      bus.on('save:loaded', () => {
        this.worked = this.struck = this.refreshIn = 0;
        // Hatches start as the save left them, without replaying the movement.
        for (const fixture of this.fixtures.values())
          fixture.open = Number(this.kit.opened.has(fixture.key));
        // Parts that had gone may be back, and the other way round.
        for (const wreck of this.wrecks)
          if (this.services && wreck.placed) this.lift(wreck, this.services);
      }),
    );
  }

  /** What they look at waits for a charged battery. */
  get starved(): boolean {
    const part = this.focus?.release && this.focus.part;
    return !!part && this.kit.emptyFor(part.toolTier, part.needs) !== null;
  }

  /** Another part of the same wreck is still in the way. */
  private held({ part, wreck }: Fixture): boolean {
    return !!part.after && !this.kit.opened.has(`${wreck.definition.id}:${part.after}`);
  }

  private label(fixture: Fixture) {
    const { part, wreck } = fixture;
    if (this.held(fixture)) {
      const first = wreck.fixtures.find((one) => one.part.part === part.after);
      return {
        text: `Held shut · ${first?.part.label.toLowerCase() ?? 'something'} first`,
        blocked: true,
      };
    }
    if (this.kit.canWork(part.toolTier, part.needs)) return { text: part.label };
    const { services } = this;
    const flat = services && emptyWords(this.kit, services.input, part.toolTier, part.needs);
    if (flat)
      return { text: `${cuts(fixture) ? 'Sealed bay' : part.label} · ${flat}`, blocked: true };
    const tool = missingTool(this.kit.items.values(), part.toolTier, part.needs);
    return {
      text: cuts(fixture) ? `Sealed bay · needs ${tool}` : `${part.label} · needs ${tool}`,
      blocked: true,
    };
  }

  /** What a machine's arms could take from a wreck that somebody looks at, or null. */
  prize(eye: Vector3, look: Vector3, metres: number): (Prize & { readonly off: number }) | null {
    const found = lookedAt(eye, look, metres, this.within(eye, metres));
    if (!found) return null;
    const { key, part, wreck, at } = found.thing;
    const { recover } = this;
    return {
      ...{ key, name: part.label, loose: part.toolTier === 0, left: 0, seconds: part.seconds },
      ...{ great: part.needs === 'cutting', shut: null, tint: 0x9aa6ab, model: 'part', size: 0.3 },
      ...{ yields: part.yields, off: found.off },
      at: (_share, _from, into) => into.copy(at),
      take: () => recover(found.thing, wreck),
    };
  }
  /** Fixtures that something can be taken from now. Plates and shut lids want fingers. */
  private *within(eye: Vector3, metres: number) {
    for (const { root, placed, fixtures } of this.wrecks) {
      if (!placed || root.position.distanceTo(eye) > metres + 4) continue;
      for (const thing of fixtures)
        if (thing.part.yields.length && !this.kit.opened.has(thing.key) && !this.held(thing))
          yield { at: thing.at, size: 0.35, thing };
    }
  }
  private readonly recover = (fixture: Fixture, { definition }: Wreck): boolean => {
    const { services } = this;
    const { part, fixing, at } = fixture;
    if (!services || !this.kit.recover(definition, part, true)) return false;
    this.withdraw(fixture);
    if (fixing.comesOff) this.clear(fixture, services);
    this.cue(
      part.part === 'plate' ? 'plate_done' : fixing.comesOff ? 'part_free' : 'hatch_open',
      at,
    );
    if (part.note) services.bus.emit('ui:notification', { kind: 'note', text: part.note });
    return true;
  };

  /** The ground has arrived: settle the wreck on it and give it solid sides. */
  private place(wreck: Wreck, services: GameServices): boolean {
    const { world, physics } = services;
    const { at: middle, below } = wreck.definition;
    const [x, z] = middle;
    const y = world.heightAt(x, z, below);
    if (y === null) return false;
    const { root } = wreck;
    const heading = wreck.definition.heading;
    const cos = Math.cos(heading);
    const sin = Math.sin(heading);
    const at = (along: number, across: number) =>
      world.heightAt(x + along * cos + across * sin, z - along * sin + across * cos, below) ?? y;
    const [long, wide] = wreck.model.stance;
    const slope = new Vector3(
      (at(-long, 0) - at(long, 0)) / (2 * long),
      1,
      (at(0, -wide) - at(0, wide)) / (2 * wide),
    ).normalize();
    slope.lerp(up, 0.1).normalize();
    const turn = new Quaternion().setFromAxisAngle(up, heading);
    turn.multiply(new Quaternion().setFromUnitVectors(up, slope));
    root.position.set(x, (at(-long * 0.86, 0) + at(long * 0.86, 0) + 2 * y) / 4 - 0.05, z);
    root.quaternion.copy(turn);
    root.updateMatrixWorld(true);

    const water = world.sampleWater([x, y + 0.5, z]);
    wreck.floating = !!wreck.model.canopy && water.submerged && water.depth > 1.5;
    const { canopy } = wreck.model;
    let cloth: BufferGeometry | null = null;
    if (canopy && wreck.floating)
      cloth = floatingCanopy(Math.max(1.1, Math.min(4.6, water.depth - 1.7)));
    else if (canopy) {
      const back = root.matrixWorld.clone().invert();
      const point = new Vector3();
      cloth = fallenCanopy((lx, lz) => {
        point.set(lx, 0, lz).applyMatrix4(root.matrixWorld);
        const ground = world.heightAt(point.x, point.z, below) ?? point.y;
        return point.setY(ground).applyMatrix4(back).y;
      });
    }
    if (cloth && canopy) {
      wreck.canopy = new Mesh(cloth, this.cloth);
      if (wreck.floating) {
        wreck.canopy.position.fromArray(canopy);
        // The lines hang plumb whatever the wreck lies on.
        wreck.canopy.quaternion.copy(turn).invert();
      }
      root.add(wreck.canopy);
    }

    const solid = (centre: Vec3, half: Vec3, userData?: string) =>
      physics.addCollider({
        group: 'static',
        position: [0, 0, 0],
        shape: turnedBox(root.matrixWorld, centre, half),
        ...(userData && { userData }),
      });
    for (const { at: centre, half } of wreck.model.solids)
      wreck.colliders.push(solid(centre, half));
    for (const fixture of wreck.fixtures) {
      const { fixing, target } = fixture;
      fixture.at.fromArray(fixing.work).applyMatrix4(root.matrixWorld);
      if (!fixing.comesOff || !this.kit.opened.has(fixture.key))
        fixture.solid = solid(fixing.at, fixing.half, target);
    }
    wreck.placed = true;
    return true;
  }

  private lift(wreck: Wreck, services: GameServices): void {
    for (const collider of wreck.colliders.splice(0)) services.physics.removeCollider(collider);
    for (const fixture of wreck.fixtures) {
      this.withdraw(fixture);
      this.clear(fixture, services);
    }
    if (wreck.canopy) {
      wreck.canopy.removeFromParent();
      wreck.canopy.geometry.dispose();
      wreck.canopy = null;
    }
    wreck.placed = false;
    wreck.root.visible = false;
  }

  private clear(fixture: Fixture, services: GameServices): void {
    if (fixture.solid) services.physics.removeCollider(fixture.solid);
    fixture.solid = null;
  }

  private withdraw(fixture: Fixture): void {
    const { release } = fixture;
    fixture.release = null;
    release?.();
  }

  private refresh(services: GameServices): void {
    const eye = services.render.camera.position;
    const view = VIEW[services.render.quality.preset];
    for (const wreck of this.wrecks) {
      const [x, z] = wreck.definition.at;
      const distance = Math.hypot(x - eye.x, z - eye.z);
      const loaded = services.world.heightAt(x, z) !== null;
      if (wreck.placed && !loaded) this.lift(wreck, services);
      else if (!wreck.placed && loaded) this.place(wreck, services);
      wreck.root.visible = wreck.placed && distance < view;
      for (const fixture of wreck.fixtures) {
        const offered = wreck.placed && distance < 8 && !this.kit.opened.has(fixture.key);
        if (offered && !fixture.release)
          fixture.release = this.interactions.register(
            fixture.target,
            'use',
            undefined,
            () => this.label(fixture),
            // The work on it brings their hands to it.
            () => null,
          );
        else if (!offered && fixture.release) this.withdraw(fixture);
      }
    }
  }

  private cue(name: string, at: Vector3): void {
    this.services?.bus.emit('audio:cue', { cue: audioCueId(name), position: [at.x, at.y, at.z] });
  }

  private work(services: GameServices, fixture: Fixture, dt: number): void {
    const { part, wreck, at } = fixture;
    if (!services.input.isDown('interact') || this.refused) {
      if (!services.input.isDown('interact')) this.refused = false;
      this.worked = Math.max(0, this.worked - dt * 1.6);
      if (this.worked === 0) this.struck = 0;
      return;
    }
    if (this.worked === 0) {
      const able = !this.held(fixture) && this.kit.takeUpTool(part.toolTier, part.needs);
      if (!able || (part.yields.length && !this.kit.pack.fits(part.yields))) {
        this.refused = true;
        if (able) this.kit.gather(part.yields);
        else this.cue('held_metal', at);
        return;
      }
    }
    const cutting = cuts(fixture);
    this.worked += dt / part.seconds;
    if (!part.needs) this.kit.wear(part.toolTier, dt);
    const beat = Math.floor(this.worked * part.seconds * (cutting ? 9 : 2.6));
    const { seam } = this;
    if (cutting) {
      // The arc walks along the seam as the cut goes on.
      const { seam: length = 0.5 } = fixture.fixing;
      seam.set((Math.min(1, this.worked) - 0.5) * length, 0, 0.12);
      seam.applyQuaternion(wreck.root.quaternion).add(at);
      this.arc?.burn(seam, this.still());
    }
    const { sound } = fixture.fixing;
    if (beat > this.struck) {
      this.struck = beat;
      if (cutting) this.arc?.spit(seam, wreck.floating);
      else this.cue(this.workSound(fixture), at);
    }
    if (this.worked < 1) return;
    this.worked = this.struck = 0;
    if (!this.kit.recover(wreck.definition, part)) return;
    this.withdraw(fixture);
    if (fixture.fixing.comesOff) this.clear(fixture, services);
    this.cue(
      part.part === 'plate'
        ? 'plate_done'
        : sound === 'valve'
          ? 'valve_vent'
          : fixture.fixing.comesOff
            ? 'part_free'
            : 'hatch_open',
      at,
    );
    if (sound === 'valve') this.interactions.relabel();
    if (part.yields.length)
      services.bus.emit('audio:cue', { cue: audioCueId('item_gained'), position: null });
    if (part.note) services.bus.emit('ui:notification', { kind: 'note', text: part.note });
    services.bus.emit('save:requested', { reason: 'checkpoint' });
  }

  private workSound({ part, fixing }: Fixture): string {
    if (part.part === 'plate') return 'plate_read';
    if (part.needs) return 'tongs_work';
    if (fixing.sound === 'valve') return 'valve_turn';
    return fixing.sound === 'bolt' ? 'bolt_work' : 'latch_work';
  }

  private readonly seam = new Vector3();
  private readonly amber = new Color(0xffa24a);
  private animate(dt: number, elapsed: number): void {
    const still = this.still();
    for (const wreck of this.wrecks) {
      if (!wreck.root.visible) continue;
      let left = 0;
      for (const fixture of wreck.fixtures) {
        const done = this.kit.opened.has(fixture.key);
        if (!done) left++;
        const { lid, fixing } = fixture;
        if (!lid) continue;
        if (fixing.comesOff) {
          lid.visible = !done;
          continue;
        }
        const goal = fixing.follows && !done ? this.progressOf(fixture) : Number(done);
        if (fixture.open !== goal)
          fixture.open =
            still || fixing.follows
              ? goal
              : Math.max(0, Math.min(1, fixture.open + Math.sign(goal - fixture.open) * dt * 1.5));
        const t = fixture.open * fixture.open * (3 - 2 * fixture.open);
        const [tx, ty, tz] = fixing.turn ?? [0, 0, 0];
        lid.rotation.set(tx * t, ty * t, tz * t);
      }
      // The lamp keeps time while there is still something inside, and then goes out.
      const beat = still ? 0.7 : Math.max(0, uneven(elapsed * 1.9 + wreck.definition.at[0])) ** 8;
      wreck.lamp?.material.color.copy(this.amber).multiplyScalar(left ? 0.4 + 2.2 * beat : 0.16);
      wreck.lamp?.scale.setScalar(left ? 1 + 0.35 * beat : 0.9);
      if (wreck.canopy && wreck.floating && !still) {
        const sway = 0.09 * uneven(elapsed * 0.55 + wreck.definition.at[1]);
        const pulse = 1 + 0.035 * uneven(elapsed * 0.9);
        this.lean.setFromEuler(this.tilt.set(sway, 0, 0.07 * Math.cos(elapsed * 0.43)));
        wreck.canopy.quaternion.copy(wreck.root.quaternion).invert().multiply(this.lean);
        wreck.canopy.scale.set(pulse, 1, pulse);
      }
    }
  }
  private progressOf(fixture: Fixture): number {
    return this.focus === fixture ? this.progress : 0;
  }
  private readonly lean = new Quaternion();
  private readonly tilt = new Euler();

  /** The wrecks that still hold something. Their plates clang after a beat. */
  *answering(ear: Vec3, metres: number): Generator<Answerer> {
    for (const { definition, model, fixtures, placed, root } of this.wrecks) {
      const { x, y, z } = root.position;
      if (!placed || model.silent) continue;
      if (Math.hypot(x - ear[0], y - ear[1], z - ear[2]) > metres) continue;
      if (fixtures.some(({ key, part }) => part.yields.length && !this.kit.opened.has(key)))
        yield { key: definition.id, voice: 'metal', pitch: 0.9, at: [x, y + 1, z] };
    }
  }

  /** A faint repeating tone, so that a wreck out of sight can still be found by ear. */
  private ping(services: GameServices, dt: number): void {
    this.pingIn -= dt;
    if (this.pingIn > 0) return;
    this.pingIn = PING_SECONDS;
    const eye = services.render.camera.position;
    let nearest: Wreck | null = null;
    let best = HEARD;
    for (const wreck of this.wrecks) {
      if (wreck.model.silent) continue;
      if (!wreck.placed || wreck.fixtures.every(({ key }) => this.kit.opened.has(key))) continue;
      const distance = eye.distanceTo(wreck.root.position);
      if (distance >= best) continue;
      best = distance;
      nearest = wreck;
    }
    if (!nearest) return;
    // Only the first tone from each wreck is captioned. The rest are the same sound again.
    const { id } = nearest.definition;
    this.cue(this.heard.has(id) ? 'sled_ping' : 'sled_ping_first', nearest.root.position);
    this.heard.add(id);
  }

  update(dt: number): void {
    const { services } = this;
    if (!services || services.clock.paused) return;
    this.refreshIn -= dt;
    if (this.refreshIn <= 0) {
      this.refreshIn = 0.3;
      this.refresh(services);
    }
    this.arc?.hide();
    if (this.focus?.release) this.work(services, this.focus, dt);
    else this.worked = 0;
    this.animate(dt, services.clock.elapsed);
    this.ping(services, dt);
    this.arc?.update(dt);
  }

  dispose(): void {
    const { services } = this;
    if (!services) return;
    for (const off of this.off.splice(0)) off();
    for (const wreck of this.wrecks.splice(0)) {
      this.lift(wreck, services);
      services.render.remove(wreck.root);
      wreck.lamp?.material.dispose();
    }
    for (const shape of this.shapes.splice(0)) shape.dispose();
    this.arc?.dispose();
    this.arc = null;
    this.paint.dispose();
    this.cloth.dispose();
    this.fixtures.clear();
    this.focus = null;
    this.services = null;
  }
}

/** Sealed work goes along a seam with an arc. Everything else is pulled, turned or lifted. */
const cuts = ({ part, fixing }: Fixture) => part.toolTier > 1 && !!fixing.seam;

/** Colliders have no rotation of their own, so a tilted box goes in as its twelve faces. */
function turnedBox(matrix: Matrix4, [cx, cy, cz]: Vec3, [hx, hy, hz]: Vec3) {
  const vertices = new Float32Array(24);
  const corner = new Vector3();
  for (let i = 0; i < 8; i++)
    corner
      .set(cx + (i & 1 ? hx : -hx), cy + (i & 2 ? hy : -hy), cz + (i & 4 ? hz : -hz))
      .applyMatrix4(matrix)
      .toArray(vertices, i * 3);
  const faces = [
    [0, 4, 6, 2],
    [1, 3, 7, 5],
    [0, 1, 5, 4],
    [2, 6, 7, 3],
    [0, 2, 3, 1],
    [4, 5, 7, 6],
  ];
  return {
    kind: 'trimesh' as const,
    vertices,
    indices: new Uint32Array(faces.flatMap(([a = 0, b = 0, c = 0, d = 0]) => [a, b, c, a, c, d])),
  };
}
