import {
  AdditiveBlending,
  DoubleSide,
  Mesh,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
  Vector4,
} from 'three';
import { DIALS, EYE, GLASS } from './places';

/** Cracks that it can have at once. */
export const CRACKS = 4;
/** Rings that it can have on it. The oldest goes when there is a new one. */
export const MARKS = 14;

/**
 * Two hands' breadth of glass with the whole sea on it. What shows of it is what it reflects: the
 * dials in front of whoever sits in it, the lamp, the sky, and every crack that it has got.
 */
export class Glass {
  private readonly uniforms = {
    /** How bright the dials are, the light that comes back from the water, and that of the day. */
    dials: { value: 1 },
    lamp: { value: new Vector3() },
    lampAt: { value: new Vector3(0, 0, -1) },
    day: { value: new Vector3() },
    /** Which way the seat has turned, and the eye of whoever looks. */
    turned: { value: 0 },
    cracks: { value: Array.from({ length: CRACKS }, () => new Vector4()) },
    marks: { value: Array.from({ length: MARKS }, () => new Vector4()) },
    /** Breath on the inside of it, and seconds. */
    mist: { value: 0 },
    now: { value: 0 },
  };
  readonly mesh = new Mesh(
    new SphereGeometry(GLASS, 48, 32),
    new ShaderMaterial({
      uniforms: this.uniforms,
      ...{ transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide },
      vertexShader: `
        varying vec3 vOn;
        varying vec3 vFrom;
        void main() {
          vOn = position;
          vFrom = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform float dials;
        uniform vec3 lamp;
        uniform vec3 lampAt;
        uniform vec3 day;
        uniform float turned;
        uniform vec4 cracks[${String(CRACKS)}];
        uniform vec4 marks[${String(MARKS)}];
        uniform float mist;
        uniform float now;
        varying vec3 vOn;
        varying vec3 vFrom;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
        float soft(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f *= f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
        }
        // Lines out from where it was hit, and a few round it, none of them quite straight.
        float crack(vec3 p, vec4 c) {
          float far = distance(p, c.xyz);
          float wide = 0.62 * c.w;
          if (c.w < 0.01 || far > wide) return 0.0;
          vec3 side = normalize(cross(c.xyz, vec3(0.13, 1.0, 0.07)));
          vec3 up = cross(side, c.xyz);
          vec2 q = vec2(dot(p, side), dot(p, up));
          float a = atan(q.y, q.x) * 1.9099 + 0.22 * soft(q * 9.0) + 0.1 * soft(q * 31.0);
          float ray = floor(a), of = fract(a) - 0.5;
          float reach = wide * (0.35 + 0.65 * hash(vec2(ray, c.x * 7.0)));
          float thin = 0.0032 / (0.004 + abs(of) * far) * 0.5;
          float line = smoothstep(0.6, 2.2, thin) * step(far, reach) * (1.0 - 0.6 * far / reach);
          float ring = abs(fract(far * 7.0 + 0.6 * soft(vec2(a * 1.4, 3.0))) - 0.5);
          line += 0.5 * smoothstep(0.035, 0.0, ring) * step(far, wide * 0.55) * step(0.45, hash(vec2(ray, floor(far * 7.0))));
          return line + 0.7 * smoothstep(0.05, 0.0, far) * c.w;
        }
        void main() {
          vec3 p = normalize(vOn);
          vec3 look = normalize(vOn - vFrom);
          float along = abs(dot(look, p));
          float bends = 0.04 + 0.96 * pow(1.0 - along, 5.0);
          vec3 back = reflect(look, p);
          float c = cos(turned), s = sin(turned);
          vec3 seen = vec3(0.0);
          // The dials, small and upside down, wherever the glass throws them back.
          ${DIALS.map(
            ({ at }) => `{
              vec3 d = vec3(${at.map((x) => x.toFixed(3)).join()});
              vec3 there = vec3(c * d.x + s * d.z, d.y, c * d.z - s * d.x) - vOn;
              float ahead = dot(there, back);
              float past = length(there - back * ahead);
              seen += vec3(0.32, 1.0, 0.5) * step(0.0, ahead) * (smoothstep(0.13, 0.07, past) * 0.5 + exp(-past * past * 9.0) * 0.12);
            }`,
          ).join('\n')}
          seen *= dials * bends * 1.6;
          // Smears that nobody has wiped off, where some light falls on them.
          float smear = soft(p.xy * 5.0 + p.z * 3.0) * soft(vec2(p.x * 23.0 + p.z * 17.0, p.y * 4.0));
          vec3 falls = lamp * (0.25 + 2.2 * pow(max(0.0, dot(p, lampAt)), 14.0)) + vec3(0.32, 1.0, 0.5) * dials * 0.025;
          seen += falls * smear * 0.35;
          seen += day * (bends * 0.55 + smear * 0.02);
          float fog = mist * smoothstep(0.55, -0.35, p.y) * (0.6 + 0.4 * soft(p.xz * 6.0));
          seen += (falls * 0.8 + day * 0.12) * fog;
          // Slime, in rings, where something held on.
          float rings = 0.0;
          for (int i = 0; i < ${String(MARKS)}; i++) {
            float far = distance(p, marks[i].xyz) / max(0.001, marks[i].w);
            if (marks[i].w < 0.001 || far > 1.25) continue;
            float edge = smoothstep(0.62, 0.86, far) * smoothstep(1.14, 0.98, far);
            rings += edge * (0.45 + 0.55 * soft(p.xy * 60.0 + p.z * 40.0)) + 0.18 * smoothstep(0.9, 0.2, far) * smear;
          }
          seen += min(rings, 1.4) * (falls * 0.9 + vec3(0.2, 0.62, 0.36) * dials * 0.045 + day * 0.16);
          float broken = 0.0;
          float wet = 0.0;
          for (int i = 0; i < ${String(CRACKS)}; i++) {
            vec4 k = cracks[i];
            if (k.w < 0.01) continue;
            broken += crack(p, k);
            // It runs down the inside from there.
            float under = length(p.xz - k.xz * length(p.xz) / max(0.05, length(k.xz)));
            float run = smoothstep(0.03, 0.0, abs(under - 0.012 * soft(vec2(p.y * 9.0, float(i))))) * step(p.y, k.y);
            wet += run * k.w * (0.3 + 0.7 * soft(vec2(float(i) * 5.0, p.y * 14.0 + now * 5.0)));
          }
          seen += broken * (vec3(0.3, 0.42, 0.4) * dials * 0.32 + lamp * 1.5 + day * 0.5);
          seen += wet * (vec3(0.25, 0.5, 0.4) * dials * 0.16 + lamp * 0.6 + day * 0.2);
          gl_FragColor = vec4(seen, 1.0);
        }`,
    }),
  );
  /** Cracks as they are drawn. */
  private readonly shown = [0, 0, 0, 0];

