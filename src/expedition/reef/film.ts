import { Color, type MeshStandardMaterial, type WebGLProgramParametersWithUniforms } from 'three';
import type { Shape } from '../habitat-shapes';
import type { Home, Piece } from '../habitats';
import { WHOLE } from './age';

/**
 * Two colours for each depth: what covers a hull first, and what grows out of that. Weed takes the
 * light near the surface, crusts take over below it, and at the bottom there is mostly rust and silt.
 */
const coats: readonly (readonly [down: number, first: number, then: number])[] = [
  [9, 0x6f7a34, 0x9a8240],
  [26, 0x6c6a38, 0xa0665a],
  [70, 0x5c5a40, 0x8c4f5c],
  [160, 0x6a5a44, 0x8a6a4c],
  [Infinity, 0x77705e, 0x8a5a38],
];

/** For each corner of a piece: the colour that it goes over to, and since when. */
export function coatOf({ id }: Pick<Home, 'id'>, { depth, since }: Piece): readonly number[] {
  // Nothing at all grows on what stands on dry land.
  if (depth <= 0 || since === undefined) return [0, 0, 0, 0];
  const [, first, then] = coats.find(([down]) => depth < down) ?? [0, 0x77705e, 0x8a5a38];
  const { r, g, b } = new Color(first).lerp(new Color(then), ((id * 0.618 + 0.2) % 1) * 0.9);
  return [r, g, b, since];
}

/** How far up things settle on it. The working parts of a machine are kept clean, and its foot is not. */
export const wiped = ({ socket, top }: Pick<Shape, 'socket' | 'top'>): number =>
  socket === 'yard' ? Math.min(0.9, top * 0.4) : Infinity;

const points = `
  attribute vec4 coat;
  uniform float coatHour;
  varying vec4 vCoat;
  varying vec3 vCoatAt, vCoatOut;
`;
const paint = `
  varying vec4 vCoat;
  varying vec3 vCoatAt, vCoatOut;
  float coatLot(vec3 p) {
    p = fract(p * vec3(0.1031, 0.1030, 0.0973));
    p += dot(p, p.yxz + 33.33);
    return fract((p.x + p.y) * p.z);
  }
  float coatDrift(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(coatLot(i), coatLot(i + vec3(1, 0, 0)), f.x),
        mix(coatLot(i + vec3(0, 1, 0)), coatLot(i + vec3(1, 1, 0)), f.x), f.y),
      mix(mix(coatLot(i + vec3(0, 0, 1)), coatLot(i + vec3(1, 0, 1)), f.x),
        mix(coatLot(i + vec3(0, 1, 1)), coatLot(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }
`;
const lay = `
  #include <color_fragment>
  float coated = 0.0;
  if (vCoat.a > 0.0) {
    float broad = coatDrift(vCoatAt * 0.7);
    float near = 1.0 - smoothstep(10.0, 26.0, distance(vCoatAt, cameraPosition));
    float fine = near > 0.0 ? mix(0.5, coatDrift(vCoatAt * 9.0), near) : 0.5;
    // Down a wall it runs in streaks, from wherever something above it drips.
    float runs = coatDrift(vCoatAt * vec3(2.6, 0.35, 2.6));
    float up = 0.5 + 0.5 * normalize(vCoatOut).y;
    // It settles on whatever faces up, and only then goes down the walls.
    float ready = 0.6 * up + 0.42 * broad + 0.26 * runs + 0.14 * fine;
    coated = 0.74 * smoothstep(0.0, 0.95, ready + 1.3 * pow(vCoat.a, 0.5) - 1.08);
    // Orange is there to be seen, and everybody who comes past it wipes it.
    float top = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b));
    float low = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b));
    coated *= 1.0 - 0.6 * smoothstep(0.45, 0.8, (top - low) / max(top, 0.02)) * smoothstep(0.1, 0.4, top);
    // Weed where it is thin, and crusts of another colour where it has been the longest.
    vec3 crust = mix(vCoat.rgb, vec3(0.42, 0.2, 0.24), 0.6 * smoothstep(0.4, 0.8, broad) * vCoat.a);
    diffuseColor.rgb = mix(diffuseColor.rgb, crust * (0.7 + 0.7 * fine), coated);
  }
`;

/** Lets a hull go over to the colour of what lives on it. `hour` is the planet's. */
export function weathered(material: MeshStandardMaterial, hour: { value: number }): void {
  material.userData['grow'] = (shader: WebGLProgramParametersWithUniforms) => {
    shader.uniforms['coatHour'] = hour;
    shader.vertexShader =
      points +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        // Whatever has no coat of its own has no colour here either.
        float bare = step(coat.r + coat.g + coat.b, 0.001);
        vCoat = vec4(coat.rgb, (1.0 - bare) * clamp((coatHour - coat.a) / ${WHOLE.toFixed(1)}, 0.0, 1.0));
        vCoatAt = (modelMatrix * vec4(position, 1.0)).xyz;
        vCoatOut = mat3(modelMatrix) * normal;`,
      );
    shader.fragmentShader =
      paint +
      shader.fragmentShader
        .replace('#include <color_fragment>', lay)
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
          roughnessFactor = mix(roughnessFactor, 0.95, coated);`,
        );
  };
  material.customProgramCacheKey = () => 'habitat-hull';
}
