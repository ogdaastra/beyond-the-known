import type { Color } from 'three';
import { MathUtils, SRGBColorSpace, Vector3 } from 'three';
import { CAUSTIC_PEAK } from './caustics';
import {
  between,
  ROOM_HUES,
  roomLoss,
  roomOptics,
  roomShare,
  roomWater,
  type Stop,
} from './deep-rooms';

/**
 * What a great thickness of water looks like by day, by how far down it is. These are the
 * colours on the screen. The shallows invite, and below fifty metres hardly anything is left.
 */
const HUES: readonly Stop[] = [
  [0, 0.4, 0.78, 0.75],
  [5, 0.2, 0.63, 0.67],
  [12, 0.075, 0.42, 0.53],
  [22, 0.026, 0.23, 0.36],
  [36, 0.011, 0.106, 0.2],
  [60, 0.005, 0.05, 0.115],
  [130, 0.012, 0.074, 0.132],
  // The great deep is clear, so its dark is a long way off. At the bottom there is light again.
  [290, 0.115, 0.21, 0.165],
];
const ALL_HUES = [...HUES, ...ROOM_HUES];

const part = new Vector3();
export function seaHue(metres: number, target: Color): Color {
  const { x, y, z } = between(ALL_HUES, metres, part);
  return target.setRGB(x, y, z, SRGBColorSpace);
}

/** Light lost to each metre of water, red first. Deep water is also the murkier. */
const CLEAR = [0.112, 0.033, 0.036] as const;
const MURKY = [0.15, 0.066, 0.056] as const;
/** Nothing lives on daylight in the great deep, so little drifts in it and lights carry far. */
const DEEP = [0.05, 0.021, 0.022] as const;

function lossOf(channel: 0 | 1 | 2, depth: number, past = 0): number {
  const { lerp, smoothstep } = MathUtils;
  const near = lerp(CLEAR[channel], MURKY[channel], smoothstep(depth, 7, 34));
  const open = lerp(near, DEEP[channel], smoothstep(depth, 52, 110));
  const under = roomShare(depth);
  return under > 0 ? lerp(open, roomLoss(depth, past, part).getComponent(channel), under) : open;
}

/** Absorption is the same along all rays from the eye, including rays to drifting specks. */
export function seaLoss(depth: number, deepZone: number, target: Vector3, past = 0): Vector3 {
  const murk = MathUtils.smoothstep(depth, 7, 34);
  return target
    .set(lossOf(0, depth, past), lossOf(1, depth, past), lossOf(2, depth, past))
    .multiplyScalar(1 + 0.22 * deepZone * murk);
}

/** Metres at which half of the contrast is gone. Haze that knows only one number uses this. */
export function seaSight(depth: number): number {
  return Math.LN2 / lossOf(1, depth);
}

/** Next to the water by day a light this many times weaker cannot be made out, and one so strong can. */
const [LOST, FOUND] = [0.1, 0.2] as const;
/**
 * How much there is to see of a light in the water, from 0 to 1, for an eye at this depth. By day
 * whatever a small one lights is outshone from far off by the water in front of it. `sun` is how much
 * daylight there is, and `loss` what the water takes of it all.
 */
export function glowLeft(
  colour: readonly [number, number, number],
  metres: number,
  depth: number,
  sun: number,
  loss: Readonly<Vector3>,
): number {
  const { x, y, z } = between(HUES, depth, part);
  const day = Math.max(0, sun + (1 - sun) * 0.6 * Math.min(1, depth / 40));
  let most = 0;
  for (const [light, water, taken] of [
    [colour[0], x, loss.x],
    [colour[1], y, loss.y],
    [colour[2], z, loss.z],
  ] as const) {
    const left = Math.exp(-taken * Math.max(0, metres));
    if (light > 0) most = Math.max(most, (light * left) / (water * day * (1 - left)));
  }
  return MathUtils.smoothstep(most, LOST, FOUND);
}

/** Metres of water that leave less than one step of any colour of what is behind them. */
export function clearSight(depth: number): number {
  return Math.log(200) / Math.min(lossOf(1, depth), lossOf(2, depth));
}

const vec3 = ([r, g, b]: readonly [number, number, number]) => `vec3(${r}, ${g}, ${b})`;
const float = (value: number) => value.toFixed(4);

