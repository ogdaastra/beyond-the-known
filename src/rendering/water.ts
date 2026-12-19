import { Color, DoubleSide, Group, Mesh, PlaneGeometry, ShaderMaterial, type Scene } from 'three';
import type { QualityPreset, Vec2 } from '../contracts';
import { waterTint } from './materials';

export interface WaterSurface {
  readonly min: Vec2;
  readonly max: Vec2;
  readonly surfaceY: number;
}

/** Authored rectangles share one plane and one material. Opaque terrain masks the banks. */
export function createWater(scene: Scene) {
  const root = new Group();
  root.name = 'water-surfaces';
  const geometry = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const detail = { value: true };
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    forceSinglePass: true,
    toneMapped: false,
    uniforms: {
      detail,
      shallow: { value: waterTint(0, new Color()) },
      middle: { value: waterTint(12, new Color()) },
      deep: { value: waterTint(50, new Color()) },
      horizon: { value: new Color(0xdfe8dd) },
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
      uniform bool detail;
      void main() {
        vec3 offset = cameraPosition - point;
        float path = length(offset);
        vec3 view = offset / max(path, 0.001);
        vec3 normal = vec3(0.0, 1.0, 0.0);
        if (detail) {
          // Static world-space slopes meet across adjacent rectangles. Fade subpixel ripples.
          float swell = dot(point.xz, vec2(1.68, 1.26))
            + 1.3 * sin(dot(point.xz, vec2(-0.72, 0.9)));
          float crossWave = dot(point.xz, vec2(-2.5, 3.8)) + 0.85 * sin(swell);
          float ripple = dot(point.xz, vec2(-7.0, 11.0)) + 1.7 * sin(crossWave);
          normal.xz = vec2(0.055, 0.041) * cos(swell) * (1.0-smoothstep(1.0, 3.0, fwidth(swell)))
            + vec2(-0.033, 0.052) * cos(crossWave) * (1.0-smoothstep(1.0, 3.0, fwidth(crossWave)))
            + vec2(-0.026, 0.041) * cos(ripple) * (1.0-smoothstep(1.0, 3.0, fwidth(ripple)));
          normal = normalize(normal);
        }
        float edge = pow(1.0 - clamp(abs(dot(view, normal)), 0.0, 1.0), 5.0);
        if (gl_FrontFacing) {
          gl_FragColor = vec4(mix(shallow, horizon, edge), mix(0.34, 0.94, edge));
        } else {
          vec3 exitLight = mix(shallow, middle, smoothstep(2.0, 12.0, path));
          exitLight = mix(exitLight, deep, smoothstep(12.0, 45.0, path));
          gl_FragColor = vec4(exitLight, 0.88 - 0.32 * edge);
        }
        #include <colorspace_fragment>
      }`,
  });
  return {
    replace(surfaces: readonly WaterSurface[]) {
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
