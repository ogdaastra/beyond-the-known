import {
  BufferAttribute,
  BufferGeometry,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  ShaderMaterial,
  UniformsLib,
  UniformsUtils,
} from 'three';
import type { GameServices, Vec3 } from '../contracts';
import { OVERHEAD, type Land } from './land';

/** Shadows are written afresh every frame. Prints stay until the weather or the sea has them. */
const SHADOWS = 56;
/** Prints set hard in old mud. No weather takes those. */
const SET = 60;
const FIRST = SHADOWS + SET;
const COUNT = FIRST + 120;

/** A layer that lies on the ground, just over it, and darkens or brightens what is there. */
const onGround = (name: string) => ({
  name,
  transparent: true,
  depthWrite: false,
  fog: true,
  polygonOffset: true,
  polygonOffsetFactor: -2,
  polygonOffsetUnits: -4,
});

const veil = /* glsl */ `
  #ifdef FOG_EXP2
    uniform float fogDensity;
  #endif
  float seen(float away) {
    #ifdef FOG_EXP2
      return exp(-fogDensity * fogDensity * away * away);
    #else
      return 1.0;
    #endif
  }
`;

/** Soft shadows under everything that has a shape of its own, and footprints. One draw. */
export class Marks {
  private readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  /** Where, and which way round. */
  private readonly place = new InstancedBufferAttribute(new Float32Array(COUNT * 4), 4);
  /** How the ground slopes there, then its length and width. A width below 0 is a print. */
  private readonly look = new InstancedBufferAttribute(new Float32Array(COUNT * 4), 4);
  /** How dark it is, when it was made, and how long it lasts. */
  private readonly age = new InstancedBufferAttribute(new Float32Array(COUNT * 3), 3);
  private readonly time = { value: 0 };
  private next = FIRST;
  private set = SHADOWS;
  private shown = 0;
  private last = 0;
  private dirty = true;

  constructor(private readonly render: Pick<GameServices['render'], 'add' | 'remove'>) {
    const geometry = new InstancedBufferGeometry();
    geometry.setAttribute(
      'position',
      new BufferAttribute(new Float32Array([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1]), 3),
    );
    geometry.setIndex([0, 2, 1, 0, 3, 2]);
    for (const [name, own] of [
      ['place', this.place],
      ['look', this.look],
      ['age', this.age],
    ] as const) {
      own.setUsage(DynamicDrawUsage);
      geometry.setAttribute(name, own);
    }
    geometry.instanceCount = COUNT;
    this.mesh = new Mesh(
      geometry,
      new ShaderMaterial({
        ...onGround('land-marks'),
        uniforms: { ...UniformsUtils.clone(UniformsLib.fog), time: this.time },
        vertexShader: /* glsl */ `
          attribute vec4 place, look;
          attribute vec3 age;
          uniform float time;
          varying vec2 at;
          varying float dark, away, kind;
          void main() {
            at = position.xz;
            kind = step(look.w, 0.0);
            float gone = age.z > 0.0 ? (time - age.y) / age.z : 0.0;
            dark = age.x * clamp((1.0 - gone) * 3.0, 0.0, 1.0);
            float c = cos(place.w), s = sin(place.w);
            vec2 flatly = at * vec2(abs(look.w), look.z);
            vec3 p = vec3(flatly.x * c + flatly.y * s, 0.0, flatly.y * c - flatly.x * s);
            p.y = p.x * look.x + p.z * look.y + 0.018;
            vec4 view = viewMatrix * vec4(place.xyz + p, 1.0);
            away = -view.z;
            gl_Position = dark > 0.004 ? projectionMatrix * view : vec4(2.0, 2.0, 2.0, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          varying vec2 at;
          varying float dark, away, kind;
          ${veil}
          // One toe: a long drop, narrow at the heel.
          float toe(vec2 p, float turn) {
            float c = cos(turn), s = sin(turn);
            p = vec2(p.x * c - p.y * s, p.x * s + p.y * c);
            float t = clamp(p.y / 0.78, 0.0, 1.0);
            return length(p - vec2(0.0, t * 0.78)) - mix(0.08, 0.15, t);
          }
          void main() {
            float ink;
            vec3 tone = vec3(0.0);
            if (kind > 0.5) {
              float d = min(toe(at, 0.0), min(toe(at, 2.0944), toe(at, -2.0944)));
              float dent = smoothstep(0.03, -0.07, d);
              // Sand pushed up round the edge of it catches the light.
              float lip = smoothstep(0.13, 0.05, d) * (1.0 - dent) * smoothstep(-0.7, 0.9, at.x + at.y);
              ink = 0.62 * dent + 0.3 * lip;
              tone = mix(vec3(0.015, 0.013, 0.012), vec3(0.62, 0.55, 0.43), lip / max(0.001, dent + lip));
            } else {
              float r = dot(at, at);
              ink = max(0.0, 1.0 - r);
              ink *= ink;
            }
            ink *= dark * seen(away);
            if (ink < 0.004) discard;
            gl_FragColor = vec4(tone, ink);
            #include <colorspace_fragment>
          }
        `,
      }),
    );
    this.mesh.name = 'land-marks';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    render.add(this.mesh, 'world');
  }

  private write(i: number, land: Land, at: Vec3, turn: number, long: number, wide: number) {
    const roof = at[1] + OVERHEAD;
    const y = land.floor(at[0], at[2], roof);
    if (y === null) return false;
    const reach = Math.max(0.12, long * 0.7);
    const slope = (dx: number, dz: number) => {
      const a = land.floor(at[0] + dx * reach, at[2] + dz * reach, roof) ?? y;
      const b = land.floor(at[0] - dx * reach, at[2] - dz * reach, roof) ?? y;
      return (a - b) / (2 * reach);
    };
    this.place.setXYZW(i, at[0], y, at[2], turn);
    this.look.setXYZW(i, slope(1, 0), slope(0, 1), long, wide);
    return true;
  }

