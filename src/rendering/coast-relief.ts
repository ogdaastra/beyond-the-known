import {
  Color,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  MathUtils,
  RepeatWrapping,
  type Material,
  type WebGLProgramParametersWithUniforms,
} from 'three';
import { installSiteBounce } from './site-light';
import { contactShade, type Footprint } from './contact-shade';
import type { Finish } from './materials/coast';

/** Three includes defines in its program key, even before the colour map decodes. */
export function withRelief(finish: Finish): Finish {
  return (material, key) => {
    if (key !== 'vane')
      material.defines = {
        ...material.defines,
        BTK_STONE: key === 'rock' || key === 'cliff' ? 1 : 0,
      };
    finish(material, key);
  };
}

// Tileable height field. Each octave wraps at a whole lattice period, including
// the neighbours used for the central differences at the four texture edges.
const size = 128;
function index(x: number, y: number) {
  return (x & (size - 1)) + (y & (size - 1)) * size;
}
export function reliefMap() {
  const heights = new Float32Array(size * size);
  const pixels = new Uint8Array(size * size * 4);
  const { lerp, smoothstep, clamp } = MathUtils;
  let seed = 3841;
  for (let period = 4; period <= size; period *= 2) {
    const grid = new Float32Array(period * period);
    for (let i = 0; i < grid.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      grid[i] = seed / 2147483648 - 1;
    }
    const sample = (x: number, y: number) => grid[(x % period) + (y % period) * period] ?? 0;
    for (let y = 0; y < size; y++) {
      const v = (y * period) / size,
        j = Math.floor(v),
        t = smoothstep(v - j, 0, 1);
      for (let x = 0; x < size; x++) {
        const u = (x * period) / size,
          i = Math.floor(u),
          s = smoothstep(u - i, 0, 1);
        const h = lerp(
          lerp(sample(i, j), sample(i + 1, j), s),
          lerp(sample(i, j + 1), sample(i + 1, j + 1), s),
          t,
        );
        const k = index(x, y);
        heights[k] = (heights[k] ?? 0) + h * Math.sqrt(4 / period);
      }
    }
  }
  // Pack XY normal, mottling and a broken mineral seam into one linear sample.
  const height = (x: number, y: number) => heights[index(x, y)] ?? 0;
  const encode = (n: number) => Math.round(255 * clamp(0.5 + n * 0.5, 0, 1));
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const h = height(x, y);
      const dx = height(x - 1, y) - height(x + 1, y);
      const dy = height(x, y - 1) - height(x, y + 1);
      const length = Math.sqrt(dx * dx + dy * dy + 0.25);
      const k = 4 * index(x, y);
      pixels[k] = encode(dx / length);
      pixels[k + 1] = encode(dy / length);
      pixels[k + 2] = encode(h * 0.8);
      pixels[k + 3] = Math.round(255 * (1 - smoothstep(Math.abs(h), 0, 0.19)));
    }
  }
  const map = new DataTexture(pixels, size, size);
  map.name = 'coast-relief';
  map.wrapS = map.wrapT = RepeatWrapping;
  map.magFilter = LinearFilter;
  map.minFilter = LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

