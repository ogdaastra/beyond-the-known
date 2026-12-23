import {
  AdditiveBlending,
  Vector2,
  Vector3,
  Vector4,
  type Material,
  type Texture,
  type WebGLProgramParametersWithUniforms,
} from 'three';
import type { Vec3, WaterSurface } from '../contracts';
import { causticMap } from './caustics';
import { createDiveLight, lamp } from './dive-light';
import { createPassageLight } from './passage-light';
import { seaOptics } from './sea-optics';

// Bound the cost of the optional floor treatment. All rectangles still get a
// surface, fog and immersion, even in a world with more than eight footprints.
const LIMIT = 8;

const declarations = `
  varying vec3 seaPosition;
  varying float seaThin;
  uniform vec4 seaBounds[${LIMIT}];
  uniform float seaLevel[${LIMIT}];
  uniform int seaCount;
  uniform float seaTop, seaTime, seaEyeDepth;
  uniform bool seaDetail;
  uniform vec3 seaShade[3];
  uniform vec2 seaShadeSize; // Half the width, then how dark. 0 when nothing is passing.
  float seaBeside(vec2 p, vec2 a, vec2 b) {
    vec2 run = b - a;
    return distance(p, a + run * clamp(dot(p - a, run) / max(0.01, dot(run, run)), 0.0, 1.0));
  }
  ${seaOptics}
`;

const light = `
  float seaOver = 0.0; // Metres of water above this point.
  if (seaPosition.y < seaTop) {
    for (int i = 0; i < ${LIMIT}; i++) {
      if (i >= seaCount) break;
      vec4 rect = seaBounds[i];
      vec2 p = seaPosition.xz;
      float depth = seaLevel[i] - seaPosition.y;
      if (depth <= 0.0 || any(lessThan(p, rect.xy)) || any(greaterThanEqual(p, rect.zw))) continue;
      seaOver = depth;

      // Daylight has come down through all of the water above, and lost its red on the way. A
      // lamp has not, so whatever it falls on has its own colours back.
      vec3 carried = vec3(0.0);
      float facing = 1.0, upward = 1.0;
      #if defined(LAMBERT) || defined(STANDARD)
        vec3 seaUp = normal * mat3(viewMatrix);
        facing = smoothstep(-0.1, 0.75, dot(seaUp, -seaBeam));
        upward = 0.55 + 0.45 * seaUp.y;
        IncidentLight carriedLight;
        #if NUM_SPOT_LIGHTS > 0
          for (int k = 0; k < NUM_SPOT_LIGHTS; k++) {
            getSpotLightInfo(spotLights[k], -vViewPosition, carriedLight);
            carried += saturate(dot(normal, carriedLight.direction)) * carriedLight.color;
          }
        #endif
        #if NUM_POINT_LIGHTS > 0
          for (int k = 0; k < NUM_POINT_LIGHTS; k++) {
            getPointLightInfo(pointLights[k], -vViewPosition, carriedLight);
            carried += saturate(dot(normal, carriedLight.direction)) * carriedLight.color;
          }
        #endif
        carried = min(outgoingLight, carried * BRDF_Lambert(diffuseColor.rgb));
      #endif
      vec3 day = outgoingLight - carried;
      day *= exp(-depth * vec3(0.125, 0.046, 0.038));
      day += diffuseColor.rgb * vec3(0.06, 0.28, 0.34) * seaTint * upward * seaSun
        * (1.0 - exp(-0.5 * depth)) * exp(-0.052 * depth);
      float drop = smoothstep(14.0, 30.0, depth);
      day *= mix(vec3(1.0), mix(vec3(1.0), vec3(0.62, 0.74, 0.96), drop), deepZone);
      vec2 archLight = passageLight(seaPosition);
      day *= 1.0 - archLight.x * 0.52;
      day += (diffuseColor.rgb + 0.034) * vec3(0.34, 1.35, 1.04) * archLight.y * seaSun;
      float direct = seaDirect * smoothstep(0.0, 0.5, depth) * exp(-0.05 * depth) * facing
        * (1.0 - archLight.x);
      if (seaDetail && direct > 0.01 && distance(seaPosition, cameraPosition) < 80.0)
        day *= mix(vec3(1.0), seaCaustic(seaPosition, depth, seaTime), min(0.85, 0.9 * direct));
      float under = seaShade[1].y - 2.6 - seaPosition.y;
      if (seaShadeSize.y > 0.0 && under > 0.0) {
        float beside = min(seaBeside(p, seaShade[0].xz, seaShade[1].xz),
          seaBeside(p, seaShade[1].xz, seaShade[2].xz));
        // The further it falls, the softer it lands.
        day *= 1.0 - seaShadeSize.y * (1.0 - smoothstep(
          seaShadeSize.x * 0.5, seaShadeSize.x + 0.5 + 0.3 * under, beside));
      }
      // An eye that is used to the dark finds the same lamp far brighter.
      outgoingLight = day + carried * (1.0 + 1.9 * smoothstep(3.0, 20.0, depth));
      break;
    }
  }
  #include <opaque_fragment>
`;

