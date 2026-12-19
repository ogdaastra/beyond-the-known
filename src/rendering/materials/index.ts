import { Color, MeshStandardMaterial } from 'three';

// Sight path in metres, including horizontal views. Interpolate in linear light.
const waterStops = [
  [0, new Color(0x80bdb2)],
  [2, new Color(0x80bdb2)],
  [12, new Color(0x326474)],
  [35, new Color(0x142d43)],
  [50, new Color(0x0b182a)],
] as const;

export function waterTint(metres: number, target: Color): Color {
  let previous: readonly [number, Color] = waterStops[0];
  if (!(metres > 0)) return target.copy(previous[1]);
  for (const stop of waterStops) {
    if (metres <= stop[0]) {
      return target.lerpColors(
        previous[1],
        stop[1],
        (metres - previous[0]) / (stop[0] - previous[0]),
      );
    }
    previous = stop;
  }
  return target.copy(previous[1]);
}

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
