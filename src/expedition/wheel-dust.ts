import {
  Color,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  Vector3,
} from 'three';
import type { GameServices } from '../contracts';
import type { GroundKind } from './strider';

const COUNT = 220;
/** How often a wheel throws a clod for each puff of dust. */
const CLODS = 0.8;

/** What a wheel throws up from each kind of ground, how much of it, and how long it hangs. */
const thrown: Readonly<Record<GroundKind, readonly [colour: number, much: number, life: number]>> =
  {
    rock: [0x9a948c, 0.12, 1.1],
    cave: [0x7f7b78, 0.1, 1.1],
    cut: [0x8d7f7c, 0.04, 1],
    salt: [0xe9e4da, 0.55, 1.8],
    soil: [0xb0916f, 0.6, 1.9],
    gravel: [0xa99f8c, 0.45, 1.6],
    moss: [0x8f9070, 0.24, 1.2],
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
  private chips = 0;
  private readonly way = new Vector3();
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
          varying float vHard;
          varying vec2 vOwn;
          varying float vWet;
          void main() {
            // What is thrown for a negative time is a clod or a drop, and comes down again.
            float clod = step(moving.w, 0.0);
            float life = abs(moving.w);
            float t = (now - born.w) / life;
            vAt = position.xy * 2.0;
            // Water has its thickness written the other way round.
            float wet = step(tint.a, 0.0);
            vTint = vec4(tint.rgb, abs(tint.a) * mix(
              smoothstep(0.0, 0.12, t) * (1.0 - t) * (1.0 - t), 1.0 - smoothstep(0.8, 1.0, t), clod));
            vHard = clod;
            vWet = wet;
            vOwn = born.xz * 3.7 + born.w * 5.0;
            float s = t * life;
            float slow = (1.0 - exp(-2.4 * s)) / 2.4;
            vec3 at = born.xyz + moving.xyz * mix(slow, s, clod);
            at.y -= clod * 4.9 * s * s;
            float size = mix(0.5 + 2.7 * sqrt(max(t, 0.0)), mix(0.05, 0.03, wet) + 0.08 * fract(born.x * 7.3) * (1.0 - 0.5 * wet), clod);
            vec4 view = viewMatrix * vec4(at, 1.0);
            // Nobody wants a face full of it.
            vTint.a *= smoothstep(1.0, mix(4.5, 3.0, clod), -view.z);
            view.xy += position.xy * size;
            gl_Position = t < 0.0 || t > 1.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * view;
          }`,
        fragmentShader: `
          uniform float light;
          varying vec2 vAt;
          varying vec4 vTint;
          varying float vHard;
          varying vec2 vOwn;
          varying float vWet;
          float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
          float noise(vec2 p) {
            vec2 i = floor(p), f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
              mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
          }
          void main() {
            float far = length(vAt);
            float soft = 1.0 - smoothstep(0.75 * vHard + 0.1, 1.0, far);
            float bright = 1.0;
            if (vHard < 0.5) {
              // It billows: thick in some places and thin in others, and lit from above.
              float thick = 0.65 * noise(vAt * 1.9 + vOwn) + 0.35 * noise(vAt * 4.6 + vOwn * 1.7);
              soft *= smoothstep(0.12 + 0.3 * vWet, 0.72, thick + 0.4 * (1.0 - far));
              bright = mix(1.45, 0.85, vWet) + mix(0.5, 0.2, vWet) * vAt.y + 0.5 * (thick - 0.5);
            }
            gl_FragColor = vec4(vTint.rgb * light * bright, vTint.a * soft);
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
    this.owed += dt * 21 * much * work * (wet ? 1.6 : 1 - 0.8 * damp);
    for (; this.owed >= 1; this.owed--) {
      if (Math.random() < CLODS * (wet ? 2 : much)) this.throw(at, way, speed, slip, tint, wet);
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
      this.tints.setXYZW(i, this.colour.r, this.colour.g, this.colour.b, wet ? -0.34 : 0.55);
      for (const list of [this.born, this.moving, this.tints]) list.needsUpdate = true;
      this.until = Math.max(this.until, this.uniforms.now.value + seconds);
    }
  }

  /** A drill at work here: dust all round it, and `tint` out of the hole. `hard` is from 0 to 1. */
  bore(dt: number, at: Vector3, hard: number, kind: GroundKind, damp: number, tint: number): void {
    const a = Math.random() * Math.PI * 2;
    this.way.set(Math.cos(a), 0, Math.sin(a));
    this.kick(dt, at, this.way, 0, 0.75 + 0.5 * hard, kind, damp, false);
    this.chips += dt * (9 + 14 * hard);
    for (; this.chips >= 1; this.chips--) {
      const b = Math.random() * Math.PI * 2;
      this.throw(at, this.way.set(Math.cos(b), 0, Math.sin(b)), 1.2, 0.1, tint, false);
    }
  }

  /** What crumbles off a handful that somebody pulls away. */
  crumble(at: Vector3, tint: number): void {
    for (let i = 0; i < 9; i++) {
      const a = Math.random() * Math.PI * 2;
      this.throw(at, this.way.set(Math.cos(a), 0, Math.sin(a)), 0.3, -0.2, tint, false);
    }
  }

  /** One clod of whatever it is, or one drop, out behind the wheel and down again. */
  private throw(
    at: Vector3,
    way: Vector3,
    speed: number,
    slip: number,
    tint: number,
    wet: boolean,
  ): void {
    const i = this.next;
    this.next = (i + 1) % COUNT;
    const now = this.uniforms.now.value;
    const back = Math.sign(speed || 1) * (0.6 + Math.random() * 1.6 + slip * 2.4);
    const up = 1.4 + Math.random() * (1.2 + Math.min(2.2, Math.abs(speed) * 0.22) + slip);
    const seconds = up / 4.9 + 0.06;
    const aside = (Math.random() - 0.5) * (wet ? 3.2 : 1.5);
    this.born.setXYZW(i, at.x, at.y + 0.05, at.z, now);
    this.moving.setXYZW(
      i,
      way.x * -back - way.z * aside,
      up,
      way.z * -back + way.x * aside,
      -seconds,
    );
    this.colour.set(tint).multiplyScalar(wet ? 1 : 0.45 + Math.random() * 0.3);
    this.tints.setXYZW(i, this.colour.r, this.colour.g, this.colour.b, wet ? -0.7 : 0.95);
    for (const list of [this.born, this.moving, this.tints]) list.needsUpdate = true;
    this.until = Math.max(this.until, now + seconds);
  }

  update(dt: number, daylight: number): void {
    const { now, light } = this.uniforms;
    now.value += dt;
    light.value = 0.045 + 0.955 * daylight;
    this.mesh.visible = now.value < this.until;
  }

  dispose(): void {
    this.render.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
