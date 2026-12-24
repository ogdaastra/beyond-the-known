import {
  InstancedMesh,
  Matrix4,
  MeshLambertMaterial,
  Quaternion,
  Vector3,
  type BufferGeometry,
} from 'three';
import {
  audioCueId,
  entityId,
  SYSTEM_ORDER,
  type EntityId,
  type GameServices,
  type GameSystem,
  type InteractionVerb,
  type Unsubscribe,
  type Vec3,
} from '../contracts';
import { Forge } from './forge';

/** Somewhere on the floor of a deep room, and how long the rope is that one floats on. */
export type BladderSite = readonly [x: number, z: number, rope: number];

interface Registrar {
  register(
    id: EntityId,
    verb: InteractionVerb,
    site?: { readonly position: Vec3; readonly radius: number; readonly aim?: number },
    label?: () => { readonly text: string; readonly blocked?: boolean },
  ): Unsubscribe;
}

const VIEW = 80;
/** Seconds that one takes to fill again. */
export const FILLS = 90;
const SPENT = 0.34;

/** As large as a person's arms go round, ribbed like a lantern, with light coming through the skin. */
function floatModel(): BufferGeometry {
  const f = new Forge(0.16);
  f.rock(0x6fae98, 0.6, { at: [0, 0.72, 0], scale: [0.92, 1.18, 0.92], tip: 0xe8ffee }, 3);
  for (let k = 0; k < 5; k++)
    f.hoop(0x3f7a62, 0.602, 0.018, 28, {
      at: [0, 0.72, 0],
      turn: [0, (k * Math.PI) / 5, 0],
      scale: [0.92, 1.18, 0.92],
      tip: 0xb4e4c8,
      grain: 0.04,
    });
  // The neck it is breathed from, drawn shut like a purse.
  f.tube(0x4d6a54, 0.17, 0.05, 0.22, 9, { at: [0, 0.02, 0], tip: 0x8cb89a });
  for (let k = 0; k < 7; k++)
    f.leaf(0x4d7a5e, 0xc8f0d0, 0.3, 0.1, 0.16, {
      at: [0, 0.06, 0],
      turn: [0, (k * 2 * Math.PI) / 7, 0],
      grain: 0.05,
    });
  return f.build(0.12);
}

/** One metre of it, from the floor up. */
function ropeModel(): BufferGeometry {
  const f = new Forge(0.1);
  for (let k = 0; k < 3; k++) {
    const a = (k * 2 * Math.PI) / 3;
    f.tube(k ? 0x5a4a32 : 0x6d5a3c, 0.018, 0.026, 1, 5, {
      at: [0.018 * Math.cos(a), 0.5, 0.018 * Math.sin(a)],
      tip: 0x9a8a5c,
    });
  }
  return f.build(0.2);
}
function rootModel(): BufferGeometry {
  const f = new Forge(0.3);
  for (let k = 0; k < 9; k++) {
    const a = k * 2.39996;
    f.leaf(0x2f3f30, 0x7a9a68, 0.36 + 0.03 * k, 0.09, 0.3, { turn: [0, a, 0] });
  }
  return f.rock(0x4a4636, 0.24, { scale: [1.2, 0.5, 1.1], tip: 0x7c7656 }).build(0.2);
}

interface Bladder {
  readonly site: BladderSite;
  readonly id: EntityId;
  /** The floor under it, once that has loaded. */
  y: number | null;
  /** When it will be full again. */
  until: number;
  /** How full it looks, which follows how full it is. */
  shown: number;
}

/** Bladders of air on long ropes. Each holds one good breath, and then takes a while to fill. */
export class AirBladders implements GameSystem {
  readonly id = 'air-bladders';
  readonly order = SYSTEM_ORDER.gameplay + 1;
  private services: GameServices | null = null;
  private readonly off: Unsubscribe[] = [];
  private readonly release = new Map<EntityId, Unsubscribe>();
  private readonly all: Bladder[];
  private readonly shapes = [floatModel(), ropeModel(), rootModel()] as const;
  private readonly skin = new MeshLambertMaterial({ vertexColors: true, emissive: 0x2f5a48 });
  private readonly bark = new MeshLambertMaterial({ vertexColors: true });
  private readonly floats: InstancedMesh;
  private readonly ropes: InstancedMesh;
  private readonly roots: InstancedMesh;

  constructor(
    sites: readonly BladderSite[],
    /** A height between their floor and the roof over it. */
    private readonly below: number,
    private readonly interactions: Registrar & { relabel?(): void },
    private readonly options: { breathe(share: number): boolean; still(): boolean },
  ) {
    this.all = sites.map((site, i) => ({
      site,
      id: entityId(`air_bladder_${String(i)}`),
      y: null,
      until: 0,
      shown: 1,
    }));
    const [float, rope, root] = this.shapes;
    this.floats = new InstancedMesh(float, this.skin, sites.length);
    this.ropes = new InstancedMesh(rope, this.bark, sites.length);
    this.roots = new InstancedMesh(root, this.bark, sites.length);
    for (const mesh of [this.floats, this.ropes, this.roots]) {
      mesh.name = 'air-bladders';
      mesh.frustumCulled = false;
      mesh.visible = false;
    }
  }

