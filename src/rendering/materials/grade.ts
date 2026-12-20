import { Color, MathUtils } from 'three';

// Light scattered onto the chalk beds. Tint is baked on tile installation,
// before the shared sand scan and the water path are applied. The first
// sixteen metres of the northern tile taper the change across both LODs.
const { smoothstep } = MathUtils;
const shadow = new Color(0x213a49);
const ledge = new Color(0x67b5ba);
const marl = new Color(0xb0eee1);
const shell = new Color(0xf4e7ae);
export function shelfLight(x: number, y: number, z: number, up: number, target: Color) {
  const weight = smoothstep(-z, 128, 156) * smoothstep(-y, 0.5, 6);
  if (weight === 0) return target;
  const light = smoothstep(up, 0.18, 0.86);
  const curve = 0.22 * x + 0.14 * z + Math.sin(0.31 * z) + 0.37 * y;
  const ripples = smoothstep(Math.cos(curve), -0.4, 0.95);
  const bend = Math.sin(0.54 * z - 0.25 * x + y * 0.23);
  return target
    .lerp(shadow, weight * 0.58)
    .lerp(ledge, weight * (0.25 + 0.46 * light))
    .lerp(marl, weight * light * (0.54 + 0.43 * ripples))
    .lerp(shell, weight * light * smoothstep(bend, 0.77, 1) * 0.62)
    .multiplyScalar(1 + weight * (1.3 + light * (0.65 + 0.75 * ripples)));
}
