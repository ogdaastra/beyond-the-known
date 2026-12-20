import {
  Texture,
  BoxGeometry,
  InstancedMesh,
  Matrix4,
  type Object3D,
  BufferAttribute,
  BufferGeometry,
  Color,
  Mesh,
  MeshLambertMaterial,
  Scene,
} from 'three';
import { expect, it, vi } from 'vitest';
import { QUALITY_PRESETS } from '../../contracts';
import { basinTint, colourBasinTile, createBasinTerrainView } from './basin';

function tile(heights: number[], up: number[]) {
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    'position',
    new BufferAttribute(new Float32Array(heights.flatMap((y) => [0, y, 0])), 3),
  );
  geometry.setAttribute(
    'normal',
    new BufferAttribute(new Float32Array(up.flatMap((y) => [Math.sqrt(1 - y * y), y, 0])), 3),
  );
  return geometry;
}

it('blends the exposed face in linear light, with salt above and a darker bed below', () => {
  const tint = new Color();
  expect(basinTint(8, 1, tint)).toBe(tint);
  expect(tint.getHex()).toBe(0xbfa987);
  expect(basinTint(8, 0, tint).getHex()).toBe(0x635959);
  const mid = new Color(0xbfa987).lerp(new Color(0x635959), 0.5);
  expect(basinTint(8, 0.79, tint).r).toBeCloseTo(mid.r, 6);
  expect(basinTint(46, 1, tint).r).toBeGreaterThan(new Color(0xbfa987).r);
  expect(basinTint(1.5, 1, tint).r).toBeGreaterThan(new Color(0xbfa987).r);
  expect(basinTint(0, 1, tint).r).toBeLessThan(new Color(0xbfa987).r);
  expect(basinTint(-6, 1, tint).getHex()).toBe(0x51696a);
  expect(basinTint(-100, 0, tint).getHex()).toBe(0x51696a);
});

it('matches shared samples across levels and origins without changing collision data', () => {
  const near = tile([0, 2, 4], [1, 0.8, 0.7]);
  const far = tile([-2, 2], [1, 0.7]);
  const position = near.getAttribute('position');
  colourBasinTile(near, 0);
  colourBasinTile(far, 2);
  const rgb = near.getAttribute('color');
  expect(rgb.normalized).toBe(true);
  expect(rgb.array.byteLength).toBe(9);
  expect([...far.getAttribute('color').array]).toEqual([
    ...rgb.array.slice(0, 3),
    ...rgb.array.slice(6),
  ]);
  expect(near.getAttribute('position')).toBe(position);
  expect(position.getY(2)).toBe(4);
  expect(() => {
    colourBasinTile(tile([1], []), 0);
  }).toThrow('normal');
});

it('prepares the shared surface before add, forwards quality and leaves release to the stream', () => {
  const scene = new Scene();
  const render = {
    quality: QUALITY_PRESETS.low,
    add: (object: Object3D) => scene.add(object),
    remove: (object: Object3D) => scene.remove(object),
  };
  const view = createBasinTerrainView(render);
  const material = new MeshLambertMaterial({ color: 0x84948b, emissive: 0x2b3839 });
  const released = vi.fn();
  material.addEventListener('dispose', released);
  const first = new Mesh(tile([8], [1]), material);
  const next = new Mesh(tile([0], [1]), material);
  next.position.y = 8;
  view.add(first);
  expect(scene.children).toEqual([first]);
  const version = material.version;
  view.add(next);
  expect(first.material).toBe(next.material);
  expect(material.vertexColors).toBe(true);
  expect(material.color.getHex()).toBe(0xffffff);
  expect(material.emissive.getHex()).toBe(0);
  expect(material.version).toBe(version);
  expect(first.geometry.getAttribute('color').array).toEqual(
    next.geometry.getAttribute('color').array,
  );
  render.quality = QUALITY_PRESETS.high;
  expect(view.quality).toBe(QUALITY_PRESETS.high);
  view.remove(first);
  view.remove(next);
  expect(scene.children).toHaveLength(0);
  expect(released).not.toHaveBeenCalled();
});

it('keeps ground texture coordinates continuous across tile boundaries after decode', () => {
  const view = createBasinTerrainView({
    quality: QUALITY_PRESETS.low,
    add: vi.fn(),
    remove: vi.fn(),
  });
  const material = new MeshLambertMaterial();
  const a = new Mesh(tile([1], [1]), material);
  const b = new Mesh(tile([1], [1]), material);
  a.geometry.translate(128, 0, 0);
  b.position.x = 128;
  view.add(a);
  material.map = new Texture();
  view.add(b);
  expect(a.geometry.getAttribute('uv').array).toEqual(b.geometry.getAttribute('uv').array);
  expect(b.geometry.getAttribute('color').array).toEqual(a.geometry.getAttribute('color').array);
});

