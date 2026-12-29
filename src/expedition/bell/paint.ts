import {
  MeshStandardMaterial,
  Vector3,
  type MeshStandardMaterialParameters,
  type WebGLProgramParametersWithUniforms,
} from 'three';

/** Two small lights that something sees itself by, given where that something is modelled. */
export interface Gleams {
  readonly at: { readonly value: readonly [Vector3, Vector3] };
  /** Its colour, times how strong it is. */
  readonly tint: { readonly value: readonly [Vector3, Vector3] };
  /** How fast each is lost with the square of the distance. */
  readonly fade: { readonly value: readonly [number, number] };
}
export const gleams = (fade: readonly [number, number]): Gleams => ({
  at: { value: [new Vector3(), new Vector3()] },
  tint: { value: [new Vector3(), new Vector3()] },
  fade: { value: fade },
});

/**
 * Painted iron that is lit by its own dials and lamps, however dark it is outside. A lamp of the
 * scene would have every other surface in the world built anew.
 */
export function ironwork(own: Gleams, look: MeshStandardMaterialParameters = {}) {
  const material = new MeshStandardMaterial({
    ...{ vertexColors: true, roughness: 0.62, metalness: 0.2 },
    ...look,
  });
  material.userData['grow'] = (shader: WebGLProgramParametersWithUniforms) => {
    shader.uniforms['gleamAt'] = own.at;
    shader.uniforms['gleamTint'] = own.tint;
    shader.uniforms['gleamFade'] = own.fade;
    shader.vertexShader = `varying vec3 vPart;\nvarying vec3 vFaces;\n${shader.vertexShader.replace(
      '#include <project_vertex>',
      'vPart = transformed;\nvFaces = objectNormal;\n#include <project_vertex>',
    )}`;
    shader.fragmentShader = `
      uniform vec3 gleamAt[2];
      uniform vec3 gleamTint[2];
      uniform float gleamFade[2];
      varying vec3 vPart;
      varying vec3 vFaces;
      ${shader.fragmentShader
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          vec3 own = vec3(0.0);
          vec3 faces = normalize(vFaces);
          for (int i = 0; i < 2; i++) {
            vec3 toward = gleamAt[i] - vPart;
            float square = dot(toward, toward);
            own += gleamTint[i] * max(0.0, 0.3 + 0.7 * dot(toward, faces) / sqrt(square + 1e-4)) / (1.0 + gleamFade[i] * square);
          }
          totalEmissiveRadiance += diffuseColor.rgb * own;`,
        )
        .replace(
          '#include <lights_fragment_end>',
          `#include <lights_fragment_end>
          #ifdef SKY_KNOWN
            // Daylight is lost on the way down. Light that it brings along is not.
            skyLamp += own * 3.14159;
          #endif`,
        )}`;
  };
  material.customProgramCacheKey = () => 'bell-iron';
  return material;
}
