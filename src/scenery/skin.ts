import {
  AdditiveBlending,
  Color,
  DataTexture,
  DoubleSide,
  LinearFilter,
  LinearMipmapLinearFilter,
  MeshBasicMaterial,
  MeshLambertMaterial,
  RepeatWrapping,
  Vector2,
  Vector3,
  Vector4,
  type Material,
  type WebGLProgramParametersWithUniforms,
} from 'three';
import { dice, mix, smooth } from './growth';
import { WORN_SEEN, wornAt, wornMap } from '../core/worn';
import type { Sway } from '../contracts';
import type { Kind } from './kind';

/** What every plant feels, shared by all of them. */
export const shared = () => ({
  growTime: { value: 0 },
  /** Where the wind goes in x and z, how hard it blows, and how much the sea swings. */
  growWind: { value: new Vector4(0.7, 0.7, 0.2, 0.2) },
  /** How much harder it blows for each metre downwind: a gust bends what is upwind first. */
  growGust: { value: 0 },
  /** Whoever is walking through, at their feet. */
  growBy: { value: new Vector3(0, -999, 0) },
  /** The nearest thing on wheels: the middle of the ground under it, and which way it faces. */
  growUnder: { value: new Vector4(0, -999, 0, 0) },
  /** How dark it is, from 0 to 1. */
  growDark: { value: 0 },
  growSun: { value: 1 },
  /** Level of the sea that this place goes by. There is another one under the land. */
  growSea: { value: 0 },
  /**
   * Where the waves of a place come from in x and z, and how far on the last of them is, from 0 to 1.
   * Below 0 where there are none.
   */
  growBeat: { value: new Vector3(0, 0, -1) },
  /** How worn the ground is that they stand on. */
  wornMap,
});
export type Shared = ReturnType<typeof shared>;

