import {
  AdditiveBlending,
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Mesh,
  ShaderMaterial,
  Vector3,
} from 'three';

const STEPS = 10;

/** A thin sheet of light from the lens, drawn over whatever is being read. */
export function scanBeam() {
  const geometry = new BufferGeometry();
  const points: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= STEPS; i++) {
    const across = (i / STEPS) * 2 - 1;
    points.push(across, 0, 0, across, 1, 0);
    if (i < STEPS) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
  }
  geometry.setAttribute('position', new Float32BufferAttribute(points, 3));
  geometry.setIndex(index);
  const uniforms = {
    lens: { value: new Vector3() },
    sweep: { value: 0 },
    power: { value: 0 },
    seconds: { value: 0 },
    tint: { value: new Color(0x67ffde) },
  };
  const material = new ShaderMaterial({
    uniforms,
    transparent: true,
    blending: AdditiveBlending,
    side: DoubleSide,
    depthWrite: false,
    toneMapped: false,
    vertexShader: `
      uniform vec3 lens;
      uniform float sweep;
      varying vec2 at;
      void main() {
        at = position.xy;
        vec3 far = vec3(position.x * 0.46, sweep * 0.34, -2.7);
        vec3 p = mix(lens + vec3(position.x * 0.02, 0.0, 0.0), far, position.y);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: `
      uniform float power, seconds;
      uniform vec3 tint;
      varying vec2 at;
      void main() {
        float edge = 1.0 - abs(at.x);
        // Rays of slightly different strength, so that it reads as light and not as a panel.
        float rays = 0.62 + 0.38 * sin(at.x * 41.0 + sin(at.x * 17.0 + seconds * 2.0) * 2.0);
        float glow = smoothstep(0.0, 0.25, edge) * rays * (1.0 - 0.6 * at.y);
        glow += smoothstep(0.93, 1.0, at.y) * smoothstep(0.0, 0.12, edge) * 1.6;
        gl_FragColor = vec4(tint * glow * power, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new Mesh(geometry, material);
  mesh.name = 'scan-beam';
  mesh.frustumCulled = false;
  mesh.visible = false;
  let level = 0;
  return {
    mesh,
    /** `lens` is in the space of the beam's parent. */
    update(dt: number, on: boolean, lens: Vector3, still: boolean) {
      level += (Number(on) - level) * (1 - Math.exp(-dt * (on ? 14 : 9)));
      mesh.visible = level > 0.01;
      if (!mesh.visible) return;
      uniforms.lens.value.copy(lens);
      uniforms.power.value = 0.3 * level;
      if (still) {
        uniforms.sweep.value = 0;
        return;
      }
      uniforms.seconds.value += dt;
      uniforms.sweep.value = Math.sin(uniforms.seconds.value * 5.2);
    },
    dispose() {
      mesh.removeFromParent();
      geometry.dispose();
      material.dispose();
    },
  };
}
