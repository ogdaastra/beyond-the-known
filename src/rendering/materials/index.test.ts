import { Color } from 'three';
import { expect, it, vi } from 'vitest';
import { seaHue } from '../sea-optics';
import { createMaterials } from './index';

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
  expect(water.color).toEqual(seaHue(0, new Color()));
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