/** Colour and light at one place in the water. Vertex shaders may use this part. */
export const seaWater = `
  uniform float deepZone, seaSun, seaDirect;
  uniform vec3 seaTint; // What this place does to the colour of its water.
  uniform vec4 seaStain; // What the weather has put into it, and how much.
  uniform sampler2D seaWeb;
  uniform vec3 seaBeam; // The way sunlight travels once it is in the water.
  uniform float seaLampPower;
  uniform vec4 seaLampAt; // Where the lamp is, and its reach.
  uniform vec4 seaLampAlong; // Which way it points, and the edge of its cone.

  // The open sea, down to its floor.
  vec3 seaOpenHue(float depth) {
    // Only the two stops on either side of this depth contribute. Pick them first and mix once:
    // with a \`return\` for each pair, Direct3D takes half as long again to build every material.
    vec3 from, to;
    vec2 ends;
${HUES.slice(1)
  .map(([at, ...to], i) => {
    const [start, ...from] = HUES[i] ?? [at, ...to];
    const guard = i === HUES.length - 2 ? '' : `if (depth < ${float(at)}) `;
    return `    ${i ? 'else ' : ''}${guard}{ from = ${vec3(from)}; to = ${vec3(to)}; ends = vec2(${float(start)}, ${float(at)}); }`;
  })
  .join('\n')}
    vec3 hue = mix(from, to, smoothstep(ends.x, ends.y, depth)) * seaTint;
    // As bright as it was, and another colour.
    return mix(hue, seaStain.rgb * dot(hue, vec3(0.2, 0.5, 0.3)), seaStain.a);
  }
  ${roomWater}
  vec3 seaHue(float depth) {
    return (1.0 - seaNight) * (!seaRooms || depth < ${float(ROOM_HUES[0]?.[0] ?? 0)} ? seaOpenHue(depth) : seaHueInRoom(depth) * seaTint);
  }
  const vec3 seaClear = ${vec3(CLEAR)};
  uniform vec3 seaEyeLoss;
  // The sea never goes quite black near the top. What is far down hardly notices the hour.
  float seaHour(float depth) {
    return mix(seaSun + (1.0 - seaSun) * 0.6 * min(1.0, depth / 40.0), 1.0, seaRoomed(depth));
  }
  // Light scattered towards the eye along a stretch of water.
  vec3 seaVeil(vec3 ray, float path, float depth) {
    float at = max(0.0, depth - ray.y * min(path, 34.0) * 0.5);
    float toward = max(0.0, dot(ray, -seaBeam));
    float glow = pow(toward, 5.0) * seaDirect * exp(-0.045 * depth);
    vec3 veil = seaHue(at) * seaHour(at) * (0.88 + 0.34 * max(ray.y, 0.0) + 0.5 * glow);
    // The waves go by out there in the water as well.
    if (seaRooms && depth > 436.0 && depth < 570.0)
      for (float far = 16.0; far < 50.0; far += 32.0)
        veil += 0.17 * seaWaves(cameraPosition + ray * min(path, far), depth);
    return veil;
  }
  // How much of a curtain of light stands at a place this far under the surface.
  float seaCurtainAt(vec3 p, float down, float phase, float blur) {
    vec2 q = p.xz - seaBeam.xz * (down / max(0.2, -seaBeam.y));
    float web = textureLod(seaWeb, q * 0.0193 + phase * vec2(0.0021, 0.0013), blur).g
      * textureLod(seaWeb, q.yx * 0.0131 - phase * vec2(0.0011, -0.0017), blur + 0.2).g;
    return smoothstep(0.14, 0.34, web);
  }
`;

/** Light standing in the water that is weaker than this is left out. */
export const FAINT = 0.004;
/** Metres along a line of sight at which the light on the way has been added up. */
export const CURTAIN_ENDS = [4, 10, 20, 32] as const;

/**
 * One model of the water for everything seen in it: the bed, the surface from below, animals and
 * the open distance. All colours here are display values, applied after tone mapping.
 */