  constructor() {
    this.mesh.name = 'bell-glass';
    // After the water, the snow in it and whatever else can be seen through it.
    this.mesh.renderOrder = 6;
  }

  update(
    dt: number,
    now: number,
    lit: {
      readonly dials: number;
      readonly lamp: Vector3;
      readonly lampAt: Vector3;
      readonly day: Vector3;
      readonly turned: number;
      readonly mist: number;
      readonly cracks: readonly (readonly [x: number, y: number, z: number, size: number])[];
      readonly marks: readonly (readonly [x: number, y: number, z: number, size: number])[];
    },
  ): void {
    const { uniforms, shown } = this;
    uniforms.dials.value = lit.dials;
    uniforms.lamp.value.copy(lit.lamp);
    uniforms.lampAt.value.copy(lit.lampAt).normalize();
    uniforms.day.value.copy(lit.day);
    uniforms.turned.value = lit.turned;
    uniforms.mist.value = lit.mist;
    uniforms.now.value = now % 100;
    for (const [i, slot] of uniforms.marks.value.entries())
      slot.set(...(lit.marks[i] ?? ([0, 1, 0, 0] as const)));
    for (const [i, slot] of uniforms.cracks.value.entries()) {
      const [x, y, z, size] = lit.cracks[i] ?? [0, 1, 0, 0];
      // They spring to their new length, and are gone at once when the glass is new.
      const was = shown[i] ?? 0;
      shown[i] = size < was ? size : was + (size - was) * (1 - Math.exp(-14 * dt));
      slot.set(x, y, z, shown[i] ?? 0);
    }
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
/** Where the eye is with the seat turned that far. */
export const eyeAt = (turned: number, out: Vector3): Vector3 =>
  out.set(
    Math.cos(turned) * EYE[0] + Math.sin(turned) * EYE[2],
    EYE[1],
    Math.cos(turned) * EYE[2] - Math.sin(turned) * EYE[0],
  );
