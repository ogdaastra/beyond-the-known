import {
  BoxGeometry,
  DirectionalLight,
  InstancedMesh,
  LOD,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Scene,
  SpotLight,
  Texture,
  type BufferGeometry,
  type Camera,
  type Object3D,
  type WebGLRenderer,
} from 'three';
import { WAITS } from '../contracts';
import { joined, type FirstDraws } from './first-draws';
import { picture } from './sea-view';
import type { Turns } from './turns';

/** Milliseconds between two looks at what the driver has built by now. */
const BREATH = 15;

/**
 * While the land and all that lives there are being made, the driver has nothing to do, and it works
 * by itself. So it is given each shader as soon as something needs it. Most are there by the time
 * that the last thing stands in its place.
 */
export function createHeadStart(
  renderer: WebGLRenderer,
  scene: Scene,
  camera: Camera,
  /** Whoever draws with them as soon as they are there. */
  draws?: Pick<FirstDraws, 'owe' | 'advance'>,
) {
  /** Shaders are built for a number of lights, and the lamp in the diver's hand comes late. */
  const lamp = new SpotLight(0, 0);
  const met = new Set<string>();
  /** What came before there was any daylight. */
  const early: Object3D[] = [];
  let day = false;
  scene.add(lamp);
  // Whenever the land takes a breath.
  const pulse = draws && setInterval(draws.advance, BREATH);

  /** What may need a shader in it that nothing before it did. */
  function news(object: Object3D): Object3D[] {
    const all: Object3D[] = [];
    object.traverse((part) => {
      if (!('material' in part)) return;
      for (const material of [(part as Mesh).material].flat()) {
        if (material.userData[WAITS]) return;
        const colours = part instanceof InstancedMesh ? String(!!part.instanceColor) : '';
        const key = `${String(material.id)} ${part.type} ${colours}`;
        if (!met.has(key)) all.push(part);
        met.add(key);
      }
    });
    return [...new Set(all)];
  }

  return {
    add(object: Object3D) {
      object.traverse((part) => {
        if (part instanceof SpotLight) scene.remove(lamp);
      });
      // Whoever adds it may still be dressing its material, so wait until they are done.
      queueMicrotask(() => {
        early.push(object);
        if (!day)
          scene.traverse((part) => {
            day ||= part instanceof DirectionalLight;
          });
        if (!day) return;
        for (const each of early.splice(0)) {
          const fresh = each.parent ? news(each) : [];
          if (!fresh.length) continue;
          renderer.compile(each, camera, scene);
          for (const part of fresh) draws?.owe(part);
        }
        draws?.advance();
      });
    },
    /** Everything is there. */
    end() {
      clearInterval(pulse);
      scene.remove(lamp);
      lamp.dispose();
    },
    /** What was not added by itself, once its shaders have been asked for as well. */
    rest() {
      for (const part of news(scene)) draws?.owe(part);
    },
  };
}

/** Longest wait for the driver, in seconds. Whatever is left compiles when it is first drawn. */
const PATIENCE = 12;

/**
 * Get everything that stands in the scene ready to be drawn, seen or not: its shaders built and its
 * shapes on the graphics card. Without this the first look at a new place stops the game while the
 * driver catches up, which is felt most when crossing into it at speed.
 */
export async function warmScene(
  renderer: WebGLRenderer,
  scene: Scene,
  camera: Camera,
  {
    meanwhile,
    waiting,
    built,
    show = () => {
      showAll(renderer, scene, camera);
    },
  }: {
    /** Something to do while the driver builds them. It does that by itself. */
    readonly meanwhile?: () => void | Promise<void>;
    /** Called again and again until they are there. */
    readonly waiting?: () => void;
    /** Called when they are there, before anything is drawn. */
    readonly built?: () => void | Promise<void>;
    /** Draws all of it once. */
    readonly show?: () => void | Promise<void>;
  } = {},
): Promise<void> {
  const ready = renderer.compileAsync(scene, camera);
  await meanwhile?.();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const again = waiting && setInterval(waiting, BREATH);
  const late = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, PATIENCE * 1000);
  });
  try {
    await Promise.race([ready, late]);
  } finally {
    clearTimeout(timer);
    clearInterval(again);
  }
  await built?.();
  await show();
}

/** All that can be drawn in a scene. */
export function drawables(scene: Object3D): Object3D[] {
  const all: Object3D[] = [];
  scene.traverse((object) => {
    if ('material' in object) all.push(object);
  });
  return all;
}

const isLod = (object: Object3D): object is LOD => object instanceof LOD;
/**
 * Has everything take its finest shape, as if the camera was right beside it, and keep that until it
 * may go back. Some only shape their finest detail when they are first close.
 */
export function unfold(scene: Scene, camera: Camera): () => void {
  const all: [LOD, boolean][] = [];
  scene.traverse((object) => {
    if (!isLod(object)) return;
    const { autoUpdate } = object;
    const further: unknown = object.userData['further'];
    object.userData['further'] = Infinity;
    object.update(camera);
    object.userData['further'] = further;
    object.autoUpdate = false;
    all.push([object, autoUpdate]);
  });
  return () => {
    for (const [object, autoUpdate] of all) object.autoUpdate = autoUpdate;
  };
}

