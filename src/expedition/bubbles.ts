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
import { airIn, type Climber, type RoofAir } from './roof-air';

const LIFE = 1.3;
/** Metres up to a roof that a bubble is still followed to. */
const FOLLOW = 7;
/** Metres up to the highest roof that any of the air gets to. */
const HIGH = 45;
/** Only so many of those that go too far to be seen are asked where they end up. They stand for the rest. */
const ASKED = 4;
/** Metres that a bubble climbs in a second. */
const CLIMB = 0.42;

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

interface Bubble extends Climber {
  life: number;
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
    /** What becomes of those that come up under rock. Without it they go out on their way. */
    private readonly roof: RoofAir | null = null,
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
    const { roof } = this;
    if (this.live.length >= this.count) {
      const oldest = this.live.shift();
      if (roof && oldest && oldest.under !== null) this.leave(roof, oldest, oldest.under);
    }
    let under = roof?.above(at, FOLLOW) ?? null;
    if (roof && under === null && Math.random() * ASKED < 1) {
      const high = roof.above(at, HIGH);
      if (high !== null)
        roof.arrive(at.clone().setY(high), ASKED * airIn(size), (high - at.y) / CLIMB);
    }
    // Rock that starts right over the mouth.
    if (under !== null && under < at.y) under = at.y;
    this.live.push({
      at: at.clone(),
      velocity: velocity.clone(),
      size,
      life: under === null ? life : Infinity,
      own: Math.random() * 6.28,
      age: 0,
      under,
      ran: -1,
      since: 0,
      lie: { y: 0, nx: 0, ny: -1, nz: 0 },
    });
  }
  /** One that nobody watches any longer is up there all the same. */
  private leave(roof: RoofAir, { at, size }: Bubble, under: number): void {
    roof.arrive(at.setY(under - size), airIn(size));
  }

  /** The rock has come to an end over it, so it goes the way of all the others. */
  private open(bubble: Bubble): void {
    if (bubble.under === null) bubble.life = bubble.age + LIFE;
  }

  /** Bubbles end at `surface`. */
  update(dt: number, surface = Infinity): void {
    const { live, points, place, look, roof } = this;
    for (let i = live.length - 1; i >= 0; i--) {
      const bubble = live[i];
      if (!bubble) continue;
      const { at, velocity, own } = bubble;
      bubble.age += dt;
      if (bubble.age > bubble.life || at.y > surface) {
        live.splice(i, 1);
        continue;
      }
      if (roof && bubble.ran >= 0) {
        if (!roof.creep(bubble, dt)) live.splice(i, 1);
        else if (bubble.ran < 0) this.open(bubble);
        continue;
      }
      velocity.multiplyScalar(Math.exp(-2.6 * dt));
      // A large bubble climbs faster than a small one, and neither goes straight up.
      velocity.y += (0.75 + Math.min(1.2, bubble.size * 34)) * dt;
      const sway = Math.min(0.5, bubble.age) * 0.5 * dt;
      velocity.x += Math.sin(bubble.age * 7.3 + own) * sway;
      velocity.z += Math.cos(bubble.age * 6.1 + own * 2) * sway;
      at.addScaledVector(velocity, dt);
      if (roof && bubble.under !== null && at.y > bubble.under - bubble.size) {
        // It has drifted since the rock over it was looked for.
        at.y = bubble.under - bubble.size;
        const now = roof.above(at.setY(at.y - 0.3), FOLLOW);
        at.y += 0.3;
        bubble.under = now;
        if (now === null) this.open(bubble);
        else if (now < at.y + 0.08 && !roof.creep(bubble, dt)) live.splice(i, 1);
      }
    }
    points.visible = live.length > 0;
    points.geometry.setDrawRange(0, live.length);
    if (!live.length) return;
    live.forEach(({ at, size, age, life, own }, i) => {
      place.setXYZ(i, at.x, at.y, at.z);
      const grow = Math.min(1, age * 9 + 0.3) * (1 + 0.12 * Math.min(age, 4));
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
