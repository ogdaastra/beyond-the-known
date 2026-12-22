import { PerspectiveCamera, Vector3, Vector4, type WebGLRenderer } from 'three';
import { expect, it } from 'vitest';
import { drawsInSoftware, mirrorCamera } from './sea-view';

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
