import {
  Color,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  UniformsLib,
  UniformsUtils,
} from 'three';
import type { GameServices } from '../contracts';

const CLOUDS = 44;
const BUBBLES = 26;
const DROPS = 22;
const EACH = CLOUDS + BUBBLES + DROPS;
/** What a chimney shows between two eruptions: nothing. */
export const RESTS = -9;

/** The mouth of a chimney that boils over, and how far it is from there to the roof. */
export interface Spout {
  readonly x: number;
  y: number;
  readonly z: number;
  readonly size: number;
  high: number;
}

/**
 * Chimneys that boil over: they begin to bubble and to smoke, more and more of it, and then a
 * column of scalding water stands up to the roof with drops of melted glass in it. One draw for
 * all of them, moved by the graphics card.
 */
export class BoilPlumes {
  private readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly seats: InstancedBufferAttribute;
  private readonly time = { value: 0 };
  private readonly state: { value: number[] };
  private readonly high: { value: number[] };

  constructor(
    private readonly render: Pick<GameServices['render'], 'add' | 'remove'>,
    private readonly spouts: readonly Spout[],
  ) {
    const count = spouts.length;
    this.state = { value: spouts.map(() => RESTS) };
    this.high = { value: spouts.map(({ high }) => high) };
    const quad = new PlaneGeometry(1, 1);
    const geometry = new InstancedBufferGeometry();
    geometry.index = quad.index;
    geometry.setAttribute('position', quad.getAttribute('position'));
    this.seats = new InstancedBufferAttribute(new Float32Array(count * EACH * 4), 4);
    geometry.setAttribute('seat', this.seats);
    // x: where it is in its climb. y: how it wanders. z: 0 cloud, 1 bubble, 2 drop. w: whose it is.
    const kinds = new Float32Array(count * EACH * 4);
    for (let i = 0; i < count * EACH; i++) {
      const n = i % EACH;
      const kind = n < CLOUDS ? 0 : n < CLOUDS + BUBBLES ? 1 : 2;
      kinds.set([(n * 0.618) % 1, (i * 2.399) % 6.283, kind, Math.floor(i / EACH)], i * 4);
    }
    geometry.setAttribute('kind', new InstancedBufferAttribute(kinds, 4));
    geometry.instanceCount = count * EACH;
    this.mesh = new Mesh(geometry, this.paint(count));
    this.mesh.name = 'boil-plumes';
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.stand();
    render.add(this.mesh, 'effects');
  }

