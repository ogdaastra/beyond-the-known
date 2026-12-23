import type { BufferAttribute } from 'three';
import {
  DynamicDrawUsage,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  UniformsLib,
  UniformsUtils,
  Vector3,
  Vector4,
  type Quaternion,
} from 'three';
import type { GameServices, SkyService } from '../contracts';

/** Squares to a side of the sheet that is laid over the ground, and metres to each. */
const CELLS = 12;
/** Metres that the sheet lies over the ground, clear of what little the two disagree by. */
const CLEAR = 0.035;
/** Shadows are no longer than this many times what casts them. */
const LONGEST = 1.7;

/**
 * The dark under a craft and the shadow that it throws, on a sheet that follows the land. The
 * craft counts as a box with round corners. One draw, for something that would float without it.
 */
export class GroundShade {
  private readonly geometry: PlaneGeometry;
  private readonly mesh: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly middle = { value: new Vector3() };
  /** Forward along the ground, and which way and how far a shadow falls for each metre of height. */
  private readonly lie = { value: new Vector4(0, -1, 0, 0) };
  private readonly power = { value: 0 };
  private readonly way = new Vector3();
  private readonly metres: number;

  /** Half its width, how high it stands over the ground, and half its length. */
  constructor(
    private readonly render: Pick<GameServices['render'], 'add' | 'remove'>,
    private readonly size: readonly [half: number, tall: number, long: number],
  ) {
    this.metres = 2 * (Math.hypot(size[0], size[2]) + size[1] * LONGEST * 0.6);
    this.geometry = new PlaneGeometry(1, 1, CELLS, CELLS);
    (this.geometry.getAttribute('position') as BufferAttribute).setUsage(DynamicDrawUsage);
    this.mesh = new Mesh(
      this.geometry,
      new ShaderMaterial({
        name: 'ground-shade',
        transparent: true,
        depthWrite: false,
        fog: true,
        toneMapped: false,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
        uniforms: {
          ...UniformsUtils.clone(UniformsLib.fog),
          middle: this.middle,
          lie: this.lie,
          power: this.power,
          size: { value: new Vector3(...size) },
        },
        vertexShader: /* glsl */ `
          varying vec3 vAt;
          varying float vFar;
          void main() {
            vAt = position;
            vec4 view = viewMatrix * vec4(position, 1.0);
            vFar = -view.z;
            gl_Position = projectionMatrix * view;
          }`,
        fragmentShader: /* glsl */ `
          uniform vec3 middle, size;
          uniform vec4 lie;
          uniform float power, fogDensity;
          varying vec3 vAt;
          varying float vFar;
          float box(vec2 p, vec2 half_, float soft) {
            vec2 q = abs(p) - half_ + 0.45;
            float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.45;
            return 1.0 - smoothstep(-soft, soft, d);
          }
          void main() {
            vec2 p = vAt.xz - middle.xz;
            vec2 own = vec2(dot(p, vec2(-lie.y, lie.x)), dot(p, lie.xy));
            float over = max(0.0, middle.y - vAt.y);
            // Darkest right under it, and gone once it has left the ground.
            float under = box(own, size.xz * 0.96, 0.75) * exp(-1.4 * over);
            // Each height of it throws its own outline a little further along.
            float thrown = 0.0;
            for (int i = 0; i < 6; i++) {
              float tall = over + size.y * (0.12 + 0.88 * float(i) / 5.0);
              vec2 q = p - lie.zw * tall;
              vec2 there = vec2(dot(q, vec2(-lie.y, lie.x)), dot(q, lie.xy));
              thrown = max(thrown, box(there, size.xz, 0.12 + 0.05 * tall));
            }
            float dark = 1.0 - (1.0 - 0.7 * under) * (1.0 - power * thrown);
            float away = exp(-fogDensity * fogDensity * vFar * vFar);
            gl_FragColor = vec4(0.035, 0.03, 0.06, dark * away);
          }`,
      }),
    );
    this.mesh.name = 'ground-shade';
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    render.add(this.mesh, 'effects');
  }

  /** `at` is where the craft meets the ground. */
  update(
    at: Vector3,
    turn: Quaternion,
    sky: Pick<SkyService, 'sun' | 'daylight' | 'cloud'> | null | undefined,
    ground: (x: number, z: number, below: number) => number | null,
  ): void {
    const { way, metres, geometry } = this;
    way.set(0, 0, -1).applyQuaternion(turn);
    const flat = Math.hypot(way.x, way.z) || 1;
    const [x, height, z] = sky?.sun ?? [0, 1, 0];
    // The same light that falls on everything else is kept off the horizon like this.
    const up = height + 0.361 * (1 - height);
    const long = Math.min(LONGEST, Math.hypot(x, z) / Math.max(0.05, up)) / (Math.hypot(x, z) || 1);
    this.lie.value.set(way.x / flat, way.z / flat, -x * long, -z * long);
    this.power.value = 0.62 * (sky?.daylight ?? 1) * (1 - 0.6 * (sky?.cloud ?? 0));
    this.middle.value.copy(at);
    // Half of the sheet goes where the shadow does.
    const shift = this.size[1] * 0.5;
    const position = geometry.getAttribute('position');
    for (let i = 0; i < position.count; i++) {
      const px = at.x + this.lie.value.z * shift + ((i % (CELLS + 1)) / CELLS - 0.5) * metres;
      const pz =
        at.z + this.lie.value.w * shift + (Math.floor(i / (CELLS + 1)) / CELLS - 0.5) * metres;
      position.setXYZ(i, px, (ground(px, pz, at.y + 1.5) ?? at.y) + CLEAR, pz);
    }
    position.needsUpdate = true;
    this.mesh.visible = true;
  }
  hide(): void {
    this.mesh.visible = false;
  }

  dispose(): void {
    this.render.remove(this.mesh);
    this.geometry.dispose();
    this.mesh.material.dispose();
  }
}
