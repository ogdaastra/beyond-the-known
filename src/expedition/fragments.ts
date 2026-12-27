import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Quaternion,
  Vector3,
  type Object3D,
} from 'three';
import {
  audioCueId,
  entityId,
  SYSTEM_ORDER,
  type ColliderHandle,
  type EntityId,
  type FragmentPiece,
  type FragmentSiteDefinition,
  type GameServices,
  type GameSystem,
  type InteractionVerb,
  type Unsubscribe,
  type Vec3,
} from '../contracts';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import shapesUrl from '../../assets/models/fragments.glb?url';
import { hitfaces } from '../core/hitbox';
import { Crumble } from './crumble';
import type { Expedition } from './expedition';
import type { Answerer } from './rock-rings';

/** Metres from the middle of a site: the shapes are fetched, drawn, and made solid. */
const FETCHED = 260;
const DRAWN = { low: 80, medium: 110, high: 130 } as const;
const SOLID = 45;

interface Registrar {
  register(
    id: EntityId,
    verb: InteractionVerb,
    site?: undefined,
    label?: () => { readonly text: string },
  ): Unsubscribe;
}
interface Scanner {
  register(id: EntityId, scan: () => boolean): Unsubscribe;
}

interface Piece {
  readonly id: EntityId;
  readonly definition: FragmentPiece;
  readonly mesh: Mesh;
  solid: ColliderHandle | null;
  release: Unsubscribe | null;
}
interface Site {
  readonly definition: FragmentSiteDefinition;
  readonly middle: Vector3;
  readonly root: Group;
  readonly pieces: Piece[];
  /** It blinks for as long as there is something new to scan here. */
  readonly lamp: Mesh<BufferGeometry, MeshBasicMaterial>;
  /** What the lamp is on. */
  holder: Mesh | null;
  placed: boolean;
}

/** Nothing to see, with all that a corner of a piece has. */
function dot(): BufferGeometry {
  const shape = new BufferGeometry();
  for (const name of ['position', 'normal', 'color'])
    shape.setAttribute(name, new BufferAttribute(new Float32Array(9), 3));
  return shape;
}

