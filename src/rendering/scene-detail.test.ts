import {
  BufferAttribute,
  BufferGeometry,
  Color,
  Frustum,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Sphere,
  SphereGeometry,
  Vector3,
} from 'three';
import { expect, it, vi } from 'vitest';
import type { Part } from '../contracts';
import { createSceneDetail, type Sea } from './scene-detail';
import { inLevels } from './strewn';
import { SIMPLER, simplerShapes, triangles } from '../core/simplify';

function setup() {
  const camera = new PerspectiveCamera(70, 1, 0.1, 2000);
  camera.updateMatrixWorld();
  const frustum = new Frustum().setFromProjectionMatrix(camera.projectionMatrix);
  return { camera, frustum, detail: createSceneDetail('medium') };
}
const batches = (mesh: InstancedMesh) =>
  mesh.children.filter((child): child is InstancedMesh => child instanceof InstancedMesh);

it('takes the simpler copies that a shape brings along, without making any', () => {
  const { camera, frustum, detail } = setup();
  const shape = new SphereGeometry(1, 64, 48);
  shape.userData[SIMPLER] = simplerShapes(shape);
  const mesh = new Mesh(shape, new MeshBasicMaterial());
  mesh.position.z = -60;
  mesh.updateMatrixWorld();
  detail.register(mesh);
  detail.begin(camera, 1080, null);
  mesh.intersectsFrustum(frustum);
  expect(triangles(mesh.geometry)).toBeLessThan(triangles(shape));
  detail.end();
});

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

it('draws every strewn member as simply as its own size and distance allow', () => {
  const { camera, frustum, detail } = setup();
  const shape = inLevels([
    { geometry: new SphereGeometry(1, 16, 12), error: 0 },
    { geometry: new SphereGeometry(1, 8, 6), error: 0.05 },
    { geometry: new SphereGeometry(1, 4, 3), error: 0.3 },
  ]);
  const whole = { ...shape.drawRange };
  // Smallest first, some near and some far. Its number is in the red of each.
  const mesh = new InstancedMesh(shape, new MeshBasicMaterial(), 60);
  const sizeOf = (i: number) => 0.01 + 0.004 * i;
  const placeOf = (i: number) => -4 - 18 * ((i * 7) % 3);
  for (let i = 0; i < 60; i++) {
    const size = sizeOf(i);
    mesh.setMatrixAt(i, new Matrix4().makeScale(size, size, size).setPosition(0, 0, placeOf(i)));
    mesh.setColorAt(i, new Color(i, 0, 0));
  }
  detail.register(mesh);

  const runs: { indices: number; first: number; count: number }[] = [];
  let first = 0;
  const gl = {
    TRIANGLES: 4,
    getVertexAttrib: () => ({}),
    bindBuffer: () => undefined,
    vertexAttribPointer: (at: number, ...[, , , , offset]: number[]) => {
      if (at === 0) first = (offset ?? 0) / 64;
    },
    drawElementsInstanced: (...[, indices = 0, , , count = 0]: number[]) =>
      runs.push({ indices, first, count }),
  };
  const renderer = {
    info: { update: vi.fn() },
    getContext: () => gl,
    properties: {
      get: () => ({
        currentProgram: {
          getAttributes: () => ({
            instanceMatrix: { location: 0 },
            instanceColor: { location: 4 },
          }),
        },
      }),
    },
  };
  const hooks = mesh as unknown as Record<
    'onBeforeRender' | 'onAfterRender',
    (...given: unknown[]) => void
  >;
  /** The numbers of those drawn, and how many indices each was drawn with. */
  const draw = (z: number) => {
    mesh.position.z = z;
    mesh.updateMatrixWorld();
    runs.length = 0;
    detail.begin(camera, 1080, null);
    if (mesh.intersectsFrustum(frustum)) {
      const given = [renderer, null, camera, shape, mesh.material];
      hooks.onBeforeRender(...given);
      runs.push({ indices: shape.drawRange.count, first: 0, count: mesh.count });
      hooks.onAfterRender(...given);
    }
    detail.end();
    // Between drawings it is whole, and read from the start.
    expect(shape.drawRange).toEqual(whole);
    expect([mesh.count, first]).toEqual([60, 0]);
    const drawn = new Map<number, number>();
    for (const { indices, first, count } of runs)
      for (let i = first; i < first + count; i++) {
        const who = mesh.instanceColor?.getX(i) ?? -1;
        expect(drawn.has(who)).toBe(false);
        drawn.set(who, indices);
        // It has moved as a whole.
        expect(mesh.instanceMatrix.array[16 * i]).toBeCloseTo(sizeOf(who));
        expect(mesh.instanceMatrix.array[16 * i + 14]).toBeCloseTo(placeOf(who));
      }
    return drawn;
  };
  const near = draw(0);
  expect(near.size).toBe(60);
  expect(new Set(near.values()).size).toBeGreaterThan(1);
  // The largest of the nearest is whole.
  expect(near.get(57)).toBe(whole.count);
  const { version } = mesh.instanceMatrix;
  draw(-0.3);
  expect(mesh.instanceMatrix.version).toBe(version);
  // Further off all are simpler, and the smallest are left out.
  const far = draw(-60);
  expect(far.size).toBeLessThan(60);
  expect(far.has(59)).toBe(true);
  expect(draw(-1200).size).toBeLessThan(far.size);
  // Taken out of the world and put back, wherever each of them now is in the list.
  detail.remove(mesh);
  detail.register(mesh);
  expect(draw(0)).toEqual(near);
});