const pose = `
  attribute vec2 living; // How far this point gives, and its own light.
  uniform float growTime, growReach, growDark, growSea;
  #ifdef GROW_GIVES
    uniform float growDrifts;
    uniform vec4 seaWell; // Where the sea stands open: see \`Well\`.
  #endif
  #ifdef GROW_KEEPS
    uniform vec2 growKeeps; // Share of its light that comes with the wave, and whether it folds then.
  #endif
  #if defined(GROW_KEEPS) || defined(GROW_HALO)
    uniform vec3 growBeat;
    // The wave rises fast, stands, and is slow to go.
    float growWave(float behind) {
      float at = fract(growBeat.z - behind);
      return smoothstep(0.0, 0.1, at) * (1.0 - smoothstep(0.3, 0.64, at));
    }
  #endif
  #ifdef GROW_FOLDS
    attribute vec3 shut; // From where this point is to where it goes when the plant folds.
    uniform vec4 growFolds; // After dark, by day, like breath, and near somebody.
  #endif
  uniform vec4 growWind;
  uniform float growGust;
  uniform vec3 growBy;
  uniform vec4 growUnder;
  uniform sampler2D wornMap;
  #ifdef GROW_SKIN
    uniform vec3 growTintA, growTintB, growLight;
    uniform float growAlways;
    varying float growGlow;
    #ifdef GROW_THIN
      varying vec2 growUV;
    #endif
  #endif
`;
const move = `
  #include <begin_vertex>
  {
    vec3 foot = instanceMatrix[3].xyz;
    // The same sum as \`lotOf\`, bit for bit, so that nothing is sent here that would not be seen.
    uint bits = floatBitsToUint(foot.x) * 73856093u ^ floatBitsToUint(foot.z) * 19349663u;
    bits = (bits ^ (bits >> 13u)) * 1274126177u;
    float lot = float((bits ^ (bits >> 16u)) & 0xffffffu) / 16777216.0;
    // Nothing appears at once. It grows as you come nearer, each at its own distance.
    float edge = growReach * (0.66 + 0.32 * lot);
    float off0 = distance(foot.xz, cameraPosition.xz);
    float shown = 1.0 - smoothstep(edge * 0.84, edge, off0);
    #ifdef GROW_KEEPS
      // About eighteen metres in a second, out from the middle and on along each plant.
      float late0 = 0.0046 * distance(foot.xz, growBeat.xy) + 0.03 * lot;
      float wave = growWave(late0);
      #ifdef GROW_FOLDS
        transformed += shut * growKeeps.y * wave;
      #endif
    #endif
    #ifdef GROW_FOLDS
      // Each in its own time, so that dusk goes over a field of them slowly.
      float late = smoothstep(0.5 * lot, 0.5 + 0.5 * lot, growDark);
      transformed += shut * dot(growFolds, vec4(late, 1.0 - late, 0.5 + 0.5 * sin(growTime * 0.9 + lot * 6.3),
        1.0 - smoothstep(1.2 + lot, 2.6 + lot, distance(foot, growBy))));
    #endif
    #ifdef GROW_GIVES
      float tall2 = dot(instanceMatrix[1].xyz, instanceMatrix[1].xyz);
      float tall = sqrt(tall2);
    #endif
    // The speed test leaves all of this out for a moment, to find out what it costs.
    #ifndef GROW_STILL
    #ifdef GROW_GIVES
      vec2 push;
      if (foot.y < growSea - 0.4) {
        // The sea leans on everything at once and lets it back.
        float swell = growTime * 0.9 - dot(foot.xz, growWind.xy) * 0.16;
        push = growWind.xy * (0.34 * sin(swell) + 0.12) + vec2(-growWind.y, growWind.x)
          * 0.16 * sin(swell * 0.63 + lot * 6.3 + living.x * 2.4);
        #ifdef GROW_KEEPS
          vec2 from = foot.xz - growBeat.xy;
          push += 0.55 * wave * from / max(length(from), 4.0);
        #endif
        push *= growWind.w;
      } else {
        float gust = growTime * 1.7 - dot(foot.xz, growWind.xy) * 0.31;
        push = growWind.xy * (0.45 + 0.4 * sin(gust) + 0.22 * sin(gust * 2.7 + lot * 6.3))
          * clamp(growWind.z + growGust * dot(foot.xz - growBy.xz, growWind.xy), 0.3 * growWind.z, 1.7 * growWind.z);
        push += 0.035 * vec2(sin(growTime * 1.3 + lot * 6.3 + living.x * 3.0), cos(growTime * 1.1 + lot * 9.0));
      }
      vec2 off = foot.xz - growBy.xz;
      float gap = length(off);
      float beside = (1.0 - smoothstep(0.25, 0.75 + 0.35 * min(tall, 2.0), gap))
        * (1.0 - smoothstep(1.4, 2.4, abs(foot.y - growBy.y)));
      push += off / max(gap, 0.05) * beside * 0.75;
      float give = living.x * min(tall, 5.0);
      vec3 bend = vec3(push.x, -0.42 * dot(push, push), push.y) * give;
      if (seaWell.z > 0.0 && foot.y < growSea) {
        // Without water round it nothing holds it up any longer. What bends lies down, each its own way.
        vec2 middle = foot.xz - seaWell.xy;
        float dry = clamp(0.4 * (seaWell.w + foot.y - growSea - dot(middle, middle) / seaWell.z) - 0.8 * lot, 0.0, 1.0);
        float fall = 6.2831 * lot + 0.5 * living.x;
        float limp = dry * (0.8 + 0.2 * lot) * tall * living.x;
        bend = mix(bend, vec3(cos(fall) * 0.58 * limp, -(0.34 + 0.46 * living.x) * limp, sin(fall) * 0.58 * limp), dry);
      }
      transformed += bend * mat3(instanceMatrix) / max(tall2, 1e-5);
    #endif
    // Whatever is driven over lies flat for as long as it has a hull on top of it.
    // The first test is the same for every plant, so it costs nothing while there is no hull.
    if (growUnder.y > -900.0) {
      vec2 wheel = foot.xz - growUnder.xz;
      if (abs(foot.y - growUnder.y) < 2.2 && dot(wheel, wheel) < 12.0) {
        vec2 way = vec2(sin(growUnder.w), cos(growUnder.w));
        vec2 at = abs(vec2(dot(wheel, vec2(way.y, -way.x)), dot(wheel, way))) - vec2(1.35, 2.5);
        transformed.y *= mix(0.1, 1.0, smoothstep(0.0, 0.45, max(at.x, at.y)));
      }
    }
    // Where people walk again and again it leans over first, then lies flat, and in the end is gone.
    if (off0 < ${WORN_SEEN[1].toFixed(1)} && foot.y > growSea + 0.5) {
      float trod = ${wornAt('foot.xz', 'off0')};
      if (trod > 0.02) {
        float high2 = dot(instanceMatrix[1].xyz, instanceMatrix[1].xyz);
        float high = sqrt(high2);
        // Nobody treads down what is as tall as they are.
        float low = 1.0 - smoothstep(0.7, 1.4, high);
        #ifdef GROW_GIVES
          float lies = low * (0.35 * smoothstep(0.02, 0.2, trod) + 0.65 * smoothstep(0.16 + 0.2 * lot, 0.36 + 0.24 * lot, trod));
          float side = 6.2831 * fract(lot * 5.3);
          float up = max(transformed.y, 0.0) * high;
          vec3 over = vec3(cos(side) * 0.7, -0.6 - 0.32 * lies, sin(side) * 0.7) * up * lies;
          transformed += over * mat3(instanceMatrix) / max(high2, 1e-5);
        #endif
        shown *= 1.0 - low * smoothstep(0.5 + 0.28 * lot, 0.66 + 0.3 * lot, trod);
      }
    }
    #endif
    transformed *= shown;
    #ifdef GROW_SKIN
      // The tint, phase and depth are constant over the whole plant. Apply them to the
      // vertex colours and the glow at each corner before interpolation.
      float tint = fract(lot * 7.31);
      #ifdef GROW_THIN
        if (growDrifts > 0.0) {
          float stand = 0.5 + 0.5 * sin(foot.x * 0.23 + 2.2 * sin(foot.z * 0.13 + 1.0) + 0.1 * foot.z);
          tint = clamp(stand + 0.34 * (tint - 0.5), 0.0, 1.0);
        }
        // Metres from its foot before the wind bends it.
        vec3 at = position * vec3(length(instanceMatrix[0].xyz), tall, length(instanceMatrix[2].xyz));
        growUV = at.xy * vec2(3.1, 1.9) + at.zz * vec2(2.3, 0.7) + tint * 7.0;
      #endif
      vColor.rgb *= mix(growTintA, growTintB, tint);
      growGlow = 0.0;
      if (growLight != vec3(0.0)) {
        float depth = max(0.0, growSea - foot.y);
        float hour = max(max(growDark, smoothstep(7.0, 24.0, depth)), growAlways);
        float breath = 0.82 + 0.18 * sin(tint * 40.0 + growTime * 0.8);
        growGlow = living.y * hour * breath;
        #ifdef GROW_KEEPS
          growGlow *= mix(1.0, 0.16 + 1.5 * growWave(late0 + 0.0055 * abs(position.y) * tall), growKeeps.x);
        #endif
        // What is not made for the dark is lost in the water sooner than it should be.
        #ifndef SEA_OWN_LAMPS
          growGlow *= 1.0 + 0.16 * depth;
        #endif
      }
    #endif
    #ifdef GROW_HALO
      // Light on the ground, only at the hours when what stands on it is shining.
      vColor.a *= shown * max(growDark, smoothstep(7.0, 24.0, growSea - foot.y))
        * (0.86 + 0.14 * sin(fract(lot * 7.31) * 40.0 + growTime * 0.8));
      if (growBeat.z >= 0.0) vColor.a *= 0.4 + growWave(0.0046 * distance(foot.xz, growBeat.xy) + 0.03 * lot);
    #endif
  }
`;

