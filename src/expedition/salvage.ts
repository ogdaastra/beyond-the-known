import type { Matrix4 } from 'three';
import {
  AdditiveBlending,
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
  type Unsubscribe,
  type Vec3,
} from '../contracts';
import { caseBody, caseLid } from './case-model';
import { Chips } from './chips';
import { missingTool } from './deposits';
import type { Expedition } from './expedition';
import {
  fallenCanopy,
  floatingCanopy,
  lampAt,
  lids,
  plateAt,
  sledBody,
  sledLid,
} from './sled-model';

const VIEW = { low: 160, medium: 400, high: 700 } as const;
const HEARD = 46;
const PING_SECONDS = 5;
const OPEN_ANGLE = -1.95;
/** Left where it was made, and silent. Everything else here fell. */
const CHEST = 'instrument_chest';
const up = new Vector3(0, 1, 0);

interface Registrar {
  register(
    id: EntityId,
    verb: InteractionVerb,
    site?: undefined,
    label?: () => { readonly text: string; readonly blocked?: boolean },
  ): Unsubscribe;
  relabel(): void;
}

interface Fixture {
  readonly key: string;
  readonly target: EntityId;
  readonly part: SalvagePart;
  readonly wreck: Wreck;
  readonly lid: Mesh | null;
  /** Where sparks and sound come from, in the world. */
  readonly at: Vector3;
  open: number;
  release: Unsubscribe | null;
}

interface Wreck {
  readonly definition: SalvageDefinition;
  readonly root: Group;
  readonly lamp: Mesh<IcosahedronGeometry, MeshBasicMaterial>;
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
}