it('knows whether anything that it draws stands over the water high enough to show through it', () => {
  const { camera, frustum, detail } = setup();
  const ball = new Mesh(new SphereGeometry(2), new MeshBasicMaterial());
  // One like it that is drawn whatever happens.
  const free = new Mesh(new SphereGeometry(2), new MeshBasicMaterial());
  free.frustumCulled = false;
  const sea: Sea = { level: 10, depth: 10, sight: 150, haze: 255, window: 0.4, out: 0.6 };
  const breaks = (mesh: Mesh, y: number, z: number, water = sea) => {
    detail.register(mesh);
    mesh.position.set(0, y, z);
    mesh.updateMatrixWorld();
    detail.begin(camera, 1080, water);
    mesh.intersectsFrustum(frustum);
    const result = detail.breaks();
    detail.end();
    detail.remove(mesh);
    return result;
  };
  for (const mesh of [ball, free]) {
    expect(breaks(mesh, 5, -20)).toBe(false);
    expect(breaks(mesh, 11, -20)).toBe(true);
    // Too far off, and so not steeply enough over the eye.
    expect(breaks(mesh, 11, -60)).toBe(false);
    expect(breaks(mesh, 11, -60, { ...sea, out: 0 })).toBe(true);
  }
  // Nobody sees what is behind them, unless it may be larger than it seems.
  expect(breaks(ball, 11, 20)).toBe(false);
  free.visible = false;
  expect(breaks(free, 11, -20)).toBe(false);
});

it('leaves out what the water hides, and nothing that can be seen through it', () => {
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
  const diving = { level: 10, depth: 10, sight: 150, haze: 255, window: 0, out: 0 };
  expect(shown(diving, 0, -100)).toBe(true);
  expect(shown(diving, 0, -200)).toBe(false);
  expect(shown(diving, 40, -200)).toBe(true);
  // Up on land, with nearly all of the way there under water.
  const deep = { level: 300, depth: 300, sight: 90, haze: 255, window: 0, out: 0 };
  expect(shown(deep, 330, -320)).toBe(false);
  const walking = { level: -5, depth: 0, sight: 150, haze: 255, window: 0, out: 0 };
  expect(shown(walking, -12, -30)).toBe(true);
  expect(shown(walking, -60, -240)).toBe(false);
  expect(shown(walking, 0, -240)).toBe(true);
  expect(shown(walking, -12, -30, true)).toBe(false);
  // The surface is a mirror for whoever does not look up steeply enough through it.
  const mirror = { ...diving, window: 0.5 };
  expect(shown(mirror, 14, -40)).toBe(false);
  expect(shown(mirror, 11, -40)).toBe(true);
  expect(shown(mirror, 25, -40)).toBe(true);
  expect(shown(mirror, 14, -40, true)).toBe(true);
  // Its foot is in the water, but too far off to be made out through it.
  expect(shown(mirror, 10, -200)).toBe(false);
  expect(shown(mirror, 10, -100)).toBe(true);
  // In a lake that lies higher, where that surface is under the eye.
  expect(shown({ ...mirror, level: -5 }, -2, -40)).toBe(true);
});

it('draws only the parts of a shape that are in view, each as simply as its distance allows', () => {
  const { camera, frustum, detail } = setup();
  const shape = new BufferGeometry();
  shape.setAttribute('position', new BufferAttribute(new Float32Array(9), 3));
  shape.setIndex(new BufferAttribute(new Uint16Array(60), 1));
  shape.boundingSphere = new Sphere(new Vector3(), 2000);
  const part = (z: number, start: number): Part => ({
    center: [0, 0, z],
    radius: 5,
    finest: { start, count: 12 },
    simpler: [{ start: 36 + start / 2, count: 6, error: 0.2 }],
  });
  shape.userData['parts'] = [part(-900, 0), part(40, 12), part(-20, 24)];
  shape.setDrawRange(0, 36);
  const mesh = new Mesh(shape, new MeshBasicMaterial());
  detail.register(mesh);
  const drawElements = vi.fn();
  const renderer = {
    info: { update: vi.fn() },
    getContext: () => ({ drawElements, TRIANGLES: 4, UNSIGNED_SHORT: 5 }),
  };
  const draw = () => {
    drawElements.mockClear();
    detail.begin(camera, 1080, null);
    const shown = mesh.intersectsFrustum(frustum);
    const first = { ...shape.drawRange };
    (mesh as unknown as { onAfterRender(by: unknown): void }).onAfterRender(renderer);
    detail.end();
    // Between drawings it is whole.
    expect(shape.drawRange).toEqual({ start: 0, count: 36 });
    return {
      shown,
      first,
      rest: drawElements.mock.calls.map((call: number[]) => [call[1], call[3]]),
    };
  };
  // The nearest first, as it is. The furthest is simpler. The third is behind the eye.
  expect(draw()).toEqual({ shown: true, first: { start: 24, count: 12 }, rest: [[6, 72]] });
  mesh.position.z = 3000;
  mesh.updateMatrixWorld();
  expect(draw().shown).toBe(false);
  // From afar, parts that follow on from each other are drawn in one go.
  mesh.position.z = -700;
  mesh.updateMatrixWorld();
  expect(draw()).toEqual({ shown: true, first: { start: 36, count: 18 }, rest: [] });
  detail.remove(mesh);
  expect(Object.hasOwn(mesh, 'onAfterRender')).toBe(false);
});
