import { passageField } from './passage-light';

// Integrate a refracted light field along the visible part of each eye ray.
// The upper face, the opaque receiver and open water share the same phase.
// The last few metres contribute little, so cap the integral at 14 metres.
export const shafts = `
  ${passageField}
  uniform float deepZone, seaSun;
  uniform vec4 localLight;
  uniform vec3 stageLight;
  float seaBeams(vec3 samplePoint, float phase) {
    vec2 q = samplePoint.xz - samplePoint.y * vec2(0.32, -0.51);
    float fold = sin(dot(q, vec2(0.24, 0.67)) + phase * 0.23);
    float ripple = sin(dot(q, vec2(1.17, 0.31)) + fold + phase * 0.18);
    return smoothstep(0.22, 1.0, ripple) * (0.65 + 0.35 * fold);
  }
  vec3 seaScatter(vec3 ray, float path, float depth, float phase, bool detail) {
    float reach = min(path, 14.0);
    vec3 segment = ray * reach;
    float bands = seaBeams(cameraPosition + 0.53 * segment, phase);
    if (detail) {
      bands = (bands + seaBeams(cameraPosition + 0.21 * segment, phase)
                     + seaBeams(cameraPosition + 0.86 * segment, phase)) / 3.0;
    }
    float strength = smoothstep(0.0, 1.5, depth) * (1.0 - smoothstep(14.0, 42.0, depth));
    if (deepZone > 0.0) {
      float response = localLight.w * (1.0 - smoothstep(3.0, 18.0, distance(cameraPosition, localLight.xyz)));
      float lift = mix(1.18, 0.41, smoothstep(14.0, 28.0, depth)) + 0.66 * response;
      strength *= mix(1.0, lift, deepZone);
    }
    float overhead = smoothstep(-0.55, 0.66, ray.y);
    // Only scatter the light up to the first opaque hit. A ray through
    // either opening crosses a lit pool before meeting the distant fog.
    vec2 mid = passageLight(cameraPosition + 0.48 * segment);
    vec2 endLight = passageLight(cameraPosition + 0.88 * segment);
    float bounce = 0.46 * mid.y + 0.28 * endLight.y;
    vec3 daylight = vec3(0.19,0.57,0.55) * strength * (1.0 - exp(-reach * 0.18))
      * (0.08 + 0.25 * overhead + (0.18 + 0.34 * overhead) * bands) * seaSun;
    // One continuous column through the submerged sky, surface and
    // opaque geometry. Short rays stop at the first visible receiver.
    if (stageLight.x + stageLight.y > 0.0) {
      float curtain = smoothstep(0.12,0.88,bands) * (0.32 + 0.68*overhead);
      float scatter = smoothstep(0.0, 9.0, reach) * smoothstep(6.0, 18.0, depth);
      daylight += scatter * (vec3(0.075,0.34,0.31) * stageLight.x * (0.20+curtain)
                + vec3(0.39,0.33,0.13) * stageLight.y * (0.06 + curtain));
    }
    return daylight * (1.0 - 0.78 * mid.x)
      + vec3(0.27,0.72,0.64) * bounce * smoothstep(0.0, 7.5, reach) * strength * seaSun;
  }
`;
