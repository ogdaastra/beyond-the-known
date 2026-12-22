import type { IUniform, MeshLambertMaterial } from 'three';
import type { Curl } from './hand-poses';

/**
 * The open glove is one rigid shape. This bends it: each finger rolls up along its own length, and
 * the thumb crosses the palm. Everything is worked out from where a vertex lies, so the shared model
 * needs no bones and is never written to. Distances are the model's own, in metres.
 */
const bend = `
  uniform vec4 fingerCurl;
  uniform float thumbCurl, fingerSpread;
  void bendGlove(inout vec3 p, inout vec3 n) {
    if (p.x > 0.026 && p.y > 0.004 && p.z < -0.014) {
      float s = -0.014 - p.z;
      float k = clamp(s / 0.06, 0.0, 1.0);
      p += vec3(-0.026, -0.030, 0.012) * thumbCurl * k;
      return;
    }
    float s = -0.040 - p.z;
    if (s <= 0.0) return;
    // The fingers fan out a little towards their tips.
    float fan = 0.011 * clamp(s / 0.06, 0.0, 1.0);
    float i = step(p.y, 0.0215 + fan) + step(p.y, 0.0005) + step(p.y, -0.0205 - fan);
    float curl = i < 0.5 ? fingerCurl.x : i < 1.5 ? fingerCurl.y : i < 2.5 ? fingerCurl.z : fingerCurl.w;
    p.y += (1.5 - i) * fingerSpread * s;
    float k = curl / 0.074;
    if (abs(k) < 0.01) return;
    float a = k * s;
    float c = cos(a), w = sin(a);
    p = vec3((1.0 - c) / k + p.x * c, p.y, -0.040 - w / k + p.x * w);
    n = vec3(n.x * c - n.z * w, n.y, n.x * w + n.z * c);
  }
`;

/** Bend whatever is drawn with this material. Set the uniforms at any time. */
export function bendable(material: MeshLambertMaterial) {
  const uniforms = {
    fingerCurl: { value: [0, 0, 0, 0] as [number, number, number, number] },
    thumbCurl: { value: 0 },
    fingerSpread: { value: 0 },
  } satisfies Record<string, IUniform>;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${bend}`)
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
        vec3 bentAt = position;
        bendGlove(bentAt, objectNormal);`,
      )
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = bentAt;');
  };
  material.customProgramCacheKey = () => 'bendable-glove';
  return {
    set(curl: Curl, thumb: number, spread = 0) {
      for (const i of [0, 1, 2, 3] as const) uniforms.fingerCurl.value[i] = curl[i];
      uniforms.thumbCurl.value = thumb;
      uniforms.fingerSpread.value = spread;
    },
  };
}
export type Bendable = ReturnType<typeof bendable>;
