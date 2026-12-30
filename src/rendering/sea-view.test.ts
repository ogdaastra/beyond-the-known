import {
  Group,
  Mesh,
  Object3D,
  PerspectiveCamera,
  Scene,
  SphereGeometry,
  Vector3,
  Vector4,
  type RenderItem,
  type WebGLRenderer,
} from 'three';
import { expect, it, vi } from 'vitest';
import {
  ALOFT,
  createSeaView,
  drawsInSoftware,
  mirrorCamera,
  mirrorRows,
  steepestSight,
  surfaceShows,
  transparentOrder,
} from './sea-view';

const setup = () => {
  const camera = new PerspectiveCamera(70, 1.6, 0.1, 2000);
  camera.position.set(4, 3.5, 20);
  camera.lookAt(-6, 0.4, -14);
  camera.updateMatrixWorld();
  const mirror = new PerspectiveCamera();
  mirrorCamera(camera, 1, mirror);
  const clip = (eye: PerspectiveCamera, [x, y, z]: readonly [number, number, number]) =>
    new Vector4(x, y, z, 1).applyMatrix4(eye.matrixWorldInverse).applyMatrix4(eye.projectionMatrix);
  return { camera, mirror, clip };
};

it('sees from under the surface what the surface shows to the eye', () => {
  const { camera, mirror, clip } = setup();
  expect(new Vector3().setFromMatrixPosition(mirror.matrixWorld).toArray()).toEqual([
    4,
    expect.closeTo(-1.5),
    20,
  ]);
  for (const [x, y, z] of [
    [-3, 6, -10],
    [-9, 14, -40],
    [2, 1.2, 4],
  ] as const) {
    const real = clip(mirror, [x, y, z]);
    // The eye finds the reflection where the point would be if it hung below the water. The
    // picture itself is the other way round, as in any mirror.
    const seen = clip(camera, [x, 2 - y, z]);
    expect(real.w).toBeCloseTo(seen.w, 4);
    expect(real.x / real.w).toBeCloseTo(-seen.x / seen.w, 4);
    expect(real.y / real.w).toBeCloseTo(seen.y / seen.w, 4);
  }
});

it('leaves out everything that is under the surface', () => {
  const { mirror, clip } = setup();
  const shown = (point: readonly [number, number, number]) => {
    const { z, w } = clip(mirror, point);
    return z > -w;
  };
  expect(shown([-3, 1.4, -4])).toBe(true);
  expect(shown([-3, 0.6, -4])).toBe(false);
  expect(shown([-9, 0.9, -60])).toBe(false);
  expect(shown([-9, 1.2, -60])).toBe(true);
});

it('keeps every row of the reflection that the surface can show, and few others', () => {
  for (const [pitch, roll] of [
    [0, 0],
    [-0.4, 0],
    [0.3, 0.1],
    [-1.2, 0.2],
  ] as const) {
    const camera = new PerspectiveCamera(70, 1.6, 0.1, 2000);
    camera.position.set(4, 3.5, 20);
    camera.rotation.set(pitch, 0.7, roll, 'YXZ');
    camera.updateMatrixWorld();
    const mirror = new PerspectiveCamera();
    mirrorCamera(camera, 1, mirror);
    const rows = mirrorRows(mirror, 100);
    const far = new Vector3();
    let highest = 0;
    for (let turn = 0; turn < 126; turn++)
      for (let up = 0; up < 6; up += 0.05) {
        const { x, y, z, w } = new Vector4(Math.cos(turn / 20), up, Math.sin(turn / 20), 0)
          .applyMatrix4(mirror.matrixWorldInverse)
          .applyMatrix4(mirror.projectionMatrix);
        far.set(x / w, y / w, z / w);
        if (w <= 0 || Math.abs(far.x) > 1 || Math.abs(far.y) > 1) continue;
        highest = Math.max(highest, (far.y * 0.5 + 0.5) * 100);
      }
    expect(rows).toBeGreaterThanOrEqual(highest);
    expect(rows).toBeLessThan(highest + 6);
  }
});

