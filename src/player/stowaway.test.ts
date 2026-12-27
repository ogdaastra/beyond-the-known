import { expect, it } from 'vitest';
import { armModel } from './arm-model';
import { MeshBasicMaterial } from 'three';
import { Stowaway } from './stowaway';

it('lies on the back of the left glove for as long as it has no other place', () => {
  const { mesh } = armModel(-1, new MeshBasicMaterial());
  const stowaway = new Stowaway();
  const live = (hue: [number, number, number] | null) => {
    for (let t = 0; t < 20; t++) stowaway.update(1, t, false, hue, mesh.geometry);
  };
  live(null);
  expect(stowaway.mesh.visible).toBe(false);
  live([0.2, 0.8, 0.7]);
  expect(stowaway.mesh.visible).toBe(true);
  const at = stowaway.mesh.geometry.getAttribute('position');
  expect(at.count).toBeGreaterThan(300);
  for (let i = 0; i < at.count; i++) {
    expect(at.getX(i)).toBeLessThan(0);
    expect(Math.abs(at.getX(i))).toBeLessThan(0.04);
    expect(Math.abs(at.getZ(i))).toBeLessThan(0.05);
  }
  live(null);
  expect(stowaway.mesh.visible).toBe(false);
  stowaway.dispose();
});
