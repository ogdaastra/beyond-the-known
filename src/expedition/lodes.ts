import { BufferAttribute, BufferGeometry, Group, Mesh, MeshStandardMaterial } from 'three';
import {
  SYSTEM_ORDER,
  discoveryId,
  entityId,
  type ColliderHandle,
  type DiscoveryId,
  type EntityId,
  type GameServices,
  type GameSystem,
  type ItemAmount,
  type Unsubscribe,
} from '../contracts';
import type { Expedition } from './expedition';
import { findSkin } from './find-skin';
import { dirt, plates, type Dirt, type Hole } from './lode-ground';
import { hardness, haul, LOADS, LODE_WIDE, lodes, SETTLES, type Lode } from './lode-plan';

/** Metres from which one can be made out, and within which it is solid. */
const VIEW = 170;
const NEAR = 60;
/** How far from its middle a bit still finds it. */
const FINDS = 1.7;
/** A home this near has been built over it, from before there was anything there. */
const BUILT = 8;
const LOOK = 0.4;

interface Place {
  readonly lode: Lode;
  readonly id: EntityId;
  y: number | null;
  dirt: Mesh | null;
  plates: Mesh | null;
  shape: Dirt | null;
  solid: ColliderHandle | null;
  hole: { readonly x: number; readonly z: number } | null;
  /** Loads that were out of it when it was drawn. */
  drawn: number;
  /** The plates lie as they did when this was so. */
  broken: string;
  covered: boolean;
}

/** One corner of a shape three times over, which has all that its shader asks of it and shows nothing. */
function speckOf(shape: BufferGeometry): BufferGeometry {
  const speck = new BufferGeometry();
  for (const [name, all] of Object.entries(shape.attributes)) {
    const { itemSize, normalized } = all;
    const array = (all.array as Float32Array).slice(0, 3 * itemSize);
    for (let i = itemSize; i < array.length; i++) array[i] = array[i - itemSize] ?? 0;
    speck.setAttribute(name, new BufferAttribute(array, itemSize, normalized));
  }
  shape.dispose();
  return speck;
}

/** What a rover finds under its drill. */
export interface Found {
  /** Metres from the bit to the middle of it, and whether the bit would go into it. */
  readonly far: number;
  readonly under: boolean;
  /** Loads that are left. */
  readonly left: number;
  /** The colour of what comes up. */
  readonly tint: number;
  hard(done: number): number;
  /** What the next load is, and take it out of the ground. */
  readonly next: readonly ItemAmount[];
  take(): void;
  /** The bit goes in here, in the world. */
  open(x: number, z: number): void;
}
export interface Digs {
  /** The nearest one within so many metres, or null. */
  find(x: number, z: number, metres: number): Found | null;
}

/**
 * Big lodes that lie too deep to dig for. All that shows is ground that has bulged and cracked over
 * them. What has been taken out settles again after some hours.
 */