// Use the transformed position from the sea pass. Project onto three planes
// on steep slopes so instanced rocks never inherit stretched box UVs.
const surface = `
  #include <normal_fragment_maps>
  vec3 up = normal * mat3(viewMatrix);
  vec3 p = seaPosition;
  float stone = max(float(BTK_STONE), 1.0 - smoothstep(0.54, 0.94, up.y));
  vec3 w = up * up;
  w *= w;
  w /= dot(w, vec3(1.0));
  vec4 top = texture2D(coastRelief, p.xz * 0.64);
  vec4 grain = top;
  vec3 slope = vec3(top.r * 2.0 - 1.0, 0.0, top.g * 2.0 - 1.0);
  float rangeM = length(vViewPosition);
  float closeUp = 1.0 - smoothstep(6.0, 38.0, rangeM);
  // Each part fades out completely before it is skipped, so no edge shows where it stops.
  if (fineRelief && (closeUp > 0.0 || wetness > 0.0)) {
    vec2 wall = vec2(0.29, 0.87);
    vec4 side = texture2D(coastRelief, p.zy * wall);
    vec4 front = texture2D(coastRelief, p.xy * wall);
    grain = w.x * side + w.y * top + w.z * front;
    slope = w.y * slope + w.x * vec3(0.0, side.gr * 2.0 - 1.0)
                        + w.z * vec3(front.rg * 2.0 - 1.0, 0.0);
  }
  float bed = p.y + dot(p.xz, vec2(0.049, -0.071)) + 0.16 * grain.b;
  if (closeUp > 0.0) {
    float seam = smoothstep(0.46, 0.96, sin(bed * 8.0)) * stone;
    float cut = seam * (0.36 + grain.a);
    diffuseColor.rgb *= 1.0 + closeUp * ((grain.b - 0.5) * 0.72 - 0.52 * cut);
    diffuseColor.rgb += closeUp * stone * vec3(0.067, 0.047, 0.031) * grain.b * (1.0 - seam);
  }
  // Coarse folded beds replace the fine grain out on the skyline. Both
  // profiles share a world-space vertical datum with the intervening ridges.
  float ridge = smoothstep(19.0, 65.0, rangeM) * smoothstep(1.0, 11.0, p.y);
  if (ridge > 0.0) {
    vec2 face = vec2(dot(p.xz, vec2(0.81, -0.59)), p.y);
    vec4 fault = texture2D(coastRelief, face * vec2(0.017, 0.028));
    float strata = sin(bed * 0.73 + 2.7 * fault.b);
    float ledge = smoothstep(0.28, 0.98, strata);
    float chalk = smoothstep(0.24, 0.84, fault.b + 0.26 * ledge);
    diffuseColor.rgb *= 1.0 + ridge * (0.95 * (fault.b - 0.5) - 0.44 * ledge);
    diffuseColor.rgb += ridge * chalk * mix(vec3(0.052, 0.07, 0.12), vec3(0.27, 0.16, 0.085),
      smoothstep(-0.7, 0.45, dot(up, vec3(0.39, 0.45, -0.8))));
  }
  // Cross-bedded ripple marks run through the survey path and over the
  // shallows. Wind bends the crests, while the rock exposes split laminae.
  // Limit the fine flakes by screen footprint at grazing angles.
  if (closeUp > 0.0) {
    vec2 drift = mat2(0.86,0.51,-0.51,0.86) * p.xz;
    vec4 dune = texture2D(coastRelief, drift * vec2(0.09,0.18));
    vec4 grit = texture2D(coastRelief, drift * 3.6);
    float wave = 17.0*drift.y + 3.5*sin(drift.x*1.5+drift.y*0.71) + 11.6*dune.b + 2.1*grain.b;
    float nearGrain = (1.0 - smoothstep(0.28,2.2,fwidth(wave))) * closeUp;
    float ripple = sin(wave+0.63*sin(wave));
    float driftMask = nearGrain * (1.0-stone) * smoothstep(0.18,0.79,dune.b);
    float pock = smoothstep(0.24,0.74,grit.a*0.65+grain.a*0.39);
    diffuseColor.rgb *= 1.0 + driftMask*(0.15*ripple - 0.07)
      + nearGrain*(0.49*(grit.b-0.5)-0.43*pock);
    diffuseColor.rgb += nearGrain * smoothstep(0.7,0.94,grit.b)*vec3(0.18,0.15,0.1);
    slope += driftMask*vec3(0.34,0.0,0.58)*(cos(wave)+0.45*cos(2.0*wave));
    slope.xz += (grit.rg-0.5)*0.74*nearGrain;
    vec2 foldUV = vec2(dot(p.xz,vec2(0.72,-0.69)),p.y);
    vec4 fracture = texture2D(coastRelief, foldUV*vec2(0.53,1.54));
    float bedLine = 32.0*bed + 3.1*fracture.b + 1.7*sin(2.65*foldUV.x);
    float lineWeight = stone*(1.0-smoothstep(0.5,2.3,fwidth(bedLine)))*closeUp;
    float split = smoothstep(0.57,0.98,sin(bedLine));
    float salt = smoothstep(0.45,0.85,fracture.b)*smoothstep(0.13,0.4,up.y);
    diffuseColor.rgb *= 1.0 + lineWeight*(0.58*(fracture.b-0.5)-0.45*split);
    diffuseColor.rgb += lineWeight*salt*vec3(0.097,0.124,0.087);
    slope.y += lineWeight * (0.67*cos(bedLine) + 0.31*(fracture.g-0.5));
    vec3 tangentSlope = slope - up * dot(up, slope);
    normal = normalize(normal + mat3(viewMatrix) * tangentSlope * closeUp * mix(0.48, 0.83, stone));
  }
  if (wetness > 0.0 && p.y > 0.0) {
    // Rain darkens what it soaks, and stands in the hollows of flat ground.
    float soaked = wetness * smoothstep(0.1, 0.7, up.y);
    diffuseColor.rgb *= 1.0 - soaked * mix(0.32, 0.44, stone);
    float hollow = texture2D(coastRelief, p.xz * 0.071).b * 0.7 + grain.b * 0.3;
    // Damp ground, then a thin edge, then water deep enough to lie flat.
    float level = hollow + 0.16 * (1.0 - wetness) + 0.10 * (grain.b - 0.5);
    float film = soaked * (1.0 - stone) * smoothstep(0.90, 0.985, up.y) * smoothstep(0.53, 0.33, level);
    diffuseColor.rgb *= 1.0 - 0.45 * film;
    vec3 calm = up;
    if (fineRelief && film > 0.05 && rangeM < 18.0) {
      // Every drop that lands on it leaves a ring.
      for (int i = 0; i < 2; i++) {
        vec2 place = p.xz * (i == 0 ? 2.3 : 3.1) + float(i) * 0.37;
        vec2 cell = floor(place);
        vec3 roll = fract(sin(vec3(dot(cell, vec2(127.1, 311.7)), dot(cell, vec2(269.5, 183.3)), dot(cell, vec2(419.2, 371.9)))) * 43758.5453);
        float age = fract(wetTime * 1.3 + roll.z);
        vec2 off = fract(place) - 0.5 - 0.3 * (roll.xy - 0.5);
        float away = length(off);
        float ring = sin(44.0 * (away - 0.42 * age)) * exp(-pow((away - 0.42 * age) * 16.0, 2.0)) * (1.0 - age);
        calm.xz += off / max(away, 0.02) * ring * 0.34 * wetFall * (1.0 - smoothstep(9.0, 18.0, rangeM));
      }
    }
    vec3 still = normalize(mix(normal, mat3(viewMatrix) * calm, film));
    float graze = 1.0 - clamp(dot(still, normalize(vViewPosition)), 0.0, 1.0);
    totalEmissiveRadiance += wetSheen * (0.05 * soaked * graze * graze + film * (0.02 + 0.62 * pow(graze, 4.0)))
      * (1.0 - smoothstep(24.0, 70.0, rangeM));
  }
`;

