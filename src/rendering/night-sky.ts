import {
  AdditiveBlending,
  DoubleSide,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Float32BufferAttribute,
  Matrix4,
  Mesh,
  ShaderMaterial,
  Vector3,
  type IUniform,
  type Scene,
} from 'three';
import { cloudDecks } from './cloud-decks';

/**
 * Cloud in one flat sheet, read from the shared relief grain: the same field in the sky, where it
 * is drawn, and in the stars, which it covers.
 */
export const cloudField = `
  uniform sampler2D folds;
  uniform vec4 cover; // Amount, darkness, and the drift of the sheet.
  uniform vec2 billow; // The fine grain slides under the coarse, so that every cloud slowly changes.
  vec2 cloudSheet(vec3 ray) {
    return ray.xz / (max(ray.y, 0.0) + 0.17) * 0.115 + cover.zw;
  }
  float cloudGrain(vec2 sheet) {
    return textureLod(folds, sheet, 0.0).b * 0.72
      + textureLod(folds, sheet * 2.7 + 0.31 + billow, 0.0).b * 0.28;
  }
  float cloudBody(float grain) {
    float edge = mix(0.80, 0.26, cover.x);
    return smoothstep(edge, edge + 0.2, grain) * smoothstep(0.10, 0.22, cover.x);
  }
`;

const COUNT = 1500;

// The same axes as `deepNight` in the sky shader.
const RIVER_POLE = new Vector3(0.54, 0.31, -0.783);
const RIVER_ACROSS = new Vector3(0.823, 0, 0.568);
const RIVER_ALONG = new Vector3(0.176, -0.951, -0.255);

/** Points spread evenly over a sphere, brighter ones rarer. The same sky every time. */
function chart() {
  const place = new Float32Array(COUNT * 4);
  const tint = new Float32Array(COUNT * 2);
  const spot = new Vector3();
  let seed = 7717;
  const roll = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < COUNT; i++) {
    // Two in five lie along the river that the sky shader paints, small and close together.
    const inside = i % 5 < 2;
    const a = roll() * Math.PI * 2;
    const y = inside ? 0.34 * (roll() + roll() + roll() - 1.5) : roll() * 2 - 1;
    const flat = Math.sqrt(1 - y * y);
    spot.set(0, 0, 0);
    if (inside)
      spot
        .addScaledVector(RIVER_POLE, y)
        .addScaledVector(RIVER_ACROSS, Math.cos(a) * flat)
        .addScaledVector(RIVER_ALONG, Math.sin(a) * flat);
    else spot.set(Math.cos(a) * flat, y, Math.sin(a) * flat);
    const size = inside ? 0.22 + 0.4 * roll() ** 3 : 0.26 + 0.86 * roll() ** 4;
    place.set([spot.x, spot.y, spot.z, size], i * 4);
    tint.set([roll(), roll()], i * 2);
  }
  // Two wanderers, steadier and larger than any star.
  place.set([0.35, 0.42, 0.838, 2.1], 0);
  place.set([-0.86, 0.16, -0.484, 1.5], 4);
  tint.set([0.12, 0], 0);
  tint.set([0.94, 0.5], 2);
  return { place, tint };
}

/** Faint arcs, each split a little into its colours, turning together about the pole. */
export function createStars(scene: Scene, shared: Readonly<Record<string, IUniform>>) {
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute(
    'position',
    new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3),
  );
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  const { place, tint } = chart();
  geometry.setAttribute('star', new InstancedBufferAttribute(place, 4));
  geometry.setAttribute('tint', new InstancedBufferAttribute(tint, 2));
  geometry.instanceCount = COUNT;
  const frame = new Matrix4();
  const pole = new Vector3(0, 1, 0);
  const uniforms = {
    ...shared,
    frame: { value: frame },
    pole: { value: pole },
    strength: { value: 0 },
    seconds: { value: 0 },
    /** Angle that one pixel covers, so that no star is thinner than the screen can draw. */
    pixel: { value: 0.002 },
  };
  const material = new ShaderMaterial({
    uniforms,
    transparent: true,
    side: DoubleSide,
    depthWrite: false,
    toneMapped: false,
    blending: AdditiveBlending,
    vertexShader: `
      attribute vec4 star;
      attribute vec2 tint;
      uniform mat4 frame;
      uniform vec3 pole;
      uniform float strength, seconds, pixel;
      ${cloudField}
      ${cloudDecks}
      varying vec2 local;
      varying vec3 glow;
      varying float split;
      void main() {
        vec3 ray = mat3(frame) * star.xyz;
        float haze = smoothstep(0.03, 0.34, ray.y);
        float power = star.w * haze * strength;
        if (power > 0.01) power *= 1.0 - skyCover(ray);
        if (power < 0.01) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          return;
        }
        bool wanderer = star.w > 1.2;
        vec3 along = normalize(cross(pole, ray) + vec3(1e-5));
        vec3 across = cross(ray, along);
        float width = max(wanderer ? 0.0048 : 0.0019, 1.35 * pixel);
        float span = wanderer ? width : width * (1.7 + 2.4 * tint.y);
        vec3 at = ray + along * position.x * span + across * position.y * width;
        vec4 clip = projectionMatrix * vec4(mat3(viewMatrix) * at, 1.0);
        gl_Position = clip.xyww;
        local = position.xy;
        split = wanderer ? 0.0 : 0.34;
        float shimmer = wanderer ? 1.0 : 0.86 + 0.14 * sin(seconds * (0.7 + tint.x) + tint.y * 40.0);
        vec3 warm = vec3(1.0, 0.80, 0.62), cool = vec3(0.66, 0.82, 1.0);
        glow = mix(warm, cool, smoothstep(0.1, 0.7, tint.x)) * power * shimmer * 1.35
          * (0.55 + 0.45 * min(1.0, 0.0022 / width));
      }`,
    fragmentShader: `
      varying vec2 local;
      varying vec3 glow;
      varying float split;
      void main() {
        vec3 u = local.x - vec3(split, 0.0, -split);
        vec3 spread = exp(-u * u * 5.2) * exp(-local.y * local.y * 4.6);
        gl_FragColor = vec4(glow * spread * (1.0 - smoothstep(0.7, 1.0, length(local))), 1.0);
      }`,
  });
  material.allowOverride = false;
  const stars = new Mesh(geometry, material);
  stars.name = 'stars';
  stars.frustumCulled = false;
  // Behind the painted cloud, in front of the open sky.
  stars.renderOrder = -101;
  stars.visible = false;
  scene.add(stars);
  return {
    frame,
    set(strength: number, axis: Vector3, turn: number, pixel: number) {
      stars.visible = strength > 0.01;
      uniforms.strength.value = strength;
      uniforms.pixel.value = pixel;
      pole.copy(axis);
      // The sun goes round the pole against the right hand, and the stars go with it.
      frame.makeRotationAxis(pole, -turn);
    },
    setDetail(fine: boolean) {
      geometry.instanceCount = fine ? COUNT : 700;
    },
    advance(dt: number, still: boolean) {
      if (!still && stars.visible) uniforms.seconds.value += dt;
    },
    dispose() {
      stars.removeFromParent();
      geometry.dispose();
      material.dispose();
    },
  };
}
