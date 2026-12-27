import { Color, MathUtils, Vector3, Vector4 } from 'three';
import type { EventBus, PuzzleId, RegionDefinition, Vec3 } from '../contracts';

type Bounds = RegionDefinition['bounds'];
/** Metres from here to the edge of the deep places, from inside. Below zero is outside them. */
type Depth = (x: number, z: number) => number;
const boxed =
  ({ min, max }: Bounds): Depth =>
  (x, z) =>
    Math.min(x - min[0], max[0] - x, z - min[2], max[2] - z);

/** Blend at the streamed boundary rather than snapping when the region ID flips. */
export function createDiveLight() {
  const deepZone = { value: 0 };
  const localLight = { value: new Vector4(0, 0, 0, 0) };
  // Local steady light, held emphasis, and radius of the travelling front.
  const stageLight = { value: new Vector3() };
  /** Daylight that enters the water at this hour, in this weather. */
  const seaSun = { value: 1 };
  const seaTint = { value: new Color(1, 1, 1) };
  /** What the weather has put into the water: its colour, and how much of it. */
  const seaStain = { value: new Vector4(1, 1, 1, 0) };
  const duration = 4.8;
  let shift = 2.5;
  let staged = false;
  let age = duration;
  let limits: Depth | undefined;
  let target = 0;
  let progress = 0;
  let still = false;
  let off: (() => void) | undefined;
  const set = (active: boolean, instant: boolean) => {
    if (!active || instant || still) age = duration;
    else if (staged && target === 0) age = 0;
    target = active ? 1 : 0;
    if (instant || still) localLight.value.w = progress = target;
  };
  return {
    uniforms: { deepZone, localLight, stageLight, seaSun, seaTint, seaStain },
    bind(
      bounds: Bounds | Depth,
      bus: EventBus,
      anchor?: Vec3,
      control?: { id: PuzzleId; active: () => boolean; stage?: boolean; shift?: number },
    ) {
      off?.();
      off = undefined;
      limits = typeof bounds === 'function' ? bounds : boxed(bounds);
      staged = control?.stage ?? false;
      shift = control?.shift ?? 2.5;
      stageLight.value.set(0, 0, 0);
      set(false, true);
      if (!anchor || !control) return;
      localLight.value.set(...anchor, 0);
      set(control.active(), true);
      const change = bus.on('puzzle:state-changed', ({ puzzle, state }) => {
        if (puzzle === control.id) set(state === 'solved', false);
      });
      // The physical transition and the presentation event may arrive in
      // either order. A second notification must not restart a held shot.
      const cue = bus.on('revelation:staged', ({ puzzle }) => {
        if (staged && puzzle === control.id && control.active()) set(true, false);
      });
      const restore = bus.on('save:loaded', () => {
        set(control.active(), true);
      });
      off = () => {
        cue();
        change();
        restore();
      };
    },
    focus(x: number, z: number, y = 0) {
      if (!limits) return;
      if (staged) {
        const origin = localLight.value;
        const d2 = (x - origin.x) ** 2 + (y - origin.y) ** 2 + (z - origin.z) ** 2;
        const reach = 1 - MathUtils.smoothstep(d2, 9 * 9, 25 * 25);
        const hold =
          MathUtils.smoothstep(age, 0.15, 1.35) * (1 - MathUtils.smoothstep(age, 3.1, duration));
        stageLight.value.set(reach * origin.w, reach * hold, age * 5.4);
      }
      deepZone.value = MathUtils.smoothstep(limits(x, z), 0, 24);
    },
    reduce(enabled: boolean) {
      still = enabled;
      if (enabled) {
        age = duration;
        localLight.value.w = progress = target;
      }
    },
    advance(dt: number) {
      if (age < duration) age = Math.min(duration, age + dt);
      if (progress === target) return;
      const step = dt / shift;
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

// What the lamp throws back from close by. With the lamp out there is none of it, and only the
// accent of a lit site is left. Apply it after the ambient fog. A separate two-way
// attenuation curve reaches zero at 16 m, leaving distant fog untouched.
export const lamp = `
  if(deepZone > 0.0 && seaEyeDepth > 10.0 && path < 16.0 && seaPosition.y < seaTop){
    vec3 eyeRay = mat3(viewMatrix) * waterOffset / max(path, 0.001);
    float cone = smoothstep(0.86, 0.985, -eyeRay.z);
    float cutoff = 1.0 - smoothstep(7.0, 16.0, path);
    float power = deepZone * smoothstep(10.0, 17.0, seaEyeDepth) * cutoff * (1.0 - seaBright);
    vec3 pigment = sqrt(clamp(diffuseColor.rgb, 0.0, 1.0));
    gl_FragColor.rgb += (pigment + 0.06) * vec3(0.49, 0.72, 0.66) * power * seaLampNear * cone;
    #ifdef STANDARD
      float accent = localLight.w * (1.0 - smoothstep(2.0, 9.0, distance(seaPosition, localLight.xyz)));
      gl_FragColor.rgb += vec3(0.36,0.36,0.16) * power * accent * smoothstep(0.14,0.44,diffuseColor.r);
    #endif
  }
`;
