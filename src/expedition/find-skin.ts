import {
  Color,
  DoubleSide,
  MeshLambertMaterial,
  type Material,
  type WebGLProgramParametersWithUniforms,
} from 'three';
import { openingPaint } from './opening';

/**
 * The surface of everything that is gathered. How much a place is like glass comes with its colour:
 * nothing for stone, which is mottled and full of grit, about 0.4 for what grew and lets the light
 * through, and 1 for a crystal with clouds and healed cracks inside.
 */
const helpers = /* glsl */ `
  float findRoll(vec3 p) {
    p = fract(p * 0.3183099 + vec3(0.71, 0.113, 0.419));
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }
  float findNoise(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(findRoll(i), findRoll(i + vec3(1, 0, 0)), f.x),
        mix(findRoll(i + vec3(0, 1, 0)), findRoll(i + vec3(1, 1, 0)), f.x), f.y),
      mix(mix(findRoll(i + vec3(0, 0, 1)), findRoll(i + vec3(1, 0, 1)), f.x),
        mix(findRoll(i + vec3(0, 1, 1)), findRoll(i + vec3(1, 1, 1)), f.x), f.y),
      f.z);
  }
`;

const painted = /* glsl */ `
  #include <color_fragment>
  float findGloss = vColor.a;
  float findStone = 1.0 - smoothstep(0.08, 0.34, findGloss);
  float findGlass = smoothstep(0.58, 0.92, findGloss);
  float findLeaf = 1.0 - findStone - findGlass;
  float findFar = length(vViewPosition);
  // The smallest marks fade out before they could flicker.
  float findNear = 1.0 - smoothstep(2.0, 7.0, findFar);
  float findMid = 1.0 - smoothstep(6.0, 18.0, findFar);
  float findBroad = findNoise(findAt * 6.0);
  float findGrain = mix(0.5, findNoise(findAt * 27.0 + 3.0), findMid);
  float findGrit = 0.5;
  if (findNear > 0.0 && findGlass < 1.0)
    findGrit = mix(0.5, 0.55 * findNoise(findAt * 88.0) + 0.45 * findNoise(findAt * 190.0), findNear);
  diffuseColor.rgb *= mix(1.0,
    0.94 + 0.3 * (findBroad - 0.5) + 0.34 * (findGrain - 0.5) + 0.52 * (findGrit - 0.5), findStone);
  diffuseColor.rgb *= mix(1.0, 0.98 + 0.22 * (findBroad - 0.5) + 0.2 * (findGrit - 0.5), findLeaf);
  vec3 findEye = normalize(findToEye);
  if (findGlass > 0.0) {
    // What is inside is seen through the surface, so it moves against it as one walks past.
    float cloud = 0.0, crack = 0.0;
    for (int k = 1; k <= 3; k++) {
      vec3 q = findAt - findEye * 0.03 * float(k);
      float n = findNoise(q * vec3(17.0, 7.0, 17.0) + float(k) * 4.7);
      cloud += n;
      crack += 1.0 - smoothstep(0.0, 0.028, abs(findNoise(q * vec3(9.0, 15.0, 9.0) + 11.0) - 0.5));
    }
    cloud = smoothstep(1.15, 2.1, cloud);
    vec3 deep = diffuseColor.rgb * (0.3 + 0.4 * diffuseColor.rgb);
    // Black glass has next to none of it.
    float pale = smoothstep(0.02, 0.45, dot(diffuseColor.rgb, vec3(0.3333)));
    vec3 milk = mix(diffuseColor.rgb * 1.5, vec3(1.0), 0.3 * pale);
    diffuseColor.rgb = mix(diffuseColor.rgb,
      mix(deep, milk, clamp(cloud + 0.16 * crack * findMid, 0.0, 1.0)), findGlass);
  }
`;

const bumped = /* glsl */ `
  #include <normal_fragment_maps>
  if (findMid > 0.0) {
    float rise = findStone * (0.0034 * (findGrit - 0.5) + 0.012 * (findGrain - 0.5) + 0.016 * findBroad)
      + findLeaf * (0.0012 * (findGrit - 0.5) + 0.003 * findGrain);
    vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition);
    vec3 r1 = cross(dy, normal), r2 = cross(normal, dx);
    float det = dot(dx, r1);
    vec3 tilt = sign(det) * (dFdx(rise) * r1 + dFdy(rise) * r2) * findMid;
    normal = normalize(max(abs(det), 1e-9) * normal - tilt);
  }
`;

