import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Mesh,
  ShaderMaterial,
  type Quaternion,
  type Vector3,
} from 'three';
import type { GameServices } from '../contracts';

const SIDES = 20;
const SPREAD = 0.3;

/** The two beams as the water shows them. What drifts through them is drawn with the sea. */
export class Headlights {
  private readonly beams: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly uniforms = { strength: { value: 0 } };

  constructor(
    private readonly render: Pick<GameServices['render'], 'add' | 'remove'>,
    lamps: readonly (readonly [number, number, number])[],
  ) {
    const { uniforms } = this;
    const position: number[] = [];
    const out: number[] = [];
    const reach: number[] = [];
    const index: number[] = [];
    for (const [x, y, z] of lamps) {
      const first = position.length / 3;
      for (let side = 0; side <= SIDES; side++) {
        const a = (side / SIDES) * Math.PI * 2;
        for (const t of [0, 1]) {
          const radius = 0.1 + t * SPREAD * 14;
          position.push(x + Math.cos(a) * radius, y + Math.sin(a) * radius, z - t * 14);
          out.push(Math.cos(a), Math.sin(a), 0);
          reach.push(t);
        }
        if (side === SIDES) continue;
        const i = first + side * 2;
        index.push(i, i + 1, i + 2, i + 2, i + 1, i + 3);
      }
    }
    const cones = new BufferGeometry();
    cones.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
    cones.setAttribute('normal', new BufferAttribute(new Float32Array(out), 3));
    cones.setAttribute('reach', new BufferAttribute(new Float32Array(reach), 1));
    cones.setIndex(index);
    this.beams = new Mesh(
      cones,
      new ShaderMaterial({
        uniforms,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        side: DoubleSide,
        vertexShader: `
          attribute float reach;
          varying float vReach;
          varying vec3 vOut;
          varying vec3 vView;
          void main() {
            vec4 view = modelViewMatrix * vec4(position, 1.0);
            vReach = reach;
            vOut = normalMatrix * normal;
            vView = view.xyz;
            gl_Position = projectionMatrix * view;
          }`,
        fragmentShader: `
          uniform float strength;
          varying float vReach;
          varying vec3 vOut;
          varying vec3 vView;
          void main() {
            // Seen edge on, a round beam has no edge.
            float soft = pow(abs(dot(normalize(vOut), normalize(vView))), 1.6);
            float fade = (1.0 - vReach) * (1.0 - vReach);
            gl_FragColor = vec4(vec3(0.72, 0.95, 0.9) * strength * 0.16 * soft * fade, 1.0);
          }`,
      }),
    );
    this.beams.name = 'headlight-beams';
    this.beams.frustumCulled = false;
    this.beams.visible = false;
    render.add(this.beams, 'effects');
  }

  /** `strength` is 0 when the lamps are off or the water is not between them and the eye. */
  update(strength: number, at: Vector3, turn: Quaternion): void {
    const { uniforms, beams } = this;
    beams.visible = strength > 0.01;
    if (!beams.visible) return;
    uniforms.strength.value = strength;
    beams.position.copy(at);
    beams.quaternion.copy(turn);
  }

  dispose(): void {
    this.render.remove(this.beams);
    this.beams.geometry.dispose();
    this.beams.material.dispose();
  }
}
