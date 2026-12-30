import {
  DoubleSide,
  MeshLambertMaterial,
  Vector2,
  type WebGLProgramParametersWithUniforms,
} from 'three';
import { heart } from './hollow/plan';
import { SWELL } from './hollow/realm';

/** One clock for everything that is lit from below, wherever it stands. */
const clock = { value: 0 },
  calm = { value: 0 },
  steady = { value: 0 },
  strength = { value: 1 };
/** `held` at 1 takes the beat out of all of it. `bright` is how much light there is altogether. */
export function temper(held: number, bright: number): void {
  steady.value = held;
  strength.value = bright;
}
/** Moves the light on. Without movement it stays halfway. */
export function swell(seconds: number, still: boolean): void {
  // The shader only has to know where in the beat this is, and which of the last few it belongs to.
  clock.value = seconds % (SWELL * 64);
  calm.value = Number(still);
}

/** How far the light has swelled at so many metres from the middle, from 0 to 1. The shader below says the same. */
export function swellAt(seconds: number, metres: number): number {
  const t = ((((seconds - metres / 46) / SWELL) % 1) + 1) % 1;
  const rise = Math.min(1, t / 0.09);
  return rise * rise * (3 - 2 * rise) * Math.exp(-3.4 * Math.max(0, t - 0.09));
}

interface Glow {
  /** How bright it is between two swells, and how much one of them adds. */
  readonly base?: number;
  readonly swing?: number;
  /** Colour of the body under the light. */
  readonly body?: number;
  readonly opacity?: number;
  /** Clear enough to see into: the light hangs in it in clouds, and is caught along its edges. */
  readonly clear?: boolean;
}

/** Soft clouds in the round, from 0 to 1. */
const clouds = `
  float glowGrain(vec3 p) {
    p = fract(p * 0.3183099 + vec3(0.71, 0.113, 0.419));
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }
  float glowCloud(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(glowGrain(i), glowGrain(i + vec3(1, 0, 0)), f.x),
        mix(glowGrain(i + vec3(0, 1, 0)), glowGrain(i + vec3(1, 1, 0)), f.x), f.y),
      mix(mix(glowGrain(i + vec3(0, 0, 1)), glowGrain(i + vec3(1, 0, 1)), f.x),
        mix(glowGrain(i + vec3(0, 1, 1)), glowGrain(i + vec3(1, 1, 1)), f.x), f.y),
      f.z);
  }
`;

/**
 * Something that shines by itself. Once in every beat a wave of light goes out from the middle of
 * the hollow, and it reaches what is further away later.
 */
export function glowing({
  base = 0.55,
  swing = 1.5,
  body = 0x2a2a22,
  opacity = 1,
  clear = false,
}: Glow = {}) {
  const material = new MeshLambertMaterial({
    color: body,
    vertexColors: true,
    flatShading: true,
    ...(opacity < 1 && { transparent: true, opacity, side: DoubleSide, depthWrite: false }),
  });
  // Dressed, so that nothing paints sand or weed over it.
  material.defines = {
    BTK_STONE: 0,
    BTK_HEWN: 1,
    SEA_OWN_LAMPS: '',
    // Those that one looks into have more in them. The renderer tells the two by this.
    BTK_GLOW: String(clear),
  };
  const power = { value: 1 };
  /** How bright it always is, and how much more it gets as the wave comes past. */
  const range = { value: new Vector2(base, swing) };
  material.userData['grow'] = (shader: WebGLProgramParametersWithUniforms) => {
    Object.assign(shader.uniforms, {
      glowClock: clock,
      glowCalm: calm,
      glowSteady: steady,
      glowStrength: strength,
      glowPower: power,
      glowRange: range,
    });
    shader.vertexShader =
      'varying vec3 glowAt;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          glowAt = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;
        #else
          glowAt = (modelMatrix * vec4(position, 1.0)).xyz;
        #endif`,
      );
    shader.fragmentShader =
      'varying vec3 glowAt;\nuniform float glowClock, glowCalm, glowPower, glowSteady, glowStrength;\nuniform vec2 glowRange;\n' +
      (clear ? clouds : '') +
      shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        float glowT = fract((glowClock - distance(glowAt, vec3(${heart
          .map((v) => v.toFixed(1))
          .join(', ')})) / 46.0) / ${SWELL.toFixed(1)});
        float glowWave = smoothstep(0.0, 0.09, glowT) * exp(-3.4 * max(0.0, glowT - 0.09));
        float glowBody = 1.0;
        ${
          clear
            ? `// What is seen lies some way in behind the face, so it slides as somebody walks past.
        vec3 glowEye = normalize(vViewPosition);
        vec3 glowIn = glowAt - glowEye * mat3(viewMatrix) * 1.3;
        float glowMist = 0.62 * glowCloud(glowIn * 0.34) + 0.38 * glowCloud(glowAt * vec3(0.9, 0.5, 0.9));
        float glowRim = 1.0 - abs(dot(normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))), glowEye));
        glowBody = 0.42 + 1.05 * smoothstep(0.22, 0.8, glowMist) + 0.75 * glowRim * glowRim * glowRim;`
            : ''
        }
        totalEmissiveRadiance += vColor.rgb * glowBody * glowPower * glowStrength *
          (glowRange.x + glowRange.y * mix(mix(glowWave, 0.3, glowCalm), 0.46, glowSteady));`,
      );
  };
  return Object.assign(material, { power });
}
export type Glowing = ReturnType<typeof glowing>;

/** The same clock for whatever else goes by that wave of light. `glowWaved` says how far it is up. */
export const waving = {
  uniforms: { glowClock: clock, glowCalm: calm, glowSteady: steady, glowStrength: strength },
  head: `
    uniform float glowClock, glowCalm, glowSteady, glowStrength;
    float glowWaved(vec3 at, float late) {
      float t = fract((glowClock - late - distance(at, vec3(${heart
        .map((v) => v.toFixed(1))
        .join(', ')})) / 46.0) / ${SWELL.toFixed(1)});
      float wave = smoothstep(0.0, 0.09, t) * exp(-3.4 * max(0.0, t - 0.09));
      return mix(mix(wave, 0.3, glowCalm), 0.46, glowSteady);
    }`,
} as const;
