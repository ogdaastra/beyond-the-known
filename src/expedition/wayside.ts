import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Quaternion,
  Vector3,
} from 'three';
import {
  discoveryId,
  entityId,
  SYSTEM_ORDER,
  type ColliderHandle,
  type DiscoveryId,
  type EntityId,
  type GameServices,
  type GameSystem,
  type Unsubscribe,
  type Vec3,
} from '../contracts';
import { stood } from '../core/shell';
import { findSkin } from './find-skin';
import { FindShapes } from './find-shapes';

/** One of them, as the world says where it lies. */
export interface Lying {
  readonly kind: string;
  readonly look: number;
  readonly at: Vec3;
  readonly heading: number;
  readonly size: number;
  readonly red?: true;
}
interface WaysideOptions {
  readonly places: readonly Lying[];
  /** Half the length and half the width of each kind, where it meets the ground. */
  readonly stances: Readonly<Record<string, readonly [along: number, across: number]>>;
  /** What the scanner is told about. */
  readonly watch: (id: EntityId, discovery: DiscoveryId) => Unsubscribe;
}

const REFRESH_SECONDS = 0.4;
/** Further off than this the water hides them. From the air one hardly sees into it at all. */
const VIEW = 120;
/** They are solid this near, and stay so a little further out. */
const NEAR = 26;
const AWAY = 32;
const up = new Vector3(0, 1, 0);
/** The rock of the red country. */
const RED = new Color(1.5, 0.86, 0.66);
const PLAIN = new Color(1, 1, 1);

/** All of one kind are one find, which can be read off any of them. */
const target = (kind: string) => entityId(`way_${kind}`);
const page = (kind: string) => discoveryId(`way_${kind}`);

interface Place {
  readonly lying: Lying;
  readonly pose: Matrix4;
  /** Where the ground was when it was set down on it. */
  y: number;
  solids: ColliderHandle[];
}
interface Look {
  readonly kind: string;
  readonly look: number;
  readonly places: Place[];
  /** Null until somebody has been near enough to see one, and its shape is made. */
  mesh: InstancedMesh | null;
  shell: readonly Float32Array[];
  asked: boolean;
  readonly shown: Place[];
}

/**
 * The small natural places that one comes past on the open bed of the sea. Nothing is taken from
 * them. They are drawn like everything else that is found: one batch for each shape, made beside
 * the game when somebody first comes near one.
 */
export class Waysides implements GameSystem {
  readonly id = 'waysides';
  readonly order = SYSTEM_ORDER.gameplay + 1;
  private services: GameServices | null = null;
  private readonly looks: Look[] = [];
  private readonly shapes = new FindShapes();
  private readonly paint = findSkin({ chips: 0 });
  private readonly speck = new InstancedMesh(empty(), this.paint, 1);
  private readonly off: Unsubscribe[] = [];
  private refreshIn = 0;

  constructor(private readonly options: WaysideOptions) {
    const looks = new Map<string, Look>();
    for (const lying of options.places) {
      const { kind, look } = lying;
      const key = `${kind}:${String(look)}`;
      let one = looks.get(key);
      if (!one) {
        one = { ...{ kind, look, places: [], shown: [] }, mesh: null, shell: [], asked: false };
        looks.set(key, one);
      }
      one.places.push({ lying, pose: new Matrix4(), y: NaN, solids: [] });
    }
    this.looks.push(...looks.values());
  }

  init(services: GameServices): void {
    if (this.services) throw new Error('Waysides already active');
    this.services = services;
    // Too small to be seen. It has the paint made ready before the first of them comes into view.
    this.speck.name = 'wayside-speck';
    this.speck.visible = false;
    this.speck.instanceColor = new InstancedBufferAttribute(new Float32Array(3), 3);
    services.render.add(this.speck, 'world');
    for (const kind of new Set(this.looks.map((look) => look.kind)))
      if (services.content.discovery(page(kind)))
        this.off.push(this.options.watch(target(kind), page(kind)));
  }

  /** The nearest one of this kind, as it is drawn. */
  form(id: EntityId): { readonly geometry: BufferGeometry; readonly matrix: Matrix4 } | null {
    for (const { kind, mesh, shown } of this.looks) {
      if (!mesh || target(kind) !== id) continue;
      const place = shown.find(({ solids }) => solids.length);
      if (place) return { geometry: mesh.geometry, matrix: place.pose };
    }
    return null;
  }