export const seaOptics = `
  ${seaWater}
  uniform vec4 localLight;
  uniform vec3 stageLight;
  uniform sampler2D seaCurtains;
  uniform vec2 seaCurtainPixels;
  vec3 seaWebAt(vec2 q, float blur) {
    vec3 a = texture2D(seaWeb, q, blur).rgb;
    return a * a * ${CAUSTIC_PEAK.toFixed(1)};
  }
  // Two sheets of the same web slide over each other. Where both are bright, so is the bed.
  vec3 seaCaustic(vec3 point, float depth, float phase) {
    vec2 q = point.xz - seaBeam.xz * (depth / max(0.2, -seaBeam.y));
    float blur = min(3.5, depth * 0.11);
    vec3 a = seaWebAt(q * 0.142 + phase * vec2(0.0132, 0.0091), blur);
    vec3 b = seaWebAt(mat2(0.82, 0.57, -0.57, 0.82) * q * 0.109 - phase * vec2(0.0104, -0.0127), blur);
    return 1.75 * min(a, b);
  }
  // Curtains of light standing in the water, from 0 to about 1. How bright they are along each line
  // of sight has been worked out for the whole picture already: see \`curtain.ts\`.
  float seaCurtain(float path) {
    float reach = min(path, ${CURTAIN_ENDS[3].toFixed(1)});
    vec4 bands = texture2D(seaCurtains, gl_FragCoord.xy * seaCurtainPixels);
    float light = mix(bands.x, bands.y, clamp((reach - ${CURTAIN_ENDS[0].toFixed(1)}) / ${(CURTAIN_ENDS[1] - CURTAIN_ENDS[0]).toFixed(1)}, 0.0, 1.0));
    light = mix(light, bands.z, clamp((reach - ${CURTAIN_ENDS[1].toFixed(1)}) / ${(CURTAIN_ENDS[2] - CURTAIN_ENDS[1]).toFixed(1)}, 0.0, 1.0));
    light = mix(light, bands.w, clamp((reach - ${CURTAIN_ENDS[2].toFixed(1)}) / ${(CURTAIN_ENDS[3] - CURTAIN_ENDS[2]).toFixed(1)}, 0.0, 1.0));
    // Short rays hold little water, so little light.
    return light * (1.0 - exp(-0.13 * reach));
  }
  uniform float seaShaftPower, seaGlarePower, seaLampNear;
  vec3 seaShafts(vec3 ray, float path, float depth) {
    float strength = seaShaftPower;
    float overhead = smoothstep(-0.55, 0.66, ray.y);
    float bands = strength > ${float(FAINT)} || stageLight.x + stageLight.y > 0.0
      ? seaCurtain(path) : 0.0;
    float toward = max(0.0, dot(ray, -seaBeam));
    vec3 light = vec3(0.27, 0.66, 0.60) * strength * seaDirect * seaSun
      * bands * (0.75 + 0.8 * overhead + 1.3 * toward * toward * toward);
    float reach = min(path, 14.0);
    // One continuous column through the submerged sky, surface and
    // opaque geometry. Short rays stop at the first visible receiver.
    if (stageLight.x + stageLight.y > 0.0) {
      float curtain = smoothstep(0.08, 0.6, bands) * (0.32 + 0.68 * overhead);
      float scatter = smoothstep(0.0, 9.0, reach) * smoothstep(6.0, 18.0, depth);
      light += scatter * (vec3(0.075, 0.34, 0.31) * stageLight.x * (0.20 + curtain)
                + vec3(0.39, 0.33, 0.13) * stageLight.y * (0.06 + curtain));
    }
    return light;
  }
  // The haze that a lamp makes in front of itself, once the daylight no longer drowns it. Seen from
  // beside the lamp it fills the view that way. From further off it is a beam that starts there.
  uniform float seaGlareAside;
  vec3 seaGlare(vec3 ray, float path) {
    if (seaGlarePower <= 0.0) return vec3(0.0);
    vec3 axis = seaLampAlong.xyz;
    float along = dot(ray, axis);
    float light = 0.0;
    if (seaGlareAside < 1.0) {
      float cone = smoothstep(seaLampAlong.w - 0.06, 1.0, along);
      light = (1.0 - seaGlareAside) * cone * cone * (1.0 - exp(-0.17 * min(path, seaLampAt.w)));
    }
    if (seaGlareAside > 0.0) {
      vec3 from = cameraPosition - seaLampAt.xyz;
      float sharp = max(0.02, 1.0 - along * along);
      float far = max(0.0, (dot(axis, from) - along * dot(ray, from)) / sharp);
      float reach = clamp(far * along - dot(ray, from), 0.0, path);
      far = max(0.0, dot(axis, from) + reach * along);
      float wide = 0.3 + 0.24 * far;
      float off = length(from + ray * reach - axis * far) / wide;
      light += seaGlareAside * 1.5 * exp(-1.9 * off * off) * exp(-0.055 * far)
        * (1.0 - exp(-0.3 * wide / sqrt(sharp))) * smoothstep(0.0, 0.6, far);
    }
    return vec3(0.13, 0.24, 0.23) * seaGlarePower * light;
  }
  ${roomOptics}
  // The part of the light on the way that an eye makes out. Less in a cave, for one fresh from the day.
  float seaFound = 1.0;
  // Anything seen from under the water, through \`path\` metres of it.
  vec3 seaSee(vec3 seen, vec3 ray, float path, float depth) {
    vec3 left = exp(-seaEyeLoss * path);
    vec3 all = seen * left + seaFound * seaVeil(ray, path, depth) * (1.0 - left) + seaShafts(ray, path, depth)
      + seaGlare(ray, path);
    return seaGlowCount > 0 ? all + seaHalo(ray, path) : all;
  }
`;
