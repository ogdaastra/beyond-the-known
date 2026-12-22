import {
  Color,
  DoubleSide,
  Group,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  type Texture,
  type Vector3,
  type Scene,
} from 'three';
import type { QualityPreset, WaterSurface } from '../contracts';
import { shafts } from './shafts';
import { createSeaLight } from './sea-light';
import { waterTint } from './materials';

/** Authored rectangles share one plane and one material. Opaque terrain masks the banks. */
export function createWater(
  scene: Scene,
  sky: { airFogScale: { value: number }; horizon: Color; sunlight: Color; sunDirection: Vector3 },
  light = createSeaLight(),
) {
  let reducedMotion = false;
  const root = new Group();
  root.name = 'water-surfaces';
  const geometry = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const { seaDetail: detail, seaTime: time } = light.uniforms;
  const rippleMap = { value: null as Texture | null };
  const ripples = { value: false };
  /** How much rougher than a calm morning, and how hard it rains on it. */
  const chop = { value: 0 };
  const pelt = { value: 0 };
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    forceSinglePass: true,
    toneMapped: false,
    uniforms: {
      detail,
      rippleMap,
      ripples,
      chop,
      pelt,
      time,
      ...light.dive.uniforms,
      ...light.passages.uniforms,
      seaEyeDepth: light.uniforms.seaEyeDepth,
      sunlight: { value: sky.sunlight },
      sunDirection: { value: sky.sunDirection },
      shallow: { value: waterTint(0, new Color()) },
      middle: { value: waterTint(12, new Color()) },
      deep: { value: waterTint(50, new Color()) },
      horizon: { value: sky.horizon },
      airFogScale: sky.airFogScale,
    },
    vertexShader: `
      varying vec3 point;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        point = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: `
      varying vec3 point;
      uniform vec3 shallow, middle, deep, horizon;
      uniform bool detail, ripples;
      uniform sampler2D rippleMap;
      uniform float time, airFogScale, seaEyeDepth, chop, pelt;
      ${shafts}
      uniform vec3 sunlight, sunDirection;
      void main() {
        vec3 offset = cameraPosition - point;
        float path = length(offset);
        vec3 view = offset / max(path, 0.001);
        vec3 normal = vec3(0.0, 1.0, 0.0);
        if (detail) {
          // World-space slopes meet across adjacent rectangles. Fade subpixel ripples.
          float swell = dot(point.xz, vec2(1.68, 1.26)) - 0.83*time
            + 1.3 * sin(dot(point.xz, vec2(-0.72, 0.9)));
          float crossWave = dot(point.xz, vec2(-2.5, 3.8)) + 1.12*time + 0.85 * sin(swell);
          float ripple = dot(point.xz, vec2(-7.0, 11.0)) - 1.39*time + 1.7 * sin(crossWave);
          normal.xz = vec2(0.055, 0.041) * cos(swell) * (1.0-smoothstep(1.0, 3.0, fwidth(swell)))
            + vec2(-0.033, 0.052) * cos(crossWave) * (1.0-smoothstep(1.0, 3.0, fwidth(crossWave)))
            + vec2(-0.026, 0.041) * cos(ripple) * (1.0-smoothstep(1.0, 3.0, fwidth(ripple)));
          normal.xz *= 1.0 + 1.9 * chop;
          if (pelt > 0.0) normal.xz += pelt * 0.24 * (1.0 - smoothstep(5.0, 26.0, path))
            * (texture2D(rippleMap, point.xz * 1.3 + floor(time * 9.0) * vec2(0.37, 0.71)).rg - 0.5);
          normal = normalize(normal);
        } else if (ripples) {
          // One stationary world-space sample. Stretch the crests along
          // the bank and let the mip chain filter grazing views.
          vec2 current = mat2(0.91,0.41,-0.41,0.91)*point.xz;
          vec2 slope = texture2D(rippleMap, current * vec2(0.038,0.14)).rg - 0.5;
          normal.xz = slope * vec2(0.21,0.46) * (1.0 + chop) * (1.0 - smoothstep(28.0,95.0,path));
          normal = normalize(normal);
        }
        float edge = pow(1.0 - clamp(abs(dot(view, normal)), 0.0, 1.0), 5.0);
        if (gl_FrontFacing) {
          // The long view converges to the same air horizon as terrain and sky.
          // Even the clearest weather reaches full haze at 510 m, inside
          // the 600 m low far plane. Keep the nearby bed visible.
          float haze = smoothstep(65.0, 255.0, path * airFogScale);
          float reflection = mix(0.025 + 0.87 * edge, 1.0, haze);
          vec3 body = mix(shallow, middle, 0.48 + 0.44 * smoothstep(1.0, 18.0, path)) * seaSun;
          vec3 surface = mix(body, horizon, reflection);
          vec3 reflected = reflect(-view, normal);
          float sun = clamp(dot(reflected, sunDirection), 0.0, 1.0);
          float glint = 0.22 * pow(sun, 96.0);
          if (detail) glint += 1.35 * pow(sun, 1600.0);
          else if (ripples) glint += 0.93 * pow(sun, 620.0);
          surface += sunlight * glint * (1.0 - haze);
          float foam = 0.0;
          if (chop > 0.05 && ripples) {
            // Torn crests, strung out along the wind.
            vec2 blown = mat2(0.80, 0.60, -0.60, 0.80) * point.xz;
            float crest = texture2D(rippleMap, blown * vec2(0.021, 0.075) + vec2(0.0, time * 0.02)).b;
            float torn = texture2D(rippleMap, blown * vec2(0.19, 0.43) + time * 0.011).b;
            foam = chop * smoothstep(0.60, 0.74, crest) * smoothstep(0.42, 0.66, torn)
              * smoothstep(3.0, 9.0, path) * (1.0 - 0.7 * haze);
            surface = mix(surface, horizon * 1.12 + 0.02, 0.72 * foam);
          }
          // Stop transmitting the bottom before distant terrain ends.
          float opacity = max(smoothstep(12.0, 55.0, path), max(reflection, max(foam, min(1.0, glint))));
          gl_FragColor = vec4(surface, mix(0.32, 1.0, opacity));
        } else {
          vec3 exitLight = mix(shallow, middle, smoothstep(2.0, 12.0, path));
          exitLight = mix(exitLight, deep, smoothstep(12.0, 45.0, path));
          // Total internal reflection outside the overhead light window.
          float windowLight = smoothstep(0.57, 0.82, -dot(view, normal));
          float reach = 1.0 - smoothstep(8.0, 42.0, path);
          vec3 underside = mix(deep, exitLight, reach * (0.26 + 0.56 * windowLight)) * seaSun;
          gl_FragColor = vec4(underside, 1.0 - 0.46 * windowLight * reach);
        }
        #include <colorspace_fragment>
        if (!gl_FrontFacing && seaEyeDepth > 0.0) {
          gl_FragColor.rgb += seaScatter(-view, path, seaEyeDepth, time, detail);
        }
      }`,
  });
  return {
    light,
    setRippleMap(map: Texture) {
      rippleMap.value = map;
      ripples.value = true;
    },
    /** Levels from 0 to 1. A light breeze is what the calm surface already shows. */
    setWeather(wind: number, rain: number) {
      chop.value = Math.max(0, (wind - 0.25) / 0.75);
      pelt.value = rain;
    },
    advance(dt: number) {
      if (!reducedMotion && detail.value && root.children.length) time.value += dt;
    },
    setReducedMotion(value: boolean) {
      reducedMotion = value;
    },
    replace(surfaces: readonly WaterSurface[]) {
      light.replace(surfaces);
      root.clear();
      for (const { min, max, surfaceY } of surfaces) {
        const plane = new Mesh(geometry, material);
        plane.scale.set(max[0] - min[0], 1, max[1] - min[1]);
        plane.position.set((max[0] + min[0]) / 2, surfaceY, (max[1] + min[1]) / 2);
        root.add(plane);
      }
      if (surfaces.length) scene.add(root);
      else root.removeFromParent();
    },
    setQuality(preset: QualityPreset) {
      detail.value = preset !== 'low';
    },
    dispose() {
      root.removeFromParent();
      root.clear();
      geometry.dispose();
      material.dispose();
    },
  };
}