  /** Lay it on the slope that it is on. */
  private stand({ lying, pose }: Place, y: number, world: GameServices['world']): void {
    const { at: middle, heading, size, kind } = lying;
    const [long, wide] = (this.options.stances[kind] ?? [1, 1]).map((half) => half * size) as [number, number]; // prettier-ignore
    const [c, s] = [Math.cos(heading), Math.sin(heading)];
    const at = (along: number, across: number) =>
      world.heightAt(middle[0] + along * c + across * s, middle[2] - along * s + across * c) ?? y;
    const slope = new Vector3(
      (at(-long, 0) - at(long, 0)) / (2 * long),
      1,
      (at(0, -wide) - at(0, wide)) / (2 * wide),
    ).normalize();
    const turn = new Quaternion().setFromAxisAngle(up, heading);
    turn.multiply(new Quaternion().setFromUnitVectors(up, slope));
    const level = (2 * y + at(-long * 0.8, 0) + at(long * 0.8, 0)) / 4;
    pose.compose(
      new Vector3(middle[0], level - 0.04, middle[2]),
      turn,
      new Vector3(size, size, size),
    );
  }

  private shape(look: Look): void {
    look.asked = true;
    this.shapes.ask(`way_${look.kind}`, look.look, (geometry, shell) => {
      const { render } = this.services ?? {};
      if (!render) {
        geometry.dispose();
        return;
      }
      const mesh = new InstancedMesh(geometry, this.paint, look.places.length);
      mesh.name = `wayside-${look.kind}-${String(look.look)}`;
      mesh.instanceColor = new InstancedBufferAttribute(
        new Float32Array(look.places.length * 3),
        3,
      );
      mesh.count = 0;
      mesh.visible = false;
      // Read by `scene-detail` in src/rendering: a simpler shape is not noticed from as near by.
      mesh.userData['loose'] = 2.5;
      look.mesh = mesh;
      look.shell = shell;
      look.shown.length = 0;
      render.add(mesh, 'world');
      this.refreshIn = 0;
    });
  }

  private harden({ physics }: GameServices, look: Look, { pose, solids }: Place): void {
    const { elements: m } = pose;
    const id = target(look.kind);
    const position = [m[12], m[13], m[14]] as const;
    for (const part of look.shell)
      solids.push(
        physics.addCollider({
          ...{ group: 'static', position, userData: id },
          shape: { kind: 'hull', points: stood(part, pose) },
        }),
      );
    if (look.shell.length || !look.mesh) return;
    // One swims through these, so there is only something for the scanner to find.
    const { geometry } = look.mesh;
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox ?? { min: up, max: up };
    const box = new Float32Array(24).map((_, i) => {
      const axis = i % 3;
      return ((i / 3) >> axis) & 1 ? max.getComponent(axis) : min.getComponent(axis);
    });
    solids.push(
      physics.addCollider({
        ...{ group: 'trigger', sensor: true, position, userData: id },
        shape: { kind: 'hull', points: stood(box, pose) },
      }),
    );
  }

  private soften({ physics }: GameServices, { solids }: Place): void {
    for (const solid of solids.splice(0)) physics.removeCollider(solid);
  }

  private refresh(services: GameServices): void {
    const { render, world } = services;
    const eye = render.camera.position;
    for (const look of this.looks) {
      const { places, shown, mesh } = look;
      let count = 0;
      let changed = false;
      for (const place of places) {
        const [x, , z] = place.lying.at;
        const far = Math.hypot(x - eye.x, z - eye.z);
        const y = far < VIEW ? world.heightAt(x, z) : null;
        const near = y !== null && far < (place.solids.length ? AWAY : NEAR);
        if (!near) this.soften(services, place);
        if (y === null) continue;
        if (!look.asked) this.shape(look);
        if (place.y !== y) {
          place.y = y;
          this.stand(place, y, world);
          this.soften(services, place);
          changed = true;
        }
        if (near && !place.solids.length) this.harden(services, look, place);
        if (shown[count] !== place) changed = true;
        shown[count++] = place;
      }
      if (shown.length !== count) {
        shown.length = count;
        changed = true;
      }
      if (!mesh) {
        // They are dealt out once there is something to draw them with.
        shown.length = 0;
        continue;
      }
      mesh.visible = count > 0;
      if (!changed) continue;
      mesh.count = count;
      for (const [i, { pose, lying }] of shown.entries()) {
        mesh.setMatrixAt(i, pose);
        mesh.setColorAt(i, lying.red ? RED : PLAIN);
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  }

  update(dt: number): void {
    const { services } = this;
    if (!services || (this.refreshIn -= dt) > 0) return;
    this.refreshIn = REFRESH_SECONDS;
    this.refresh(services);
  }

  dispose(): void {
    const { services } = this;
    if (!services) return;
    for (const off of this.off.splice(0)) off();
    for (const { places, mesh } of this.looks) {
      for (const place of places) this.soften(services, place);
      if (!mesh) continue;
      services.render.remove(mesh);
      mesh.geometry.dispose();
      mesh.dispose();
    }
    services.render.remove(this.speck);
    this.speck.geometry.dispose();
    this.speck.dispose();
    this.shapes.dispose();
    this.paint.dispose();
    this.services = null;
  }
}

function empty(): BufferGeometry {
  const shape = new BufferGeometry();
  for (const [name, each] of Object.entries({ position: 3, normal: 3, color: 4 }))
    shape.setAttribute(name, new Float32BufferAttribute(new Float32Array(each * 3), each));
  return shape;
}
