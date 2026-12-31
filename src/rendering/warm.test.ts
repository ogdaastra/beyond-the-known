import {
  BoxGeometry,
  DataTexture,
  DirectionalLight,
  InstancedBufferGeometry,
  InstancedMesh,
  LOD,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Scene,
  SpotLight,
  type WebGLRenderer,
  type Object3D,
} from 'three';
import { afterEach, expect, it, vi } from 'vitest';
import { WAITS } from '../contracts';
import {
  createArrivals,
  createDelivery,
  createHeadStart,
  prepare,
  drawables,
  picturesOf,
  showAll,
  warmScene,
} from './warm';

function place() {
  const scene = new Scene();
  const hidden = new Mesh(new BoxGeometry(), new MeshBasicMaterial());
  hidden.visible = false;
  const near = new Mesh(new BoxGeometry(), new MeshBasicMaterial());
  const far = new Mesh(new BoxGeometry(), new MeshBasicMaterial());
  const lod = new LOD();
  lod.addLevel(near, 0);
  lod.addLevel(far, 30);
  far.visible = false;
  const lamp = new SpotLight();
  lamp.visible = false;
  scene.add(hidden, lod, lamp);
  return { scene, hidden, near, far, lod, lamp };
}

function setup() {
  let bound: unknown = null;
  const renderer = {
    compileAsync: vi.fn(() => Promise.resolve()),
    getRenderTarget: () => bound,
    setRenderTarget: vi.fn((target: unknown) => {
      bound = target;
    }),
    render: vi.fn(),
  };
  return { renderer, gl: renderer as unknown as WebGLRenderer };
}

afterEach(() => {
  vi.useRealTimers();
});

it('draws what is hidden, far or behind once, off the screen, and leaves the scene as it was', async () => {
  const { scene, hidden, near, far, lod, lamp } = place();
  const { renderer, gl } = setup();
  const seen: boolean[] = [];
  renderer.render.mockImplementation(() => {
    expect(gl.getRenderTarget()).not.toBeNull();
    for (const mesh of [hidden, near, far]) seen.push(mesh.visible && !mesh.frustumCulled);
    // One more light would be a different set of shaders.
    seen.push(!lamp.visible, !lod.autoUpdate);
  });
  await warmScene(gl, scene, new PerspectiveCamera());
  expect(seen).toEqual([true, true, true, true, true]);
  expect([hidden.visible, near.visible, far.visible, lamp.visible]).toEqual([
    false,
    true,
    false,
    false,
  ]);
  expect([hidden, near, far].every((mesh) => mesh.frustumCulled)).toBe(true);
  expect(lod.autoUpdate).toBe(true);
  expect(gl.getRenderTarget()).toBeNull();
});

it('has one of a crowd drawn where nobody is yet', async () => {
  const { renderer, gl } = setup();
  const scene = new Scene();
  const herd = new InstancedMesh(new BoxGeometry(), new MeshBasicMaterial(), 5);
  herd.count = 0;
  const sparks = new Mesh(new InstancedBufferGeometry(), new MeshBasicMaterial());
  sparks.geometry.instanceCount = 0;
  const some = new InstancedMesh(new BoxGeometry(), new MeshBasicMaterial(), 3);
  scene.add(herd, sparks, some);
  const counts = () => [herd.count, sparks.geometry.instanceCount, some.count];
  let seen: number[] = [];
  renderer.render.mockImplementation(() => {
    seen = counts();
  });
  await warmScene(gl, scene, new PerspectiveCamera());
  expect(seen).toEqual([1, 1, 3]);
  expect(counts()).toEqual([0, 0, 3]);
});

it('can leave some of it for another time, but not what hangs on that', () => {
  const { renderer, gl } = setup();
  const scene = new Scene();
  const mesh = () => new Mesh(new BoxGeometry(), new MeshBasicMaterial());
  const [first, child, second] = [mesh(), mesh(), mesh()];
  first.add(child);
  scene.add(first, second);
  const all = drawables(scene);
  expect(all).toEqual([first, child, second]);
  const camera = new PerspectiveCamera();
  const drawn: Object3D[] = [];
  renderer.render.mockImplementation(() => {
    drawn.push(...all.filter(({ layers }) => layers.test(camera.layers)));
  });
  showAll(gl, scene, camera, new Set([first, second]));
  showAll(gl, scene, camera, new Set([child]));
  expect(drawn).toEqual([child, first, second]);
  expect(all.every(({ layers }) => layers.mask === 1)).toBe(true);
});

