import { Color, Vector4, type WebGLProgramParametersWithUniforms } from 'three';
import type { WaterSurface } from '../contracts';
import { waterTint } from './materials/water';

// Bound the cost of the optional floor treatment. All rectangles still get a
// surface, fog and immersion, even in a world with more than eight footprints.
const LIMIT = 8;

const declarations = `
  varying vec3 seaPosition;
  uniform vec4 seaBounds[${LIMIT}];
  uniform float seaLevel[${LIMIT}];
  uniform int seaCount;
  uniform float seaTop, seaTime;
  uniform bool seaDetail;
  uniform vec3 seaTint;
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
      vec3 transmission = exp2(-depth * vec3(0.31, 0.12, 0.08));
      outgoingLight = outgoingLight * transmission + seaTint * (1.0 - transmission) * 0.23;
      if (seaDetail && depth < 14.0) {
        // Intersect two warped wave trains on the actual bed. No projected
        // texture, screen-space swimming, or layers over dry silhouettes.
        vec2 q = p * 3.5 + depth * vec2(0.4, -0.25);
        vec2 bend = sin(q.yx * 0.73 + vec2(seaTime, -seaTime) * 0.46);
        vec2 waves = sin(q + 1.65 * bend + seaTime * vec2(-0.62, 0.48));
        float crest = 1.0 - smoothstep(0.0, 0.23, abs(waves.x + waves.y * 0.85));
        float fade = smoothstep(0.0, 0.4, depth) * (1.0 - smoothstep(2.0, 14.0, depth));
        fade *= 1.0 - smoothstep(10.0, 30.0, distance(cameraPosition, seaPosition));
        outgoingLight *= 1.0 + 0.65 * crest * fade;
      }
      break;
    }
  }
  #include <opaque_fragment>
`;

export function createSeaLight() {
  const uniforms = {
    seaBounds: { value: Array.from({ length: LIMIT }, () => new Vector4()) },
    seaLevel: { value: new Float32Array(LIMIT) },
    seaTop: { value: -1e6 },
    seaCount: { value: 0 },
    seaTime: { value: 0 },
    seaDetail: { value: true },
    seaTint: { value: waterTint(12, new Color()) },
  };
  return {
    uniforms,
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
        declarations + shader.fragmentShader.replace('#include <opaque_fragment>', light);
    },
  };
}
