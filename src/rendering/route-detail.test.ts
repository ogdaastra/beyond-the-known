import {
  BoxGeometry,
  Color,
  Frustum,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  PerspectiveCamera,
} from 'three';
import { expect, it } from 'vitest';
import { createRouteDetail } from './route-detail';

it.each([
  'shelf-funnels',
  'ruins-seabed-clusters',
  'ruins-shelf-plates',
  'scree-flakes',
  'scree-grass',
])('packs visible %s after streaming and restores the source on every draw', (name) => {
  const route = createRouteDetail();
  const camera = new PerspectiveCamera(70, 1, 0.1, 600);
  const frustum = new Frustum().setFromProjectionMatrix(camera.projectionMatrix);
  const mesh = new InstancedMesh(new BoxGeometry(), new MeshBasicMaterial(), 4);
  mesh.name = name;
  mesh.count = 0;
  route.register(mesh);
  const original = mesh.instanceMatrix.array;
  const places = [
    [12, -5],
    [0, -5],
    [0, -300],
    [0, 8],
  ] as const;
  for (const [i, [x, z]] of places.entries()) {
    mesh.setMatrixAt(i, new Matrix4().makeTranslation(x, 0, z));
    if (name !== 'ruins-shelf-plates') mesh.setColorAt(i, new Color(i, 0, 0));
  }
  mesh.count = places.length;
  mesh.computeBoundingSphere();
  const colours = mesh.instanceColor?.array;
  for (const [height, expected] of [
    [180, 1],
    [1080, 2],
    [180, 1],
  ] as const) {
    route.begin(camera, height);
    try {
      expect(mesh.intersectsFrustum(frustum)).toBe(true);
      expect(mesh.count).toBe(expected);
      expect(mesh.instanceMatrix.array[14]).toBe(-5);
      if (colours) expect(mesh.instanceColor?.getX(0)).toBe(1);
      else expect(mesh.instanceColor).toBeNull();
    } finally {
      route.end();
    }
    expect(mesh.instanceMatrix.array).toBe(original);
    expect(mesh.instanceColor?.array).toBe(colours);
    expect(mesh.count).toBe(4);
    expect(mesh.intersectsFrustum(frustum)).toBe(true);
    expect(mesh.count).toBe(4);
  }
  // Larger presets keep the distant instance even in a tiny window.
  route.begin(camera, 180, false);
  expect(mesh.intersectsFrustum(frustum)).toBe(true);
  expect(mesh.count).toBe(2);
  route.end();
  expect(mesh.count).toBe(4);
  route.remove(mesh);
  expect(Object.hasOwn(mesh, 'intersectsFrustum')).toBe(false);
  mesh.dispose();
  mesh.material.dispose();
  mesh.geometry.dispose();
});