it('has something else done while the driver builds, and draws only then', async () => {
  const { scene } = place();
  const { renderer, gl } = setup();
  const order: string[] = [];
  renderer.compileAsync.mockImplementation(async () => {
    order.push('asked');
    await Promise.resolve();
    order.push('there');
  });
  renderer.render.mockImplementation(() => order.push('drawn'));
  await warmScene(gl, scene, new PerspectiveCamera(), {
    meanwhile: () => {
      order.push('meanwhile');
    },
    built: () => {
      order.push('built');
    },
  });
  expect(order).toEqual(['asked', 'meanwhile', 'there', 'built', 'drawn']);
});

it('sends every picture once, also those that only a shader names', () => {
  const map = new DataTexture(new Uint8Array(4), 1, 1);
  const named = new DataTexture(new Uint8Array(4), 1, 1);
  const unloaded = new DataTexture(new Uint8Array(4), 1, 1);
  map.needsUpdate = named.needsUpdate = true;
  const material = new MeshBasicMaterial({ map });
  const scene = new Scene();
  scene.add(new Mesh(new BoxGeometry(), material), new Mesh(new BoxGeometry(), material));
  const found = picturesOf(
    {
      properties: {
        get: () => ({ uniforms: { a: { value: [named, map] }, b: { value: unloaded } } }),
      },
    } as unknown as WebGLRenderer,
    scene,
  );
  expect(found).toEqual([map, named]);
});

it('puts everything back when a draw fails, and does not wait for ever on a slow driver', async () => {
  vi.useFakeTimers();
  const { scene, hidden } = place();
  const { renderer, gl } = setup();
  renderer.compileAsync.mockReturnValue(new Promise(() => undefined));
  renderer.render.mockImplementation(() => {
    throw new Error('lost');
  });
  const warmed = warmScene(gl, scene, new PerspectiveCamera());
  const failed = expect(warmed).rejects.toThrow('lost');
  await vi.advanceTimersByTimeAsync(12_000);
  await failed;
  expect(hidden.visible).toBe(false);
  expect(gl.getRenderTarget()).toBeNull();
});

it('gets what arrives during play ready for the scene it is about to stand in', async () => {
  const { scene, hidden } = place();
  const { renderer, gl } = setup();
  const camera = new PerspectiveCamera();
  renderer.compileAsync.mockReturnValue(Promise.reject(new Error('lost')));
  prepare(gl, hidden, camera, scene);
  await Promise.resolve();
  expect(renderer.compileAsync).toHaveBeenCalledWith(hidden, camera, scene);
  expect(hidden.visible).toBe(false);
});

it('sends shapes a few at a time, one triangle each, and leaves them as they were', () => {
  const { renderer, gl } = setup();
  const delivery = createDelivery();
  const crowd = new Scene();
  for (let i = 0; i < 4; i++) crowd.add(new Mesh(new BoxGeometry(), new MeshBasicMaterial()));
  const hidden = new BoxGeometry();
  crowd.add(new Mesh(hidden, new MeshBasicMaterial()));
  hidden.setDrawRange(6, 0);
  const sent: number[] = [];
  renderer.render.mockImplementation((...args: unknown[]) => {
    const { children } = args[0] as { children: { geometry: BoxGeometry }[] };
    sent.push(children.length);
    for (const child of children) expect(child.geometry.drawRange).toEqual({ start: 0, count: 3 });
  });
  delivery.queue(crowd);
  for (let i = 0; i < 4; i++) delivery.advance(gl);
  expect(sent).toEqual([3, 2]);
  expect(hidden.drawRange).toEqual({ start: 6, count: 0 });
  // They are there now.
  delivery.queue(crowd);
  delivery.advance(gl);
  expect(sent).toHaveLength(2);
  expect(gl.getRenderTarget()).toBeNull();
});

