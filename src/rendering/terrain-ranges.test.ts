import {
  Group,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  WebGLRenderer,
} from 'three';
import { expect, it, vi } from 'vitest';
import { QUALITY_PRESETS } from '../contracts';
import { cullTerrain } from './terrain-ranges';

function setup() {
  const scene = new Scene();
  const base = { quality: QUALITY_PRESETS.medium, add: vi.fn(), remove: vi.fn() };
  const terrain = cullTerrain(base);
  // One block per row. Boundary rows touch the frustum and must survive.
  const geometry = new PlaneGeometry(64, 64, 64, 64);
  const mesh = new Mesh(geometry, new MeshBasicMaterial());
  const camera = new OrthographicCamera(-4, 4, 4, -4, 0.1, 30);
  camera.position.z = 5;
  const renderer = Object.create(WebGLRenderer.prototype) as WebGLRenderer;
  const args = [renderer, scene, camera, geometry, mesh.material, new Group()] as const;
  function draw() {
    mesh.updateMatrixWorld();
    camera.updateMatrixWorld();
    mesh.onBeforeRender(...args);
    const range = { ...geometry.drawRange };
    mesh.onAfterRender(...args);
    return range;
  }
  return { base, terrain, mesh, geometry, camera, draw };
}

it('trims whole invisible rows per camera, preserving edges, transforms and original indices', () => {
  const { base, terrain, mesh, geometry, camera, draw } = setup();
  const original = geometry.index?.array.slice();
  terrain.add(mesh);
  expect(base.add).toHaveBeenCalledWith(mesh, undefined);
  expect(draw()).toEqual({ start: 27 * 384, count: 10 * 384 });
  expect(geometry.drawRange).toEqual({ start: 0, count: Infinity });
  camera.position.y = 16;
  expect(draw()).toEqual({ start: 11 * 384, count: 10 * 384 });
  mesh.position.y = 16;
  expect(draw()).toEqual({ start: 27 * 384, count: 10 * 384 });
  mesh.position.x = 100;
  expect(draw().count).toBe(0);
  // Whoever has it drawn out of view wants its shader used, and a little of it does that.
  mesh.frustumCulled = false;
  expect(draw()).toEqual({ start: 0, count: 384 });
  mesh.frustumCulled = true;
  expect(geometry.index?.array).toEqual(original);
  terrain.remove(mesh);
  expect(base.remove).toHaveBeenCalledWith(mesh);
  expect(draw()).toEqual({ start: 0, count: Infinity });
  expect(Object.hasOwn(mesh, 'onBeforeRender')).toBe(false);
  expect(Object.hasOwn(mesh, 'onAfterRender')).toBe(false);
  base.quality = QUALITY_PRESETS.low;
  expect(terrain.quality).toBe(base.quality);
});

it('leaves instancing, custom draw ranges, groups and authored render hooks alone', () => {
  const { terrain, mesh, geometry, draw } = setup();
  terrain.add(mesh, 'effects');
  expect(draw().count).toBe(Infinity);
  terrain.remove(mesh);
  const batch = new InstancedMesh(geometry, mesh.material, 3);
  terrain.add(batch);
  expect(Object.hasOwn(batch, 'onBeforeRender')).toBe(false);
  geometry.setDrawRange(3, 12);
  terrain.add(mesh);
  expect(draw()).toEqual({ start: 3, count: 12 });
  terrain.remove(mesh);
  geometry.setDrawRange(0, Infinity);
  geometry.addGroup(3, 12);
  terrain.add(mesh);
  expect(draw().count).toBe(Infinity);
  terrain.remove(mesh);
  geometry.clearGroups();
  const custom = vi.fn();
  mesh.onAfterRender = custom;
  terrain.add(mesh);
  expect(draw().count).toBe(Infinity);
  expect(custom).toHaveBeenCalledOnce();
  terrain.remove(mesh);
  expect(mesh.onAfterRender === custom).toBe(true);
});