/** Broken equipment on the sea bed. Each piece can be scanned once, for part of a blueprint. */
export class Fragments implements GameSystem {
  readonly id = 'fragments';
  readonly order = SYSTEM_ORDER.gameplay + 1;
  private services: GameServices | null = null;
  private readonly sites: Site[] = [];
  private readonly off: Unsubscribe[] = [];
  // Torn sheet is seen from both sides.
  private readonly paint = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide });
  private readonly bulb = new IcosahedronGeometry(0.07, 1);
  private readonly sample = new Mesh(dot(), this.paint);
  private readonly crumbled = new Crumble(this.sample, true);
  private readonly crumbling: Crumble[] = [];
  private shapes: Object3D | null = null;
  private fetching = false;
  private refreshIn = 0;

  constructor(
    private readonly interactions: Registrar,
    private readonly scanner: Scanner,
    private readonly kit: Expedition,
    /** Rooms that somebody has built, maybe before any of this lay there. */
    private readonly rooms: () => readonly { readonly position: Vec3; readonly size: number }[],
    private readonly still: () => boolean = () => false,
  ) {}

  init(services: GameServices): void {
    if (this.services) throw new Error('Fragments already active');
    this.services = services;
    for (const definition of services.content.bundle.fragments ?? []) {
      if (definition.deprecated) continue;
      const root = new Group();
      root.name = definition.id;
      root.visible = false;
      const middle = new Vector3();
      for (const { at } of definition.pieces)
        middle.add(this.point.fromArray(at).divideScalar(definition.pieces.length));
      const lamp = new Mesh(this.bulb, new MeshBasicMaterial());
      this.sites.push({ definition, middle, root, pieces: [], lamp, holder: null, placed: false });
      services.render.add(root, 'world');
      root.add(lamp);
    }
    // The pieces come later, but their shaders are built with everything else, before play begins.
    this.sites[0]?.root.add(this.sample, this.crumbled.mesh);
    const soon = () => {
      this.refreshIn = 0;
    };
    const loaded = () => {
      this.settle();
      soon();
    };
    this.off.push(services.bus.on('save:loaded', loaded), services.bus.on('recipe:learned', soon));
  }

  private async fetch(services: GameServices): Promise<void> {
    const { assets } = services.render;
    if (this.fetching || !assets) return;
    this.fetching = true;
    try {
      const lease = await assets.loadModel(shapesUrl);
      if (this.services !== services) {
        lease.release();
        return;
      }
      this.off.push(() => {
        lease.release();
      });
      this.shapes = lease.asset.scene;
      this.shapes.updateMatrixWorld(true);
      this.refreshIn = 0;
    } catch (error) {
      if (this.services === services) console.warn('Broken equipment unavailable', error);
    }
  }

  /** Lays the pieces of a site out, the first time that somebody comes near it. */
  private lay(site: Site, shapes: Object3D): void {
    site.placed = true;
    const { definition, root, lamp } = site;
    const turn = new Quaternion();
    let top: Mesh | null = null;
    for (const piece of definition.pieces) {
      const shape = shapes.getObjectByName(piece.model);
      if (!(shape instanceof Mesh)) throw new Error(`There is no ${piece.model}`);
      const mesh = new Mesh((shape as Mesh).geometry, this.paint);
      mesh.name = piece.piece;
      mesh.position.fromArray(piece.at);
      mesh.quaternion.copy(turn.fromArray(piece.turn).normalize());
      mesh.scale.copy(shape.scale);
      mesh.updateMatrixWorld(true);
      mesh.matrixAutoUpdate = false;
      root.add(mesh);
      site.pieces.push({
        id: entityId(`${definition.id}_${piece.piece}`),
        definition: piece,
        mesh,
        solid: null,
        release: null,
      });
      // The lamp was on whatever it all came down in.
      if (!piece.blueprint && !top && piece.model !== 'prop_straps') top = mesh;
    }
    site.holder = top;
    if (top) highest(top, lamp.position);
    this.sample.removeFromParent();
    this.crumbled.mesh.removeFromParent();
  }

  /** One broken piece of each site that somebody could still learn from. It clangs after a beat. */
  *answering(ear: Vec3, metres: number): Generator<Answerer> {
    for (const { definition } of this.sites) {
      const away = ({ at: [x, y, z] }: { readonly at: Vec3 }) =>
        Math.hypot(x - ear[0], y - ear[1], z - ear[2]);
      const [piece] = definition.pieces
        .filter((each) => away(each) < metres && this.kit.unread(definition, each) !== null)
        .sort((a, b) => away(a) - away(b));
      if (piece) yield { key: definition.id, voice: 'metal', pitch: 1.35, at: piece.at, soft: 0.6 };
    }
  }

  private refresh(services: GameServices): void {
    const eye = services.render.camera.position;
    const drawn = DRAWN[services.render.quality.preset];
    for (const site of this.sites) {
      const distance = eye.distanceTo(site.middle);
      if (distance < FETCHED && !this.shapes) void this.fetch(services);
      if (distance < drawn && !site.placed && this.shapes) this.lay(site, this.shapes);
      site.root.visible = site.placed && distance < drawn;
      if (!site.placed) continue;
      const within = distance < SOLID;
      for (const piece of site.pieces) {
        const gone = this.kit.gone(site.definition, piece.definition);
        const near = within && !gone && !this.covered(piece);
        piece.mesh.visible = near || (!within && !gone);
        if (near) piece.solid ??= this.harden(piece, services);
        else this.soften(piece, services);
        const name = near ? this.kit.unread(site.definition, piece.definition) : null;
        if (name === null) this.withdraw(piece);
        else piece.release ??= this.offer(site, piece, name, services);
      }
      this.hang(site);
    }
  }

  /** The lamp goes on to another piece when the one that it was on is no more. */
  private hang(site: Site): void {
    const { holder, lamp, pieces, definition } = site;
    const own = pieces.find(({ mesh }) => mesh === holder);
    if (holder && !(own && this.kit.gone(definition, own.definition))) return;
    const next = pieces.find((piece) => !this.kit.gone(definition, piece.definition));
    site.holder = next?.mesh ?? null;
    lamp.visible = !!next;
    if (next) highest(next.mesh, lamp.position);
  }

  private covered({ mesh: { position } }: Piece): boolean {
    return this.rooms().some(
      ({ position: [x, y, z], size }) =>
        Math.hypot(x - position.x, z - position.z) < size + 0.8 && Math.abs(y - position.y) < 4,
    );
  }

  private offer(site: Site, piece: Piece, name: string, services: GameServices): Unsubscribe {
    const label = { text: `Scan · broken ${name.toLowerCase()}` };
    const offScan = this.scanner.register(piece.id, () => this.scan(site, piece));
    const offFocus = this.interactions.register(piece.id, 'scan', undefined, () => label);
    const offOutline = this.outline(piece, services);
    return () => {
      offOutline();
      offFocus();
      offScan();
    };
  }
  private scan(site: Site, piece: Piece): boolean {
    const { services } = this;
    if (!services || !this.kit.scan(site.definition, piece.definition)) return false;
    const { x, y, z } = piece.mesh.position;
    services.bus.emit('audio:cue', { cue: audioCueId('plate_done'), position: [x, y, z] });
    services.bus.emit('save:requested', { reason: 'checkpoint' });
    this.refreshIn = 0;
    // The scan was the last thing that it could stand.
    piece.mesh.visible = false;
    const crumble = new Crumble(piece.mesh, this.still());
    this.crumbling.push(crumble);
    services.render.add(crumble.mesh, 'world');
    services.bus.emit('audio:cue', { cue: audioCueId('gather_grain'), position: [x, y, z] });
    return true;
  }
  private settle(): void {
    for (const crumble of this.crumbling.splice(0)) {
      this.services?.render.remove(crumble.mesh);
      crumble.dispose();
    }
  }
  private withdraw(piece: Piece): void {
    const { release } = piece;
    piece.release = null;
    release?.();
  }

  /**
   * Most pieces are bent, hollow or torn, and the look goes through the holes. So a piece can be
   * scanned anywhere within its outline.
   */
  private outline({ mesh, id }: Piece, { physics }: GameServices): Unsubscribe {
    const place = mesh.geometry.getAttribute('position');
    const points: Vector3[] = [];
    for (let i = 0; i < place.count; i++)
      points.push(new Vector3().fromBufferAttribute(place, i).applyMatrix4(mesh.matrixWorld));
    const hull = new ConvexGeometry(points);
    const faces = Float32Array.from(hull.getAttribute('position').array);
    hull.dispose();
    return hitfaces(
      physics,
      id,
      faces,
      Uint32Array.from({ length: faces.length / 3 }, (_, i) => i),
    );
  }

  private harden({ mesh, id }: Piece, { physics }: GameServices): ColliderHandle {
    const { index } = mesh.geometry;
    const position = mesh.geometry.getAttribute('position');
    const vertices = new Float32Array(3 * position.count);
    for (let i = 0; i < position.count; i++)
      this.point
        .fromBufferAttribute(position, i)
        .applyMatrix4(mesh.matrixWorld)
        .toArray(vertices, 3 * i);
    return physics.addCollider({
      group: 'static',
      position: [0, 0, 0],
      shape: { kind: 'trimesh', vertices, indices: Uint32Array.from(index?.array ?? []) },
      userData: id,
    });
  }
  private soften(piece: Piece, { physics }: GameServices): void {
    if (piece.solid) physics.removeCollider(piece.solid);
    piece.solid = null;
  }

  private readonly point = new Vector3();
  private readonly amber = new Color(0xffb45c);

  update(dt: number): void {
    const { services } = this;
    if (!services || services.clock.paused) return;
    this.refreshIn -= dt;
    if (this.refreshIn <= 0) {
      this.refreshIn = 0.4;
      this.refresh(services);
    }
    for (const crumble of [...this.crumbling]) {
      if (crumble.update(dt)) continue;
      this.crumbling.splice(this.crumbling.indexOf(crumble), 1);
      services.render.remove(crumble.mesh);
      crumble.dispose();
    }
    const still = this.still();
    for (const { root, definition, lamp, middle } of this.sites) {
      if (!root.visible) continue;
      const left = definition.pieces.some((piece) => this.kit.unread(definition, piece) !== null);
      // Two short flashes and a rest, so that it is not taken for the lamp of a sled.
      const part = (services.clock.elapsed / 3.2 + middle.x) % 1;
      const lit = left && (still || part < 0.07 || (part > 0.14 && part < 0.21));
      lamp.material.color.copy(this.amber).multiplyScalar(lit ? (still ? 1.2 : 3) : 0.12);
    }
  }

  dispose(): void {
    const { services } = this;
    if (!services) return;
    this.settle();
    this.crumbled.dispose();
    this.services = null;
    for (const { pieces, root, lamp } of this.sites.splice(0)) {
      for (const piece of pieces) {
        this.withdraw(piece);
        this.soften(piece, services);
      }
      lamp.material.dispose();
      services.render.remove(root);
    }
    for (const off of this.off.splice(0)) off();
    this.shapes = null;
    this.paint.dispose();
    this.bulb.dispose();
    this.sample.geometry.dispose();
  }
}

/** The highest corner of something, where a lamp would still be seen. */
function highest(mesh: Mesh, into: Vector3): void {
  const position = mesh.geometry.getAttribute('position');
  const point = new Vector3();
  into.set(0, -Infinity, 0);
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
    if (point.y > into.y) into.copy(point);
  }
}