export class Lodes implements GameSystem, Digs {
  readonly id = 'lodes';
  readonly order = SYSTEM_ORDER.gameplay + 1;
  private services: GameServices | null = null;
  private readonly root = new Group();
  private readonly stone = findSkin({ chips: 0 });
  private readonly paint = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.95,
    transparent: true,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  });
  private readonly places: Place[] = lodes.map((lode) => ({
    ...{
      lode,
      id: entityId(lode.key),
      y: null,
      dirt: null,
      plates: null,
      shape: null,
      solid: null,
      hole: null,
    },
    ...{ drawn: -1, broken: '', covered: false },
  }));
  private readonly off: Unsubscribe[] = [];
  private readonly specks: Mesh[] = [];
  private wait = 0;

  /** What somebody on foot is told, and what the scanner makes of it. */
  watch: ((id: EntityId, find: DiscoveryId) => Unsubscribe) | null = null;

  constructor(private readonly kit: Expedition) {}

  init(services: GameServices): void {
    if (this.services) throw new Error('Lodes already active');
    this.services = services;
    this.root.name = 'lodes';
    // Nobody starts near one. Without these, the first one in sight would hold up the picture until
    // its shaders are built.
    const [lode] = lodes;
    if (lode)
      this.specks.push(
        new Mesh(speckOf(dirt(lode, () => 0, null).geometry), this.paint),
        new Mesh(speckOf(plates(lode, () => 0, null)), this.stone),
      );
    for (const speck of this.specks) {
      speck.name = 'lode-speck';
      speck.visible = false;
      this.root.add(speck);
    }
    services.render.add(this.root, 'world');
    for (const { id } of this.places) {
      const off = this.watch?.(id, discoveryId('buried_lode'));
      if (off) this.off.push(off);
    }
    this.off.push(
      services.bus.on('save:loaded', () => {
        for (const place of this.places) place.hole = null;
        this.wait = 0;
      }),
    );
  }

  /** Loads that are out of it. */
  private taken({ key }: Lode): number {
    const until = this.kit.resting.get(key);
    if (until !== undefined) {
      if (until > this.kit.now()) return LOADS;
      this.kit.resting.delete(key);
    }
    return Math.min(LOADS, this.kit.broken.get(key) ?? 0);
  }

  find(x: number, z: number, metres: number): Found | null {
    let best: Place | null = null;
    let nearest = metres;
    for (const place of this.places) {
      const [px, pz] = place.lode.at;
      const far = Math.hypot(x - px, z - pz);
      if (far >= nearest || place.covered || place.y === null) continue;
      nearest = far;
      best = place;
    }
    if (!best) return null;
    const { lode } = best;
    const place = best;
    const taken = this.taken(lode);
    return {
      far: nearest,
      under: nearest < FINDS,
      left: LOADS - taken,
      tint: lode.stain,
      hard: (done) => hardness(lode.key, taken, done),
      next: haul(lode, taken),
      take: () => {
        const { broken, resting } = this.kit;
        if (taken + 1 < LOADS) broken.set(lode.key, taken + 1);
        else {
          broken.delete(lode.key);
          resting.set(lode.key, this.kit.now() + this.kit.recovery(haul(lode, 0), SETTLES));
        }
        this.wait = 0;
      },
      open: (hx, hz) => {
        if (place.hole && Math.hypot(hx - place.hole.x, hz - place.hole.z) < 0.05) return;
        place.hole = { x: hx, z: hz };
        place.drawn = -1;
        this.wait = 0;
      },
    };
  }

  update(dt: number): void {
    const { services } = this;
    this.wait -= dt;
    if (!services || this.wait > 0) return;
    this.wait = LOOK;
    const { x: ex, z: ez } = services.render.camera.position;
    for (const place of this.places) {
      const [x, z] = place.lode.at;
      const far = Math.hypot(ex - x, ez - z);
      if (far > VIEW + (place.dirt ? 20 : 0)) {
        this.drop(services, place);
        continue;
      }
      this.show(services, place, far);
    }
  }

  private show(services: GameServices, place: Place, far: number): void {
    const { world, physics } = services;
    const { lode } = place;
    const [x, z] = lode.at;
    const y = world.heightAt(x, z);
    place.covered = this.kit.habitats.homes.some(
      ({ origin }) => Math.hypot(origin[0] - x, origin[2] - z) < BUILT,
    );
    if (y === null || place.covered) {
      this.drop(services, place);
      return;
    }
    const taken = this.taken(lode);
    if (place.drawn !== taken || place.y !== y) {
      const { hole } = place;
      const dug: Hole | null =
        taken || hole
          ? { x: hole ? hole.x - x : 0, z: hole ? hole.z - z : 0, share: taken / LOADS }
          : null;
      const at = (dx: number, dz: number) => (world.heightAt(x + dx, z + dz) ?? y) - y;
      const { dirt: soil } = place;
      if (!soil) {
        // Under everything else that can be seen through.
        place.dirt = new Mesh(new BufferGeometry(), this.paint);
        place.dirt.renderOrder = -1;
        place.plates = new Mesh(new BufferGeometry(), this.stone);
        for (const mesh of [place.dirt, place.plates]) {
          mesh.name = 'lode';
          this.root.add(mesh);
        }
      }
      const lie = (mesh: Mesh | null, shape: BufferGeometry) => {
        if (!mesh) return;
        mesh.geometry.dispose();
        mesh.geometry = shape;
        mesh.position.set(x, y, z);
      };
      place.shape = dirt(lode, at, dug);
      lie(place.dirt, place.shape.geometry);
      // They only settle when it is empty, or break where a bit goes in.
      const broken = [y, dug?.x, dug?.z, taken === LOADS].join();
      if (broken !== place.broken) {
        const whole = dug && { ...dug, share: taken === LOADS ? 1 : 0 };
        lie(place.plates, plates(lode, at, whole));
        place.broken = broken;
        this.soften(services, place);
      }
      place.y = y;
      place.drawn = taken;
    }
    if (far > NEAR + (place.solid ? 10 : 0)) this.soften(services, place);
    else if (!place.solid && place.shape) {
      const { vertices, indices } = place.shape;
      place.solid = physics.addCollider({
        ...{ group: 'static', position: [x, y, z], userData: place.id },
        shape: { kind: 'trimesh', vertices, indices },
      });
    }
  }
  private soften({ physics }: GameServices, place: Place): void {
    if (place.solid) physics.removeCollider(place.solid);
    place.solid = null;
  }
  private drop(services: GameServices, place: Place): void {
    this.soften(services, place);
    for (const mesh of [place.dirt, place.plates]) {
      mesh?.geometry.dispose();
      mesh?.removeFromParent();
    }
    place.dirt = place.plates = place.shape = null;
    place.broken = '';
    place.y = null;
    place.drawn = -1;
  }

  dispose(): void {
    const { services } = this;
    for (const off of this.off.splice(0)) off();
    if (!services) return;
    for (const place of this.places) this.drop(services, place);
    services.render.remove(this.root);
    for (const speck of this.specks.splice(0)) speck.geometry.dispose();
    this.paint.dispose();
    this.stone.dispose();
    this.services = null;
  }
}

/** Nothing is built on them, and nothing grows on them. */
export const lodeClearings = lodes.map(({ at }) => ({
  at,
  radius: LODE_WIDE + 0.6,
  reason: 'The ground here has split. It will not hold a footing.',
}));