/**
 * Draw everything in the scene once, where nobody sees it. The point is what that leaves behind.
 * Whoever leaves some of it for another time has unfolded the scene already, once for all of it.
 */
export function showAll(
  renderer: WebGLRenderer,
  scene: Scene,
  camera: Camera,
  without?: ReadonlySet<Object3D>,
): void {
  const undo: (() => void)[] = [];
  if (!without) undo.push(unfold(scene, camera));
  const reveal = (object: Object3D) => {
    const { visible, frustumCulled } = object;
    if (without?.has(object)) {
      const { mask } = object.layers;
      // What hangs on it may still be drawn.
      object.layers.mask = 0;
      undo.push(() => {
        object.layers.mask = mask;
      });
    }
    const leave = joined(object);
    if (leave) undo.push(leave);
    // A light that is off has to stay off, or everything would be built for one more of them.
    if (visible && !frustumCulled) return;
    if (!('isLight' in object)) object.visible = true;
    object.frustumCulled = false;
    undo.push(() => {
      object.visible = visible;
      object.frustumCulled = frustumCulled;
    });
  };
  scene.traverse(reveal);
  const scrap = picture(false);
  const target = renderer.getRenderTarget();
  try {
    renderer.setRenderTarget(scrap);
    renderer.render(scene, camera);
  } finally {
    renderer.setRenderTarget(target);
    scrap.dispose();
    for (const step of undo.reverse()) step();
  }
}

const isPicture = (value: unknown): value is Texture => value instanceof Texture;
/**
 * The pictures that everything in the scene is painted with, to send with `initTexture`. Call it once
 * its shaders have been asked for: many pictures are only named there.
 */
export function picturesOf(renderer: WebGLRenderer, scene: Object3D): Texture[] {
  const met = new Set<unknown>();
  const found: Texture[] = [];
  const note = (value: unknown) => {
    if (!isPicture(value) || met.has(value)) return;
    met.add(value);
    // What is drawn on the graphics card is there already, and some have not been loaded.
    if (
      value.version &&
      value.image &&
      !value.isRenderTargetTexture &&
      !('isDepthTexture' in value)
    )
      found.push(value);
  };
  scene.traverse((object) => {
    if (!('material' in object)) return;
    for (const material of [(object as Mesh).material].flat()) {
      if (met.has(material)) continue;
      met.add(material);
      Object.values(material).forEach(note);
      const { uniforms } = renderer.properties.get(material) as {
        uniforms?: Readonly<Record<string, { readonly value: unknown }>>;
      };
      for (const { value } of Object.values(uniforms ?? {})) [value].flat().forEach(note);
    }
  });
  return found;
}

/**
 * Something that arrives during play has its shaders built then, in the background, not when it is
 * first seen. Whoever adds it may still be dressing its material, so wait until they are done.
 */
export function prepare(
  renderer: WebGLRenderer,
  object: Object3D,
  camera: Camera,
  scene: Scene,
): void {
  queueMicrotask(() => {
    // If this fails, so does the first draw, which says why.
    renderer.compileAsync(object, camera, scene).catch(() => undefined);
  });
}

/** Frames that something can be kept waiting for its shaders. After that it is drawn regardless. */
const LONGEST = 240;

/**
 * What arrives in the world during play and needs a shader that nothing before it did. It is left
 * out of the picture until the driver has built that, because the first draw would otherwise stop
 * the game until it has. Everything else is there from its first frame.
 */
export function createArrivals() {
  type Drawn = Object3D & Pick<Mesh, 'material'>;
  const fresh = new Set<Object3D>();
  const held = new Map<Drawn, { readonly mask: number; frames: number }>();

  const drawn = (object: Object3D): object is Drawn => 'material' in object;
  /** Whether the first draw with these has nothing left to wait for. */
  const built = ({ properties }: WebGLRenderer, { material }: Drawn) =>
    [material].flat().every((each) => {
      const { currentProgram } = properties.get(each) as {
        currentProgram?: { isReady(): boolean };
      };
      return !currentProgram || currentProgram.isReady();
    });
  const show = (object: Drawn) => {
    const kept = held.get(object);
    if (kept && !object.layers.mask) object.layers.mask = kept.mask;
    held.delete(object);
  };

  return {
    add(object: Object3D) {
      fresh.add(object);
    },
    /** Call once a frame, just before the world is drawn. */
    advance(renderer: WebGLRenderer, scene: Scene, camera: Camera) {
      for (const [object, kept] of held)
        if (++kept.frames > LONGEST || built(renderer, object)) show(object);
      for (const object of fresh) {
        renderer.compile(object, camera, scene);
        object.traverse((part) => {
          if (!drawn(part) || held.has(part) || built(renderer, part)) return;
          held.set(part, { mask: part.layers.mask, frames: 0 });
          part.layers.mask = 0;
        });
      }
      fresh.clear();
    },
    drop(object: Object3D) {
      fresh.delete(object);
      if (!held.size) return;
      object.traverse((part) => {
        if (drawn(part)) show(part);
      });
    },
  };
}