  /** For this frame only. */
  shadow(land: Land, at: Vec3, turn: number, long: number, wide: number, dark: number): void {
    const i = this.shown;
    if (i >= SHADOWS || dark < 0.01 || !this.write(i, land, at, turn, long, wide)) return;
    this.age.setXYZ(i, dark, 0, 0);
    this.shown++;
  }

  /** A foot was here. It lasts for `life` seconds, or for good when that is 0. */
  print(land: Land, at: Vec3, turn: number, size: number, life: number): void {
    const i = life ? this.next : this.set;
    if (!life && i >= FIRST) return;
    if (!this.write(i, land, at, turn, size, -size)) return;
    if (life) this.next = i + 1 < COUNT ? i + 1 : FIRST;
    else this.set++;
    this.age.setXYZ(i, life ? 1 : 0.8, this.time.value, life);
    this.dirty = true;
  }

  /** Rain washes out what it falls on. */
  update(dt: number, wet: number): void {
    this.time.value += dt * (1 + 5 * wet);
    for (let i = this.shown; i < this.last; i++) this.age.setX(i, 0);
    const lit = Math.max(this.shown, this.last);
    this.last = this.shown;
    this.shown = 0;
    if (!this.dirty && !lit) return;
    for (const own of [this.place, this.look, this.age]) {
      own.clearUpdateRanges();
      if (!this.dirty) own.addUpdateRange(0, lit * own.itemSize);
      own.needsUpdate = true;
    }
    this.dirty = false;
  }

  dispose(): void {
    this.render.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

/** Half the width of a worn line, in metres. */
const WORN = 0.062;

/** The lines that slow feet have polished into rock. Faint when dry, and silver in the rain. */
export class Lines {
  readonly wet = { value: 0 };
  private readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;

  constructor(
    private readonly render: Pick<GameServices['render'], 'add' | 'remove'>,
    lines: readonly (readonly Vec3[])[],
  ) {
    const points: number[] = [];
    const across: number[] = [];
    const faces: number[] = [];
    for (const line of lines) {
      const first = points.length / 3;
      const n = line.length;
      let far = 0;
      for (let i = 0; i <= n; i++) {
        const p = line[i % n] ?? [0, 0, 0];
        const a = line[(i + n - 1) % n] ?? p;
        const b = line[(i + 1) % n] ?? p;
        const dx = b[0] - a[0];
        const dz = b[2] - a[2];
        const long = Math.max(1e-4, Math.hypot(dx, dz));
        for (const side of [-1, 1]) {
          points.push(
            p[0] + (dz / long) * WORN * side,
            p[1] + 0.012,
            p[2] - (dx / long) * WORN * side,
          );
          across.push(side, far);
        }
        far += Math.hypot(b[0] - p[0], b[2] - p[2]);
        if (i < n) {
          const o = first + i * 2;
          faces.push(o, o + 1, o + 3, o, o + 3, o + 2);
        }
      }
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(points), 3));
    geometry.setAttribute('across', new BufferAttribute(new Float32Array(across), 2));
    geometry.setIndex(faces);
    geometry.computeBoundingSphere();
    this.mesh = new Mesh(
      geometry,
      new ShaderMaterial({
        ...onGround('land-lines'),
        side: 2,
        uniforms: {
          ...UniformsUtils.clone(UniformsLib.fog),
          wet: this.wet,
          light: { value: 1 },
        },
        vertexShader: /* glsl */ `
          attribute vec2 across;
          varying vec2 at;
          varying float away;
          varying vec3 look;
          void main() {
            at = across;
            vec4 world = modelMatrix * vec4(position, 1.0);
            look = world.xyz - cameraPosition;
            vec4 view = viewMatrix * world;
            away = -view.z;
            gl_Position = projectionMatrix * view;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float wet, light;
          varying vec2 at;
          varying float away;
          varying vec3 look;
          ${veil}
          void main() {
            float side = abs(at.x);
            // Ripples as fine as a fingerprint, each one laid by a single pass.
            float grain = 0.8 + 0.2 * sin(at.y * 130.0 + 5.0 * at.x * at.x);
            float worn = 0.82 + 0.18 * sin(at.y * 2.3) * sin(at.y * 0.9 + 1.0);
            // It shines most when seen along the ground, as anything polished does.
            float low = pow(1.0 - clamp(-normalize(look).y, 0.0, 1.0), 2.0);
            float bright = (1.0 - smoothstep(0.42, 0.66, side)) * grain * worn
              * mix(0.62 + 0.25 * low, 0.85 + 0.15 * low, wet);
            // The groove is deeper than the rock on either side of it, so its edges are in shade.
            float dim = smoothstep(0.4, 0.7, side) * (1.0 - smoothstep(0.72, 1.0, side)) * 0.42;
            float ink = clamp(bright + dim, 0.0, 0.95) * seen(away);
            if (ink < 0.004) discard;
            vec3 silver = mix(vec3(0.66, 0.72, 0.74), vec3(0.78, 0.92, 0.95), wet);
            vec3 tone = mix(vec3(0.1, 0.08, 0.07), silver, bright / max(0.001, bright + dim)) * light;
            gl_FragColor = vec4(tone, ink);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }
        `,
      }),
    );
    this.mesh.name = 'land-lines';
    this.mesh.renderOrder = 1;
    render.add(this.mesh, 'world');
  }

  /** `day` is how much light there is to shine with. */
  update(wet: number, day: number): void {
    this.wet.value = wet;
    const { light } = this.mesh.material.uniforms;
    if (light) light.value = 0.06 + 0.94 * day;
  }

  dispose(): void {
    this.render.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