// The colour map is laid flat over the ground, so a steep face would smear it into long streaks.
// Lay it against the two upright planes there instead.
const onSteep = `
  #ifdef FLAT_SHADED
    vec3 outward = normalize(cross(dFdx(seaPosition), dFdy(seaPosition)));
  #else
    vec3 outward = normalize(vNormal) * mat3(viewMatrix);
  #endif
  #ifdef USE_MAP
    vec4 sampledDiffuseColor = texture2D(map, vMapUv);
    #ifdef BTK_PROJECT
      sampledDiffuseColor = texture2D(map, seaPosition.xz * 0.31);
      const float laid = 0.31;
      float steep = 1.0 - smoothstep(0.5, 0.8, abs(outward.y));
    #else
      const float laid = 0.125;
      float steep = 1.0 - smoothstep(0.66, 0.86, abs(outward.y));
    #endif
    if (fineRelief) {
      vec2 across = abs(outward.xz);
      float along = smoothstep(0.38, 0.62, across.x / max(across.x + across.y, 0.001));
      vec4 upright = mix(texture2D(map, seaPosition.xy * laid), texture2D(map, seaPosition.zy * laid), along);
      sampledDiffuseColor = mix(sampledDiffuseColor, upright, steep);
    }
    diffuseColor *= sampledDiffuseColor;
  #endif
  #ifndef BTK_PROJECT
    // Something thin grows over most open ground, in patches that only thin out near the paths.
    float mat1 = texture2D(coastRelief, seaPosition.xz * 0.0137).b * 0.62
      + texture2D(coastRelief, seaPosition.zx * 0.047 + 0.3).b * 0.38
      + 0.24 * (texture2D(coastRelief, seaPosition.xz * 0.37).b - 0.5);
    float level = clamp(outward.y, 0.0, 1.0);
    float above = smoothstep(1.3, 3.2, seaPosition.y), below = smoothstep(1.4, 4.5, -seaPosition.y);
    float felt = smoothstep(0.50, 0.62, mat1) * smoothstep(0.62, 0.9, level);
    float rust = smoothstep(0.55, 0.42, mat1) * smoothstep(0.4, 0.8, level);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.63, 0.66, 0.50), 0.72 * felt * above);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.88, 0.68, 0.60), 0.5 * rust * above);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.50, 0.66, 0.44), 0.8 * felt * below);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.95, 0.62, 0.86), 0.55 * rust * below);
  #endif
`;