function dress(material: Material, own: Record<string, { value: unknown }>, key: string): void {
  material.userData['grow'] = (shader: WebGLProgramParametersWithUniforms) => {
    Object.assign(shader.uniforms, own);
    shader.vertexShader = pose + shader.vertexShader.replace('#include <begin_vertex>', move);
    if (key === 'hollow' || key === 'halo') return;
    shader.fragmentShader =
      `uniform vec3 growLight;
      uniform float growSun, growSoft;
      uniform sampler2D growGrain;
      varying float growGlow;
      #ifdef GROW_THIN
        varying vec2 growUV;
      #endif
      ` +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          #ifdef GROW_THIN
            // Skin, bark and velvet: none of it is one smooth colour from close to.
            vec4 grain = texture2D(growGrain, growUV);
            diffuseColor.rgb *= 0.44 + 1.12 * grain.r;
            diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.34, 0.72, 0.80),
              0.6 * smoothstep(0.58, 0.66, grain.g));
          #endif`,
        )
        .replace(
          '#include <normal_fragment_begin>',
          `#include <normal_fragment_begin>
          // Grass is lit as the ground under it is, from whichever side it is seen.
          #ifdef DOUBLE_SIDED
            if (growSoft > 0.0) normal *= faceDirection;
          #endif`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          {
            totalEmissiveRadiance += growLight * (0.35 + 1.9 * diffuseColor.rgb) * growGlow;
            #ifdef GROW_THIN
              // Thin leaves pass on some of the light that falls on the far side of them.
              totalEmissiveRadiance += diffuseColor.rgb * 0.16 * growSun;
            #endif
          }`,
        );
  };
  material.customProgramCacheKey = () => 'grow-' + key;
}

/** Two kinds of blotches that repeat, fine and coarse together. */
function blotches(): DataTexture {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  const wave = (x: number, y: number, cells: number, seed: number) => {
    const roll = (i: number, j: number) =>
      dice(((i + cells) % cells) + ((j + cells) % cells) * 131 + seed * 7919)();
    const [u, v] = [(x * cells) / size, (y * cells) / size];
    const [i, j] = [Math.floor(u), Math.floor(v)];
    const [s, t] = [smooth(u - i, 0, 1), smooth(v - j, 0, 1)];
    return mix(mix(roll(i, j), roll(i + 1, j), s), mix(roll(i, j + 1), roll(i + 1, j + 1), s), t);
  };
  for (let i = 0; i < size * size; i++) {
    const [x, y] = [i % size, Math.floor(i / size)];
    for (const k of [0, 1])
      data[i * 4 + k] =
        255 *
        (0.45 * wave(x, y, 6, 1 + k) + 0.33 * wave(x, y, 14, 3 + k) + 0.22 * wave(x, y, 32, 5 + k));
    data[i * 4 + 3] = 255;
  }
  const texture = new DataTexture(data, size, size);
  texture.name = 'growth-grain';
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}
const grain = { value: blotches() };

const pair = new Float32Array(2);
const raw = new Uint32Array(pair.buffer);
/** A number from 0 to 1 that belongs to whatever stands here. */
export function lotOf(x: number, z: number): number {
  pair[0] = x;
  pair[1] = z;
  let bits = Math.imul(raw[0] ?? 0, 73856093) ^ Math.imul(raw[1] ?? 0, 19349663);
  bits = Math.imul(bits ^ (bits >>> 13), 1274126177);
  return ((bits ^ (bits >>> 16)) & 0xffffff) / 16777216;
}
/** How much of its reach one with this lot is seen for. Beyond that it has no size. */
export const seenFor = (lot: number) => 0.66 + 0.32 * lot;

const folds = ['dark', 'day', 'breath', 'shy'] as const;

/** The skin of one kind. It has to be made before the renderer first sees it. */
export function skin(kind: Kind, all: Shared): MeshLambertMaterial {
  const material = new MeshLambertMaterial({
    vertexColors: true,
    ...(!kind.stone && { side: DoubleSide }),
  });
  const reach = { value: kind.reach };
  if (kind.stone) material.defines = { GROW_SKIN: '', BTK_PROJECT: '' };
  else
    material.defines = {
      GROW_SKIN: '',
      GROW_GIVES: '',
      GROW_THIN: '',
      ...(kind.folds && { GROW_FOLDS: '' }),
      ...(kind.keeps !== undefined && { GROW_KEEPS: '' }),
    };
  if (kind.deep) material.defines['SEA_OWN_LAMPS'] = '';
  material.userData['reach'] = reach;
  const own = {
    ...all,
    growReach: reach,
    growTintA: { value: new Color(kind.tints[0]) },
    growTintB: { value: new Color(kind.tints[1]) },
    growLight: { value: new Color(kind.glow ?? 0) },
    growAlways: { value: kind.always ? 1 : 0 },
    growDrifts: { value: kind.drifts ? 1 : 0 },
    growSoft: { value: kind.soft ? 1 : 0 },
    growGrain: grain,
    growKeeps: { value: new Vector2(kind.keeps ?? 0, kind.folds === 'beat' ? 1 : 0) },
    growFolds: {
      value: new Vector4(...folds.map((when) => (when === kind.folds ? 1 : 0))),
    },
  };
  material.userData['own'] = own;
  dress(
    material,
    own,
    (kind.stone ? 'stone' : kind.folds ? 'folds' : 'leaf') +
      (kind.keeps === undefined ? '' : '-keeps'),
  );
  return material;
}

/** How one of a kind moves, for whoever draws it again to light it up. It has to be in its `skin`. */
export function swayOf({ folds, keeps }: Kind, material: Material): Sway {
  const defines = {
    GROW_GIVES: '',
    ...(folds && { GROW_FOLDS: '' }),
    ...(keeps !== undefined && { GROW_KEEPS: '' }),
  };
  return {
    key: `grow ${Object.keys(defines).join(' ')}`,
    defines,
    uniforms: material.userData['own'] as Sway['uniforms'],
    head: pose,
    move,
  };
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