const lit = /* glsl */ `
  #include <lights_fragment_end>
  {
    float wet = findGlass + 0.4 * findLeaf + 0.04 * findStone;
    vec3 eye = normalize(vViewPosition);
    float graze = 1.0 - clamp(dot(normal, eye), 0.0, 1.0);
    vec3 back = reflect(-eye, normal);
    #ifdef USE_FOG
      // The bright water or sky overhead shows in whatever is smooth.
      float above = smoothstep(-0.3, 0.9, (back * mat3(viewMatrix)).y);
      reflectedLight.directDiffuse += fogColor * wet * above * (0.05 + 0.6 * graze * graze * graze);
    #endif
    #if NUM_DIR_LIGHTS > 0
      vec3 toward = directionalLights[0].direction;
      vec3 beam = directionalLights[0].color;
      #ifdef SKY_KNOWN
        beam *= skyKey;
      #endif
      float glint = pow(max(0.0, dot(back, toward)), mix(18.0, 90.0, findGlass));
      reflectedLight.directDiffuse += beam * glint * wet * mix(0.09, 0.42, findGlass);
      // A leaf or a crystal with the sun behind it is brighter than one with the sun before it.
      float through = max(0.0, -dot(normal, toward)) * (0.5 * findLeaf + 0.34 * findGlass);
      reflectedLight.directDiffuse += beam * diffuseColor.rgb * diffuseColor.rgb * through * 0.32;
    #endif
    // What is white and stands in a lamp or the noon sun keeps its shape.
    float peak = max(max(reflectedLight.directDiffuse.r, reflectedLight.directDiffuse.g),
      reflectedLight.directDiffuse.b);
    float over = max(0.0, peak - 0.6);
    reflectedLight.directDiffuse *= (peak - over + over / (1.0 + 2.4 * over)) / max(peak, 1e-4);
  }
`;

/** Down in the dark a lamp is all the light there is, and anything pale would be one white spot. */
const dimmed = /* glsl */ `
  {
    float murk = smoothstep(8.0, 30.0, seaEyeDepth)
      * smoothstep(0.12, 0.6, dot(diffuseColor.rgb, vec3(0.3333)));
    float front = max(0.0, dot(normal, normalize(vViewPosition)));
    diffuseColor.rgb *= 1.0 - murk * (0.86 - 0.42 * front * front);
    reflectedLight.directDiffuse *= 1.0 - 0.6 * murk;
    totalEmissiveRadiance *= 1.0 - 0.5 * murk;
  }
`;

function grow(shader: WebGLProgramParametersWithUniforms): void {
  const passed = 'varying vec3 findAt, findToEye;\n';
  shader.vertexShader =
    passed +
    shader.vertexShader.replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      findAt = position;
      {
        mat3 set = mat3(modelMatrix);
        #ifdef USE_INSTANCING
          set = set * mat3(instanceMatrix);
        #endif
        findToEye = (transpose(viewMatrix) * vec4(-mvPosition.xyz, 0.0)).xyz * set;
      }`,
    );
  shader.fragmentShader =
    `${passed}${helpers}` +
    shader.fragmentShader
      .replace('#include <color_fragment>', painted)
      .replace('#include <normal_fragment_maps>', bumped)
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        #ifdef BTK_FIND_LIT
          // Bright parts shine and dark ones do not.
          totalEmissiveRadiance *= vColor.rgb * vColor.rgb;
        #else
          // It is what grew and what is clear that glows, and not the rock under it.
          totalEmissiveRadiance *= 0.1 + 0.9 * smoothstep(0.15, 0.6, findGloss);
        #endif`,
      )
      .replace(
        '#include <lights_fragment_end>',
        shader.fragmentShader.includes('seaEyeDepth') ? lit + dimmed : lit,
      );
}

export interface FindLook {
  /** Colour of its own light, and how much of it there is. */
  readonly chips: number;
  readonly glow?: number;
  readonly light?: number;
  readonly opens?: unknown;
}

export function findSkin({ chips, glow, light, opens }: FindLook): MeshLambertMaterial {
  const material = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide });
  material.name = 'find';
  material.defines = { BTK_FIND: '' };
  material.userData['grow'] = grow satisfies Material['onBeforeCompile'];
  if (glow) material.emissive.copy(new Color(chips)).multiplyScalar(glow * 0.55);
  if (light) {
    material.emissive.setScalar(light);
    // The water leaves it that light, however deep it stands.
    Object.assign(material.defines, { BTK_FIND_LIT: '', SEA_OWN_LAMPS: '' });
  }
  if (opens) openingPaint(material);
  return material;
}