export function createRelief() {
  let map: DataTexture | undefined;
  let contact: DataTexture | undefined;
  let field: DataTexture | undefined;
  const fine = { value: true };
  const wetness = { value: 0 };
  const wetSheen = { value: new Color() };
  /** Seconds, and how hard it is raining, for the rings on standing water. */
  const wetTime = { value: 0 };
  const wetFall = { value: 0 };
  return {
    fine,
    wetness,
    wetSheen,
    wetTime,
    wetFall,
    get grain() {
      return (map ??= reliefMap());
    },
    bake(stones: readonly Footprint[], sites?: DataTexture) {
      field = sites;
      contact ??= contactShade(stones);
    },
    setDetail(enabled: boolean) {
      fine.value = enabled;
    },
    install(material: Material, shader: WebGLProgramParametersWithUniforms) {
      if (material.defines?.['BTK_STONE'] === undefined) return;
      if (field) installSiteBounce(shader, field);
      shader.uniforms['coastRelief'] = { value: this.grain };
      shader.uniforms['fineRelief'] = fine;
      shader.uniforms['wetness'] = wetness;
      shader.uniforms['wetSheen'] = wetSheen;
      shader.uniforms['wetTime'] = wetTime;
      shader.uniforms['wetFall'] = wetFall;
      shader.fragmentShader =
        'uniform sampler2D coastRelief;\nuniform bool fineRelief;\nuniform float wetness, wetTime, wetFall;\nuniform vec3 wetSheen;\n' +
        shader.fragmentShader.replace('#include <normal_fragment_maps>', surface);
      if (material.defines['BTK_STONE'] === 0 || 'BTK_PROJECT' in material.defines)
        shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', onSteep);
      if (contact && material.defines['BTK_STONE'] === 0) {
        shader.uniforms['groundContact'] = { value: contact };
        shader.fragmentShader =
          'uniform sampler2D groundContact;\n' +
          shader.fragmentShader.replace(
            '#include <emissivemap_fragment>',
            `#include <emissivemap_fragment>
          float contact = texture2D(groundContact, seaPosition.xz / 256.0 + 0.5).r;
          diffuseColor.rgb *= 1.0 - contact * vec3(0.89, 0.79, 0.59);`,
          );
      }
    },
    dispose() {
      contact?.dispose();
      map?.dispose();
    },
  };
}