it('sends where a crowd stands without drawing it', () => {
  const { renderer, gl } = setup();
  const delivery = createDelivery();
  const crowd = new InstancedMesh(new BoxGeometry(), new MeshBasicMaterial(), 9);
  let sent = 0;
  renderer.render.mockImplementation((...args: unknown[]) => {
    for (const child of (args[0] as Scene).children)
      if (child instanceof InstancedMesh) {
        expect(child.instanceMatrix).toBe(crowd.instanceMatrix);
        expect((child.material as MeshBasicMaterial).visible).toBe(false);
        sent++;
      }
  });
  delivery.queue(crowd);
  delivery.advance(gl);
  delivery.queue(crowd);
  delivery.advance(gl);
  expect(sent).toBe(1);
  // Whatever is taken away again before its turn is not sent at all.
  const gone = new InstancedMesh(new BoxGeometry(), new MeshBasicMaterial(), 2);
  delivery.queue(gone);
  delivery.drop(gone);
  delivery.advance(gl);
  expect(sent).toBe(1);
});

it('leaves out what arrives until its shaders are built, and nothing that has them already', () => {
  const { gl, renderer } = setup();
  const built = new Map<unknown, boolean>();
  const compile = vi.fn();
  Object.assign(renderer, {
    compile,
    properties: {
      get: (each: unknown) => ({ currentProgram: { isReady: () => built.get(each) } }),
    },
  });
  const [scene, camera, arrivals] = [new Scene(), new PerspectiveCamera(), createArrivals()];
  const arrive = (ready: boolean) => {
    const mesh = new Mesh(new BoxGeometry(), new MeshBasicMaterial());
    mesh.layers.set(1);
    built.set(mesh.material, ready);
    return mesh;
  };
  const [known, unknown, slow] = [arrive(true), arrive(false), arrive(false)];
  const group = new Scene().add(known, unknown, slow);
  const seen = () => [known, unknown, slow].map(({ layers }) => layers.mask);
  arrivals.add(group);
  arrivals.advance(gl, scene, camera);
  expect(compile).toHaveBeenCalledExactlyOnceWith(group, camera, scene);
  expect(seen()).toEqual([2, 0, 0]);
  built.set(unknown.material, true);
  arrivals.advance(gl, scene, camera);
  expect(seen()).toEqual([2, 2, 0]);
  // A driver that never answers does not keep anything out for good.
  for (let i = 0; i < 240; i++) arrivals.advance(gl, scene, camera);
  expect(seen()).toEqual([2, 2, 2]);
  arrivals.add(slow);
  arrivals.advance(gl, scene, camera);
  arrivals.drop(slow);
  expect(seen()).toEqual([2, 2, 2]);
  expect(compile).toHaveBeenCalledTimes(2);
});

it('gives the driver each new shader as soon as something needs it, for the lights there will be', async () => {
  const scene = new Scene();
  const camera = new PerspectiveCamera();
  const seen: number[] = [];
  const compile = vi.fn(() => {
    let lamps = 0;
    scene.traverse((part) => (lamps += Number(part instanceof SpotLight)));
    seen.push(lamps);
  });
  const start = createHeadStart({ compile } as unknown as WebGLRenderer, scene, camera);
  const put = async (object: Mesh | SpotLight) => {
    start.add(object);
    scene.add(object);
    await Promise.resolve();
  };
  const material = new MeshBasicMaterial();
  const first = new Mesh(new BoxGeometry(), material);
  await put(first);
  expect(compile).not.toHaveBeenCalled();
  scene.add(new DirectionalLight());
  await put(new Mesh(new BoxGeometry(), material));
  expect(compile).toHaveBeenCalledWith(first, camera, scene);
  // The same again needs nothing, but a crowd of it does.
  await put(new Mesh(new BoxGeometry(), material));
  expect(compile).toHaveBeenCalledTimes(1);
  await put(new InstancedMesh(new BoxGeometry(), material, 2));
  expect(compile).toHaveBeenCalledTimes(2);
  // This one shares its shader with others, and they are not all there yet.
  const shared = new MeshBasicMaterial();
  shared.userData[WAITS] = true;
  await put(new Mesh(new BoxGeometry(), shared));
  expect(compile).toHaveBeenCalledTimes(2);
  await put(new SpotLight());
  await put(new Mesh(new BoxGeometry(), new MeshBasicMaterial()));
  expect(seen).toEqual([1, 1, 1]);
  start.end();
  expect(scene.children.filter((part) => part instanceof SpotLight)).toHaveLength(1);
});