  private paint(count: number): ShaderMaterial {
    return new ShaderMaterial({
      name: 'boil-plumes',
      transparent: true,
      depthWrite: false,
      fog: true,
      uniforms: {
        ...UniformsUtils.clone(UniformsLib.fog),
        time: this.time,
        state: this.state,
        high: this.high,
        steam: { value: new Color(0x8d8f96) },
        melt: { value: new Color(0xff7a2a) },
        air: { value: new Color(0xffe2c4) },
      },
      vertexShader: /* glsl */ `
        attribute vec4 seat;
        attribute vec4 kind;
        uniform float time;
        uniform float state[${String(count)}];
        uniform float high[${String(count)}];
        varying vec2 at;
        varying vec4 look; // x: strength, y: kind, z: wander, w: how hot it still is.
        varying float away;
        void main() {
          int whose = int(kind.w + 0.5);
          float s = state[whose];
          at = position.xy * 2.0;
          bool boils = s >= 0.0;
          float work = boils ? 1.0 : clamp(s + 1.0, 0.0, 1.0);
          float blow = boils ? smoothstep(0.0, 0.1, s) * (1.0 - smoothstep(0.76, 1.0, s)) : 0.0;
          float reach = boils ? high[whose] * min(1.0, s / 0.16) + 1.5 : 1.5 + 5.0 * work * work;
          vec3 middle = seat.xyz;
          float size, fade, heat;
          if (kind.z < 0.5) {
            float t = fract(kind.x + time * (boils ? 0.95 : 0.2 + 0.2 * work));
            float up = reach * t;
            // Under the roof it has nowhere to go but outwards.
            float wide = (seat.w * 0.42 + up * 0.11) * (1.0 + 5.0 * max(0.0, t - 0.82) * blow);
            float a = kind.y + time * 0.8 + up * 0.22;
            middle += vec3(cos(a) * wide, up, sin(a) * wide);
            size = seat.w * mix(0.7, 2.7, t) * (boils ? 1.0 : 0.35 + 0.3 * work);
            fade = smoothstep(0.0, 0.07, t) * (1.0 - smoothstep(0.62, 1.0, t))
              * (boils ? 0.25 + 0.75 * blow : work * step(kind.x, 0.25 + 0.5 * work));
            heat = 1.0 - smoothstep(0.0, boils ? 0.62 : 0.3, t);
          } else if (kind.z < 1.5) {
            float t = fract(kind.x + time * (0.3 + 0.5 * work));
            float up = (3.0 + 7.0 * work) * t;
            float a = kind.y + time * 1.3;
            middle += vec3(cos(a), 0.0, sin(a)) * (0.3 * seat.w + 0.12 * up) + vec3(0.0, up, 0.0);
            size = (0.1 + 0.16 * fract(kind.y * 3.7)) * (0.5 + work);
            fade = smoothstep(0.0, 0.1, t) * (1.0 - smoothstep(0.8, 1.0, t)) * step(kind.x, work);
            heat = 0.4 * work;
          } else {
            // Drops of melt go up with it, slow down, and go dark on their way to the floor.
            float t = fract(kind.x + time * 0.42);
            float far = (1.5 + 7.0 * fract(kind.y * 5.3)) * sqrt(t);
            middle += vec3(cos(kind.y) * far, 13.0 * sin(t * 2.7) - 3.0 * t, sin(kind.y) * far);
            size = 0.08 + 0.1 * fract(kind.y * 7.1);
            fade = blow * (1.0 - smoothstep(0.55, 0.95, t));
            heat = 1.0 - 0.6 * t;
          }
          vec4 view = viewMatrix * vec4(middle, 1.0);
          away = -view.z;
          // Nothing fills the view for somebody standing in it.
          look = vec4(fade * smoothstep(0.3, 2.4, away), kind.z, kind.y, heat);
          view.xy += position.xy * size;
          gl_Position = s < -1.5 || fade <= 0.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * view;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 steam, melt, air;
        uniform float time;
        #ifdef FOG_EXP2
          uniform float fogDensity;
        #endif
        varying vec2 at;
        varying vec4 look;
        varying float away;
        void main() {
          float r = length(at);
          if (r > 1.0) discard;
          float alpha;
          vec3 colour;
          if (look.y < 0.5) {
            float curl = sin(at.x * 3.3 + look.z * 2.0 + time * 1.1)
              * sin(at.y * 3.9 - time * 2.1 + look.z);
            float soft = 1.0 - r * (1.0 + 0.3 * curl);
            alpha = 0.6 * soft * smoothstep(0.0, 0.55, soft) * (0.75 + 0.45 * curl);
            colour = mix(steam * (0.42 + 0.2 * at.y), melt * 1.25, look.w * look.w * 0.85);
          } else if (look.y < 1.5) {
            float shell = smoothstep(0.45, 0.85, r) * (1.0 - smoothstep(0.88, 1.0, r));
            alpha = 0.14 + 0.6 * shell + 0.8 * (1.0 - smoothstep(0.0, 0.3, distance(at, vec2(-0.35, 0.42))));
            colour = mix(air, melt, look.w * 0.5) * 0.8;
          } else {
            alpha = 1.0 - smoothstep(0.35, 1.0, r);
            colour = mix(melt, vec3(1.0, 0.92, 0.7), smoothstep(0.7, 0.1, r)) * (0.5 + look.w);
          }
          #ifdef FOG_EXP2
            alpha *= exp(-fogDensity * fogDensity * away * away);
          #endif
          gl_FragColor = vec4(colour, clamp(alpha, 0.0, 1.0) * look.x);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
  }

  /** Put every column where its chimney turned out to be. */
  stand(): void {
    for (const [i, { x, y, z, size, high }] of this.spouts.entries()) {
      for (let n = 0; n < EACH; n++) this.seats.setXYZW(i * EACH + n, x, y, z, size);
      this.high.value[i] = high;
    }
    this.seats.needsUpdate = true;
  }

  /** What each of them is doing now: -1 to 0 works up to it, 0 to 1 boils over. */
  update(dt: number, states: readonly (number | null)[], still: boolean): void {
    // It slows down for anybody who asked for less motion, but it can never be missed.
    this.time.value = (this.time.value + dt * (still ? 0.35 : 1)) % 3600;
    let any = false;
    for (const [i, state] of states.entries()) {
      this.state.value[i] = state ?? RESTS;
      any ||= state !== null;
    }
    this.mesh.visible = any;
  }
  hide(): void {
    this.mesh.visible = false;
  }

  dispose(): void {
    this.render.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
