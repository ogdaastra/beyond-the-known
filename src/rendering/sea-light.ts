import { Color, Vector2, Vector3, Vector4, type WebGLProgramParametersWithUniforms } from 'three';
import type { Vec3, WaterSurface } from '../contracts';
import { createDiveLight, lamp } from './dive-light';
import { createPassageLight } from './passage-light';
import { shafts } from './shafts';
import { waterTint } from './materials/water';

// Bound the cost of the optional floor treatment. All rectangles still get a
// surface, fog and immersion, even in a world with more than eight footprints.
const LIMIT = 8;

const declarations = `
  varying vec3 seaPosition;
  uniform vec4 seaBounds[${LIMIT}];
  uniform float seaLevel[${LIMIT}];
  uniform int seaCount;
  uniform float seaTop, seaTime, seaEyeDepth;
  uniform bool seaDetail;
  uniform vec3 seaTint;
  uniform vec3 seaShade[3];
  uniform vec2 seaShadeSize; // Half the width, then how dark. 0 when nothing is passing.
  float seaBeside(vec2 p, vec2 a, vec2 b) {
    vec2 run = b - a;
    return distance(p, a + run * clamp(dot(p - a, run) / max(0.01, dot(run, run)), 0.0, 1.0));
  }
  ${shafts}
`;

const light = `
  if (seaPosition.y < seaTop) {
    for (int i = 0; i < ${LIMIT}; i++) {
      if (i >= seaCount) break;
      vec4 rect = seaBounds[i];
      vec2 p = seaPosition.xz;
      float depth = seaLevel[i] - seaPosition.y;
      if (depth <= 0.0 || any(lessThan(p, rect.xy)) || any(greaterThanEqual(p, rect.zw))) continue;

      // Preferentially lose warm light in the water column. The existing
      // camera fog handles the separate path from the eye to this fragment.
      float shelf = smoothstep(1.0, 9.0, depth) * (1.0 - smoothstep(20.0, 38.0, depth));
      vec3 absorption = mix(vec3(0.31, 0.12, 0.08), vec3(0.18, 0.047, 0.045), shelf);
      vec3 transmission = exp2(-depth * absorption);
      outgoingLight = outgoingLight * transmission + seaSun * seaTint * (1.0 - transmission) * (0.23 + 0.42 * shelf);
      // Strongest daylight near the upper shelf, then indigo, then near-black.
      float drop = smoothstep(14.0,28.0,depth);
      outgoingLight *= mix(vec3(1.0), mix(vec3(0.95,1.24,1.1),vec3(0.28,0.43,0.76),drop)
        * (1.0 - 0.65 * smoothstep(28.0,45.0,depth)),deepZone);
      vec2 archLight = passageLight(seaPosition);
      outgoingLight *= 1.0 - archLight.x * 0.52;
      outgoingLight += (diffuseColor.rgb + 0.034) * vec3(0.34, 1.35, 1.04) * archLight.y * seaSun;
      if (seaDetail && depth < 26.0) {
        // Intersect two warped wave trains on the actual bed. No projected
        // texture, screen-space swimming, or layers over dry silhouettes.
        vec2 q = p * 3.5 + depth * vec2(0.4, -0.25);
        vec2 bend = sin(q.yx * 0.73 + vec2(seaTime, -seaTime) * 0.46);
        vec2 waves = sin(q + 1.65 * bend + seaTime * vec2(-0.62, 0.48));
        float crest = 1.0 - smoothstep(0.0, 0.23, abs(waves.x + waves.y * 0.85));
        float fade = smoothstep(0.0, 0.4, depth) * (1.0 - smoothstep(6.0, 26.0, depth));
        fade *= 1.0 - smoothstep(10.0, 30.0, distance(cameraPosition, seaPosition));
        outgoingLight *= 1.0 + 1.16 * crest * fade * (1.0 - archLight.x);
      }
      float under = seaShade[1].y - 2.6 - seaPosition.y;
      if (seaShadeSize.y > 0.0 && under > 0.0) {
        float beside = min(seaBeside(p, seaShade[0].xz, seaShade[1].xz),
          seaBeside(p, seaShade[1].xz, seaShade[2].xz));
        // The further it falls, the softer it lands.
        outgoingLight *= 1.0 - seaShadeSize.y * (1.0 - smoothstep(
          seaShadeSize.x * 0.5, seaShadeSize.x + 0.5 + 0.3 * under, beside));
      }
      break;
    }
  }
  #include <opaque_fragment>
`;

