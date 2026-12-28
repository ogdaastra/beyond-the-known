import {
  BufferAttribute,
  Color,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  ShaderMaterial,
  type Vector3,
} from 'three';
import type { GameServices } from '../contracts';

const COUNT = 420;

/** What is thrown up in one go, in metres and metres a second. */
export interface Spill {
  readonly colour: number;
  /** Grains that fly and fall, how big they are, and how far to either side they start. */
  readonly grains: number;
  readonly size: number;
  readonly wide: number;
  /** How fast they go up, and out to the sides. */
  readonly up: number;
  readonly out: number;
  /** Clouds of what is too fine to fall, and how thick they are, from 0 to 1. */
  readonly clouds?: number;
  readonly thick?: number;
}

/**
 * Sand that runs off a hand, salt and crumbs of clay that fly, and the fine stuff that hangs in the
 * air for a moment and in the water for a good deal longer. One draw, worked out on the card.
 */
export class Grit {
  private readonly born = this.list(4);
  private readonly moving = this.list(4);
  private readonly tints = this.list(4);
  /** The height at which it comes to rest, how wide it is, and whether it is wet or a cloud. */
  private readonly ways = this.list(4);
  private readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly uniforms = { now: { value: 0 }, light: { value: new Color(0.8, 0.8, 0.8) } };
  private readonly colour = new Color();
  private next = 0;
  private until = 0;

