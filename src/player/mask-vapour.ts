import { BufferGeometry, Color, Float32BufferAttribute, Points, ShaderMaterial } from 'three';
import { PORT } from './mask-model';

const MANY = 84;
/** Seconds from the first of it until the last is gone. */
const LASTS = 0.95;

/** The air that is still in the hose, as it gets out of the socket all at once and turns to mist. */
export class Vapour {
  readonly points: Points<BufferGeometry, ShaderMaterial>;
  private time = LASTS;
  private readonly uniforms = {
    time: { value: 0 },
    tall: { value: 1080 },
    tint: { value: new Color(0.8, 0.84, 0.86) },
  };

  constructor() {
    const geometry = new BufferGeometry();
    const at: number[] = [];
    const luck: number[] = [];
    let seed = 7;
    const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < MANY; i++) {
      at.push(...PORT.at);
      luck.push(next(), next(), next(), next());
    }
    geometry.setAttribute('position', new Float32BufferAttribute(at, 3));
    geometry.setAttribute('luck', new Float32BufferAttribute(luck, 4));
    const { x, y, z } = PORT.out;
    const material = new ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      vertexShader: `
        attribute vec4 luck;
        uniform float time, tall;
        varying float there;
        void main() {
          // Most of it at once, and then what is left.
          float age = (time - 0.24 * luck.x * luck.x) / (0.26 + 0.4 * luck.y);
          if (age <= 0.0 || age >= 1.0) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            return;
          }
          float turn = luck.z * 6.2832;
          vec3 out_ = vec3(${[x, y, z].map((n) => n.toFixed(4)).join(', ')});
          vec3 across = normalize(cross(out_, vec3(0.0, 1.0, 0.0)));
          vec3 off = across * cos(turn) + cross(out_, across) * sin(turn);
          // Out in a flat fan between the two halves, where the seal lets go first.
          vec3 way = normalize(off + out_ * (luck.w * 0.7));
          float far = 0.014 + 0.095 * (0.5 + luck.w) * (1.0 - pow(1.0 - age, 2.6));
          vec4 seen = modelViewMatrix * vec4(position + way * far + out_ * 0.014 + vec3(0.0, 0.03 * age * age, 0.0), 1.0);
          gl_Position = projectionMatrix * seen;
          gl_PointSize = tall * (0.016 + 0.07 * sqrt(age)) * projectionMatrix[1][1] * 0.5 / max(0.03, -seen.z);
          there = 0.36 * smoothstep(0.0, 0.05, age) * pow(1.0 - age, 1.5);
        }`,
      fragmentShader: `
        uniform vec3 tint;
        varying float there;
        void main() {
          float r = length(gl_PointCoord - 0.5) * 2.0;
          float soft = smoothstep(1.0, 0.0, r);
          gl_FragColor = vec4(tint, there * soft * soft);
          #include <colorspace_fragment>
        }`,
    });
    this.points = new Points(geometry, material);
    this.points.name = 'mask-vapour';
    this.points.frustumCulled = false;
    this.points.renderOrder = 42;
    this.points.visible = false;
    // Every sprite is as large as the screen is tall at a metre of the lens.
    this.points.onBeforeRender = (renderer) => {
      const target = renderer.getRenderTarget();
      this.uniforms.tall.value = target?.height ?? renderer.domElement.height;
    };
  }

  /** `light` falls on it. Without one it is as bright as by day. */
  burst(light?: Color): void {
    this.time = 0;
    if (light) this.uniforms.tint.value.copy(light).multiplyScalar(0.62);
  }
  update(dt: number): void {
    this.time = Math.min(LASTS, this.time + dt);
    this.points.visible = this.time < LASTS;
    this.uniforms.time.value = this.time;
  }
  dispose(): void {
    this.points.geometry.dispose();
    this.points.material.dispose();
  }
}