export function createSeaLight() {
  const dive = createDiveLight();
  const passages = createPassageLight();
  const uniforms = {
    ...dive.uniforms,
    ...passages.uniforms,
    seaBounds: { value: Array.from({ length: LIMIT }, () => new Vector4()) },
    seaLevel: { value: new Float32Array(LIMIT) },
    seaTop: { value: -1e6 },
    seaCount: { value: 0 },
    seaTime: { value: 0 },
    seaEyeDepth: { value: 0 },
    seaDetail: { value: true },
    seaTint: { value: waterTint(12, new Color()) },
    seaShade: { value: [new Vector3(), new Vector3(), new Vector3()] },
    seaShadeSize: { value: new Vector2() },
  };
  return {
    uniforms,
    passages,
    dive,
    /** The shadow of one long body on the bed below it. */
    shade(spine: readonly [Vec3, Vec3, Vec3] | null, half: number, depth: number) {
      uniforms.seaShadeSize.value.set(half, spine ? depth : 0);
      spine?.forEach((point, i) => uniforms.seaShade.value[i]?.fromArray(point));
    },
    replace(surfaces: readonly WaterSurface[]) {
      uniforms.seaCount.value = Math.min(surfaces.length, LIMIT);
      uniforms.seaTop.value = -1e6;
      surfaces.slice(0, LIMIT).forEach(({ min, max, surfaceY }, i) => {
        uniforms.seaBounds.value[i]?.set(min[0], min[1], max[0], max[1]);
        uniforms.seaLevel.value[i] = surfaceY;
        uniforms.seaTop.value = Math.max(uniforms.seaTop.value, surfaceY);
      });
    },
    install(shader: WebGLProgramParametersWithUniforms) {
      if (!shader.fragmentShader.includes('#include <opaque_fragment>')) return;
      Object.assign(shader.uniforms, uniforms);
      // mvPosition already includes skinning, batching and instancing.
      shader.vertexShader =
        'varying vec3 seaPosition;\n' +
        shader.vertexShader.replace(
          '#include <project_vertex>',
          `#include <project_vertex>
          seaPosition = cameraPosition + mvPosition.xyz * mat3(viewMatrix);`,
        );
      shader.fragmentShader =
        declarations +
        shader.fragmentShader.replace('#include <opaque_fragment>', light).replace(
          '#include <fog_fragment>',
          `#include <fog_fragment>
            if (seaEyeDepth > 0.0) {
              vec3 waterOffset = seaPosition - cameraPosition;
              float path = length(waterOffset);
              gl_FragColor.rgb += seaScatter(waterOffset / max(path, 0.001), path, seaEyeDepth, seaTime, seaDetail);
              ${lamp}
              if(stageLight.x + stageLight.y > 0.0 && path < 28.0){
                float radius = distance(seaPosition, localLight.xyz);
                float crest = 1.0 - smoothstep(0.0, 2.8, abs(radius - stageLight.z));
                float reach = (1.0 - smoothstep(10.0,28.0,path))
                  * (1.0 - smoothstep(12.0,28.0,radius));
                // The travelling wash settles into quiet reflected light.
                vec3 stone = sqrt(clamp(diffuseColor.rgb, 0.0, 1.0));
                vec3 headroom = max(vec3(0.0), 0.97 - gl_FragColor.rgb);
                gl_FragColor.rgb += headroom * reach * (0.10 + 0.8 * stone)
                  * (vec3(0.18,0.46,0.39) * stageLight.x
                  + vec3(0.93,0.62,0.19) * stageLight.y * (0.24 + crest));
              }
            }`,
        );
    },
  };
}
