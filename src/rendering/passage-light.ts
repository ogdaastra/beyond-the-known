import { MathUtils, Vector4 } from 'three';
import type { Vec3 } from '../contracts';

export interface CoveredSwim {
  readonly position: Vec3;
  readonly lift: number;
}

// The two authored ten-metre arches rise towards -Z. Keep the optical
// volumes separate from collision and the D-027 water rectangles.
export function createPassageLight() {
  const passageBounds = { value: new Vector4() };
  const passageStrength = { value: 0 };
  let entries: readonly CoveredSwim[] = [];
  return {
    uniforms: { passageBounds, passageStrength },
    replace(next: readonly CoveredSwim[]) {
      entries = next;
      passageStrength.value = 0;
    },
    // The mouths are 59 m apart. Fade the nearest one before switching
    // sides, outside the visible water column. No per-fragment search.
    focus(x: number, z: number) {
      let best = 28 * 28;
      for (let i = 0; i < entries.length; i++) {
        const arch = entries[i];
        if (!arch) continue;
        const [cx, cy, cz] = arch.position;
        const distance = (x - cx) ** 2 + (z - cz + 5) ** 2;
        if (distance >= best) continue;
        passageBounds.value.set(cx, cy, cz, arch.lift);
        best = distance;
      }
      passageStrength.value = 1 - MathUtils.smoothstep(best, 20 * 20, 28 * 28);
    },
  };
}

// X is shelter from direct overhead light. Y is the reflected pool at
// either opening. Keep the upper exterior and neighbouring water clear.
export const passageField = `
  uniform vec4 passageBounds;
  uniform float passageStrength;
  vec2 passageLight(vec3 point) {
    if (passageStrength == 0.0) return vec2(0.0);
    vec3 local=point-passageBounds.xyz;
    float fromCentre=abs(local.z+5.0);
    float rise=passageBounds.w * clamp(-local.z * 0.1,0.0,1.0);
    float profile=(1.0-smoothstep(2.1,4.5,abs(local.x)))
      * smoothstep(-1.0,0.0,local.y) * (1.0-smoothstep(3.45,4.9,local.y-rise));
    float shelter=1.0-smoothstep(1.2,5.1,fromCentre);
    float pool=1.0-smoothstep(0.0,4.35,abs(fromCentre-5.4));
    return vec2(shelter,pool)*profile*passageStrength;
  }
`;
