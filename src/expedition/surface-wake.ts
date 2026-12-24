import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  DynamicDrawUsage,
  Mesh,
  ShaderMaterial,
  UniformsLib,
  UniformsUtils,
  type Vector3,
} from 'three';
import type { GameServices } from '../contracts';

/** Places along the track that are remembered, and columns across it. */
const ROWS = 56;
const ACROSS = [-1, -0.8, -0.35, 0.35, 0.8, 1] as const;
/** Metres over the water, so that the two do not fight for the same place. */
const CLEAR = 0.025;

export interface WakeSize {
  /** Metres across right behind the craft, and how fast that grows, each second. */
  readonly wide: number;
  readonly spread: number;
  /** Seconds until the water has forgotten it. */
  readonly life: number;
  /** Metres a second at which it is as white as it gets. */
  readonly full: number;
}

interface Mark {
  x: number;
  z: number;
  /** Unit vector ahead when it passed here. */
  ax: number;
  az: number;
  born: number;
  power: number;
}

/** The white water behind a craft on the surface of the sea: a strip that widens and fades. */
export class SurfaceWake {
  private readonly marks: Mark[] = Array.from({ length: ROWS }, () => ({
    x: 0,
    z: 0,
    ax: 0,
    az: -1,
    born: -1e3,
    power: 0,
  }));
  /** The newest mark is here, and older ones follow it round. It moves along with the craft. */
  private first = 0;
  private readonly place: BufferAttribute;
  /** Across from -1 to 1, seconds since it passed, and how hard it was going. */
  private readonly look: BufferAttribute;
  private readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly now = { value: 0 };
  private readonly light = { value: 1 };
  private level = 0;
  private until = 0;

  constructor(
    private readonly render: Pick<GameServices['render'], 'add' | 'remove'>,
    private readonly size: WakeSize,
  ) {
    const count = ROWS * ACROSS.length;
    const geometry = new BufferGeometry();
    this.place = new BufferAttribute(new Float32Array(count * 3), 3).setUsage(DynamicDrawUsage);
    this.look = new BufferAttribute(new Float32Array(count * 3), 3).setUsage(DynamicDrawUsage);
    geometry.setAttribute('position', this.place);
    geometry.setAttribute('look', this.look);
    const index: number[] = [];
    for (let row = 0; row + 1 < ROWS; row++)
      for (let column = 0; column + 1 < ACROSS.length; column++) {
        const a = row * ACROSS.length + column;
        const b = a + ACROSS.length;
        index.push(a, a + 1, b, a + 1, b + 1, b);
      }
    geometry.setIndex(index);
    this.mesh = new Mesh(
      geometry,
      new ShaderMaterial({
        name: 'surface-wake',
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        fog: true,
        uniforms: {
          ...UniformsUtils.clone(UniformsLib.fog),
          now: this.now,
          light: this.light,
          life: { value: size.life },
        },
        vertexShader: /* glsl */ `
          attribute vec3 look;
          varying vec3 vLook;
          varying vec2 vAt;
          varying float vFar;
          void main() {
            vLook = look;
            vAt = position.xz;
            vec4 view = viewMatrix * vec4(position, 1.0);
            vFar = -view.z;
            gl_Position = projectionMatrix * view;
          }`,
        fragmentShader: /* glsl */ `
          uniform float now, light, life, fogDensity;
          varying vec3 vLook;
          varying vec2 vAt;
          varying float vFar;
          float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
          float noise(vec2 p) {
            vec2 i = floor(p), f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
              mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
          }
          void main() {
            float side = abs(vLook.x);
            float age = vLook.y / life;
            // Two crests that run apart, and water churned white between them for a while.
            float crest = smoothstep(0.62, 0.9, side) * (1.0 - smoothstep(0.93, 1.0, side));
            float churn = (1.0 - smoothstep(0.2, 0.75, side)) * exp(-3.2 * age);
            vec2 p = vAt + 0.12 * vec2(sin(now * 1.3 + vAt.y), cos(now * 1.1 + vAt.x));
            p = mat2(0.8, 0.6, -0.6, 0.8) * p;
            float grain = 0.42 * noise(p * 1.9) + 0.33 * noise(p * 5.3 + 3.0) + 0.25 * noise(p * 13.7);
            float much = (0.75 * crest * (1.0 - age) + churn) * vLook.z;
            float foam = smoothstep(0.74 - 0.5 * much, 0.98 - 0.4 * much, grain) * min(1.0, 2.0 * much);
            float shown = foam * smoothstep(1.0, 0.7, age) * exp(-fogDensity * fogDensity * vFar * vFar);
            gl_FragColor = vec4(vec3(0.93, 0.98, 1.0) * light, 0.82 * shown);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    );
    this.mesh.name = 'surface-wake';
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    render.add(this.mesh, 'effects');
  }

  /**
   * `stern` is where the craft leaves the water and `ahead` its unit vector along it. `level` is
   * the height of the surface there, or null while the craft is not on it.
   */
  update(
    dt: number,
    stern: Vector3,
    ahead: Vector3,
    speed: number,
    level: number | null,
    daylight: number,
  ): void {
    const { marks, now, size } = this;
    now.value += dt;
    this.light.value = 0.12 + 0.95 * daylight;
    const afloat = level !== null;
    if (afloat) this.level = level;
    const power = afloat ? Math.min(1, Math.max(0, speed - 0.4) / size.full) : 0;
    let head = marks[this.first];
    if (!head) return;
    const last = marks[(this.first + 1) % ROWS];
    // The strip is drawn out by its newest mark, and a new one is set down every so often.
    const run = last ? Math.hypot(stern.x - last.x, stern.z - last.z) : 0;
    const apart = Math.max(size.wide * 0.25, (speed * size.life) / (ROWS - 4));
    if (run > size.wide * 6) for (const mark of marks) mark.power = 0;
    if (run > apart) {
      this.first = (this.first + ROWS - 1) % ROWS;
      head = marks[this.first] ?? head;
    }
    head.x = stern.x;
    head.z = stern.z;
    const flat = Math.hypot(ahead.x, ahead.z) || 1;
    head.ax = ahead.x / flat;
    head.az = ahead.z / flat;
    head.born = now.value;
    head.power = power;
    if (power > 0) this.until = now.value + size.life;
    this.mesh.visible = now.value < this.until;
    if (!this.mesh.visible) return;
    for (let row = 0; row < ROWS; row++) {
      const mark = marks[(this.first + row) % ROWS];
      if (!mark) continue;
      const age = Math.min(size.life, now.value - mark.born);
      const half = size.wide / 2 + size.spread * age * (0.4 + 0.6 * mark.power);
      for (const [column, across] of ACROSS.entries()) {
        const i = row * ACROSS.length + column;
        this.place.setXYZ(
          i,
          mark.x - mark.az * across * half,
          this.level + CLEAR,
          mark.z + mark.ax * across * half,
        );
        this.look.setXYZ(i, across, age, mark.power);
      }
    }
    this.place.needsUpdate = this.look.needsUpdate = true;
  }

  dispose(): void {
    this.render.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
