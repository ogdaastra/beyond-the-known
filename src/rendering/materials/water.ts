import { Color, MathUtils } from 'three';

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
    if (metres === stop[0]) return target.copy(stop[1]);
    if (metres < stop[0]) {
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

const horizon = new Color(0xdfe8dd);
const skylight = new Color(0xafe4d8);

/** Above water. The cosine is 1 looking down the normal and 0 along the surface. */
export function surfaceTint(metres: number, cosine: number, target: Color): Color {
  const grazing = 1 - MathUtils.clamp(cosine, 0, 1);
  // Restrained day-sky reflection, leaving near-normal shelf colours legible.
  return waterTint(metres, target).lerp(horizon, 0.02 + 0.86 * grazing ** 5);
}

/** Below water. Positive world ray Y opens a light window overhead, even when still. */
export function underwaterTint(metres: number, rayY: number, target: Color): Color {
  const overhead = MathUtils.smoothstep(rayY, 0.58, 0.9);
  const fade = MathUtils.smoothstep(metres, 2, 50);
  return waterTint(metres, target).lerp(skylight, overhead * (0.36 - 0.35 * fade));
}
