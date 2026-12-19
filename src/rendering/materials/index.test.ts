import { Color } from 'three';
import { expect, it, vi } from 'vitest';
import { createMaterials, waterTint } from './index';

it('leaves vertex colours, fog hooks and opaque depth writes intact', () => {
  const library = createMaterials();
  const { stone, wetStone, kitStone, alloy, life, water } = library;
  expect(stone.color.getHex()).toBe(0x56616a);
  expect(stone.roughness).toBe(0.82);
  expect(stone.metalness).toBe(0);
  expect(wetStone.roughness).toBe(0.32);
  expect(kitStone.vertexColors).toBe(true);
  expect(kitStone.color.getHex()).toBe(0xffffff);
  expect(alloy.color.getHex()).toBe(0xb78962);
  expect([alloy.roughness, alloy.metalness]).toEqual([0.38, 0.75]);
  expect(life.emissive.getHex()).toBe(0xdadc8d);
  expect(life.emissiveIntensity).toBeGreaterThan(0);
  expect(water.color.getHex()).toBe(0x80bdb2);
  const released = vi.fn();
  for (const surface of [stone, wetStone, kitStone, alloy, life, water]) {
    expect(surface).toMatchObject({ map: null, transparent: false, depthWrite: true, fog: true });
    expect(Object.hasOwn(surface, 'onBeforeCompile')).toBe(false);
    surface.addEventListener('dispose', released);
  }
  library.dispose();
  library.dispose();
  expect(released).toHaveBeenCalledTimes(6);
});

it('clamps sight paths, interpolates in linear space and reuses the target', () => {
  const target = new Color();
  for (const [path, hex] of [
    [-1, 0x80bdb2],
    [2, 0x80bdb2],
    [12, 0x326474],
    [35, 0x142d43],
    [80, 0x0b182a],
  ] as const) {
    expect(waterTint(path, target)).toBe(target);
    expect(target.getHex()).toBe(hex);
  }
  expect(waterTint(7, target)).toEqual(new Color(0x80bdb2).lerp(new Color(0x326474), 0.5));
  target.set(0);
  expect(waterTint(2, target).getHex()).toBe(0x80bdb2);
});
