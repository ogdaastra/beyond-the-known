import {
  Box3,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Mesh,
  ShaderMaterial,
  SkinnedMesh,
  Sphere,
  StaticDrawUsage,
  Vector3,
  type BufferGeometry,
  type Frustum,
  type Object3D,
  type PerspectiveCamera,
} from 'three';
import type { Lows, Part, QualityPreset, InSight } from '../contracts';
import { flatLength, lengthOf } from '../core/length';
import { createBehindLand } from './behind-land';
import { drawInParts, type PartRun } from './parts';
import { drawStrewn, levelsIn } from './strewn';
import {
  SIMPLER,
  WORTHWHILE,
  canSimplify,
  simplerShapes,
  triangles,
  type SimplerShape,
} from '../core/simplify';

interface Limits {
  /** How far a simpler shape may stray from the real one, in pixels. */
  readonly stray: number;
  /** Anything with a smaller radius than this, in pixels, is left out. */
  readonly speck: number;
}
const LIMITS: Readonly<Record<QualityPreset, Limits>> = {
  low: { stray: 1.8, speck: 0.9 },
  medium: { stray: 1.2, speck: 0.55 },
  high: { stray: 0.7, speck: 0.35 },
};
/** Reflections are bent by every ripple, so they get by with much less. */
const MIRROR: Limits = { stray: 2, speck: 2.4 };

/** What the sea takes out of the picture for one drawing of the world. */
export interface Sea {
  /** Height of the surface. */
  readonly level: number;
  /** Depth of the eye. 0 in the air. */
  readonly depth: number;
  /** Metres of water through which nothing can be made out. */
  readonly sight: number;
  /** Metres in the air at which haze has closed over the surface. */
  readonly haze: number;
  /**
   * How steeply up an eye under water has to look to see anything through the surface, as a tangent.
   * Anywhere less steep it is a mirror. 0 if it cannot be told.
   */
  readonly window: number;
  /**
   * The same for all but a glint here and there on the steepest of the ripples. Whatever is lower
   * than that over the surface need not be looked at through it.
   */
  readonly out: number;
}

/** Many things that lie all the way round, and can leave out those that nobody sees. */
interface Ring {
  trim(
    x: number,
    z: number,
    lost: (foot: number, head: number, near: number) => boolean,
  ): (() => void) | null;
}

interface Shapes {
  readonly levels: readonly SimplerShape[];
  readonly stamp: number;
}

/** Groups that are given members after they were added to the world. */
export const GROWS = 'grows';
/** Things too slight to be missed from the reflection in the water. */
export const UNREFLECTED = 'unreflected';
/** How many times larger than anything else a thing has to look to be worth drawing. */
export const SPECK = 'speck';
/** How many times further than others its simpler shapes may stray, for what is rough or grown. */
export const LOOSE = 'loose';
const FEW = 4;
/** Metres that something may lean out of the box it stands in, in a current or the wind. */
const SWAY = 0.3;
/** Strewn batches to put in order for one drawing. The others wait their turn. */
const STREWN_AT_ONCE = 3;
/** Simplifying is done between frames during play, for no longer than this. */
const BUDGET_MS = 2;

const stampOf = (geometry: BufferGeometry) => {
  let stamp = geometry.index?.version ?? 0;
  for (const name in geometry.attributes) {
    const attribute = geometry.attributes[name];
    if (attribute && 'version' in attribute) stamp += attribute.version;
  }
  return stamp;
};

/**
 * Decides what is worth drawing, just before each drawing of the world. Everything far away is
 * swapped for a simpler shape that strays from the real one by less than a pixel, and whatever is
 * smaller than a pixel or lost in the water is left out. Between drawings the scene is as its
 * owners made it: their shapes, transforms and counts are never written to.
 */