  init(services: GameServices): void {
    this.services = services;
    for (const mesh of [this.floats, this.ropes, this.roots]) services.render.add(mesh, 'world');
    this.off.push(
      services.bus.on('interaction:performed', ({ target }) => {
        const one = this.all.find(({ id }) => id === target);
        if (one) this.draw(services, one);
      }),
      services.bus.on('save:loaded', () => {
        for (const one of this.all) one.until = 0;
      }),
    );
  }

  private draw({ bus, clock }: GameServices, one: Bladder): void {
    const { site, y, until } = one;
    const position: Vec3 = [site[0], (y ?? 0) + site[2] + 0.4, site[1]];
    if (until > clock.elapsed) return;
    if (!this.options.breathe(1)) {
      bus.emit('audio:cue', { cue: audioCueId('denied'), position: null });
      bus.emit('ui:notification', { kind: 'system', text: 'Your lungs are full.' });
      return;
    }
    one.until = clock.elapsed + FILLS;
    bus.emit('audio:cue', { cue: audioCueId('sounding_bladder'), position });
    this.interactions.relabel?.();
  }

  /** Stands each of them on the floor once there is one, and gives it something to hold. */
  private settle({ world, clock }: GameServices, one: Bladder): void {
    const [x, z, rope] = one.site;
    const y = world.heightAt(x, z, this.below);
    if (y === one.y) return;
    one.y = y;
    this.release.get(one.id)?.();
    this.release.delete(one.id);
    if (y === null) return;
    this.release.set(
      one.id,
      this.interactions.register(
        one.id,
        'use',
        { position: [x, y + rope, z], radius: 3.4, aim: 0.8 },
        () =>
          one.until > clock.elapsed
            ? { text: 'It is filling again', blocked: true }
            : { text: 'Breathe from it' },
      ),
    );
  }

  private readonly pose = new Matrix4();
  private readonly spot = new Vector3();
  private readonly turn = new Quaternion();
  private readonly size = new Vector3();
  private readonly lean = new Vector3();
  private readonly up = new Vector3(0, 1, 0);

  update(dt: number): void {
    const { services } = this;
    if (!services || services.clock.paused) return;
    const { x, y, z } = services.render.camera.position;
    const { elapsed } = services.clock;
    const near = this.all.some(
      ({ site }) => Math.hypot(site[0] - x, this.below - y, site[1] - z) < VIEW * 1.6,
    );
    for (const mesh of [this.floats, this.ropes, this.roots]) mesh.visible = near;
    if (!near) return;
    const still = this.options.still();
    for (const [i, one] of this.all.entries()) {
      this.settle(services, one);
      const [px, pz, rope] = one.site;
      if (one.until && one.until <= elapsed) {
        one.until = 0;
        this.interactions.relabel?.();
      }
      const full = one.until > elapsed ? 1 - (one.until - elapsed) / FILLS : 1;
      const goal = SPENT + (1 - SPENT) * full;
      one.shown += (goal - one.shown) * Math.min(1, dt * (goal < one.shown ? 3.2 : 1));
      if (one.y === null) {
        this.pose.makeScale(0, 0, 0);
        for (const mesh of [this.floats, this.ropes, this.roots]) mesh.setMatrixAt(i, this.pose);
        continue;
      }
      const sway = still ? 0 : 0.05;
      this.lean
        .set(
          sway * Math.sin(elapsed * 0.52 + i * 1.7),
          1,
          sway * Math.cos(elapsed * 0.41 + i * 2.3),
        )
        .normalize();
      this.turn.setFromUnitVectors(this.up, this.lean);
      this.spot.set(px, one.y - 0.05, pz);
      this.ropes.setMatrixAt(
        i,
        this.pose.compose(this.spot, this.turn, this.size.set(1, rope + 0.1, 1)),
      );
      this.roots.setMatrixAt(i, this.pose.makeRotationY(i * 1.9).setPosition(this.spot));
      this.spot.addScaledVector(this.lean, rope + 0.05);
      // An empty one hangs as long as it did, and is no wider than an arm.
      this.size.set(one.shown, 0.55 + 0.45 * one.shown, one.shown);
      this.floats.setMatrixAt(i, this.pose.compose(this.spot, this.turn, this.size));
    }
    for (const mesh of [this.floats, this.ropes, this.roots])
      mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    for (const off of [...this.off.splice(0), ...this.release.values()]) off();
    this.release.clear();
    for (const mesh of [this.floats, this.ropes, this.roots]) {
      this.services?.render.remove(mesh);
      mesh.dispose();
    }
    for (const shape of this.shapes) shape.dispose();
    this.skin.dispose();
    this.bark.dispose();
    this.services = null;
  }
}