it('copies the picture for water in view, and while the eye turns, but not for hidden water', () => {
  let seen = true;
  const gl = {
    QUERY_RESULT: 1,
    createQuery: () => ({}),
    beginQuery: vi.fn(),
    endQuery: vi.fn(),
    getQueryParameter: (_: unknown, what: unknown) => (what === 1 ? seen : true),
  };
  const renderer = {
    getContext: () => gl,
    shadowMap: { autoUpdate: false },
    getRenderTarget: () => null,
    setRenderTarget: vi.fn(),
  } as unknown as WebGLRenderer;
  const view = createSeaView();
  view.replace([{ min: [-500, -500], max: [500, 500], surfaceY: 1 }]);
  const { camera } = setup();
  const [scene, hide] = [new Scene(), new Object3D()];
  let above = true;
  const take = vi.fn(() => above);
  let [submerged, window] = [false, 0];
  /** Draw this many frames, and tell whether the last of them needed the copy. */
  const copies = (frames: number, turn = 0) => {
    for (let i = 0; i < frames; i++) {
      take.mockClear();
      camera.rotateY(turn);
      camera.updateMatrixWorld();
      view.draw(
        renderer,
        scene,
        camera,
        hide,
        submerged,
        false,
        window,
        { width: 8, height: 5 },
        vi.fn(),
        take,
      );
      view.watch(renderer);
      view.reach();
      view.unwatch();
    }
    return take.mock.calls.length > 0;
  };
  expect(copies(60)).toBe(true);
  seen = false;
  expect(copies(100)).toBe(true);
  expect(copies(200)).toBe(false);
  expect(copies(1, 0.02)).toBe(true);
  expect(copies(10)).toBe(false);
  seen = true;
  expect(copies(2)).toBe(true);
  // From below it is a mirror wherever the picture does not go up steeply enough.
  submerged = true;
  camera.rotation.set(0, 0, 0);
  expect(copies(1)).toBe(true);
  window = 0.8;
  expect(copies(1)).toBe(false);
  camera.rotation.set(0.6, 0, 0);
  expect(copies(1)).toBe(true);
  expect(view.uniforms.seaPasses.value).toBe(1);
  // With nothing up there it does not look for it either.
  above = false;
  copies(1);
  expect(view.uniforms.seaPasses.value).toBe(0);
});

it.each([
  ['ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)', true],
  ['llvmpipe (LLVM 15.0.7, 256 bits)', true],
  ['ANGLE (NVIDIA, NVIDIA GeForce RTX 4090 Direct3D11 vs_5_0 ps_5_0, D3D11)', false],
  ['Apple M2', false],
])('knows a graphics card by its name: %s', (name, software) => {
  const context = {
    RENDERER: 1,
    getExtension: () => ({ UNMASKED_RENDERER_WEBGL: 2 }),
    getParameter: (key: number) => (key === 2 ? name : 'WebKit WebGL'),
  };
  const renderer = { getContext: () => context } as unknown as WebGLRenderer;
  expect(drawsInSoftware(renderer)).toBe(software);
});

it('knows how steeply up the picture goes, whichever way it is held', () => {
  const camera = new PerspectiveCamera(70, 1.6, 0.1, 2000);
  for (let up = -1.5; up <= 1.5; up += 0.15)
    for (const lean of [-2, -0.3, 0, 0.7]) {
      camera.rotation.set(up, 0.4, lean, 'YXZ');
      camera.updateMatrixWorld();
      let most = -1;
      for (let x = -20; x <= 20; x++)
        for (let y = -20; y <= 20; y++)
          most = Math.max(most, new Vector3(x / 20, y / 20, 0.5).unproject(camera).normalize().y);
      const steepest = steepestSight(camera);
      expect(steepest).toBeGreaterThan(most - 1e-9);
      expect(steepest).toBeLessThan(most + 0.002);
    }
});

it('knows from which depth, and looking which way, the surface can still be made out', () => {
  const camera = new PerspectiveCamera(70, 1.6, 0.1, 2000);
  const shows = (depth: number, up: number) => {
    camera.rotation.set(up, 0, 0);
    camera.updateMatrixWorld();
    return surfaceShows(camera, depth, 120);
  };
  expect([shows(10, 0), shows(100, 0), shows(100, 1), shows(121, 1.5)]).toEqual([
    true,
    false,
    true,
    false,
  ]);
  // A corner of the picture looks further up than its middle.
  expect(surfaceShows(camera, 119, 120)).toBe(true);
  expect(shows(1, -1.5)).toBe(false);
  // Whatever part of the surface is in the picture and near enough, it is drawn.
  for (let up = -1.5; up <= 1.5; up += 0.1)
    for (const depth of [5, 40, 90, 119]) {
      if (shows(depth, up)) continue;
      for (const x of [-1, 0, 1])
        for (const y of [-1, 0, 1]) {
          const ray = new Vector3(x, y, 0.5).unproject(camera).normalize();
          if (ray.y > 0) expect(depth / ray.y).toBeGreaterThan(120);
        }
    }
});

it('draws what is in the air before the surface that hides it from an eye under water', () => {
  const surface = new Group();
  const plane = new Mesh();
  surface.add(plane);
  const ball = (y: number) => {
    return new Mesh(new SphereGeometry(2).translate(0, y, 0));
  };
  // Everything lies at the same place, and only its shape says how high it is.
  const [mist, falls, weed] = [ball(0), ball(9), ball(-9)];
  mist.userData[ALOFT] = true;
  mist.renderOrder = 3;
  const items = [weed, falls, plane, mist].map((object, id) => ({
    id,
    object,
    groupOrder: 0,
    renderOrder: 0,
    z: 1,
  })) as unknown as RenderItem[];
  const order = items.sort(transparentOrder(0, true, surface)).map(({ object }) => object);
  expect(order.slice(0, 2)).toEqual(expect.arrayContaining([mist, falls]));
  expect(order.slice(2)).toEqual([plane, weed]);
});
