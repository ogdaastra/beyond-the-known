import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Mesh,
  ShaderMaterial,
  Vector3,
} from 'three';

const MANY = 900;

/** What the water does in this frame, in the space of the hands. */
export interface Flow {
  readonly nozzle: Vector3;
  readonly way: Vector3;
  /** Metres to what it hits, and how fast that place goes over it. */
  readonly far: number;
  readonly drift: Vector3;
  /** What the light is like, and how much silt runs off with it. */
  readonly light: Color | undefined;
  readonly mud: readonly [number, number, number];
  readonly dirt: number;
}

/**
 * Fresh water out of a hand shower: fine jets as far as the suit, a spray where they hit it, and
 * drops that run off below, in the colour of what they take along.
 */
export class RinseWater {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly uniforms = {
    time: { value: 0 },
    begun: { value: 1e6 },
    ended: { value: 1e6 },
    nozzle: { value: new Vector3() },
    way: { value: new Vector3(0, -1, 0) },
    drift: { value: new Vector3() },
    far: { value: 0.2 },
    tint: { value: new Color(0.8, 0.86, 0.9) },
    mud: { value: new Color() },
    dirt: { value: 0 },
  };

  constructor() {
    const geometry = new BufferGeometry();
    const [corner, luck, index]: [number[], number[], number[]] = [[], [], []];
    let seed = 11;
    const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < MANY; i++) {
      const own = [next(), next(), next(), i / MANY];
      for (const [x, y] of [
        [-1, 0],
        [1, 0],
        [1, 1],
        [-1, 1],
      ] as const) {
        corner.push(x, y, 0);
        luck.push(...own);
      }
      const n = i * 4;
      index.push(n, n + 1, n + 2, n, n + 2, n + 3);
    }
    geometry.setAttribute('position', new Float32BufferAttribute(corner, 3));
    geometry.setAttribute('luck', new Float32BufferAttribute(luck, 4));
    geometry.setIndex(index);
    const material = new ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      vertexShader: `
        attribute vec4 luck;
        uniform float time, begun, ended, far;
        uniform vec3 nozzle, way, drift;
        varying vec3 look;
        varying float dirty;
        const vec3 DOWN = vec3(0.0, -9.8, 0.0);
        void main() {
          // Two in five are jets, two in five spray, and the rest runs off.
          float kind = luck.w < 0.4 ? 0.0 : luck.w < 0.78 ? 1.0 : 2.0;
          float lasts = kind < 0.5 ? far / 4.2 : kind < 1.5 ? 0.1 + 0.16 * luck.y : 0.38;
          float late = kind < 0.5 ? 0.0 : far / 4.2;
          float phase = time / lasts + luck.x * 17.0;
          float age = fract(phase) * lasts;
          float turned = floor(phase);
          float born = time - age - late;
          vec2 chance = fract(sin(vec2(turned * 12.99 + luck.y * 78.2, turned * 39.3 + luck.z * 11.1)) * 43758.5);
          float round_ = chance.x * 6.2832;
          vec3 aside = normalize(cross(way, vec3(0.13, 0.9, 0.3)));
          vec3 over = cross(aside, way);
          vec3 off = (aside * cos(round_) + over * sin(round_)) * sqrt(chance.y);
          vec3 speed, at;
          if (kind < 0.5) {
            speed = (way + off * 0.09) * 4.2;
            at = nozzle + off * 0.021 + speed * age;
          } else {
            vec3 hit = nozzle + way * far + off * (0.021 + 0.09 * far) - drift * age;
            if (kind < 1.5) {
              speed = -way * (0.2 + 0.5 * luck.z) + off * (0.9 + 0.7 * luck.y) + vec3(0.0, 0.35, 0.0) + DOWN * age;
              at = hit + (speed - DOWN * age * 0.5) * age;
            } else {
              // It goes round the arm first, and falls from the lowest part of that.
              float falls = max(0.0, age - 0.09);
              at = hit + vec3(0.0, -0.05 * min(1.0, age / 0.09), 0.0) + way * 0.03 + DOWN * 0.5 * falls * falls;
              speed = vec3(0.0, -0.4, 0.0) + DOWN * falls;
            }
          }
          vec4 seen = modelViewMatrix * vec4(at, 1.0);
          vec4 goes = modelViewMatrix * vec4(speed, 0.0);
          float width = kind < 0.5 ? 0.0007 : kind < 1.5 ? 0.0006 + 0.0008 * luck.z : 0.0015;
          float tail = kind < 0.5 ? 0.011 : 0.009;
          vec3 across = normalize(cross(goes.xyz, seen.xyz) + vec3(0.00001));
          seen.xyz += across * position.x * width - goes.xyz * tail * position.y;
          seen.xyz += normalize(goes.xyz + vec3(0.00001)) * width * (1.0 - 2.0 * position.y);
          gl_Position = projectionMatrix * seen;
          if (born < begun || born > ended) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          float strong = kind < 0.5 ? 0.5 : kind < 1.5 ? 0.6 * (1.0 - age / lasts) : 0.8;
          look = vec3(position.x, position.y, strong * (0.5 + 0.5 * luck.z));
          dirty = kind < 0.5 ? 0.0 : kind < 1.5 ? 0.7 : 1.0;
        }`,
      fragmentShader: `
        uniform vec3 tint, mud;
        uniform float dirt;
        varying vec3 look;
        varying float dirty;
        void main() {
          float edge = 1.0 - look.x * look.x;
          float much = look.z * edge * (1.0 - 0.75 * look.y);
          float soiled = clamp(dirt * dirty * 1.6, 0.0, 0.92);
          // Each is a little lens: bright on one side, and dark on the other.
          vec3 clear = tint * mix(0.42, 1.12, smoothstep(-0.7, 0.5, look.x));
          gl_FragColor = vec4(mix(clear, mud, soiled), min(1.0, much * (1.0 + 0.5 * soiled)));
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new Mesh(geometry, material);
    this.mesh.name = 'rinse-water';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 30;
    this.mesh.visible = false;
  }

  on(): void {
    this.uniforms.begun.value = this.uniforms.time.value;
    this.uniforms.ended.value = 1e6;
  }
  off(): void {
    this.uniforms.ended.value = Math.min(this.uniforms.ended.value, this.uniforms.time.value);
  }
  get running(): boolean {
    const { begun, ended, time } = this.uniforms;
    return begun.value <= time.value && ended.value > time.value;
  }

  update(dt: number, flow: Flow | null): void {
    const { uniforms, mesh } = this;
    uniforms.time.value += dt;
    mesh.visible =
      uniforms.begun.value <= uniforms.time.value &&
      uniforms.time.value < uniforms.ended.value + 0.7;
    if (!mesh.visible) {
      // It starts again from nothing, so that the numbers never get large.
      if (uniforms.ended.value < 1e6) {
        uniforms.time.value = 0;
        uniforms.begun.value = uniforms.ended.value = 1e6;
      }
      return;
    }
    if (!flow) return;
    uniforms.nozzle.value.copy(flow.nozzle);
    uniforms.way.value.copy(flow.way);
    uniforms.drift.value.copy(flow.drift);
    uniforms.far.value += (flow.far - uniforms.far.value) * (1 - Math.exp(-24 * dt));
    if (flow.light) uniforms.tint.value.copy(flow.light).multiplyScalar(0.95);
    uniforms.mud.value
      .setRGB(...flow.mud)
      .multiply(uniforms.tint.value)
      .multiplyScalar(0.8);
    uniforms.dirt.value = flow.dirt;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
