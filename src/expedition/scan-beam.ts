import {
  AdditiveBlending,
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Mesh,
  ShaderMaterial,
  UniformsLib,
  UniformsUtils,
  Vector3,
} from 'three';
import type { GameServices, Vec3 } from '../contracts';

/** Seconds that it takes to come and to go. */
const COMES = 0.12;
const GOES = 0.25;
/** It is never drawn shorter than this, whatever it is held against. */
const SHORTEST = 1.5;
const [ACROSS, ALONG] = [12, 8];

/** The light of a scanner on a hull: a thin fan from its lens that goes up and down over a thing. */
export class ScanBeam {
  private readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly own = {
    from: { value: new Vector3() },
    way: { value: new Vector3(0, 0, -1) },
    side: { value: new Vector3() },
    shown: { value: 0 },
  };
  private readonly up = new Vector3();
  private time = 0;

  constructor(private readonly render: Pick<GameServices['render'], 'add' | 'remove'>) {
    const at: number[] = [];
    const index: number[] = [];
    for (let row = 0; row <= ALONG; row++)
      for (let i = 0; i <= ACROSS; i++) {
        at.push((i / ACROSS) * 2 - 1, row / ALONG, 0);
        if (row === ALONG || i === ACROSS) continue;
        const a = row * (ACROSS + 1) + i;
        index.push(a, a + 1, a + ACROSS + 1, a + 1, a + ACROSS + 2, a + ACROSS + 1);
      }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(at, 3));
    geometry.setIndex(index);
    this.mesh = new Mesh(
      geometry,
      new ShaderMaterial({
        name: 'scan-beam',
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        blending: AdditiveBlending,
        fog: true,
        toneMapped: false,
        uniforms: { ...UniformsUtils.clone(UniformsLib.fog), ...this.own },
        vertexShader: /* glsl */ `
          uniform vec3 from, way, side;
          varying vec2 vAt;
          varying float vFar;
          void main() {
            vAt = position.xy;
            vec3 at = from + way * position.y + side * position.x * (0.03 + 0.97 * position.y);
            vec4 view = viewMatrix * vec4(at, 1.0);
            vFar = -view.z;
            gl_Position = projectionMatrix * view;
          }`,
        fragmentShader: /* glsl */ `
          uniform float shown, fogDensity;
          varying vec2 vAt;
          varying float vFar;
          void main() {
            // Bright at the lens and where it falls on something, and hardly there in between.
            float body = 0.1 + 0.4 * exp(-9.0 * vAt.y) + 0.35 * smoothstep(0.8, 1.0, vAt.y);
            float edge = 1.0 - smoothstep(0.55, 1.0, abs(vAt.x));
            float away = exp(-fogDensity * fogDensity * vFar * vFar);
            gl_FragColor = vec4(vec3(0.49, 1.0, 0.89) * body * edge * away * shown, 1.0);
          }`,
      }),
    );
    this.mesh.name = 'scan-beam';
    this.mesh.frustumCulled = this.mesh.visible = false;
    render.add(this.mesh, 'effects');
  }

  /** `to` is null while nothing is scanned. The last of it then fades where it was. */
  update(dt: number, from: Vector3, to: Vec3 | null, still: boolean): void {
    const { mesh, own, up } = this;
    const { shown } = own;
    shown.value = Math.max(0, Math.min(1, shown.value + dt / (to ? COMES : -GOES)));
    mesh.visible = shown.value > 0;
    if (!mesh.visible) return;
    own.from.value.copy(from);
    if (!to) return;
    this.time += dt;
    const way = own.way.value.set(...to).sub(from);
    const far = Math.max(SHORTEST, way.length());
    way.setLength(far);
    const side = own.side.value.set(-way.z, 0, way.x);
    // Straight up or down, any side is as good as another.
    if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
    side.normalize();
    up.crossVectors(side, way).normalize();
    const wide = 0.25 + 0.05 * far;
    if (!still) way.addScaledVector(up, wide * Math.sin(this.time * 6.5));
    side.multiplyScalar(wide);
  }

  dispose(): void {
    this.render.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
