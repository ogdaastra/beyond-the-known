import {
  BoxGeometry,
  Color,
  Frustum,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  SphereGeometry,
} from 'three';
import { expect, it } from 'vitest';
import { SORTED, createSceneDetail, type Sea } from './scene-detail';
import { triangles } from './simplify';

function setup() {
  const camera = new PerspectiveCamera(70, 1, 0.1, 2000);
  camera.updateMatrixWorld();
  const frustum = new Frustum().setFromProjectionMatrix(camera.projectionMatrix);
  return { camera, frustum, detail: createSceneDetail('medium') };
}
const batches = (mesh: InstancedMesh) =>
  mesh.children.filter((child): child is InstancedMesh => child instanceof InstancedMesh);

it('swaps a distant shape for a simpler one only while drawing', () => {
  const { camera, frustum, detail } = setup();
  const shape = new SphereGeometry(1, 64, 48);
  const mesh = new Mesh(shape, new MeshBasicMaterial());
  mesh.position.z = -4;
  detail.register(mesh);
  const drawn = (z: number) => {
    mesh.position.z = z;
    mesh.updateMatrixWorld();
    detail.begin(camera, 1080, null);
    const shown = mesh.intersectsFrustum(frustum);
    const count = triangles(mesh.geometry);
    detail.end();
    expect(mesh.geometry).toBe(shape);
    return shown ? count : 0;
  };
  // The first look asks for the simpler shapes, which are made between frames.
  expect(drawn(-60)).toBe(triangles(shape));
  detail.advance(Infinity);
  expect(drawn(-1.8)).toBe(triangles(shape));
  const middle = drawn(-60);
  expect(middle).toBeLessThan(triangles(shape));
  expect(drawn(-400)).toBeLessThan(middle);
  expect(drawn(-1900)).toBe(0);
  expect(drawn(60)).toBe(0);
  // Outside a drawing it is an ordinary mesh.
  mesh.position.z = -1900;
  mesh.updateMatrixWorld();
  expect(mesh.intersectsFrustum(frustum)).toBe(true);
  detail.remove(mesh);
  expect(Object.hasOwn(mesh, 'intersectsFrustum')).toBe(false);
});

it('sifts a batch by what is in view and by distance, and never writes to the original', () => {
  const { camera, frustum, detail } = setup();
  const mesh = new InstancedMesh(new SphereGeometry(1, 32, 24), new MeshBasicMaterial(), 5);
  [-3, -200, 40, -1950, -260].forEach((z, i) => {
    mesh.setMatrixAt(i, new Matrix4().makeTranslation(0, 0, z));
    mesh.setColorAt(i, new Color(i / 8, 0, 0));
  });
  const source = mesh.instanceMatrix.array.slice();
  detail.register(mesh);
  const draw = () => {
    detail.begin(camera, 1080, null);
    expect(mesh.intersectsFrustum(frustum)).toBe(false);
    detail.end();
    return batches(mesh)
      .filter(({ count }) => count)
      .map(({ count, instanceColor, instanceMatrix }) => ({
        colours: Array.from({ length: count }, (_, i) => (instanceColor?.getX(i) ?? 0) * 8),
        version: instanceMatrix.version,
      }));
  };
  draw();
  detail.advance(Infinity);
  const first = draw();
  expect(first.map(({ colours }) => colours)).toEqual([[0], [1, 4]]);
  // Nothing moved, so nothing is sent to the graphics card again.
  expect(draw()).toEqual(first);
  expect(mesh.instanceMatrix.array).toEqual(source);
  expect(mesh.count).toBe(5);
  let heard = 0;
  mesh.onAfterRender = () => heard++;
  for (const batch of batches(mesh))
    (batch as unknown as { onAfterRender(): void }).onAfterRender();
  expect(heard).toBe(batches(mesh).length);
  mesh.dispose();
  expect(batches(mesh)).toEqual([]);
});

it('shortens a sorted batch as it gets further away', () => {
  const { camera, frustum, detail } = setup();
  const mesh = new InstancedMesh(new BoxGeometry(), new MeshBasicMaterial(), 40);
  mesh.userData[SORTED] = true;
  for (let i = 0; i < 40; i++)
    mesh.setMatrixAt(i, new Matrix4().makeScale(1 / (i + 1), 1 / (i + 1), 1 / (i + 1)));
  detail.register(mesh);
  const drawn = (z: number) => {
    mesh.position.z = z;
    mesh.updateMatrixWorld();
    detail.begin(camera, 540, null);
    const count = mesh.intersectsFrustum(frustum) ? mesh.count : 0;
    detail.end();
    expect(mesh.count).toBe(40);
    return count;
  };
  expect(drawn(-5)).toBe(40);
  const far = drawn(-60);
  expect(far).toBeLessThan(40);
  expect(drawn(-120)).toBeLessThan(far);
});

it('leaves out what the water hides, but nothing that stands above it', () => {
  const { camera, frustum, detail } = setup();
  const mesh = new Mesh(new SphereGeometry(2), new MeshBasicMaterial());
  detail.register(mesh);
  const shown = (sea: Sea, y: number, z: number, reflection = false) => {
    mesh.position.set(0, y, z);
    mesh.updateMatrixWorld();
    detail.begin(camera, 1080, sea, reflection);
    const result = mesh.intersectsFrustum(frustum);
    detail.end();
    return result;
  };
  const diving = { level: 10, depth: 10, sight: 150, haze: 255 };
  expect(shown(diving, 0, -100)).toBe(true);
  expect(shown(diving, 0, -200)).toBe(false);
  expect(shown(diving, 40, -200)).toBe(true);
  const walking = { level: -5, depth: 0, sight: 150, haze: 255 };
  expect(shown(walking, -12, -30)).toBe(true);
  expect(shown(walking, -60, -240)).toBe(false);
  expect(shown(walking, 0, -240)).toBe(true);
  expect(shown(walking, -12, -30, true)).toBe(false);
});
