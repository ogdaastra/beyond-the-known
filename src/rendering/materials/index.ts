import { Color, MeshStandardMaterial } from 'three';
import { waterTint } from './water';

export { waterTint } from './water';

/** Create once per scene. Borrowers share these opaque surfaces and never dispose them. */
export function createMaterials() {
  const surfaces = {
    stone: new MeshStandardMaterial({ color: 0x56616a, roughness: 0.82 }),
    // The kit already carries linear colour on each vertex. White avoids tinting twice.
    kitStone: new MeshStandardMaterial({ vertexColors: true, roughness: 0.82 }),
    wetStone: new MeshStandardMaterial({ color: 0x56616a, roughness: 0.32 }),
    alloy: new MeshStandardMaterial({ color: 0xb78962, roughness: 0.38, metalness: 0.75 }),
    life: new MeshStandardMaterial({
      color: 0x80535d,
      emissive: 0xdadc8d,
      emissiveIntensity: 0.65,
      roughness: 0.55,
    }),
    // Opaque stand-in for a tinted shelf. Surface optics belong to the water renderer.
    water: new MeshStandardMaterial({ color: waterTint(0, new Color()), roughness: 0.32 }),
  };
  let disposed = false;
  return {
    ...surfaces,
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const surface of Object.values(surfaces)) surface.dispose();
    },
  };
}
