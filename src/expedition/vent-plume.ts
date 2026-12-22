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

/** Vents drawn at once. They stand in small groups, so the nearest few are all there is to see. */
const VENTS = 8;
const BUBBLES = 22;
const CLOUDS = 7;
const EACH = BUBBLES + CLOUDS;

export interface Vent {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly size: number;
}

/**
 * Scalding water over a vent: a string of bubbles in a leaning cloud. It can be seen from well
 * outside the water that burns. One draw, moved by the graphics card.
 */
export class VentPlumes {
  private readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly seats = new InstancedBufferAttribute(new Float32Array(VENTS * EACH * 4), 4);
  private readonly time = { value: 0 };
  private readonly light = { value: 1 };

  constructor(private readonly render: Pick<GameServices['render'], 'add' | 'remove'>) {
    const quad = new PlaneGeometry(1, 1);
    const geometry = new InstancedBufferGeometry();
    geometry.index = quad.index;
    geometry.setAttribute('position', quad.getAttribute('position'));
    geometry.setAttribute('seat', this.seats);
    // x: where it is in its climb. y: how it wanders. z: 1 for a cloud, 0 for a bubble.
    const kinds = new Float32Array(VENTS * EACH * 3);
    for (let i = 0; i < VENTS * EACH; i++) {
      const n = i % EACH;
      const cloud = n >= BUBBLES;
      kinds.set(
        [cloud ? (n - BUBBLES) / CLOUDS : (n * 0.618) % 1, (i * 2.399) % 6.283, +cloud],
        i * 3,
      );
    }
    geometry.setAttribute('kind', new InstancedBufferAttribute(kinds, 3));
    geometry.instanceCount = 0;
    const material = new ShaderMaterial({
      name: 'vent-plumes',
      transparent: true,
      depthWrite: false,
      fog: true,
      uniforms: {
        ...UniformsUtils.clone(UniformsLib.fog),
        time: this.time,
        light: this.light,
        haze: { value: new Color(0xd8dc9c) },
        air: { value: new Color(0xd2fbf4) },
      },
      vertexShader: /* glsl */ `
        attribute vec4 seat;
        attribute vec3 kind;
        uniform float time;
        varying vec2 at;
        varying vec3 look; // x: strength, y: 1 for a cloud, z: wander.
        varying float away;
        void main() {
          at = position.xy * 2.0;
          bool cloud = kind.z > 0.5;
          float t = fract(kind.x + time * (cloud ? 0.085 : 0.21 + 0.03 * sin(kind.y * 5.0)));
          // The climb ends short of the surface.
          float top = min(cloud ? 4.6 : 6.2, -seat.y - 0.35);
          float high = top * (cloud ? t : pow(t, 0.86));
          float sway = 0.05 + 0.1 * high;
          vec3 middle = seat.xyz + vec3(
            sway * sin(kind.y + time * 0.7 + high * 1.1) + 0.12 * high,
            0.12 * seat.w + high,
            sway * cos(kind.y * 1.7 + time * 0.55 + high * 1.3)
          );
          float size = cloud
            ? seat.w * mix(0.55, 2.3, sqrt(t))
            : seat.w * (0.05 + 0.055 * fract(kind.y * 3.7)) * (0.6 + 0.7 * t);
          float fade = smoothstep(0.0, 0.12, t) * (1.0 - smoothstep(cloud ? 0.35 : 0.86, 1.0, t));
          vec4 view = viewMatrix * vec4(middle, 1.0);
          away = -view.z;
          // Nothing fills the view for somebody standing in it.
          look = vec3(fade * smoothstep(0.25, 1.5, away), kind.z, kind.y);
          view.xy += position.xy * size;
          gl_Position = projectionMatrix * view;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 haze, air;
        uniform float light, time;
        #ifdef FOG_EXP2
          uniform float fogDensity;
        #endif
        varying vec2 at;
        varying vec3 look;
        varying float away;
        void main() {
          float r = length(at);
          if (r > 1.0) discard;
          float alpha;
          vec3 colour;
          if (look.y > 0.5) {
            float curl = sin(at.x * 3.1 + look.z * 2.0 + time * 0.4)
              * sin(at.y * 3.7 - time * 0.9 + look.z);
            float soft = 1.0 - r * (1.0 + 0.25 * curl);
            alpha = 0.46 * soft * smoothstep(0.0, 0.6, soft) * (0.8 + 0.4 * curl);
            colour = haze;
          } else {
            float shell = smoothstep(0.45, 0.85, r) * (1.0 - smoothstep(0.88, 1.0, r));
            float glint = 1.0 - smoothstep(0.0, 0.3, distance(at, vec2(-0.35, 0.42)));
            alpha = 0.16 + 0.55 * shell + 0.8 * glint;
            colour = air;
          }
          #ifdef FOG_EXP2
            alpha *= exp(-fogDensity * fogDensity * away * away);
          #endif
          gl_FragColor = vec4(colour * light, clamp(alpha, 0.0, 1.0) * look.x);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
    this.mesh = new Mesh(geometry, material);
    this.mesh.name = 'vent-plumes-hot';
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    render.add(this.mesh, 'effects');
  }

  /** Stand the plumes on these vents, nearest first. */
  stand(vents: readonly Vent[]): void {
    const { mesh, seats } = this;
    const count = Math.min(VENTS, vents.length);
    for (let i = 0; i < count; i++) {
      const vent = vents[i];
      if (!vent) continue;
      for (let n = 0; n < EACH; n++) seats.setXYZW(i * EACH + n, vent.x, vent.y, vent.z, vent.size);
    }
    seats.needsUpdate = true;
    mesh.geometry.instanceCount = count * EACH;
    mesh.visible = count > 0;
  }

  /** Bubbles stay where they are for anybody who asked for less motion. */
  update(dt: number, daylight: number, still: boolean): void {
    if (!still) this.time.value = (this.time.value + dt) % 3600;
    this.light.value = 0.35 + 0.65 * daylight;
  }

  dispose(): void {
    this.render.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
