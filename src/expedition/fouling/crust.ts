import { Color, Vector3 } from 'three';
import { coats } from '../reef/film';
import type { Growth } from './growth';

/**
 * How that looks on the hull: a breath of weed where the water is slack, and a few barnacles, most
 * of them underneath. It lies on the paint and is worked out from the hull at rest, so it bends with
 * the wings. It needs the chances of stirring/skin.ts.
 */
export interface CrustUniforms {
  /** How far the weed and the barnacles have come, and how large those get where it is kept. */
  readonly crust: { readonly value: Vector3 };
  readonly crustWeed: { readonly value: Color };
  readonly crustShell: { readonly value: Color };
}

export const crustUniforms = (): CrustUniforms => ({
  crust: { value: new Vector3() },
  crustWeed: { value: new Color() },
  crustShell: { value: new Color() },
});

/** Shells by depth: chalk near the light, rosy below it, and small and rusty at the bottom. */
const shells: readonly (readonly [down: number, tint: number, size: number])[] = [
  [6, 0xb9b4a2, 1],
  [30, 0xb39f96, 0.9],
  [90, 0xa08c80, 0.72],
  [220, 0x8f7360, 0.55],
];

const to = new Color();
/** Goes over evenly from one depth in a list to the next, and says how far between which two it is. */
function between(list: readonly (readonly number[])[], deep: number): [number, number, number] {
  const next = list.findIndex(([down = 0]) => down > deep);
  if (next < 0) return [list.length - 1, list.length - 1, 0];
  if (!next) return [0, 0, 0];
  const [from = 0] = list[next - 1] ?? [];
  const [until = 1] = list[next] ?? [];
  return [next - 1, next, until === Infinity ? 0 : (deep - from) / (until - from)];
}

export function showCrust({ crust, crustWeed, crustShell }: CrustUniforms, growth: Growth): void {
  const weed = growth.share('weed');
  if (!weed) {
    crust.value.set(0, 0, 0);
    return;
  }
  const { deep } = growth;
  // The same weed and crusts as on a home that stands there.
  const [a, b, t] = between(coats, deep);
  crustWeed.value.set(coats[a]?.[1] ?? 0).lerp(to.set(coats[b]?.[1] ?? 0), t);
  const [c, d, s] = between(shells, deep);
  const [, one = 0, large = 1] = shells[c] ?? [];
  const [, other = 0, small = 1] = shells[d] ?? [];
  crustShell.value.set(one).lerp(to.set(other), s);
  crust.value.set(weed, growth.share('shells'), large + (small - large) * s);
}

/** `crustOver(at, up, film, paint)`: `film` is how much of a solar cell is there, which stays clean. */
export const crustOn = /* glsl */ `
  uniform vec3 crust, crustWeed, crustShell;
  // Shells are cut by the skin out of a space full of round ones, so they lie in no rows. Gives how
  // much of one is here, and its shade.
  vec2 crustShells(vec3 at, float size, float share, float blur) {
    vec3 q = at / size;
    vec3 id = floor(q);
    vec4 lots = aliveLots(id.xz + id.y * vec2(17.0, 29.0) + size * 900.0);
    if (lots.x >= share) return vec2(0.0);
    // Each of them starts out as a dot.
    float r = (0.16 + 0.2 * lots.w * lots.w) * crust.z * (0.35 + 0.65 * smoothstep(0.0, 0.25, share - lots.x));
    vec3 d = q - id - 0.36 - 0.28 * vec3(lots.y, lots.z, fract(lots.y * 7.0 + lots.w));
    float far = length(d) / r;
    float edge = blur / (size * r);
    if (far > 1.0 + edge) return vec2(0.0);
    float turn = atan(d.z + d.y, d.x + 0.6 * d.y);
    float ribs = sin(turn * (5.0 + floor(lots.z * 4.0)) + lots.y * 6.0) * smoothstep(0.3, 0.8, far);
    // Lighter on the side that the light comes from, and open at the top.
    float shade = 0.92 + 0.3 * dot(d / r, vec3(-0.35, 0.8, 0.45)) + 0.13 * ribs / (1.0 + 3.0 * edge);
    shade *= mix(0.4, 1.0, smoothstep(0.24, 0.4 + edge, far)) * mix(1.0, 0.62, smoothstep(0.72, 1.0, far));
    return vec2(1.0 - smoothstep(1.0 - edge, 1.0 + edge, far + 0.07 * ribs), shade);
  }
  // Gives how rough it has made the skin.
  float crustOver(vec3 at, float up, float film, inout vec3 paint) {
    // A new one is clean, and that must not cost anything.
    if (crust.x <= 0.0) return 0.0;
    float blur = max(0.6 * (fwidth(at.x) + fwidth(at.y) + fwidth(at.z)), 1e-4);
    vec4 broad = aliveDrifts(at.xz * 1.9 + at.y * 1.3 + 31.0);
    vec4 fine = aliveDrifts(at.xz * vec2(23.0, 9.0) + at.y * 17.0);
    // The water tears along the nose and over its back. Behind and underneath there is less of it.
    float under = smoothstep(0.25, -0.35, up);
    float slack = max(under, 0.55 * smoothstep(0.2, 1.3, at.z)) * smoothstep(-1.5, -0.7, at.z + 0.35 * abs(at.x));
    float bare = 1.0 - 0.8 * film;
    float weed = smoothstep(0.35, 1.15, 0.5 * broad.x + 0.3 * fine.x + 0.35 * slack + 0.45 * crust.x);
    weed *= 0.17 * smoothstep(0.0, 0.3, crust.x) * (0.5 + 0.5 * slack) * bare;
    // On a dark belly as much of it would shine out like paint.
    weed *= 0.35 + 0.65 * smoothstep(0.02, 0.3, dot(paint, vec3(0.3, 0.6, 0.1)));
    paint = mix(paint, crustWeed * (0.75 + 0.5 * fine.y), weed);
    if (crust.y <= 0.0) return weed;
    // They settle where others have, and never over a name.
    float share = 0.55 * crust.y * smoothstep(0.52, 0.8, broad.y) * (0.18 + 0.82 * slack) * bare * bare;
    if (abs(at.x) < 0.95 && abs(up) < 0.8 && at.z > -1.1 && at.z < 0.8) share *= under;
    // Nor on what it stands on.
    if (share < 0.004 || at.y < -0.65) return weed;
    vec2 one = crustShells(at, 0.052, share, blur);
    vec2 two = crustShells(at.zxy + 3.0, 0.031, share, blur);
    if (two.x > one.x) one = two;
    paint = mix(paint, crustShell * one.y, 0.8 * one.x);
    return max(weed, 0.8 * one.x);
  }
`;
