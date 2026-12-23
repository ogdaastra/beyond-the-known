import {
  Color,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  type Vector3,
} from 'three';
import type { GameServices } from '../contracts';
import type { GroundKind } from './strider';

const COUNT = 96;

/** What a wheel throws up from each kind of ground, how much of it, and how long it hangs. */
const thrown: Readonly<Record<GroundKind, readonly [colour: number, much: number, life: number]>> =
  {
    rock: [0x9a948c, 0.12, 1.1],
    cave: [0x7f7b78, 0.1, 1.1],
    salt: [0xe9e4da, 0.55, 1.8],
    soil: [0x8a6f55, 0.5, 1.7],
    gravel: [0x99907f, 0.4, 1.5],
    moss: [0x7d8262, 0.18, 1.1],
    sand: [0xd9c39a, 0.9, 2.1],
    ash: [0x77737a, 1, 2.6],
    mud: [0x4d4336, 0.25, 0.8],
  };
const spray = [0xdfeef0, 1, 0.7] as const;

/** Dust, ash or spray behind six wheels. Soft round puffs in one draw, worked out on the card. */
export class WheelDust {
  private readonly born: InstancedBufferAttribute;
  private readonly moving: InstancedBufferAttribute;
  private readonly tints: InstancedBufferAttribute;
  private readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly uniforms = { now: { value: 0 }, light: { value: 1 } };
  private readonly colour = new Color();
  private next = 0;
  private owed = 0;
  private until = 0;

  constructor(private readonly render: Pick<GameServices['render'], 'add' | 'remove'>) {
    const plane = new PlaneGeometry(1, 1);
    const geometry = new InstancedBufferGeometry();
    geometry.index = plane.index;
    geometry.setAttribute('position', plane.getAttribute('position'));
    this.born = new InstancedBufferAttribute(new Float32Array(COUNT * 4).fill(-99), 4);
    this.moving = new InstancedBufferAttribute(new Float32Array(COUNT * 4), 4);
    this.tints = new InstancedBufferAttribute(new Float32Array(COUNT * 4), 4);
    geometry.setAttribute('born', this.born);
    geometry.setAttribute('moving', this.moving);
    geometry.setAttribute('tint', this.tints);
    geometry.instanceCount = COUNT;
    this.mesh = new Mesh(
      geometry,
      new ShaderMaterial({
        uniforms: this.uniforms,
        transparent: true,
        depthWrite: false,
        vertexShader: `
          attribute vec4 born;   // Where, and when.
          attribute vec4 moving; // Which way, and for how long.
          attribute vec4 tint;
          uniform float now;
          varying vec2 vAt;
          varying vec4 vTint;
          void main() {
            float t = (now - born.w) / moving.w;
            vAt = position.xy * 2.0;
            vTint = vec4(tint.rgb, tint.a * smoothstep(0.0, 0.12, t) * (1.0 - t) * (1.0 - t));
            float slow = 1.0 - exp(-2.4 * t * moving.w);
            vec3 at = born.xyz + moving.xyz * slow / 2.4;
            float size = 0.35 + 1.7 * sqrt(max(t, 0.0));
            vec4 view = viewMatrix * vec4(at, 1.0);
            view.xy += position.xy * size;
            gl_Position = t < 0.0 || t > 1.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * view;
          }`,
        fragmentShader: `
          uniform float light;
          varying vec2 vAt;
          varying vec4 vTint;
          void main() {
            float soft = 1.0 - smoothstep(0.1, 1.0, length(vAt));
            gl_FragColor = vec4(vTint.rgb * light, vTint.a * soft);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    );
    this.mesh.name = 'wheel-dust';
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    render.add(this.mesh, 'effects');
  }

  /** One wheel at work here: `speed` in metres a second, and how much of it is spinning. */
  kick(
    dt: number,
    at: Vector3,
    way: Vector3,
    speed: number,
    slip: number,
    kind: GroundKind,
    damp: number,
    wet: boolean,
  ): void {
    const [tint, much, life] = wet ? spray : thrown[kind];
    const work = Math.min(1, Math.abs(speed) / 9) ** 1.4 + slip * 0.7;
    this.owed += dt * 9 * much * work * (wet ? 1 : 1 - 0.8 * damp);
    for (; this.owed >= 1; this.owed--) {
      const i = this.next;
      this.next = (i + 1) % COUNT;
      const seconds = life * (0.7 + Math.random() * 0.6);
      const back = -Math.sign(speed || 1) * (0.5 + slip * 1.6);
      this.born.setXYZW(
        i,
        at.x + (Math.random() - 0.5) * 0.4,
        at.y + 0.06,
        at.z + (Math.random() - 0.5) * 0.4,
        this.uniforms.now.value,
      );
      this.moving.setXYZW(
        i,
        way.x * back + (Math.random() - 0.5) * 0.9,
        (wet ? 1.5 : 0.65) + Math.random() * 0.6,
        way.z * back + (Math.random() - 0.5) * 0.9,
        seconds,
      );
      this.colour.set(tint).multiplyScalar(0.85 + Math.random() * 0.3);
      this.tints.setXYZW(i, this.colour.r, this.colour.g, this.colour.b, wet ? 0.5 : 0.34);
      for (const list of [this.born, this.moving, this.tints]) list.needsUpdate = true;
      this.until = Math.max(this.until, this.uniforms.now.value + seconds);
    }
  }

  update(dt: number, daylight: number): void {
    const { now, light } = this.uniforms;
    now.value += dt;
    light.value = 0.1 + 0.9 * daylight;
    this.mesh.visible = now.value < this.until;
  }

  dispose(): void {
    this.render.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
