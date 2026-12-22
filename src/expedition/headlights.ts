import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Mesh,
  Points,
  ShaderMaterial,
  Vector3,
  type Quaternion,
} from 'three';
import type { GameServices } from '../contracts';

const MOTES = 300;
/** Motes fill a box this wide around the eye, and wrap as it moves. */
const BOX = 18;
const SIDES = 20;
const SPREAD = 0.3;

/** The two beams, and the specks that drift through them. Only in the water. */
export class Headlights {
  private readonly beams: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly motes: Points<BufferGeometry, ShaderMaterial>;
  private readonly uniforms = {
    strength: { value: 0 },
    metres: { value: 34 },
    left: { value: new Vector3() },
    right: { value: new Vector3() },
    along: { value: new Vector3(0, 0, -1) },
    eye: { value: new Vector3() },
    time: { value: 0 },
  };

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
    const specks = new Float32Array(MOTES * 3);
    let seed = 91;
    for (let i = 0; i < specks.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
      specks[i] = (seed / 4294967296 + 0.5) * BOX;
    }
    const cloud = new BufferGeometry();
    cloud.setAttribute('position', new BufferAttribute(specks, 3));
    this.motes = new Points(
      cloud,
      new ShaderMaterial({
        uniforms,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        vertexShader: `
          uniform vec3 eye;
          uniform vec3 left;
          uniform vec3 right;
          uniform vec3 along;
          uniform float metres;
          uniform float strength;
          uniform float time;
          varying float vLit;
          float beam(vec3 at, vec3 lamp) {
            vec3 to = at - lamp;
            float far = dot(to, along);
            float across = length(to - along * far);
            float edge = 0.12 + max(0.0, far) * ${SPREAD.toFixed(2)};
            return step(0.0, far) * smoothstep(edge, edge * 0.5, across) / (1.0 + far * far * 0.012);
          }
          void main() {
            vec3 drift = vec3(sin(time * 0.21 + position.y), -time * 0.06, cos(time * 0.17 + position.x));
            vec3 at = mod(position + drift * 0.6 - eye, ${BOX.toFixed(1)}) - ${(BOX / 2).toFixed(1)} + eye;
            vec4 view = viewMatrix * vec4(at, 1.0);
            float near = smoothstep(0.7, 1.8, -view.z);
            float rim = 1.0 - smoothstep(${(BOX * 0.36).toFixed(2)}, ${(BOX * 0.5).toFixed(2)}, length(at - eye));
            vLit = strength * near * rim * min(1.0, beam(at, left) + beam(at, right));
            gl_Position = projectionMatrix * view;
            gl_PointSize = vLit > 0.004 ? clamp((9.0 + 9.0 * fract(position.x * 7.1)) / -view.z, 1.0, 7.0) : 0.0;
          }`,
        fragmentShader: `
          varying float vLit;
          void main() {
            float round = smoothstep(0.5, 0.1, length(gl_PointCoord - 0.5));
            gl_FragColor = vec4(vec3(0.85, 1.0, 0.94) * vLit * round * 0.75, 1.0);
          }`,
      }),
    );
    this.motes.name = 'headlight-motes';
    for (const part of [this.beams, this.motes]) {
      part.frustumCulled = false;
      part.visible = false;
      render.add(part, 'effects');
    }
  }

  /** `strength` is 0 when the lamps are off or the water is not between them and the eye. */
  update(
    strength: number,
    metres: number,
    at: Vector3,
    turn: Quaternion,
    eye: Vector3,
    time: number,
  ): void {
    const { uniforms, beams, motes } = this;
    beams.visible = motes.visible = strength > 0.01;
    if (!beams.visible) return;
    uniforms.strength.value = strength;
    uniforms.metres.value = metres;
    uniforms.along.value.set(0, 0, -1).applyQuaternion(turn);
    uniforms.left.value.set(-0.92, -0.1, -1.3).applyQuaternion(turn).add(at);
    uniforms.right.value.set(0.92, -0.1, -1.3).applyQuaternion(turn).add(at);
    uniforms.eye.value.copy(eye);
    uniforms.time.value = time;
    beams.position.copy(at);
    beams.quaternion.copy(turn);
  }

  dispose(): void {
    for (const part of [this.beams, this.motes]) {
      this.render.remove(part);
      part.geometry.dispose();
      part.material.dispose();
    }
  }
}
