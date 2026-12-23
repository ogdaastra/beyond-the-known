import type { Vector3 } from 'three';
import {
  BufferAttribute,
  BufferGeometry,
  Points,
  ShaderMaterial,
  UniformsLib,
  UniformsUtils,
} from 'three';
import type { GameServices } from '../contracts';

const LIFE = 1.3;

/** How a bubble looks, for anything that draws them as points. Air shows the sea its own light. */
export const bubbleGlass = /* glsl */ `
  uniform vec3 fogColor;
  varying vec4 bubble; // Opacity, how much it wobbles, a number of its own and the light left.
  void main() {
    vec2 at = gl_PointCoord * 2.0 - 1.0;
    at.y = -at.y;
    // Small ones are round. Large ones flatten and shiver as they climb.
    float a = atan(at.y, at.x);
    float r = length(at * vec2(1.0, 1.0 + 0.34 * bubble.y));
    r *= 1.06 + bubble.y * (0.07 * sin(a * 2.0 + bubble.z) + 0.05 * sin(a * 3.0 - bubble.z * 1.7));
    if (r > 1.0) discard;
    float edge = 1.0 - smoothstep(0.90, 1.0, r);
    float rim = smoothstep(0.52, 0.94, r);
    float above = 0.5 + 0.5 * at.y / max(r, 0.001);
    float spark = 1.0 - smoothstep(0.05, 0.24, length(at - vec2(-0.32, 0.42)));
    float pool = smoothstep(0.35, 0.8, r) * smoothstep(0.55, 1.0, 1.0 - above);
    vec3 sea = fogColor * 1.7 + 0.02;
    vec3 colour = sea * (0.85 + 0.9 * rim * above) + (sea * 1.1 + 0.03) * pool + (sea * 1.6 + 0.1) * spark;
    float body = 0.10 + 0.66 * rim + 0.85 * spark + 0.3 * pool;
    gl_FragColor = vec4(colour, bubble.x * bubble.w * edge * min(1.0, body));
  }`;

interface Bubble {
  readonly at: Vector3;
  readonly velocity: Vector3;
  readonly size: number;
  readonly life: number;
  readonly own: number;
  age: number;
}

/** Air shed by a motor, a tank or a diver. One draw, and nothing at all when the water is still. */
export class Bubbles {
  private readonly live: Bubble[] = [];
  private readonly points: Points<BufferGeometry, ShaderMaterial>;
  private readonly place: BufferAttribute;
  /** Radius in metres, opacity, a number of its own, and age. */
  private readonly look: BufferAttribute;

  constructor(
    private readonly render: Pick<GameServices['render'], 'add' | 'remove'>,
    private readonly count: number,
    name: string,
  ) {
    const geometry = new BufferGeometry();
    this.place = new BufferAttribute(new Float32Array(count * 3), 3);
    this.look = new BufferAttribute(new Float32Array(count * 4), 4);
    geometry.setAttribute('position', this.place);
    geometry.setAttribute('look', this.look);
    const tall = { value: 540 };
    this.points = new Points(
      geometry,
      new ShaderMaterial({
        name: 'bubbles',
        transparent: true,
        depthWrite: false,
        fog: true,
        toneMapped: false,
        uniforms: { ...UniformsUtils.clone(UniformsLib.fog), tall },
        vertexShader: /* glsl */ `
          attribute vec4 look;
          uniform float tall, fogDensity;
          varying vec4 bubble;
          void main() {
            float shiver = 0.006 * sin(look.w * 11.0 + look.z);
            vec4 view = viewMatrix * vec4(position + vec3(shiver, 0.0, -shiver), 1.0);
            float away = max(0.05, -view.z);
            gl_Position = projectionMatrix * view;
            gl_PointSize = clamp(2.0 * look.x * projectionMatrix[1][1] * tall / away, 1.5, 240.0);
            bubble = vec4(look.y, smoothstep(0.007, 0.03, look.x), look.w * 7.0 + look.z,
              exp(-fogDensity * fogDensity * away * away) * smoothstep(0.12, 0.34, away));
          }`,
        fragmentShader: bubbleGlass,
      }),
    );
    this.points.onBeforeRender = (renderer) => {
      tall.value = (renderer.getRenderTarget() ?? renderer.domElement).height / 2;
    };
    this.points.name = name;
    this.points.frustumCulled = false;
    this.points.visible = false;
    this.points.renderOrder = 3;
    geometry.setDrawRange(0, 0);
    render.add(this.points, 'effects');
  }

  /** Both vectors are copied. The oldest bubble makes room. `size` is a radius in metres. */
  add(at: Vector3, velocity: Vector3, size: number, life = LIFE): void {
    if (this.live.length >= this.count) this.live.shift();
    this.live.push({
      at: at.clone(),
      velocity: velocity.clone(),
      size,
      life,
      own: Math.random() * 6.28,
      age: 0,
    });
  }

  /** Bubbles end at `surface`. */
  update(dt: number, surface = Infinity): void {
    const { live, points, place, look } = this;
    for (let i = live.length - 1; i >= 0; i--) {
      const bubble = live[i];
      if (!bubble) continue;
      const { at, velocity, own } = bubble;
      bubble.age += dt;
      if (bubble.age > bubble.life || at.y > surface) {
        live.splice(i, 1);
        continue;
      }
      velocity.multiplyScalar(Math.exp(-2.6 * dt));
      // A large bubble climbs faster than a small one, and neither goes straight up.
      velocity.y += (0.75 + Math.min(1.2, bubble.size * 34)) * dt;
      const sway = Math.min(0.5, bubble.age) * 0.5 * dt;
      velocity.x += Math.sin(bubble.age * 7.3 + own) * sway;
      velocity.z += Math.cos(bubble.age * 6.1 + own * 2) * sway;
      at.addScaledVector(velocity, dt);
    }
    points.visible = live.length > 0;
    points.geometry.setDrawRange(0, live.length);
    if (!live.length) return;
    live.forEach(({ at, size, age, life, own }, i) => {
      place.setXYZ(i, at.x, at.y, at.z);
      const grow = Math.min(1, age * 9 + 0.3) * (1 + 0.12 * age);
      look.setXYZW(i, size * grow, Math.min(1, (life - age) * 3), own, age);
    });
    place.needsUpdate = look.needsUpdate = true;
  }

  dispose(): void {
    this.render.remove(this.points);
    this.points.geometry.dispose();
    this.points.material.dispose();
    this.live.length = 0;
  }
}
