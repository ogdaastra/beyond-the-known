import { MathUtils, Vector4 } from 'three';
import type { EventBus, PuzzleId, RegionDefinition, Vec3 } from '../contracts';

type Bounds = RegionDefinition['bounds'];

/** Blend at the streamed boundary rather than snapping when the region ID flips. */
export function createDiveLight() {
  const deepZone = { value: 0 };
  const localLight = { value: new Vector4(0, 0, 0, 0) };
  let limits: Bounds | undefined;
  let target = 0;
  let progress = 0;
  let still = false;
  let off: (() => void) | undefined;
  const set = (active: boolean, instant: boolean) => {
    target = active ? 1 : 0;
    if (instant || still) localLight.value.w = progress = target;
  };
  return {
    uniforms: { deepZone, localLight },
    bind(
      bounds: Bounds,
      bus: EventBus,
      anchor?: Vec3,
      control?: { id: PuzzleId; active: () => boolean },
    ) {
      off?.();
      off = undefined;
      limits = bounds;
      set(false, true);
      if (!anchor || !control) return;
      localLight.value.set(...anchor, 0);
      set(control.active(), true);
      const change = bus.on('puzzle:state-changed', ({ puzzle, state }) => {
        if (puzzle === control.id) set(state === 'solved', false);
      });
      const restore = bus.on('save:loaded', () => {
        set(control.active(), true);
      });
      off = () => {
        change();
        restore();
      };
    },
    focus(x: number, z: number) {
      if (!limits) return;
      const { min, max } = limits;
      deepZone.value = MathUtils.smoothstep(
        Math.min(x - min[0], max[0] - x, z - min[2], max[2] - z),
        0,
        10,
      );
    },
    reduce(enabled: boolean) {
      still = enabled;
      if (enabled) localLight.value.w = progress = target;
    },
    advance(dt: number) {
      if (progress === target) return;
      const step = dt / 2.5;
      progress =
        target > progress ? Math.min(target, progress + step) : Math.max(target, progress - step);
      localLight.value.w = MathUtils.smoothstep(progress, 0, 1);
    },
    dispose() {
      off?.();
      off = undefined;
    },
  };
}

// Apply the near-field return after the ambient fog. A separate two-way
// attenuation curve reaches zero at 16 m, leaving distant fog untouched.
export const lamp = `
  if(deepZone > 0.0 && seaEyeDepth > 10.0 && path < 16.0 && seaPosition.y < seaTop){
    vec3 eyeRay = mat3(viewMatrix) * waterOffset / max(path, 0.001);
    float cone = smoothstep(0.86, 0.985, -eyeRay.z);
    float cutoff = 1.0 - smoothstep(7.0, 16.0, path);
    float power = deepZone * smoothstep(10.0, 17.0, seaEyeDepth) * cutoff;
    vec3 pigment = sqrt(clamp(diffuseColor.rgb, 0.0, 1.0));
    gl_FragColor.rgb += (pigment + 0.06) * vec3(0.49, 0.72, 0.66) * power * cone;
    #ifdef STANDARD
      float accent = localLight.w * (1.0 - smoothstep(2.0, 9.0, distance(seaPosition, localLight.xyz)));
      gl_FragColor.rgb += vec3(0.36,0.36,0.16) * power * accent * smoothstep(0.14,0.44,diffuseColor.r);
    #endif
  }
`;
