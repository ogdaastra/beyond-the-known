import { Color, MeshBasicMaterial, type WebGLProgramParametersWithUniforms } from 'three';

/** What the light in a room is made of at the moment. */
export interface RoomLight {
  readonly lamps: { readonly value: Color };
  readonly day: { readonly value: Color };
  readonly backup: { readonly value: Color };
  readonly glow: { readonly value: number };
  readonly clearance: { readonly value: number };
}
export const roomLight = (): RoomLight => ({
  lamps: { value: new Color(1, 0.93, 0.8) },
  day: { value: new Color(0, 0, 0) },
  backup: { value: new Color(0, 0, 0) },
  glow: { value: 1 },
  clearance: { value: 26 },
});

/** The walls carry their light with them, and this turns each kind of it up and down. */
export function roomMaterial(light: RoomLight): MeshBasicMaterial {
  const material = new MeshBasicMaterial({ vertexColors: true });
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    Object.assign(shader.uniforms, {
      lampLight: light.lamps,
      dayLight: light.day,
      backupLight: light.backup,
      glow: light.glow,
      clearance: light.clearance,
    });
    shader.vertexShader =
      `attribute vec4 lit;
      varying vec4 vLit;
      varying vec3 vFacing;
      varying vec3 vSeen;
      ` +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vLit = lit;
        #ifdef USE_SKINNING
          vFacing = transformedNormal;
        #else
          vFacing = normalMatrix * normal;
        #endif
        vSeen = -mvPosition.xyz;`,
      );
    shader.fragmentShader =
      `uniform vec3 lampLight;
      uniform vec3 dayLight;
      uniform vec3 backupLight;
      uniform float glow;
      uniform float clearance;
      varying vec4 vLit;
      varying vec3 vFacing;
      varying vec3 vSeen;
      ` +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          if (vLit.w < -0.62) diffuseColor.rgb *= 0.12 + 1.5 * glow;
          else if (vLit.w < -0.37) diffuseColor.rgb *= 0.16 + 2.6 * backupLight.r;
          else if (vLit.w < 0.0) diffuseColor.rgb *= 0.14 + 0.5 * dayLight + 1.9 * lampLight;
          else {
            vec3 fall = lampLight * vLit.x + dayLight * vLit.y + backupLight * vLit.z;
            vec3 facing = normalize(vFacing);
            vec3 seen = normalize(vSeen);
            vec3 over = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
            float edge = pow(1.0 - abs(dot(facing, seen)), 4.0);
            float spark = pow(max(0.0, dot(facing, normalize(seen + over))), 42.0);
            diffuseColor.rgb = fall * (diffuseColor.rgb * (1.0 + vLit.w * 0.25 * edge) +
              vLit.w * (0.55 * spark + 0.13 * edge));
          }`,
        )
        .replace(
          '#include <fog_fragment>',
          `#ifdef USE_FOG
            float haze = max(0.0, vFogDepth - clearance);
            #ifdef FOG_EXP2
              float fogFactor = 1.0 - exp(-fogDensity * fogDensity * haze * haze);
            #else
              float fogFactor = smoothstep(fogNear, fogFar, haze);
            #endif
            gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor);
          #endif`,
        );
  };
  material.customProgramCacheKey = () => 'horizon-room';
  return material;
}
