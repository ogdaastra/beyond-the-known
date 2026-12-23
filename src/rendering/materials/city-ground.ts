import { Color, MathUtils } from 'three';

const { smoothstep } = MathUtils;
const dust = new Color(0xa79aa6);
const crust = new Color(0xc9bcc8);
const face = new Color(0x4d465f);
const vein = new Color(0x837985);
const rust = new Color(0x8d6a5c);
const moss = new Color(0xb69981);
const wet = new Color(0x3a3547);
const bed = new Color(0x3e4a63);
const silt = new Color(0x8f8fb0);
const mixed = new Color();

/** West of this the ground still belongs to the basin. */
export const CITY_EDGE = 128;

/**
 * The rock of the eastern high ground: violet dust over dark basalt, with pale beds and a growth
 * the colour of dry skin where rain can settle. It comes in over the first metres past the border.
 */
export function cityGround(x: number, y: number, z: number, up: number, tint: Color): void {
  const share = smoothstep(x, CITY_EDGE, CITY_EDGE + 9);
  if (share <= 0) return;
  const sweep = Math.sin(x * 0.11 - z * 0.083) + 0.6 * Math.sin(z * 0.29 + x * 0.17);
  mixed.copy(dust).lerp(crust, 0.7 * smoothstep(sweep, 0.1, 1.4));
  // Growth takes the level places on the sheltered side, and thins out with height.
  const lee = smoothstep(x, 306, 324) * smoothstep(z, 136, 150);
  mixed.lerp(moss, smoothstep(up, 0.9, 0.985) * (0.3 + 0.55 * lee) * smoothstep(-sweep, -0.6, 0.9));
  const steep = 1 - smoothstep(up, 0.6, 0.93);
  const beds = Math.sin(0.92 * y + 0.05 * x - 0.08 * z + 0.7 * sweep);
  mixed.lerp(face, steep * 0.94);
  mixed.lerp(vein, steep * 0.55 * smoothstep(beds, 0.35, 0.95));
  mixed.lerp(rust, steep * 0.4 * smoothstep(-beds, 0.72, 0.99));
  mixed.lerp(wet, 0.9 * (1 - smoothstep(y, 0.1, 1.6)));
  mixed.lerp(bed, 1 - smoothstep(y, -5, -0.2));
  mixed.lerp(silt, (1 - smoothstep(y, -9, -3)) * smoothstep(up, 0.85, 0.98) * 0.6);
  tint.lerp(mixed, share);
}