const seen = `
  vec3 waterOffset = seaPosition - cameraPosition;
  float path = length(waterOffset);
  if (seaEyeDepth > 0.0) {
    vec3 seaRay = waterOffset / max(path, 0.001);
    float over = seaPosition.y - cameraPosition.y - seaEyeDepth;
    // What stands above the surface is only behind the water below it.
    float wet = path * (over > 0.0 ? seaEyeDepth / (seaEyeDepth + over) : 1.0);
    #ifdef SEA_ADDED
      gl_FragColor.rgb *= exp(-seaLoss(seaEyeDepth) * wet * seaThin);
    #else
      gl_FragColor.rgb = seaSee(gl_FragColor.rgb, seaRay, wet * seaThin, seaEyeDepth, seaTime);
    #endif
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
  } else {
    if (seaOver > 0.0) {
      // Looking down through the surface, only the part of the way that is under it.
      float over = max(0.05, cameraPosition.y - seaPosition.y - seaOver);
      float wet = path * seaOver / (over + seaOver);
      vec3 left = exp(-seaLoss(0.0) * wet);
      gl_FragColor.rgb *= left;
      #ifndef SEA_ADDED
        gl_FragColor.rgb += seaHue(0.7 * seaOver + 0.12 * wet) * 0.92 * seaSun * (1.0 - left);
      #endif
    }
    #include <fog_fragment>
  }
`;

export function createSeaLight() {
  const dive = createDiveLight();
  const passages = createPassageLight();
  let web: Texture | undefined;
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
    seaShade: { value: [new Vector3(), new Vector3(), new Vector3()] },
    seaShadeSize: { value: new Vector2() },
    seaWeb: { value: null as Texture | null },
    seaBeam: { value: new Vector3(-0.3, -0.9, 0.3).normalize() },
    /** Sunlight that arrives as a beam, after cloud and the hour. The rest is a glow. */
    seaDirect: { value: 1 },
    /** Light on the way along every line of sight, and the size of one pixel of the picture. */
    seaCurtains: { value: null as Texture | null },
    seaCurtainPixels: { value: new Vector2() },
    seaLampPower: { value: 0 },
    seaLampAt: { value: new Vector4() },
    seaLampAlong: { value: new Vector4(0, 0, -1, 0.9) },
  };
  /** Drawn for the first shader that asks. */
  function weave() {
    web ??= causticMap();
    uniforms.seaWeb.value = web;
  }
  return {
    uniforms,
    passages,
    dive,
    weave,
    /** Turn the sun's rays as the surface does. A low sun still shines well down into the water. */
    aim(sun: Vector3, direct: number) {
      const across = Math.hypot(sun.x, sun.z);
      const slant = Math.min(0.72, across / 1.333);
      const turn = across > 1e-4 ? slant / across : 0;
      uniforms.seaBeam.value
        .set(-sun.x * turn, -Math.sqrt(1 - slant * slant), -sun.z * turn)
        .normalize();
      uniforms.seaDirect.value = direct;
    },
    /** The shadow of one long body on the bed below it. */
    shade(spine: readonly [Vec3, Vec3, Vec3] | null, half: number, depth: number) {
      uniforms.seaShadeSize.value.set(half, spine ? depth : 0);
      spine?.forEach((point, i) => uniforms.seaShade.value[i]?.fromArray(point));
    },
    /** How deep the eye is. Reports come in whole metres, so prefer the surface right above it. */
    settle({ x, y, z }: Vector3, reported: number) {
      let depth = reported;
      for (let i = 0; i < uniforms.seaCount.value; i++) {
        const rect = uniforms.seaBounds.value[i];
        const over = (uniforms.seaLevel.value[i] ?? 0) - y;
        if (!rect || over <= 0 || x < rect.x || z < rect.y || x >= rect.z || z >= rect.w) continue;
        depth = Math.max(0.01, over);
        break;
      }
      uniforms.seaEyeDepth.value = depth;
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
    install(shader: WebGLProgramParametersWithUniforms, material?: Material) {
      if (!shader.fragmentShader.includes('#include <opaque_fragment>')) return;
      weave();
      Object.assign(shader.uniforms, uniforms);
      // mvPosition already includes skinning, batching and instancing.
      shader.vertexShader =
        '#define SEA_SEEN\nvarying vec3 seaPosition;\nvarying float seaThin;\n' +
        shader.vertexShader.replace(
          '#include <project_vertex>',
          `#include <project_vertex>
          seaThin = 1.0;
          seaPosition = cameraPosition + mvPosition.xyz * mat3(viewMatrix);`,
        );
      shader.fragmentShader =
        declarations +
        // Light that is added to the picture is dimmed by the water, but brings no haze of its own.
        (material?.blending === AdditiveBlending ? '#define SEA_ADDED\n' : '') +
        shader.fragmentShader
          .replace('#include <opaque_fragment>', light)
          .replace('#include <fog_fragment>', seen);
    },
    dispose() {
      web?.dispose();
      dive.dispose();
    },
  };
}
