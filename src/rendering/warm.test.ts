import {
  BoxGeometry,
  LOD,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Scene,
  SpotLight,
  type WebGLRenderer,
} from 'three';
import { afterEach, expect, it, vi } from 'vitest';
import { prepare, warmScene } from './warm';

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
