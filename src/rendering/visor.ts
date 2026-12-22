import {
  Color,
  DoubleSide,
  Float32BufferAttribute,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  ShaderMaterial,
  type Object3D,
} from 'three';

const DROPS = 56;
/** Seconds that water takes to run off after coming up. */
const DRAIN = 5.5;

/**
 * Water on the glass in front of the eyes: beads that sit, grow heavy and run. They keep to the
 * edges of the view, so the way ahead is never lost behind them.
 */
export function createVisor(add: (object: Object3D) => void) {
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute(
    'position',
    new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3),
  );
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  let seed = 4177;
  const bead = new Float32Array(DROPS * 4);
  for (let i = 0; i < bead.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    bead[i] = seed / 4294967296;
  }
  // How wet the glass has to be before each one is there. Evenly spread, so none pop in together.
  for (let i = 0; i < DROPS; i++) bead[i * 4 + 3] = (i + 0.5) / DROPS;
  geometry.setAttribute('bead', new InstancedBufferAttribute(bead, 4));
  geometry.instanceCount = DROPS;
  const uniforms = {
    amount: { value: 0 },
    seconds: { value: 0 },
    aspect: { value: 16 / 9 },
    above: { value: new Color() },
    below: { value: new Color() },
  };
  const material = new ShaderMaterial({
    uniforms,
    transparent: true,
    side: DoubleSide,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    vertexShader: `
      attribute vec4 bead;
      uniform float amount, seconds, aspect;
      varying vec2 local;
      varying float strength;
      float hash(float n) { return fract(sin(n) * 43758.5453); }
      void main() {
        float span = 3.4 + 4.2 * bead.z;
        float turn = seconds / span + bead.x * 7.0;
        float round = floor(turn);
        float age = turn - round;
        float wet = smoothstep(bead.w - 0.12, bead.w + 0.12, amount * 1.12);
        strength = wet * smoothstep(0.0, 0.04, age) * (1.0 - smoothstep(0.82, 1.0, age));
        if (strength < 0.01) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          return;
        }
        vec2 at = 2.0 * vec2(hash(round * 1.7 + bead.x * 91.0), hash(round * 2.3 + bead.y * 57.0)) - 1.0;
        // Push out of the middle.
        float reach = length(at * vec2(1.0, 0.9));
        at *= mix(1.0, 1.0 / max(reach, 0.2), 0.62) * mix(0.86, 1.12, bead.z);
        float size = 0.010 + 0.024 * bead.z * bead.z;
        float run = smoothstep(0.45, 1.0, age) * step(0.52, bead.y);
        at.y -= run * run * (0.25 + 0.5 * bead.z);
        local = position.xy;
        vec2 shape = vec2(size / aspect, size * (1.12 + 1.5 * run));
        gl_Position = vec4(at + position.xy * shape, 0.0, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 above, below;
      varying vec2 local;
      varying float strength;
      void main() {
        float r = length(local * vec2(1.0 + 0.22 * local.y, 1.0));
        if (r > 1.0) discard;
        // A bead shows the world upside down: sky at the foot of it, ground at the top.
        vec3 seen = mix(above, below, smoothstep(-0.55, 0.5, local.y));
        float rim = smoothstep(0.62, 1.0, r);
        float glint = 1.0 - smoothstep(0.08, 0.2, length(local - vec2(-0.32, 0.42)));
        vec3 colour = seen * (1.0 - 0.35 * rim) + vec3(0.55) * above * glint;
        float body = 0.16 + 0.42 * rim * smoothstep(1.0, 0.9, r) + 0.5 * glint;
        gl_FragColor = vec4(colour, body * strength * smoothstep(1.0, 0.86, r));
        #include <colorspace_fragment>
      }`,
  });
  const beads = new Mesh(geometry, material);
  beads.name = 'visor-beads';
  beads.frustumCulled = false;
  beads.renderOrder = 50;
  beads.visible = false;
  add(beads);
  let level = 0;
  return {
    /** Coming up out of the water leaves the glass streaming. */
    soak() {
      level = 1;
    },
    /** `rain` is what reaches the glass, from 0 to 1. `under` is a world with nothing to bead. */
    update(
      dt: number,
      rain: number,
      under: boolean,
      still: boolean,
      aspect: number,
      sky: Color,
      ground: Color,
    ) {
      if (under) level = 0;
      else if (rain > level) level = Math.min(rain, level + dt / 6);
      else level = Math.max(rain, level - dt / DRAIN);
      beads.visible = level > 0.02;
      if (!beads.visible) return;
      uniforms.amount.value = level * (still ? 0.55 : 1);
      if (!still) uniforms.seconds.value += dt * (1 + 1.4 * level);
      uniforms.aspect.value = aspect;
      uniforms.above.value.copy(sky);
      uniforms.below.value.copy(ground).multiplyScalar(0.34);
    },
    dispose() {
      beads.removeFromParent();
      geometry.dispose();
      material.dispose();
    },
  };
}