  constructor(private readonly render: Pick<GameServices['render'], 'add' | 'remove'>) {
    const geometry = new InstancedBufferGeometry();
    geometry.setAttribute(
      'position',
      new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3),
    );
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    this.born.array.fill(-99);
    geometry.setAttribute('born', this.born);
    geometry.setAttribute('moving', this.moving);
    geometry.setAttribute('tint', this.tints);
    geometry.setAttribute('way', this.ways);
    geometry.instanceCount = COUNT;
    this.mesh = new Mesh(
      geometry,
      new ShaderMaterial({
        name: 'grit',
        uniforms: this.uniforms,
        transparent: true,
        depthWrite: false,
        vertexShader: /* glsl */ `
          attribute vec4 born;   // Where, and when.
          attribute vec4 moving; // Which way, and for how long.
          attribute vec4 tint;
          attribute vec4 way;    // Where it lands, how big, whether wet, whether a cloud.
          uniform float now;
          varying vec2 vAt;
          varying vec4 vTint;
          varying vec2 vOwn;
          varying float vCloud;
          void main() {
            float s = now - born.w;
            float t = s / moving.w;
            vAt = position.xy;
            vCloud = way.w;
            vOwn = born.xz * 3.7 + born.w * 5.0;
            float wet = way.z;
            // Water holds a grain back until it only sinks.
            float hold = mix(mix(0.5, 7.0, wet), mix(2.6, 2.2, wet), way.w);
            float pull = mix(mix(9.8, 1.7, wet), mix(0.12, 0.03, wet), way.w);
            float slow = (1.0 - exp(-hold * s)) / hold;
            vec3 at = born.xyz + moving.xyz * slow;
            at.y -= pull / hold * (s - slow);
            at.y = max(at.y, way.x + way.y * mix(0.4, 0.8, way.w));
            float size = way.y * mix(1.0, 0.45 + 1.7 * sqrt(max(t, 0.0)), way.w);
            vec4 view = viewMatrix * vec4(at, 1.0);
            float seen = mix(1.0 - smoothstep(0.75, 1.0, t),
              smoothstep(0.0, 0.1, t) * (1.0 - t) * (1.0 - t), way.w);
            // Nobody wants a face full of it.
            vTint = vec4(tint.rgb, tint.a * seen * smoothstep(0.12, mix(0.2, 0.6, way.w), -view.z));
            view.xy += position.xy * size;
            gl_Position = t < 0.0 || t > 1.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * view;
          }`,
        fragmentShader: /* glsl */ `
          uniform vec3 light;
          varying vec2 vAt;
          varying vec4 vTint;
          varying vec2 vOwn;
          varying float vCloud;
          float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
          float noise(vec2 p) {
            vec2 i = floor(p), f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
              mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
          }
          void main() {
            float far = length(vAt);
            float soft;
            float bright;
            if (vCloud > 0.5) {
              float thick = 0.65 * noise(vAt * 1.7 + vOwn) + 0.35 * noise(vAt * 4.1 + vOwn * 1.7);
              soft = (1.0 - smoothstep(0.05, 1.0, far)) * smoothstep(0.1, 0.75, thick + 0.35 * (1.0 - far));
              bright = 1.0 + 0.18 * vAt.y + 0.3 * (thick - 0.5);
            } else {
              // An angular grain, lit from above.
              vec2 p = abs(vec2(vAt.x + 0.4 * vAt.y, vAt.y - 0.3 * vAt.x));
              soft = 1.0 - smoothstep(0.72, 0.95, max(p.x + 0.4 * p.y, p.y));
              bright = 0.86 + 0.34 * vAt.y;
            }
            gl_FragColor = vec4(vTint.rgb * light * bright, vTint.a * soft);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    );
    this.mesh.name = 'grit';
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    render.add(this.mesh, 'effects');
  }

  private list(each: number): InstancedBufferAttribute {
    return new InstancedBufferAttribute(new Float32Array(COUNT * each), each);
  }

  /** Throw some up from here. It comes to rest at the height `floor`. */
  spill(at: Vector3, floor: number, wet: boolean, what: Spill): void {
    const { grains, size, wide, up, out, clouds = 0, thick = 0.4 } = what;
    const roll = (from: number, to: number) => from + (to - from) * Math.random();
    for (let i = 0; i < grains + clouds; i++) {
      const cloud = i >= grains;
      const [turn, far] = [roll(0, 2 * Math.PI), Math.sqrt(Math.random())];
      const [x, z] = [Math.cos(turn) * far, Math.sin(turn) * far];
      const fast = cloud ? 0.5 : roll(0.35, 1);
      const seconds = cloud
        ? wet
          ? roll(2.6, 4.6)
          : roll(0.9, 1.7)
        : wet
          ? roll(1.2, 2.4)
          : roll(0.6, 1.1);
      this.put(
        [at.x + x * wide, at.y + (cloud ? 0 : roll(-0.3, 0.3) * wide), at.z + z * wide],
        [
          x * out * fast * (wet && !cloud ? 2 : 1),
          up * roll(0.4, 1) * (cloud ? 0.4 : wet ? 1.6 : 1),
          z * out * fast * (wet && !cloud ? 2 : 1),
        ],
        seconds,
        [floor, cloud ? roll(0.09, 0.17) : size * roll(0.55, 1.3), Number(wet), Number(cloud)],
        this.colour.set(what.colour).multiplyScalar(roll(0.82, 1.1)),
        cloud ? thick * (wet ? 1 : 0.6) : 1,
      );
    }
  }

  private put(
    at: readonly [number, number, number],
    goes: readonly [number, number, number],
    seconds: number,
    way: readonly [number, number, number, number],
    { r, g, b }: Color,
    alpha: number,
  ): void {
    const i = this.next;
    this.next = (i + 1) % COUNT;
    const now = this.uniforms.now.value;
    this.born.setXYZW(i, ...at, now);
    this.moving.setXYZW(i, ...goes, seconds);
    this.ways.setXYZW(i, ...way);
    this.tints.setXYZW(i, r, g, b, alpha);
    for (const list of [this.born, this.moving, this.ways, this.tints]) list.needsUpdate = true;
    this.until = Math.max(this.until, now + seconds);
  }

  update(dt: number, light: Color | undefined): void {
    const { uniforms, mesh } = this;
    uniforms.now.value += dt;
    if (light) uniforms.light.value.copy(light);
    mesh.visible = uniforms.now.value < this.until;
  }

  dispose(): void {
    this.render.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
