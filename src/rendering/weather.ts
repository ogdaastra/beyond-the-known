import {
  BufferAttribute,
  BufferGeometry,
  Points,
  ShaderMaterial,
  Vector3,
  type Color,
  type Scene,
} from 'three';
import type { Vec2 } from '../contracts';

/** Renderer study controls. Omitted values restore the clear daytime defaults. */
export interface Weather {
  readonly dusk?: number;
  readonly fogScale?: number;
  /** World XZ metres per simulation second. */
  readonly wind?: Vec2;
  readonly particles?: number;
  readonly reducedMotion?: boolean;
}

const SIDE = 20;
const LIMIT = 192;

/** One static buffer. Wrap in world space with a soft fade before each cell boundary. */
export function createMotes(scene: Scene, tint: Color) {
  const positions = new Float32Array(3 * LIMIT);
  let seed = 43;
  for (let i = 0; i < positions.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    positions[i] = (SIDE * seed) / 4294967296;
  }
  const drift = new Vector3();
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  const material = new ShaderMaterial({
    uniforms: { drift: { value: drift }, tint: { value: tint } },
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    vertexShader: `
      uniform vec3 drift;
      varying float strength;
      void main() {
        vec3 offset = mod(position + drift - cameraPosition + 10.0, 20.0) - 10.0;
        float d = length(offset);
        strength = smoothstep(0.6, 1.8, d) * (1.0 - smoothstep(6.5, 10.0, d));
        gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * offset, 1.0);
        gl_PointSize = clamp(12.0 / max(d, 1.0), 1.5, 5.0);
      }`,
    fragmentShader: `
      uniform vec3 tint;
      varying float strength;
      void main() {
        float r = length(gl_PointCoord - 0.5);
        gl_FragColor = vec4(tint, 0.6 * strength * (1.0 - smoothstep(0.08, 0.5, r)));
        #include <colorspace_fragment>
      }`,
  });
  material.allowOverride = false;
  const points = new Points(geometry, material);
  points.name = 'air-motes';
  points.frustumCulled = false;
  points.layers.set(1);
  scene.add(points);
  return {
    setCount(count: number) {
      points.visible = count > 0;
      geometry.setDrawRange(0, count);
    },
    advance(dt: number, x: number, z: number) {
      if (!points.visible) return;
      drift.set((drift.x + dt * x) % SIDE, (drift.y + dt * 0.06) % SIDE, (drift.z + dt * z) % SIDE);
    },
    dispose() {
      points.removeFromParent();
      geometry.dispose();
      material.dispose();
    },
  };
}
