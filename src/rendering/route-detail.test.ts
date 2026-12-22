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

it('uploads a packed patch once while nothing moves, and the source again when it is needed', () => {
  const route = createRouteDetail();
  const camera = new PerspectiveCamera(70, 1, 0.1, 600);
  const frustum = new Frustum().setFromProjectionMatrix(camera.projectionMatrix);
  const mesh = new InstancedMesh(new BoxGeometry(), new MeshBasicMaterial(), 4);
  mesh.name = 'coastal-cup';
  const place = (i: number, x: number, z: number) => {
    mesh.setMatrixAt(i, new Matrix4().makeTranslation(x, 0, z));
    mesh.setColorAt(i, new Color(i, 0, 0));
  };
  [-5, -7, 8, 9].forEach((z, i) => {
    place(i, 0, z);
  });
  mesh.computeBoundingSphere();
  route.register(mesh);
  const versions = () => [mesh.instanceMatrix.version, mesh.instanceColor?.version];
  const draw = () => {
    const before = versions();
    route.begin(camera, 1080, false);
    expect(mesh.intersectsFrustum(frustum)).toBe(true);
    route.end();
    return versions().map((version, i) => version !== before[i]);
  };
  expect(draw()).toEqual([true, true]);
  expect(draw()).toEqual([false, false]);
  // One moves, and the colours stay as they are.
  mesh.setMatrixAt(1, new Matrix4().makeTranslation(1, 0, -7));
  expect(draw()).toEqual([true, false]);
  expect(draw()).toEqual([false, false]);
  // Everything comes into view, so the whole patch goes back once.
  place(2, 0, -8);
  place(3, 0, -9);
  mesh.computeBoundingSphere();
  expect(draw()).toEqual([true, true]);
  expect(draw()).toEqual([false, false]);
  // A draw outside the route needs the whole patch too.
  place(3, 0, 9);
  mesh.computeBoundingSphere();
  draw();
  const before = versions();
  expect(mesh.intersectsFrustum(frustum)).toBe(true);
  expect(versions()).not.toEqual(before);
  route.remove(mesh);
  mesh.dispose();
  mesh.material.dispose();
  mesh.geometry.dispose();
});
