import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Mesh,
  ShaderMaterial,
  type Vector3,
} from 'three';
import type { GameServices } from '../contracts';

const SIDE = 49;
const EVERY = 4.2;
/** Metres per second. */
const SWEEP = 34;
/** Rows sampled each frame, so that one pulse never costs a whole frame. */
const ROWS = 7;

/**
 * A pulse that draws the shape of the ground round a vessel as it passes over it. It reads the
 * same terrain that the player could fly to and touch, so it can never show what is not there.
 */
export class Sounder {
  private readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly heights = new Float32Array(SIDE * SIDE);
  private wait = 0;
  private row = SIDE;
  private front = Infinity;
  private metres = 0;
  private readonly at: [number, number, number] = [0, 0, 0];

  constructor(
    private readonly render: Pick<GameServices['render'], 'add' | 'remove'>,
    private readonly world: Pick<GameServices['world'], 'heightAt'>,
  ) {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(SIDE * SIDE * 3), 3));
    const index: number[] = [];
    for (let row = 0; row + 1 < SIDE; row++)
      for (let column = 0; column + 1 < SIDE; column++) {
        const i = row * SIDE + column;
        index.push(i, i + SIDE, i + 1, i + 1, i + SIDE, i + SIDE + 1);
      }
    geometry.setIndex(index);
    this.mesh = new Mesh(
      geometry,
      new ShaderMaterial({
        uniforms: {
          middle: { value: [0, 0, 0] },
          front: { value: 0 },
          reach: { value: 1 },
        },
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -8,
        vertexShader: `
          varying vec3 vAt;
          void main() {
            vAt = position;
            gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
          }`,
        fragmentShader: `
          uniform vec3 middle;
          uniform float front;
          uniform float reach;
          varying vec3 vAt;
          void main() {
            float far = length(vAt - middle);
            float behind = front - far;
            if (behind < 0.0 || far > reach || vAt.y < -900.0) discard;
            // A bright leading edge, then contour lines that fade over the next few metres.
            float edge = exp(-behind * 1.1);
            float metre = vAt.y * 0.8;
            float width = max(fwidth(metre), 0.0001);
            float line = 1.0 - smoothstep(0.6, 1.9, abs(fract(metre - 0.5) - 0.5) / width);
            line *= 1.0 - smoothstep(0.35, 0.7, width);
            float trail = exp(-behind * 0.085);
            float fade = 1.0 - smoothstep(reach * 0.6, reach, far);
            vec3 tint = mix(vec3(0.1, 0.62, 0.72), vec3(0.45, 1.0, 0.86), edge);
            gl_FragColor = vec4(tint * (0.55 * edge + 0.75 * line * trail) * fade, 1.0);
          }`,
      }),
    );
    this.mesh.name = 'sounder';
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    render.add(this.mesh, 'effects');
  }

  /** `metres` is 0 while there is no sounder, or while it keeps quiet. */
  update(dt: number, metres: number, from: Vector3, ping: () => void): void {
    const { mesh } = this;
    this.wait -= dt;
    if (metres > 0 && this.wait <= 0 && this.row >= SIDE) {
      this.wait = EVERY;
      this.row = 0;
      this.metres = metres;
      from.toArray(this.at);
    }
    if (this.row < SIDE) {
      this.sample();
      if (this.row < SIDE) return;
      this.front = 0;
      mesh.visible = true;
      ping();
    }
    if (!mesh.visible) return;
    this.front += SWEEP * dt;
    const { uniforms } = mesh.material;
    if (uniforms['front']) uniforms['front'].value = this.front;
    if (this.front > this.metres + 45) mesh.visible = false;
  }

  private sample(): void {
    const { heights, metres, mesh, world } = this;
    const [x, y, z] = this.at;
    const step = (2 * metres) / (SIDE - 1);
    for (let n = 0; n < ROWS && this.row < SIDE; n++, this.row++)
      for (let column = 0; column < SIDE; column++) {
        const height = world.heightAt(x - metres + column * step, z - metres + this.row * step);
        heights[this.row * SIDE + column] = height === null || height > -0.2 ? -999 : height;
      }
    if (this.row < SIDE) return;
    const position = mesh.geometry.getAttribute('position');
    for (let i = 0; i < heights.length; i++)
      position.setXYZ(
        i,
        x - metres + (i % SIDE) * step,
        (heights[i] ?? 0) + 0.06,
        z - metres + Math.floor(i / SIDE) * step,
      );
    position.needsUpdate = true;
    const { uniforms } = mesh.material;
    if (uniforms['middle']) uniforms['middle'].value = [x, y, z];
    if (uniforms['reach']) uniforms['reach'].value = metres;
  }

  dispose(): void {
    this.render.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
