import { Group, LOD } from 'three';
import { expect, it } from 'vitest';
import { createFurther } from './further';

function levels() {
  const group = new LOD();
  for (const distance of [0, 18, 54]) group.addLevel(new Group(), distance);
  return { group, distances: () => group.levels.map(({ distance }) => distance) };
}

it('keeps detail further off on the better presets, and gives back what it changed', () => {
  const further = createFurther('low');
  const { group, distances } = levels();
  further.register(group);
  further.register(group);
  expect(distances()).toEqual([0, 18, 54]);
  further.setQuality('high');
  expect(distances()).toEqual([0, 108, 324]);
  expect(group.userData['further']).toBe(6);
  further.setQuality('medium');
  expect(distances()).toEqual([0, 54, 162]);
  further.forget(group);
  expect(distances()).toEqual([0, 18, 54]);
  further.setQuality('high');
  expect(distances()).toEqual([0, 18, 54]);
});

it('stops at the most a group is worth, but never short of where it was drawn to change', () => {
  const further = createFurther('high');
  const { group, distances } = levels();
  group.userData['furthest'] = 40;
  further.register(group);
  expect(distances()).toEqual([0, 40, 54]);
  further.register(new Group());
  further.clear();
});