/** Wrecked equipment sleds: hatches to open, bays to cut, plates to read. Each only once. */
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
  private sparks: Chips | null = null;
  private arc: Mesh<IcosahedronGeometry, MeshBasicMaterial> | null = null;
  private focus: Fixture | null = null;
  private worked = 0;
  private struck = 0;
  private core: Mesh<IcosahedronGeometry, MeshBasicMaterial> | null = null;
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
    const cutting = fixture.part.toolTier > 1;
    return {
      // A cutter is held steady against the seam. A hatch is pulled.
      stroke: cutting ? 0.28 + 0.05 * Math.sin(this.worked * 40) : (this.worked * 3) % 1,
      cutting,
    };
  }

  init(services: GameServices): void {
    if (this.services) throw new Error('Salvage already active');
    this.services = services;
    const { bus, content, render } = services;
    this.sparks = new Chips(render, 'spark');
    const arc = new Mesh(
      new IcosahedronGeometry(0.075, 2),
      new MeshBasicMaterial({
        color: 0x5fb4ff,
        transparent: true,
        opacity: 0.5,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    );
    const core = new Mesh(new IcosahedronGeometry(0.02, 1), new MeshBasicMaterial());
    core.material.color.setRGB(5, 6, 7);
    arc.name = 'cutting-arc';
    arc.visible = false;
    arc.add(core);
    this.arc = arc;
    this.core = core;
    render.add(arc, 'effects');
    const sled = { body: sledBody(), locker: sledLid(false), bay: sledLid(true) };
    const chest = { body: caseBody(), locker: caseLid(false), bay: caseLid(true) };
    const bulb = new IcosahedronGeometry(0.085, 1);
    this.shapes.push(...Object.values(sled), ...Object.values(chest), bulb);
    for (const definition of content.bundle.salvage ?? []) {
      if (definition.deprecated) continue;
      const shape = definition.model === CHEST ? chest : sled;
      const root = new Group();
      root.name = definition.id;
      root.visible = false;
      root.rotation.order = 'YXZ';
      const lamp = new Mesh(bulb, new MeshBasicMaterial({ color: 0xffa24a }));
      lamp.position.fromArray(lampAt);
      root.add(new Mesh(shape.body, this.paint), lamp);
      const wreck: Wreck = {
        definition,
        root,
        lamp,
        fixtures: [],
        colliders: [],
        canopy: null,
        floating: false,
        placed: false,
      };
      for (const part of definition.parts) {
        const hinge = part.part === 'locker' || part.part === 'bay' ? lids[part.part] : null;
        const lid = hinge && new Mesh(shape[part.part === 'bay' ? 'bay' : 'locker'], this.paint);
        if (lid) {
          lid.position.fromArray(hinge.at);
          root.add(lid);
        }
        const fixture: Fixture = {
          key: `${definition.id}:${part.part}`,
          target: entityId(`${definition.id}_${part.part}`),
          part,
          wreck,
          lid,
          at: new Vector3(),
          open: 0,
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
      }),
    );
  }

  private label({ part }: Fixture) {
    if (this.kit.canWork(part.toolTier)) return { text: part.label };
    const tool = missingTool(this.kit.items.values(), part.toolTier);
    return { text: `Sealed bay · needs ${tool}`, blocked: true };
  }

  /** The ground has arrived: settle the wreck on it and give it solid sides. */
  private place(wreck: Wreck, services: GameServices): boolean {
    const { world, physics } = services;
    const [x, z] = wreck.definition.at;
    const y = world.heightAt(x, z);
    if (y === null) return false;
    const { root } = wreck;
    const heading = wreck.definition.heading;
    const cos = Math.cos(heading);
    const sin = Math.sin(heading);
    const at = (along: number, across: number) =>
      world.heightAt(x + along * cos + across * sin, z - along * sin + across * cos) ?? y;
    const slope = new Vector3(
      (at(-1.4, 0) - at(1.4, 0)) / 2.8,
      1,
      (at(0, -0.62) - at(0, 0.62)) / 1.24,
    ).normalize();
    slope.lerp(up, 0.1).normalize();
    const turn = new Quaternion().setFromAxisAngle(up, heading);
    turn.multiply(new Quaternion().setFromUnitVectors(up, slope));
    root.position.set(x, (at(-1.2, 0) + at(1.2, 0) + 2 * y) / 4 - 0.05, z);
    root.quaternion.copy(turn);
    root.updateMatrixWorld(true);

    const water = world.sampleWater([x, y + 0.5, z]);
    wreck.floating = water.submerged && water.depth > 1.5;
    let cloth: BufferGeometry | null = null;
    // Nothing brought a chest down out of the sky.
    if (wreck.definition.model === CHEST) wreck.floating = false;
    else if (wreck.floating)
      cloth = floatingCanopy(Math.max(1.1, Math.min(4.6, water.depth - 1.7)));
    else {
      const back = root.matrixWorld.clone().invert();
      const point = new Vector3();
      cloth = fallenCanopy((lx, lz) => {
        point.set(lx, 0, lz).applyMatrix4(root.matrixWorld);
        const ground = world.heightAt(point.x, point.z) ?? point.y;
        return point.setY(ground).applyMatrix4(back).y;
      });
    }
    wreck.canopy = cloth && new Mesh(cloth, this.cloth);
    if (wreck.canopy && wreck.floating) {
      wreck.canopy.position.set(-1.66, 0.78, 0.22);
      // The lines hang plumb whatever the sled lies on.
      wreck.canopy.quaternion.copy(turn).invert();
    }
    if (wreck.canopy) root.add(wreck.canopy);

    const solid = (centre: Vec3, half: Vec3, userData?: string) => {
      wreck.colliders.push(
        physics.addCollider({
          group: 'static',
          position: [0, 0, 0],
          shape: turnedBox(root.matrixWorld, centre, half),
          ...(userData && { userData }),
        }),
      );
    };
    solid([-0.2, 0.5, 0], [1.4, 0.44, 0.68]);
    solid([1.35, 0.55, 0], [0.36, 0.34, 0.5]);
    solid([-1.62, 0.66, 0.1], [0.2, 0.36, 0.5]);
    for (const { part, target, at: spot } of wreck.fixtures) {
      const lid = part.part === 'locker' || part.part === 'bay' ? lids[part.part] : null;
      const centre: Vec3 = lid ? [lid.at[0], lid.at[1] + 0.05, 0] : plateAt;
      solid(centre, lid ? lid.half : [0.16, 0.24, 0.32], target);
      spot.set(centre[0], centre[1] + 0.05, lid ? 0.4 : centre[2]).applyMatrix4(root.matrixWorld);
    }
    wreck.placed = true;
    return true;
  }

  private lift(wreck: Wreck, services: GameServices): void {
    for (const collider of wreck.colliders.splice(0)) services.physics.removeCollider(collider);
    for (const fixture of wreck.fixtures) this.withdraw(fixture);
    if (wreck.canopy) {
      wreck.canopy.removeFromParent();
      wreck.canopy.geometry.dispose();
      wreck.canopy = null;
    }
    wreck.placed = false;
    wreck.root.visible = false;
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
          fixture.release = this.interactions.register(fixture.target, 'use', undefined, () =>
            this.label(fixture),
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
      const able = this.kit.takeUpTool(part.toolTier);
      if (!able || (part.yields.length && !this.kit.pack.fits(part.yields))) {
        this.refused = true;
        if (able) this.kit.gather(part.yields);
        else this.cue('denied', at);
        return;
      }
    }
    const cutting = part.toolTier > 1;
    this.worked += dt / part.seconds;
    const beat = Math.floor(this.worked * part.seconds * (cutting ? 9 : 2.6));
    const { seam } = this;
    if (cutting && this.arc) {
      // The arc walks along the seam as the cut goes on.
      seam.set((Math.min(1, this.worked) - 0.5) * 1.05, 0, 0.12);
      seam.applyQuaternion(wreck.root.quaternion).add(at);
      this.arc.position.copy(seam);
      this.arc.visible = true;
      if (!this.still()) this.arc.scale.setScalar(0.7 + 0.6 * Math.random());
    }
    if (beat > this.struck) {
      this.struck = beat;
      if (cutting) {
        this.sparks?.burst([seam.x, seam.y, seam.z], 0xff8f3a, 5, wreck.floating, true);
        if (beat % 3 === 1) this.cue('cut_metal', at);
      } else this.cue(part.blueprint ? 'plate_read' : 'latch_work', at);
    }
    if (this.worked < 1) return;
    this.worked = this.struck = 0;
    if (!this.kit.recover(wreck.definition, part)) return;
    this.withdraw(fixture);
    this.cue(part.blueprint ? 'plate_done' : 'hatch_open', at);
    if (part.yields.length)
      services.bus.emit('audio:cue', { cue: audioCueId('item_gained'), position: null });
    if (part.note) services.bus.emit('ui:notification', { kind: 'system', text: part.note });
    services.bus.emit('save:requested', { reason: 'checkpoint' });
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
        if (!fixture.lid) continue;
        const goal = Number(done);
        if (fixture.open !== goal)
          fixture.open = still
            ? goal
            : Math.max(0, Math.min(1, fixture.open + Math.sign(goal - fixture.open) * dt * 1.5));
        const t = fixture.open;
        fixture.lid.rotation.x = OPEN_ANGLE * t * t * (3 - 2 * t);
      }
      // The lamp keeps time while there is still something inside, and then goes out.
      const beat = still ? 0.7 : Math.max(0, Math.sin(elapsed * 1.9 + wreck.definition.at[0])) ** 8;
      wreck.lamp.material.color.copy(this.amber).multiplyScalar(left ? 0.4 + 2.2 * beat : 0.16);
      wreck.lamp.scale.setScalar(left ? 1 + 0.35 * beat : 0.9);
      if (wreck.canopy && wreck.floating && !still) {
        const sway = 0.09 * Math.sin(elapsed * 0.55 + wreck.definition.at[1]);
        const pulse = 1 + 0.035 * Math.sin(elapsed * 0.9);
        this.lean.setFromEuler(this.tilt.set(sway, 0, 0.07 * Math.cos(elapsed * 0.43)));
        wreck.canopy.quaternion.copy(wreck.root.quaternion).invert().multiply(this.lean);
        wreck.canopy.scale.set(pulse, 1, pulse);
      }
    }
  }
  private readonly lean = new Quaternion();
  private readonly tilt = new Euler();

  /** A faint repeating tone, so that a sled out of sight can still be found by ear. */
  private ping(services: GameServices, dt: number): void {
    this.pingIn -= dt;
    if (this.pingIn > 0) return;
    this.pingIn = PING_SECONDS;
    const eye = services.render.camera.position;
    let nearest: Wreck | null = null;
    let best = HEARD;
    for (const wreck of this.wrecks) {
      if (wreck.definition.model === CHEST) continue;
      if (!wreck.placed || wreck.fixtures.every(({ key }) => this.kit.opened.has(key))) continue;
      const distance = eye.distanceTo(wreck.root.position);
      if (distance >= best) continue;
      best = distance;
      nearest = wreck;
    }
    if (!nearest) return;
    // Only the first tone from each sled is captioned. The rest are the same sound again.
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
    if (this.arc) this.arc.visible = false;
    if (this.focus?.release) this.work(services, this.focus, dt);
    else this.worked = 0;
    this.animate(dt, services.clock.elapsed);
    this.ping(services, dt);
    this.sparks?.update(dt);
  }

  dispose(): void {
    const { services } = this;
    if (!services) return;
    for (const off of this.off.splice(0)) off();
    for (const wreck of this.wrecks.splice(0)) {
      this.lift(wreck, services);
      services.render.remove(wreck.root);
      wreck.lamp.material.dispose();
    }
    for (const shape of this.shapes.splice(0)) shape.dispose();
    this.sparks?.dispose();
    this.sparks = null;
    for (const mesh of [this.arc, this.core]) {
      mesh?.geometry.dispose();
      mesh?.material.dispose();
    }
    if (this.arc) services.render.remove(this.arc);
    this.arc = this.core = null;
    this.paint.dispose();
    this.cloth.dispose();
    this.fixtures.clear();
    this.focus = null;
    this.services = null;
  }
}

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
