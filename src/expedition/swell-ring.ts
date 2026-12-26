import {
  DoubleSide,
  Mesh,
  RingGeometry,
  ShaderMaterial,
  UniformsLib,
  UniformsUtils,
  type Quaternion,
  type Vector3,
} from 'three';
import type { GameServices } from '../contracts';

/** Seconds that it can be seen, and metres from the tail that it starts and ends. */
const LIFE = 1.5;
const [FROM, TO] = [-3, 26];

/** The front of a swell as it passes a hull: a ring of bent light that runs on ahead of the nose. */
export class SwellRing {
  private readonly mesh: Mesh<RingGeometry, ShaderMaterial>;
  private readonly age = { value: LIFE };

  constructor(private readonly render: Pick<GameServices['render'], 'add' | 'remove'>) {
    this.mesh = new Mesh(
      new RingGeometry(0.62, 1, 72, 1),
      new ShaderMaterial({
        name: 'swell-ring',
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        fog: true,
        toneMapped: false,
        uniforms: { ...UniformsUtils.clone(UniformsLib.fog), age: this.age },
        vertexShader: /* glsl */ `
          uniform float age;
          varying float vAcross, vTurn, vFar;
          void main() {
            float r = length(position.xy);
            vAcross = (r - 0.62) / 0.38;
            vTurn = atan(position.y, position.x);
            // Water does not keep a perfect circle.
            float loose = 0.05 * sin(vTurn * 3.0 + age * 2.0) + 0.03 * sin(vTurn * 7.0 - age * 3.1);
            vec3 at = vec3(position.xy * (1.0 + loose), 0.35 * loose * sin(vTurn * 2.0));
            vec4 view = modelViewMatrix * vec4(at, 1.0);
            vFar = -view.z;
            gl_Position = projectionMatrix * view;
          }`,
        fragmentShader: /* glsl */ `
          uniform float age, fogDensity;
          uniform vec3 fogColor;
          varying float vAcross, vTurn, vFar;
          void main() {
            float crest = exp(-18.0 * (vAcross - 0.68) * (vAcross - 0.68));
            crest *= smoothstep(0.0, 0.3, vAcross) * smoothstep(1.0, 0.82, vAcross);
            // Thick in some places and all but gone in others, never the same twice round.
            float body = 0.62 + 0.24 * sin(vTurn * 2.0 + age * 1.3) + 0.2 * sin(vTurn * 5.0 - age * 2.2 + 1.7);
            float t = age / ${LIFE.toFixed(2)};
            float shown = smoothstep(0.0, 0.12, t) * (1.0 - smoothstep(0.35, 1.0, t));
            float away = exp(-fogDensity * fogDensity * vFar * vFar);
            gl_FragColor = vec4(fogColor * 2.1 + 0.05,
              0.5 * crest * body * shown * away * smoothstep(0.4, 2.0, vFar));
          }`,
      }),
    );
    this.mesh.name = 'swell-ring';
    this.mesh.visible = false;
    this.mesh.renderOrder = 2;
    render.add(this.mesh, 'effects');
  }

  start(): void {
    this.age.value = 0;
  }
  /** There is no swell in the air. */
  stop(): void {
    this.age.value = LIFE;
    this.mesh.visible = false;
  }

  /** Runs from the middle of the hull at `from`, which lies as `turn` says. */
  update(dt: number, from: Vector3, turn: Quaternion): void {
    const { age, mesh } = this;
    if (age.value >= LIFE) return;
    age.value += dt;
    mesh.visible = age.value < LIFE;
    const t = Math.min(1, age.value / LIFE);
    // Quick past the pilot, and then only a little faster than they are.
    const along = FROM + (TO - FROM) * (1 - (1 - t) ** 2);
    mesh.quaternion.copy(turn);
    mesh.position.set(0, 0, -along).applyQuaternion(turn).add(from);
    mesh.scale.setScalar(3.6 + 2.6 * t);
  }

  dispose(): void {
    this.render.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