export function createSceneDetail(preset: QualityPreset) {
  let limits = LIMITS[preset];
  let now = limits;
  let eye: PerspectiveCamera | undefined;
  let mirror = false;
  let sea: Sea | null = null;
  let pixels = 0;
  let ex = 0,
    ey = 0,
    ez = 0;
  const shapes = new WeakMap<BufferGeometry, Shapes>();
  const waiting = new Set<BufferGeometry>();
  /** Shapes that somebody keeps changing. */
  const restless = new WeakMap<BufferGeometry, number>();
  const made = new Set<BufferGeometry>();
  const boxes = new WeakMap<
    object,
    { readonly box: Box3 | null; readonly version: number; readonly changes: number }
  >();
  const hooks = new WeakMap<Object3D, () => void>();
  const ours = new WeakSet<Object3D>();
  const swapped: { mesh: Mesh; geometry: BufferGeometry }[] = [];
  const parted: { whole(): void }[] = [];
  const rings = new Set<Ring>();
  /** What is drawn whole, whatever this here thinks of it. */
  const loose = new Set<Mesh>();
  /** Whether anything that is drawn stands so high over the water that it shows through the surface. */
  let above = false;
  const trimmed: (() => void)[] = [];
  let spare = 0;
  const sphere = new Sphere();
  const box = new Box3();
  const matrix = new Matrix4();
  const point = new Vector3();
  const at = new Vector3();
  const land = createBehindLand();

  function build(geometry: BufferGeometry) {
    waiting.delete(geometry);
    const given = geometry.userData[SIMPLER] as readonly SimplerShape[] | undefined;
    const levels = given ?? simplerShapes(geometry);
    for (const level of levels) made.add(level.geometry);
    shapes.set(geometry, { levels, stamp: stampOf(geometry) });
    if (!levels.length) return;
    const forget = () => {
      geometry.removeEventListener('dispose', forget);
      shapes.delete(geometry);
      for (const level of levels) {
        made.delete(level.geometry);
        level.geometry.dispose();
      }
    };
    geometry.addEventListener('dispose', forget);
  }

  function levelsOf(geometry: BufferGeometry): readonly SimplerShape[] {
    const known = shapes.get(geometry);
    if (known) {
      if (!known.levels.length || known.stamp === stampOf(geometry)) return known.levels;
      const changes = (restless.get(geometry) ?? 0) + 1;
      restless.set(geometry, changes);
      for (const level of known.levels) {
        made.delete(level.geometry);
        level.geometry.dispose();
      }
      // Copies that came with it are of what it was before.
      Reflect.deleteProperty(geometry.userData, SIMPLER);
      if (changes > 3) shapes.set(geometry, { levels: [], stamp: 0 });
      else shapes.delete(geometry);
      return [];
    }
    const { position } = geometry.attributes;
    // Something that starts out empty may be shaped later.
    if (!position) return [];
    if (!canSimplify(geometry) || ('usage' in position && position.usage !== StaticDrawUsage))
      shapes.set(geometry, { levels: [], stamp: 0 });
    else if (geometry.userData[SIMPLER]) build(geometry);
    else waiting.add(geometry);
    return shapes.get(geometry)?.levels ?? [];
  }

  /**
   * Whether an eye under water has the mirror of the surface in front of what stands over it, which
   * lies between two heights and no nearer than this. Its foot may be in the water as well, as long
   * as that is too far off to be made out through it.
   */
  function mirrored(foot: number, head: number, near: number) {
    // An eye in a lake above it has another surface over it.
    if (!sea?.window || mirror || near <= 0 || ey >= sea.level) return false;
    return (foot > sea.level + 0.1 || near > sea.sight) && head - ey < sea.window * near;
  }

  /** Take note of something that is going to be drawn, with its top at `head` and no nearer than this. */
  function stands(head: number, near: number) {
    if (sea && !mirror && head > sea.level && head - ey > sea.out * near) above = true;
  }

  /** The same for a whole mesh in a ball, or in a box if its shape is known. */
  function rises(mesh: Mesh, { x, y, z }: Vector3, radius: number) {
    if (!sea?.out || mirror || above || y + radius <= sea.level) return;
    // Nothing looks for what is only laid over the picture.
    if (!solid(mesh)) return;
    const own = boxOf(mesh, !(mesh.material instanceof ShaderMaterial));
    if (own) {
      const { min, max } = box.copy(own).applyMatrix4(mesh.matrixWorld);
      stands(
        max.y + SWAY,
        flatLength(Math.max(min.x - ex, 0, ex - max.x), Math.max(min.z - ez, 0, ez - max.z)),
      );
    } else stands(y + radius, flatLength(x - ex, z - ez) - radius);
  }

  /** And for one that is drawn whether it can be seen or not, with some room for how it moves. */
  function wander(mesh: Mesh) {
    const { geometry } = mesh;
    if (above || !solid(mesh)) return;
    for (let one: Object3D | null = mesh; one; one = one.parent) if (!one.visible) return;
    if (!geometry.boundingSphere) geometry.computeBoundingSphere();
    const ball = geometry.boundingSphere;
    if (!ball) return;
    const many = mesh instanceof InstancedMesh ? (mesh as InstancedMesh) : null;
    const room = mesh.frustumCulled ? 1 : 1.5;
    for (let i = 0; i < (many?.count ?? 1); i++) {
      if (many) {
        many.getMatrixAt(i, matrix);
        matrix.premultiply(mesh.matrixWorld);
      } else matrix.copy(mesh.matrixWorld);
      point.copy(ball.center).applyMatrix4(matrix);
      const radius = room * ball.radius * matrix.getMaxScaleOnAxis();
      if (radius <= 0) continue;
      if (!many && mesh.frustumCulled) rises(mesh, point, radius);
      else stands(point.y + radius, flatLength(point.x - ex, point.z - ez) - radius);
    }
  }

  /** Whether the sea hides a ball of this size completely. `tall` is as in `land.hides`. */
  function drowned(
    x: number,
    y: number,
    z: number,
    radius: number,
    far: number,
    tall = radius,
  ): boolean {
    if (!sea) return false;
    const over = sea.level - (y + radius);
    if (mirror) return over > 0;
    if (mirrored(y - tall, y + tall, flatLength(x - ex, z - ez) - radius)) return true;
    if (far < 40) return false;
    if (sea.depth > 0) {
      // Of the way to whatever stands out of the water, only the part below the surface counts.
      const wet = over < 0 ? sea.depth / (sea.depth - over) : 1;
      return (far - radius) * wet > sea.sight;
    }
    if (over <= 0) return false;
    const height = Math.max(0.01, ey - sea.level);
    const away = flatLength(x - ex, z - ez) - radius;
    return (
      away > sea.haze * (height / (height + over + 2 * radius)) ||
      ((far - radius) * over) / (height + over) > sea.sight
    );
  }

  function pick(levels: readonly { readonly error: number }[], scale: number, distance: number) {
    // Metres that a shape may stray at this distance.
    const allowed = (now.stray * distance) / (pixels * scale);
    let chosen = 0;
    while (chosen < levels.length && (levels[chosen]?.error ?? Infinity) <= allowed) chosen++;
    return chosen;
  }

  /** Whether it shows even with something in front of it, as the glow round a find does. */
  const through = ({ material }: Mesh) =>
    Array.isArray(material) ? material.some((one) => !one.depthTest) : !material.depthTest;

  /** Whether it can be found again by how far away it is. */
  const solid = ({ material }: Mesh) =>
    Array.isArray(material) ? material.some((one) => one.depthWrite) : material.depthWrite;

  const still = (mesh: Mesh) =>
    mesh.onBeforeRender === Mesh.prototype.onBeforeRender &&
    !Array.isArray(mesh.material) &&
    !(mesh.material instanceof ShaderMaterial);

  /** The box round a mesh, or round all that it stands for. Null for what keeps changing. */
  function boxOf(mesh: Mesh, quiet = still(mesh)): Box3 | null {
    const { geometry } = mesh;
    const many = mesh instanceof InstancedMesh ? (mesh as InstancedMesh) : null;
    const list = many ? many.instanceMatrix : geometry.attributes['position'];
    if (!list || !('version' in list) || !quiet) return null;
    const holder = many ?? geometry;
    const known = boxes.get(holder);
    if (known && (!known.box || known.version === list.version)) return known.box;
    // What is moved about says so with every change, and is not worth this each time.
    const changes = known ? known.changes + 1 : 0;
    let made: Box3 | null = null;
    if (changes < 4) {
      holder.computeBoundingBox();
      made = holder.boundingBox?.clone() ?? null;
    }
    boxes.set(holder, { box: made, version: list.version, changes });
    return made;
  }

  /** Whether land hides the mesh whose ball is in `sphere`. Most things are less tall than that. */
  function behind(mesh: Mesh, radius: number) {
    const { x, y, z } = sphere.center;
    if (land.hides(x, y, z, radius)) return true;
    // Without anything in the way of its foot there is no need to look closer.
    if (!land.hides(x, y, z, radius, -radius)) return false;
    const own = boxOf(mesh);
    if (!own) return false;
    const { min, max } = box.copy(own).applyMatrix4(mesh.matrixWorld);
    const [mx, my, mz] = [(min.x + max.x) / 2, (min.y + max.y) / 2, (min.z + max.z) / 2];
    const wide = flatLength(max.x - min.x, max.z - min.z) / 2,
      tall = (max.y - min.y) / 2;
    // A ball that is larger than it has to be leaves room for something. So does this.
    const room =
      SWAY + Math.max(0, radius + lengthOf(mx - x, my - y, mz - z) - flatLength(wide, tall));
    return land.hides(mx, my, mz, wide + room, tall + room);
  }

  function swap(mesh: Mesh, geometry: BufferGeometry) {
    swapped.push({ mesh, geometry: mesh.geometry });
    mesh.geometry = geometry;
  }

  function registerMesh(mesh: Mesh) {
    const plain = mesh.intersectsFrustum === Mesh.prototype.intersectsFrustum;
    const original = mesh.intersectsFrustum.bind(mesh);
    const previous = Object.getOwnPropertyDescriptor(mesh, 'intersectsFrustum');
    mesh.intersectsFrustum = (frustum: Frustum) => {
      if (!plain && !original(frustum)) return false;
      if (!eye) return plain ? original(frustum) : true;
      const { geometry } = mesh;
      if (!geometry.boundingSphere) geometry.computeBoundingSphere();
      if (!geometry.boundingSphere) return false;
      sphere.copy(geometry.boundingSphere).applyMatrix4(mesh.matrixWorld);
      if (plain && !frustum.intersectsSphere(sphere)) return false;
      const { center, radius } = sphere;
      const far = lengthOf(center.x - ex, center.y - ey, center.z - ez);
      if (far > radius && radius * pixels < now.speck * far) return false;
      // An animal's skin says for itself how well it shows through the water.
      if (!('limb' in geometry.attributes) && drowned(center.x, center.y, center.z, radius, far))
        return false;
      if (behind(mesh, radius) && !through(mesh)) return false;
      rises(mesh, center, radius);
      const distance = far - radius;
      if (distance > 0 && still(mesh)) {
        const levels = levelsOf(geometry);
        if (levels.length) {
          const level = levels[pick(levels, radius / geometry.boundingSphere.radius, distance) - 1];
          if (level) swap(mesh, level.geometry);
        }
      }
      return true;
    };
    hooks.set(mesh, () => {
      if (previous) Object.defineProperty(mesh, 'intersectsFrustum', previous);
      else Reflect.deleteProperty(mesh, 'intersectsFrustum');
    });
  }

  /** One object whose pieces are each left out or simplified by themselves. */
  function registerParts(mesh: Mesh, parts: readonly Part[]) {
    const original = mesh.intersectsFrustum.bind(mesh);
    const drawing = drawInParts(mesh);
    const sight = mesh.geometry.userData['sight'] as InSight | undefined;
    const runs = parts.map((): PartRun => ({ start: 0, count: 0, far: 0, part: 0 }));
    mesh.intersectsFrustum = (frustum: Frustum) => {
      const whole = mesh.geometry.boundingSphere;
      if (!eye || !whole) return original(frustum);
      sphere.copy(whole).applyMatrix4(mesh.matrixWorld);
      if (!frustum.intersectsSphere(sphere)) return false;
      const { center } = sphere;
      const scale = sphere.radius / whole.radius;
      let shown = 0;
      // A mirror in the water shows what is seen from somewhere else.
      const sees = mirror ? undefined : sight?.(eye, mesh.matrixWorld);
      parts.forEach(({ center: middle, radius, tall = radius, finest, simpler }, n) => {
        center.set(middle[0], middle[1], middle[2]).applyMatrix4(mesh.matrixWorld);
        sphere.radius = radius * scale;
        if (!frustum.intersectsSphere(sphere)) return;
        const far = lengthOf(center.x - ex, center.y - ey, center.z - ez);
        if (far > sphere.radius && sphere.radius * pixels < now.speck * far) return;
        if (drowned(center.x, center.y, center.z, sphere.radius, far, tall * scale)) return;
        if (land.hides(center.x, center.y, center.z, sphere.radius, tall * scale)) return;
        if (sees && !sees(n)) return;
        const run = runs[shown++];
        if (!run) return;
        stands(center.y + tall * scale, flatLength(center.x - ex, center.z - ez) - sphere.radius);
        const near = far - sphere.radius;
        const { start, count } =
          (near > 0 ? simpler[pick(simpler, scale, near) - 1] : undefined) ?? finest;
        run.start = start;
        run.count = count;
        run.far = far;
        run.part = n;
      });
      if (!shown) return false;
      drawing.show(runs, shown, parts);
      parted.push(drawing);
      return true;
    };
    hooks.set(mesh, () => {
      Reflect.deleteProperty(mesh, 'intersectsFrustum');
      drawing.release();
    });
  }

  function registerInstances(mesh: InstancedMesh) {
    if (mesh.intersectsFrustum !== InstancedMesh.prototype.intersectsFrustum) return;
    const original = mesh.intersectsFrustum.bind(mesh);
    /**
     * One batch for each level, holding only what is in view. The first is the real shape. The
     * reflection has its own, or each drawing would have to send what the other one replaced.
     */
    const batches = new Map<number, InstancedMesh>();
    let places = new Float32Array(0);
    let widest = 0;
    let stamp: readonly number[] = [];
    const strewn = levelsIn(mesh.geometry).length ? drawStrewn(mesh) : null;

    /** Where each member is in the world, and how large. */
    function locate(ball: Sphere) {
      const { instanceMatrix, count } = mesh;
      const e = mesh.matrixWorld.elements;
      const next = [instanceMatrix.version, count, ball.radius, e[0], e[5], e[12], e[13], e[14]];
      if (next.every((value, i) => value === stamp[i])) return;
      stamp = next;
      if (places.length < count * 4) places = new Float32Array(instanceMatrix.count * 4);
      widest = 0;
      for (let i = 0; i < count; i++) {
        mesh.getMatrixAt(i, matrix);
        matrix.premultiply(mesh.matrixWorld);
        const radius = ball.radius * matrix.getMaxScaleOnAxis();
        point
          .copy(ball.center)
          .applyMatrix4(matrix)
          .toArray(places, 4 * i);
        places[4 * i + 3] = radius;
        widest = Math.max(widest, radius);
      }
    }
    function batchFor(level: number, geometry: BufferGeometry) {
      let batch = batches.get(level);
      if (!batch) {
        const made = new InstancedMesh(geometry, mesh.material, mesh.instanceMatrix.count);
        batch = made;
        batch.instanceMatrix.setUsage(DynamicDrawUsage);
        batch.matrixAutoUpdate = false;
        batch.receiveShadow = mesh.receiveShadow;
        batch.renderOrder = mesh.renderOrder;
        batch.boundingSphere = new Sphere();
        batch.count = 0;
        batch.intersectsFrustum = () => made.count > 0;
        // Whoever waits for the original to be drawn hears of the part that stands in for it.
        batch.onAfterRender = (...drawn) => {
          mesh.onAfterRender(...drawn);
        };
        batches.set(level, batch);
        ours.add(batch);
        mesh.add(batch);
      }
      if (batch.geometry !== geometry) batch.geometry = geometry;
      if (batch.material !== mesh.material) batch.material = mesh.material;
      if (mesh.instanceColor && !batch.instanceColor)
        batch.instanceColor = new InstancedBufferAttribute(
          new Float32Array(mesh.instanceMatrix.count * 3),
          3,
        ).setUsage(DynamicDrawUsage);
      batch.layers.mask = mesh.layers.mask;
      batch.matrixWorld.copy(mesh.matrixWorld);
      return batch;
    }
    function rest() {
      for (const batch of batches.values()) batch.count = 0;
    }

    /** Copy one member into a batch, noting whether the graphics card has to hear of it. */
    function put(batch: InstancedMesh, from: number) {
      const to = batch.count++;
      const source = mesh.instanceMatrix.array,
        target = batch.instanceMatrix.array;
      let moved = false;
      for (let j = 0; j < 16; j++) {
        const value = source[16 * from + j] ?? 0;
        if (target[16 * to + j] === value) continue;
        target[16 * to + j] = value;
        moved = true;
      }
      if (moved) batch.userData['moved'] = true;
      const paint = mesh.instanceColor?.array,
        copy = batch.instanceColor?.array;
      if (!paint || !copy) return;
      for (let j = 0; j < 3; j++) {
        const value = paint[3 * from + j] ?? 0;
        if (copy[3 * to + j] === value) continue;
        copy[3 * to + j] = value;
        batch.userData['tinted'] = true;
      }
    }
    function send(batch: InstancedMesh) {
      const { instanceMatrix, instanceColor, userData, count } = batch;
      if (userData['moved']) {
        instanceMatrix.clearUpdateRanges();
        instanceMatrix.addUpdateRange(0, count * 16);
        instanceMatrix.needsUpdate = true;
      }
      if (userData['tinted'] && instanceColor) {
        instanceColor.clearUpdateRanges();
        instanceColor.addUpdateRange(0, count * 3);
        instanceColor.needsUpdate = true;
      }
      userData['moved'] = userData['tinted'] = false;
    }

    mesh.intersectsFrustum = (frustum) => {
      rest();
      if (mirror && mesh.userData[UNREFLECTED] === true) return false;
      if (!mesh.count || !original(frustum)) return false;
      if (!eye || !mesh.boundingSphere || mesh.morphTexture) return true;
      const { geometry } = mesh;
      if (!geometry.boundingSphere) geometry.computeBoundingSphere();
      const ball = geometry.boundingSphere;
      if (!ball) return true;
      sphere.copy(mesh.boundingSphere).applyMatrix4(mesh.matrixWorld);
      const { center, radius } = sphere;
      const far = lengthOf(center.x - ex, center.y - ey, center.z - ez);
      if (drowned(center.x, center.y, center.z, radius, far)) return false;
      const seen = through(mesh);
      if (!seen && behind(mesh, radius)) return false;
      const near = Math.max(0.01, far - radius);
      const speck = now.speck * ((mesh.userData[SPECK] as number | undefined) ?? 1);
      if (strewn) {
        if (strewn.show({ eye: at, pixels, stray: now.stray }, near, speck, spare > 0)) spare--;
        parted.push(strewn);
        rises(mesh, center, radius);
        return strewn.any();
      }
      locate(ball);
      if (widest * pixels < speck * near) return false;
      const levels = still(mesh) ? levelsOf(geometry) : [];
      const loose = (mesh.userData[LOOSE] as number | undefined) ?? 1;
      let first = Infinity;
      for (let i = 0; i < mesh.count; i++) {
        const x = places[4 * i] ?? 0,
          y = places[4 * i + 1] ?? 0,
          z = places[4 * i + 2] ?? 0,
          size = places[4 * i + 3] ?? 0;
        sphere.center.set(x, y, z);
        sphere.radius = size;
        if (!frustum.intersectsSphere(sphere)) continue;
        const reach = lengthOf(x - ex, y - ey, z - ez);
        if (size * pixels < speck * reach || drowned(x, y, z, size, reach)) continue;
        if (!seen && land.hides(x, y, z, size)) continue;
        stands(y + size, flatLength(x - ex, z - ez) - size);
        const level = pick(levels, size / ball.radius, loose * Math.max(0.01, reach - size));
        const batch = batchFor(level + (mirror ? 16 : 0), levels[level - 1]?.geometry ?? geometry);
        put(batch, i);
        // Batches are drawn from the front. Their nearest member says where that is.
        if (batch.count === 1 || reach < first) {
          first = Math.min(first, reach);
          batch.boundingSphere?.center
            .set(x, y, z)
            .applyMatrix4(matrix.copy(mesh.matrixWorld).invert());
        }
      }
      for (const batch of batches.values()) if (batch.count) send(batch);
      // The batches stand in for it.
      return false;
    };
    const release = () => {
      Reflect.deleteProperty(mesh, 'intersectsFrustum');
      for (const batch of batches.values()) {
        batch.removeFromParent();
        batch.dispose();
      }
      batches.clear();
      strewn?.release();
      mesh.removeEventListener('dispose', release);
    };
    mesh.addEventListener('dispose', release);
    hooks.set(mesh, release);
  }

  /** Find out what the land hides from here, as wide as the view is. */
  function lookRound({ matrixWorld: { elements: e }, projectionMatrix }: PerspectiveCamera) {
    const wide = 1 / projectionMatrix.elements[0],
      high = 1 / projectionMatrix.elements[5];
    const heading = Math.atan2(-e[10], -e[8]);
    // With straight up or straight down in view there is some of every direction in it.
    const pole = Math.abs(e[9]);
    let half = Math.abs(e[1]) <= wide * pole && Math.abs(e[5]) <= high * pole ? Math.PI : 0;
    // Otherwise it goes furthest round in one of its corners.
    for (const right of [-wide, wide])
      for (const up of [-high, high]) {
        const turn =
          Math.atan2(right * e[2] + up * e[6] - e[10], right * e[0] + up * e[4] - e[8]) - heading;
        half = Math.max(half, Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))));
      }
    land.look(ex, ey, ez, heading, half, 1 / pixels);
  }

  return {
    register(object: Object3D) {
      if (!(object instanceof Mesh) || ours.has(object) || hooks.has(object)) return;
      loose.add(object as Mesh);
      if (object instanceof SkinnedMesh) return;
      if ('trim' in object) rings.add(object as unknown as Ring);
      if (!object.frustumCulled) return;
      const parts = (object as Mesh).geometry.userData['parts'] as readonly Part[] | undefined;
      if (parts) {
        registerParts(object as Mesh, parts);
        const lows = (object as Mesh).geometry.userData['lows'] as Promise<Lows> | undefined;
        void lows?.then((known) => {
          if (!hooks.has(object)) return;
          object.updateWorldMatrix(true, false);
          const { elements } = object.matrixWorld;
          land.add(object, elements[12], elements[14], known);
        });
      } else if (object instanceof InstancedMesh) {
        const { geometry, instanceMatrix } = object as InstancedMesh;
        if (instanceMatrix.count >= FEW && triangles(geometry) * instanceMatrix.count >= WORTHWHILE)
          registerInstances(object as InstancedMesh);
      } else registerMesh(object as Mesh);
      if (hooks.has(object)) loose.delete(object as Mesh);
    },
    remove(object: Object3D) {
      if (object instanceof Mesh) loose.delete(object as Mesh);
      hooks.get(object)?.();
      hooks.delete(object);
      land.remove(object);
      rings.delete(object as unknown as Ring);
    },
    setQuality(next: QualityPreset) {
      limits = LIMITS[next];
    },
    /** Call straight before a drawing. `height` is that of the picture, in pixels. */
    begin(camera: PerspectiveCamera, height: number, water: Sea | null, reflection = false) {
      eye = camera;
      sea = water;
      mirror = reflection;
      now = reflection ? MIRROR : limits;
      const e = camera.matrixWorld.elements;
      ex = e[12];
      ey = e[13];
      ez = e[14];
      pixels = (height / 2) * camera.projectionMatrix.elements[5];
      at.set(ex, ey, ez);
      spare = STREWN_AT_ONCE;
      if (reflection) land.rest();
      else lookRound(camera);
      if (reflection) return;
      above = !sea?.out;
      if (!sea) return;
      const { depth, level, sight } = sea;
      if (depth > 0 && !above) loose.forEach(wander);
      if (depth > 0)
        for (const ring of rings) {
          const back = ring.trim(
            ex,
            ez,
            (foot, head, near) => mirrored(foot, head, near) || (head < level && near > sight),
          );
          if (back) trimmed.push(back);
        }
    },
    /**
     * For an eye under water, once everything solid has been drawn: whether any of it stands so high
     * over the surface that it shows through. Always, if it cannot be told.
     */
    breaks: () => above,
    /** Give back every shape and count that was changed for the drawing. */
    end() {
      eye = undefined;
      for (const { mesh, geometry } of swapped) mesh.geometry = geometry;
      for (const drawing of parted) drawing.whole();
      for (const back of trimmed) back();
      swapped.length = parted.length = trimmed.length = 0;
    },
    /** Make some of the simpler shapes that the last drawings asked for. */
    advance(budget = BUDGET_MS) {
      if (!waiting.size) return;
      const until = performance.now() + budget;
      for (const geometry of waiting) {
        build(geometry);
        if (performance.now() >= until) break;
      }
    },
    /** Every simpler shape there is so far. */
    made: (): readonly BufferGeometry[] => [...made],
    /** Make a shape's simpler copies ready before anybody looks at it. */
    prepare(object: Object3D) {
      if (!(object instanceof Mesh) || !hooks.has(object) || !still(object as Mesh)) return;
      const { geometry } = object as Mesh;
      if (!geometry.userData['parts']) levelsOf(geometry);
    },
    dispose() {
      for (const geometry of made) geometry.dispose();
      made.clear();
      waiting.clear();
    },
  };
}
