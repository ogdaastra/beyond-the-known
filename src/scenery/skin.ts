import {
  AdditiveBlending,
  Color,
  DoubleSide,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Vector3,
  Vector4,
  type Material,
  type WebGLProgramParametersWithUniforms,
} from 'three';
import type { Kind } from './kinds';

/** What every plant feels, shared by all of them. */
export const shared = () => ({
  growTime: { value: 0 },
  /** Where the wind goes in x and z, how hard it blows, and how much the sea swings. */
  growWind: { value: new Vector4(0.7, 0.7, 0.2, 0.2) },
  /** Whoever is walking through, at their feet. */
  growBy: { value: new Vector3(0, -999, 0) },
  /** How dark it is, from 0 to 1. */
  growDark: { value: 0 },
  growSun: { value: 1 },
});
export type Shared = ReturnType<typeof shared>;

const pose = `
  attribute vec2 living; // How far this point gives, and its own light.
  uniform float growTime, growReach, growDark;
  uniform vec4 growWind;
  uniform vec3 growBy;
  varying vec3 growSelf; // Own light, which of the two tints, and depth.
`;
const move = `
  #include <begin_vertex>
  {
    vec3 foot = instanceMatrix[3].xyz;
    float tall2 = dot(instanceMatrix[1].xyz, instanceMatrix[1].xyz);
    float lot = fract(sin(dot(foot.xz, vec2(12.9898, 78.233))) * 43758.5453);
    // Nothing appears at once. It grows as you come nearer, each at its own distance.
    float edge = growReach * (0.66 + 0.32 * lot);
    float shown = 1.0 - smoothstep(edge * 0.84, edge, distance(foot.xz, cameraPosition.xz));
    #ifdef GROW_GIVES
      float tall = sqrt(tall2);
      vec2 push;
      if (foot.y < -0.4) {
        // The sea leans on everything at once and lets it back.
        float swell = growTime * 0.9 - dot(foot.xz, growWind.xy) * 0.16;
        push = growWind.xy * (0.34 * sin(swell) + 0.12) + vec2(-growWind.y, growWind.x)
          * 0.16 * sin(swell * 0.63 + lot * 6.3 + living.x * 2.4);
        push *= growWind.w;
      } else {
        float gust = growTime * 1.7 - dot(foot.xz, growWind.xy) * 0.31;
        push = growWind.xy * (0.45 + 0.4 * sin(gust) + 0.22 * sin(gust * 2.7 + lot * 6.3)) * growWind.z;
        push += 0.035 * vec2(sin(growTime * 1.3 + lot * 6.3 + living.x * 3.0), cos(growTime * 1.1 + lot * 9.0));
      }
      vec2 off = foot.xz - growBy.xz;
      float gap = length(off);
      float beside = (1.0 - smoothstep(0.25, 0.75 + 0.35 * min(tall, 2.0), gap))
        * (1.0 - smoothstep(1.4, 2.4, abs(foot.y - growBy.y)));
      push += off / max(gap, 0.05) * beside * 0.75;
      float give = living.x * min(tall, 5.0);
      vec3 bend = vec3(push.x, -0.42 * dot(push, push), push.y) * give;
      transformed += bend * mat3(instanceMatrix) / max(tall2, 1e-5);
    #endif
    transformed *= shown;
    growSelf = vec3(living.y, fract(lot * 7.31), max(0.0, -foot.y));
    #ifdef GROW_HALO
      // Light on the ground, only at the hours when what stands on it is shining.
      vColor.a *= shown * max(growDark, smoothstep(7.0, 24.0, -foot.y))
        * (0.86 + 0.14 * sin(fract(lot * 7.31) * 40.0 + growTime * 0.8));
    #endif
  }
`;

function dress(material: Material, own: Record<string, { value: unknown }>, key: string): void {
  material.userData['grow'] = (shader: WebGLProgramParametersWithUniforms) => {
    Object.assign(shader.uniforms, own);
    shader.vertexShader = pose + shader.vertexShader.replace('#include <begin_vertex>', move);
    if (key === 'hollow' || key === 'halo') return;
    shader.fragmentShader =
      `uniform vec3 growTintA, growTintB, growLight;
      uniform float growTimeF, growDark, growAlways, growSun;
      varying vec3 growSelf;
      ` +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          diffuseColor.rgb *= mix(growTintA, growTintB, growSelf.y);`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          {
            float deep = smoothstep(7.0, 24.0, growSelf.z);
            float hour = max(max(growDark, deep), growAlways);
            float breath = 0.82 + 0.18 * sin(growSelf.y * 40.0 + growTimeF * 0.8);
            totalEmissiveRadiance += growLight * (0.35 + 1.9 * diffuseColor.rgb) * growSelf.x * hour * breath
              * (1.0 + 0.16 * growSelf.z);
            #ifdef GROW_THIN
              // Thin leaves pass on some of the light that falls on the far side of them.
              totalEmissiveRadiance += diffuseColor.rgb * 0.16 * growSun;
            #endif
          }`,
        );
  };
  material.customProgramCacheKey = () => 'grow-' + key;
}

/** The skin of one kind. It has to be made before the renderer first sees it. */
export function skin(kind: Kind, all: Shared): MeshLambertMaterial {
  const material = new MeshLambertMaterial({
    vertexColors: true,
    ...(!kind.stone && { side: DoubleSide }),
  });
  const reach = { value: kind.reach };
  if (kind.stone) material.defines = { BTK_PROJECT: '' };
  else material.defines = { GROW_GIVES: '', GROW_THIN: '' };
  material.userData['reach'] = reach;
  dress(
    material,
    {
      ...all,
      growTimeF: all.growTime,
      growReach: reach,
      growTintA: { value: new Color(kind.tints[0]) },
      growTintB: { value: new Color(kind.tints[1]) },
      growLight: { value: new Color(kind.glow ?? 0) },
      growAlways: { value: kind.always ? 1 : 0 },
    },
    kind.stone ? 'stone' : 'leaf',
  );
  return material;
}

/** The soft dark under whatever stands on the ground, or the light that falls from it. */
export function poolSkin(all: Shared, metres: number, light: boolean): MeshBasicMaterial {
  const material = new MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -6,
  });
  if (light) {
    material.blending = AdditiveBlending;
    material.defines = { GROW_HALO: '', SEA_ADDED: '' };
  }
  const reach = { value: metres };
  material.userData['reach'] = reach;
  dress(material, { ...all, growReach: reach }, light ? 'halo' : 'hollow');
  return material;
}