it('grounds both sides of a tile seam, then restores the exact colours on eviction', () => {
  const view = createBasinTerrainView({
    quality: QUALITY_PRESETS.low,
    add: vi.fn(),
    remove: vi.fn(),
  });
  const material = new MeshLambertMaterial();
  const left = new Mesh(tile([1], [1]), material);
  const right = new Mesh(tile([1], [1]), material);
  left.geometry.translate(128, 0, 0);
  right.position.x = 128;
  view.add(left);
  const color = () => [...left.geometry.getAttribute('color').array];
  const original = color();
  const ledge = new Mesh(new BoxGeometry(4, 3, 4), material);
  ledge.position.set(128, 1.5, 0);
  view.add(ledge);
  expect(color()[0]).toBeLessThan(original[0] ?? 0);
  expect(ledge.geometry.getAttribute('position').count).toBeGreaterThan(24);
  expect(ledge.geometry.boundingBox?.max.y).toBe(1.5);
  expect(ledge.geometry.boundingBox?.max.x).toBe(2);
  view.add(right);
  expect([...right.geometry.getAttribute('color').array]).toEqual(color());
  view.remove(ledge);
  expect(color()).toEqual(original);
  view.remove(left);
  view.remove(right);
});

it('respects shaped stone positions and reads the full transform of each instance', () => {
  const view = createBasinTerrainView({
    quality: QUALITY_PRESETS.low,
    add: vi.fn(),
    remove: vi.fn(),
  });
  const material = new MeshLambertMaterial();
  const ground = new Mesh(tile([0, 0], [1, 1]), material);
  ground.geometry.getAttribute('position').setX(1, 5);
  view.add(ground);
  const groundTint = ground.geometry.getAttribute('color');
  const base = groundTint.getX(1);
  const batch = new InstancedMesh(new BoxGeometry(2, 2, 2, 4, 4, 4), material, 2);
  const pos = batch.geometry.getAttribute('position');
  const initial = pos.array.slice();
  batch.setMatrixAt(0, new Matrix4().makeTranslation(-20, 0, 0));
  batch.setMatrixAt(1, new Matrix4().makeScale(2, 1, 2).setPosition(5, 0, 0));
  view.add(batch);
  expect(pos.array).toEqual(initial);
  expect(groundTint.getX(1)).toBeLessThan(base);
  view.remove(batch);
  expect(groundTint.getX(1)).toBe(base);
  view.remove(ground);
});

it('keeps the weathered face projection continuous across corners and independent of the rock batches', () => {
  const finish = vi.fn();
  const view = createBasinTerrainView(
    { quality: QUALITY_PRESETS.low, add: vi.fn(), remove: vi.fn() },
    finish,
  );
  const common = new MeshLambertMaterial();
  const ledge = new Mesh(new BoxGeometry(4, 3, 4, 8, 12, 8), common);
  ledge.position.set(26, 8.25, 68);
  const walls = ledge.geometry.getAttribute('position').array.slice();
  const batch = new InstancedMesh(new BoxGeometry(2, 2, 2, 4, 4, 4), common, 1);
  view.add(ledge);
  view.add(batch);
  expect(finish).toHaveBeenCalledWith(ledge.material, 'cliff');
  expect(finish).toHaveBeenCalledWith(batch.material, 'rock');
  expect(ledge.geometry.getAttribute('position').array).toEqual(walls);
  const uv = ledge.geometry.getAttribute('uv');
  const face = ledge.geometry.getAttribute('color');
  const red = new Set<number>();
  for (let j = 0; j < 13; j++) {
    const i = j * 9;
    red.add(face.getX(i));
    expect(uv.getX(i + 8) - uv.getX(i)).toBeCloseTo(0.92);
    expect(uv.getY(i + 8) - uv.getY(i)).toBeCloseTo(0.13);
  }
  expect(red.size).toBeGreaterThan(8);
  // A bright chalk lip must stay warm after normalized RGB8 conversion.
  for (let i = 0; i < face.count; i++)
    if (ledge.geometry.getAttribute('normal').getY(i) > 0.95)
      expect(face.getX(i)).toBeGreaterThanOrEqual(face.getY(i));
  const release = vi.fn();
  ledge.material.addEventListener('dispose', release);
  view.remove(ledge);
  view.remove(batch);
  expect(release).toHaveBeenCalledOnce();
});

it('meets the next tile at the same colour and retains the lifted floor after a shade rebuild', () => {
  const view = createBasinTerrainView({
    quality: QUALITY_PRESETS.low,
    add: vi.fn(),
    remove: vi.fn(),
  });
  const map = new MeshLambertMaterial();
  const south = new Mesh(tile([-12], [1]), map);
  const north = new Mesh(tile([-12, -20], [1, 1]), map);
  south.position.z = -128;
  north.position.z = -256;
  north.geometry.getAttribute('position').setZ(0, 128);
  north.geometry.getAttribute('position').setZ(1, 52);
  view.add(south);
  view.add(north);
  const a = south.geometry.getAttribute('color');
  const b = north.geometry.getAttribute('color');
  expect(a.getX(0)).toBeCloseTo(b.getX(0), 6);
  expect(a.getY(0)).toBeCloseTo(b.getY(0), 6);
  expect(a.getZ(0)).toBeCloseTo(b.getZ(0), 6);
  const high = b.getY(1);
  expect(high).toBeGreaterThan(1);
  const ledge = new Mesh(new BoxGeometry(), map);
  view.add(ledge);
  expect(b.getY(1)).toBe(high);
  for (const object of [north, south, ledge]) {
    view.remove(object);
    object.geometry.dispose();
  }
  map.dispose();
});