/** Shapes to send in one frame of play, and points after which that is enough. */
const PARCELS = 3;
const POINTS = 12_000;

/** Sends shapes to the graphics card before they are first drawn, a few at a time during play. */
export function createDelivery() {
  const waiting = new Set<BufferGeometry>();
  const known = new WeakSet<BufferGeometry>();
  /** Where many of one thing stand, which three sends apart from their shape. */
  const crowds = new Set<InstancedMesh>();
  const met = new WeakSet<InstancedMesh>();
  const scene = new Scene();
  scene.matrixWorldAutoUpdate = false;
  const camera = new PerspectiveCamera();
  const material = new MeshBasicMaterial({ depthTest: false });
  /** Three sends the places of such a crowd, and then finds that there is nothing to draw. */
  const nothing = new MeshBasicMaterial({ visible: false });
  let scrap: ReturnType<typeof picture> | undefined;

  function gather(object: Object3D) {
    object.traverse((child) => {
      if (!(child instanceof Mesh)) return;
      const { geometry } = child as Mesh;
      if (!known.has(geometry)) waiting.add(geometry);
      if (child instanceof InstancedMesh && !met.has(child as InstancedMesh))
        crowds.add(child as InstancedMesh);
    });
  }

  function send(
    renderer: WebGLRenderer,
    shapes: readonly BufferGeometry[],
    groups: readonly InstancedMesh[] = [],
  ) {
    for (const group of groups) {
      crowds.delete(group);
      met.add(group);
      const parcel = new InstancedMesh(group.geometry, nothing, 0);
      parcel.instanceMatrix = group.instanceMatrix;
      parcel.instanceColor = group.instanceColor;
      parcel.frustumCulled = false;
      scene.add(parcel);
    }
    for (const shape of shapes) {
      waiting.delete(shape);
      known.add(shape);
      const parcel = new Mesh(shape, material);
      parcel.frustumCulled = false;
      scene.add(parcel);
    }
    // Nobody sees this one either.
    scrap ??= picture(false);
    const target = renderer.getRenderTarget();
    const ranges = shapes.map(({ drawRange }) => ({ ...drawRange }));
    try {
      // One triangle of each brings all of it, also where whoever owns it has hidden every part.
      for (const shape of shapes) shape.setDrawRange(0, 3);
      renderer.setRenderTarget(scrap);
      renderer.render(scene, camera);
    } finally {
      renderer.setRenderTarget(target);
      shapes.forEach((shape, i) => {
        const range = ranges[i];
        if (range) shape.setDrawRange(range.start, range.count);
      });
      scene.clear();
    }
  }

  return {
    /** Have its own shaders built before all others, so that it never waits for theirs. */
    compile(renderer: WebGLRenderer) {
      // Three tells shapes with normals from those without.
      const all = [new BoxGeometry(), new BoxGeometry().deleteAttribute('normal')];
      for (const shape of all) scene.add(new Mesh(shape, material));
      renderer.compile(scene, camera);
      scene.clear();
    },
    queue: gather,
    /**
     * Send everything that stands here, and these as well, while nobody is waiting on a frame. `deal`
     * may hand it over a few at a time.
     */
    async stock(
      renderer: WebGLRenderer,
      object: Object3D,
      deal: Turns['deal'],
      others: readonly BufferGeometry[] = [],
    ): Promise<void> {
      gather(object);
      for (const shape of others) if (!known.has(shape)) waiting.add(shape);
      const load = [...waiting].filter(({ attributes }) => attributes['position']);
      if (load.length)
        await deal(load, (some) => {
          send(renderer, some);
        });
      const groups = [...crowds];
      if (groups.length)
        await deal(groups, (some) => {
          send(renderer, [], some);
        });
    },
    /** Send a few of those that wait. Call once a frame. */
    advance(renderer: WebGLRenderer) {
      if (!waiting.size && !crowds.size) return;
      const load: BufferGeometry[] = [];
      let points = 0;
      for (const shape of waiting) {
        const { position } = shape.attributes;
        waiting.delete(shape);
        // Whatever is still empty is sent when it has a shape.
        if (!position) continue;
        load.push(shape);
        points += position.count;
        if (load.length >= PARCELS || points > POINTS) break;
      }
      const groups = [...crowds].slice(0, PARCELS);
      if (load.length || groups.length) send(renderer, load, groups);
    },
    /** It is gone before anybody saw it. */
    drop(object: Object3D) {
      if (!waiting.size && !crowds.size) return;
      object.traverse((child) => {
        if (child instanceof Mesh) waiting.delete((child as Mesh).geometry);
        if (child instanceof InstancedMesh) crowds.delete(child as InstancedMesh);
      });
    },
    dispose() {
      waiting.clear();
      crowds.clear();
      nothing.dispose();
      material.dispose();
      scrap?.dispose();
    },
  };
}
