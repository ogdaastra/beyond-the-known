import type { Color } from 'three';
import { MathUtils, SRGBColorSpace } from 'three';
import { CAUSTIC_PEAK } from './caustics';
import { passageField } from './passage-light';

/**
 * What a great thickness of water looks like by day, by how far down it is. These are the
 * colours on the screen. The shallows invite, and below fifty metres hardly anything is left.
 */
const HUES = [
  [0, 0.4, 0.78, 0.75],
  [5, 0.2, 0.63, 0.67],
  [12, 0.075, 0.42, 0.53],
  [22, 0.026, 0.23, 0.36],
  [36, 0.011, 0.106, 0.2],
  [60, 0.004, 0.036, 0.088],
  [130, 0.001, 0.008, 0.024],
] as const;

export function seaHue(metres: number, target: Color): Color {
  let from: (typeof HUES)[number] = HUES[0];
  for (const to of HUES) {
    if (metres <= to[0] || to === HUES[HUES.length - 1]) {
      const t = MathUtils.smoothstep(metres, from[0], Math.max(to[0], from[0] + 1e-3));
      const [r, g, b] = ([1, 2, 3] as const).map((i) => MathUtils.lerp(from[i], to[i], t));
      return target.setRGB(r ?? 0, g ?? 0, b ?? 0, SRGBColorSpace);
    }
    from = to;
  }
  return target;
}

/** Light lost to each metre of water, red first. Deep water is also the murkier. */
const CLEAR = [0.112, 0.033, 0.036] as const;
const MURKY = [0.15, 0.066, 0.056] as const;

/** Metres at which half of the contrast is gone. Haze that knows only one number uses this. */
export function seaSight(depth: number): number {
  return Math.LN2 / MathUtils.lerp(CLEAR[1], MURKY[1], MathUtils.smoothstep(depth, 7, 34));
}

/** Metres of water that leave less than one step of any colour of what is behind them. */
export function clearSight(depth: number): number {
  return Math.log(200) / MathUtils.lerp(CLEAR[1], MURKY[2], MathUtils.smoothstep(depth, 7, 34));
}

const vec3 = ([r, g, b]: readonly [number, number, number]) => `vec3(${r}, ${g}, ${b})`;
const float = (value: number) => value.toFixed(4);

/** Colour and light at one place in the water. Vertex shaders may use this part. */
export const seaWater = `
  uniform float deepZone, seaSun, seaDirect;
  uniform vec3 seaTint; // What this place does to the colour of its water.
  uniform sampler2D seaWeb;
  uniform vec3 seaBeam; // The way sunlight travels once it is in the water.
  uniform float seaLampPower;
  uniform vec4 seaLampAt; // Where the lamp is, and its reach.
  uniform vec4 seaLampAlong; // Which way it points, and the edge of its cone.

  vec3 seaHue(float depth) {
    vec3 hue = ${vec3([HUES[0][1], HUES[0][2], HUES[0][3]])};
${HUES.slice(1)
  .map(
    ([at, r, g, b], i) =>
      `    hue = mix(hue, ${vec3([r, g, b])}, smoothstep(${float(HUES[i]?.[0] ?? 0)}, ${float(at)}, depth));`,
  )
  .join('\n')}
    return hue * seaTint;
  }
  vec3 seaLoss(float depth) {
    float murk = smoothstep(7.0, 34.0, depth);
    return mix(${vec3(CLEAR)}, ${vec3(MURKY)}, murk) * (1.0 + 0.22 * deepZone * murk);
  }
  // The sea never goes quite black near the top. What is far down hardly notices the hour.
  float seaHour(float depth) {
    return seaSun + (1.0 - seaSun) * 0.6 * min(1.0, depth / 40.0);
  }
  // Light scattered towards the eye along a stretch of water.
  vec3 seaVeil(vec3 ray, float path, float depth) {
    float at = max(0.0, depth - ray.y * min(path, 34.0) * 0.5);
    float toward = max(0.0, dot(ray, -seaBeam));
    float glow = pow(toward, 5.0) * seaDirect * exp(-0.045 * depth);
    return seaHue(at) * seaHour(at) * (0.88 + 0.34 * max(ray.y, 0.0) + 0.5 * glow);
  }
  // How much of a curtain of light stands at a place this far under the surface.
  float seaCurtainAt(vec3 p, float down, float phase, float blur) {
    vec2 q = p.xz - seaBeam.xz * (down / max(0.2, -seaBeam.y));
    float web = textureLod(seaWeb, q * 0.0193 + phase * vec2(0.0021, 0.0013), blur).g
      * textureLod(seaWeb, q.yx * 0.0131 - phase * vec2(0.0011, -0.0017), blur + 0.2).g;
    return smoothstep(0.14, 0.34, web);
  }
`;

/** Metres along a line of sight at which the light on the way has been added up. */
export const CURTAIN_ENDS = [4, 10, 20, 32] as const;

/**
 * One model of the water for everything seen in it: the bed, the surface from below, animals and
 * the open distance. All colours here are display values, applied after tone mapping.
 */
export const seaOptics = `
  ${passageField}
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
  vec3 seaShafts(vec3 ray, float path, float depth) {
    float strength = smoothstep(0.0, 1.5, depth) * exp(-0.04 * depth);
    if (deepZone > 0.0) {
      float response = localLight.w * (1.0 - smoothstep(3.0, 18.0, distance(cameraPosition, localLight.xyz)));
      strength *= mix(1.0, mix(1.1, 0.6, smoothstep(14.0, 28.0, depth)) + 0.66 * response, deepZone);
    }
    float overhead = smoothstep(-0.55, 0.66, ray.y);
    float bands = strength > 0.004 || stageLight.x + stageLight.y > 0.0
      ? seaCurtain(path) : 0.0;
    float toward = max(0.0, dot(ray, -seaBeam));
    vec3 light = vec3(0.27, 0.66, 0.60) * strength * seaDirect * seaSun
      * bands * (0.75 + 0.8 * overhead + 1.3 * toward * toward * toward);
    float reach = min(path, 14.0);
    vec3 segment = ray * reach;
    if (passageStrength > 0.0) {
      // A ray through either opening crosses a lit pool before it meets the open distance.
      vec2 mid = passageLight(cameraPosition + 0.48 * segment);
      vec2 end = passageLight(cameraPosition + 0.88 * segment);
      light = light * (1.0 - 0.78 * mid.x) + vec3(0.27, 0.72, 0.64)
        * (0.46 * mid.y + 0.28 * end.y) * smoothstep(0.0, 7.5, reach) * strength * seaSun;
    }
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
  // The haze that a lamp makes in front of itself, once the daylight no longer drowns it.
  vec3 seaGlare(vec3 ray, float path, float depth) {
    if (seaLampPower <= 0.0) return vec3(0.0);
    float day = seaHour(depth) * exp(-0.07 * depth);
    float cone = smoothstep(seaLampAlong.w - 0.06, 1.0, dot(ray, seaLampAlong.xyz));
    return vec3(0.13, 0.24, 0.23) * min(1.6, seaLampPower) * cone * cone
      * (1.0 - exp(-0.17 * min(path, seaLampAt.w))) * (1.0 - 0.85 * day);
  }
  // Anything seen from under the water, through \`path\` metres of it.
  vec3 seaSee(vec3 seen, vec3 ray, float path, float depth, float phase) {
    vec3 left = exp(-seaLoss(depth) * path);
    return seen * left + seaVeil(ray, path, depth) * (1.0 - left) + seaShafts(ray, path, depth)
      + seaGlare(ray, path, depth);
  }
`;
