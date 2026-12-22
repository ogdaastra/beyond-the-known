import { Color, Mesh, ShaderMaterial, type Object3D, type Vector3 } from 'three';
import type { createRelief } from './coast-relief';

/** What the hour and the weather leave of the painted banks: 1 is how they were painted. */
export interface CloudPrint {
  readonly lit: { value: Color };
  readonly shaded: { value: Color };
  readonly veil: { value: number };
}

// The coast owns the dome, mask lease and rim colours. Filter that one
// print in angular space before blending it into the far-plane sky.
export function lightClouds(
  object: Object3D,
  sun: Vector3,
  relief: ReturnType<typeof createRelief>,
  print: CloudPrint = {
    lit: { value: new Color(1, 1, 1) },
    shaded: { value: new Color(1, 1, 1) },
    veil: { value: 1 },
  },
) {
  if (!(object instanceof Mesh) || !(object.material instanceof ShaderMaterial)) return;
  const material = object.material;
  const uniforms = material.uniforms;
  if (!uniforms['mask'] || !uniforms['lowRim'] || !uniforms['highRim']) return;
  uniforms['sunDirection'] = { value: sun };
  uniforms['folds'] = { value: relief.grain };
  uniforms['detail'] = relief.fine;
  uniforms['tone'] = print.lit;
  uniforms['toneShade'] = print.shaded;
  uniforms['veiled'] = print.veil;
  material.vertexShader = `
    varying vec2 atlas;
    varying vec3 direction;
    void main() {
      direction = position;
      atlas = vec2(uv.x, 1.0 - uv.y);
      vec4 clip = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
      gl_Position = clip.xyww;
    }`;
  material.fragmentShader = `
    varying vec2 atlas;
    varying vec3 direction;
    uniform sampler2D mask, folds;
    uniform vec3 lowRim, highRim, sunDirection;
    uniform bool detail;
    uniform vec3 tone, toneShade;
    uniform float veiled;
    void main() {
      if (veiled < 0.01) discard;
      vec3 ray = normalize(direction);
      float altitude = max(0.0, ray.y);
      float high = smoothstep(0.08, 0.72, altitude);
      // Sample in a continuous world frame, including across the meridian.
      // Broaden the photographic banks with their own mip chain. Only
      // perturb fine detail, leaving the silhouette fixed under zoom.
      vec2 p = ray.xz / (altitude + 0.46);
      vec3 billow = texture2D(folds, p * 1.45).rgb - 0.5;
      vec2 uv = atlas + vec2(0.0035, 0.008) * billow.xy;
      float bank = textureLod(mask, uv, 1.25).r;
      float veil = textureLod(mask, atlas, 3.0).r;
      float cover = mix(bank, veil, 0.36);
      float rim = bank - veil;
      if (detail) {
        float curl = texture2D(folds, p * 4.35).b - 0.5;
        cover += 0.085 * curl * bank;
        float lee = textureLod(mask, uv + vec2(-0.002, 0.009), 1.9).r;
        rim += 0.48 * (bank - lee) + 0.075 * curl;
      }
      float backlight = smoothstep(0.48, 1.0, dot(ray, sunDirection));
      float lit = smoothstep(-0.14, 0.37, rim + 0.15 * billow.z + 0.16 * backlight);
      vec3 shade = mix(vec3(0.38, 0.27, 0.31), vec3(0.115, 0.19, 0.32), high);
      vec3 light = mix(lowRim, highRim, high * (1.0 - 0.55 * backlight));
      float opacity = smoothstep(0.08, 0.90, cover) * 0.86 * smoothstep(0.018, 0.17, altitude);
      gl_FragColor = vec4(mix(shade * toneShade, light * tone, lit), opacity * veiled);
      #include <colorspace_fragment>
    }`;
  material.needsUpdate = true;
}
