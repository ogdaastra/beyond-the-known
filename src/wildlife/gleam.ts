import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  Points,
  ShaderMaterial,
  UniformsLib,
  UniformsUtils,
  Vector3,
  Vector4,
} from 'three';
import type { GameServices } from '../contracts';
import { flat, OVERHEAD, settle, type Ground, type Land } from './land';
import { within } from './neighbours';
import type { Point } from './round';
import { ease, type Lamp } from './sea';

/** Metres from home at which a lamp still draws them. */
const LURE = 24;

/** A cloud of very small fliers over one patch of plants. */
export class Swarm {
  /** The middle of the cloud, as it is now. */
  readonly at: Point;
  /** Lights showing, from 0 to 1. */
  light = 0;
  spread: number;
  /** Set for one frame, when all the lights go out at once. */
  hush = false;
  drawn = false;
  private dread = 0;
  private known = false;

  constructor(readonly home: Ground) {
    this.at = [...home.at];
    this.spread = home.radius;
  }

  /** Back over its own plants, unlit. */
  reset(): void {
    this.at[0] = this.home.at[0];
    this.at[2] = this.home.at[2];
    this.spread = this.home.radius;
    this.light = 0;
    this.dread = 0;
    this.drawn = false;
    this.known = false;
  }

  update(land: Land, dt: number): void {
    const { at, home } = this;
    const { visitor } = land;
    this.hush = false;
    const [x, high, z] = home.at;
    const y = land.floor(x, z, high + OVERHEAD);
    if (y === null) {
      this.light = 0;
      return;
    }
    if (!this.known) {
      this.known = true;
      at[1] = y + 1;
    }
    const out =
      ease(land.dark, 0.25, 0.7) * (1 - ease(land.wet, 0.05, 0.3)) * (1 - land.gale * 0.8);
    const far = visitor.near ? flat(visitor.position, at) : Infinity;
    const { alarms, clap } = land.around;
    const rush =
      (far < this.spread + 1.5 && (visitor.speed > 3.4 || visitor.noise > 0.5)) ||
      clap > 0.5 ||
      within(at, alarms) !== null;
    if (rush && this.dread <= 0 && this.light > 0.3) this.hush = true;
    this.dread = rush ? 5 : Math.max(0, this.dread - dt);
    const lit = this.dread > 0 ? 0 : out;
    this.light = settle(this.light, lit, lit < this.light ? 9 : 0.5, dt);

    const lamp = out > 0.2 && this.dread <= 0 ? this.lure(land.lamps) : null;
    this.drawn = lamp !== null;
    let [gx, gy, gz] = [x, y + 1.05, z];
    let spread = home.radius;
    if (lamp) {
      const { position: p, direction: d, size = 0 } = lamp;
      if (d) {
        // A little way down the beam, where the light is widest without being blinding.
        gx = p[0] + d[0] * 2.8;
        gy = p[1] + d[1] * 2.8;
        gz = p[2] + d[2] * 2.8;
        spread = 1.3;
      } else {
        // Up against the glass, on the side they came from.
        const away = Math.max(0.1, Math.hypot(at[0] - p[0], at[2] - p[2]));
        const stand = size + 0.8;
        gx = p[0] + ((at[0] - p[0]) / away) * stand;
        gz = p[2] + ((at[2] - p[2]) / away) * stand;
        gy = p[1] + 0.35;
        spread = 1.6;
      }
      const under = land.floor(gx, gz, gy + 1);
      if (under !== null) gy = Math.max(gy, under + 0.7);
    }
    const pace = lamp ? 0.55 : 0.3;
    at[0] = settle(at[0], gx, pace, dt);
    at[1] = settle(at[1], gy, pace, dt);
    at[2] = settle(at[2], gz, pace, dt);
    this.spread = settle(this.spread, spread, 0.6, dt);
  }

  private lure(lamps: readonly Lamp[]): Lamp | null {
    let best: Lamp | null = null;
    let least = LURE;
    for (const lamp of lamps) {
      if (lamp.metres <= 0) continue;
      const far = flat(lamp.position, this.home.at);
      if (far >= least || Math.abs(lamp.position[1] - this.at[1]) > 12) continue;
      least = far;
      best = lamp;
    }
    return best;
  }
}

/** Draws every swarm at once. The graphics card moves the fliers and parts them round a walker. */
export class Gleams {
  private readonly points: Points<BufferGeometry, ShaderMaterial>;
  private readonly core: Vector4[];
  private readonly mood: number[];
  private readonly time = { value: 0 };
  private readonly tall = { value: 720 };
  private readonly body = { value: new Vector3() };
  private readonly gust = { value: new Vector3() };

  constructor(
    private readonly render: Pick<GameServices['render'], 'add' | 'remove'>,
    private readonly swarms: readonly Swarm[],
  ) {
    const total = swarms.reduce((sum, { home }) => sum + home.count, 0);
    const own = new Float32Array(total * 4);
    let i = 0;
    swarms.forEach(({ home }, n) => {
      for (let k = 0; k < home.count; k++, i++) {
        own[i * 4] = (i * 0.754877) % 1;
        own[i * 4 + 1] = (i * 0.56984) % 1;
        own[i * 4 + 2] = (i * 0.318034) % 1;
        own[i * 4 + 3] = n;
      }
    });
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(total * 3), 3));
    geometry.setAttribute('own', new BufferAttribute(own, 4));
    this.core = swarms.map(() => new Vector4());
    this.mood = swarms.map(() => 0);
    const most = String(Math.max(1, swarms.length));
    const material = new ShaderMaterial({
      name: 'land-gleams',
      transparent: true,
      depthWrite: false,
      fog: true,
      blending: AdditiveBlending,
      uniforms: {
        ...UniformsUtils.clone(UniformsLib.fog),
        time: this.time,
        tall: this.tall,
        body: this.body,
        gust: this.gust,
        core: { value: this.core },
        mood: { value: this.mood },
        warm: { value: new Color(0xffc46a) },
        cool: { value: new Color(0xd9ec8a) },
      },
      vertexShader: /* glsl */ `
        attribute vec4 own; // Three numbers of its own, and which swarm it is in.
        uniform vec4 core[${most}]; // Middle, and how far they spread.
        uniform float mood[${most}]; // Light.
        uniform vec3 body, gust;
        uniform float time, tall;
        varying float lit, away, hue;
        void main() {
          int n = int(own.w + 0.5);
          vec4 at = core[n];
          float a = own.x * 6.2832, b = own.y * 6.2832;
          float quick = 0.5 + 0.9 * own.z;
          // Loops within loops, never the same twice.
          vec3 way = vec3(
            sin(time * 0.43 * quick + a) + 0.45 * sin(time * 1.31 * quick + b * 3.0),
            0.8 * sin(time * 0.57 * quick + b) + 0.35 * sin(time * 1.7 * quick + a * 2.0),
            cos(time * 0.39 * quick + a * 1.7) + 0.45 * cos(time * 1.17 * quick + b));
          float out1 = 0.25 + 0.75 * sqrt(own.z);
          vec3 p = at.xyz + way * vec3(at.w, min(0.85, at.w * 0.5), at.w) * 0.68 * out1;
          p += gust * 0.12 * sin(time * 0.9 + a);
          // They open round anybody who walks through, and close behind them.
          vec3 off = p - body;
          float near = length(off * vec3(1.0, 0.7, 1.0));
          p += normalize(off + 1e-4) * 1.25 * exp(-near * near * 0.9);
          vec4 view = viewMatrix * vec4(p, 1.0);
          away = -view.z;
          // A slow wave of light crosses the whole cloud. Each one flickers inside it.
          float wave = 0.5 + 0.5 * sin(time * 1.25 - dot(p.xz, vec2(1.1, 0.7)) + b * 0.35);
          float wink = smoothstep(0.1, 0.6, sin(time * (1.1 + own.x) + a * 5.0) * 0.5 + 0.5);
          float woken = step(own.y, mood[n] * 1.3);
          lit = mood[n] * woken * (0.18 + 0.82 * wave * wave) * (0.35 + 0.65 * wink);
          hue = own.z;
          gl_PointSize = lit > 0.004 && away > 0.12
            ? clamp((0.075 + 0.05 * own.x) * projectionMatrix[1][1] * tall / away, 1.6, 64.0) : 0.0;
          gl_Position = lit > 0.004 ? projectionMatrix * view : vec4(2.0, 2.0, 2.0, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 warm, cool;
        #ifdef FOG_EXP2
          uniform float fogDensity;
        #endif
        varying float lit, away, hue;
        void main() {
          vec2 at = gl_PointCoord * 2.0 - 1.0;
          float r = dot(at, at);
          if (r > 1.0) discard;
          float clear = smoothstep(0.12, 0.6, away);
          #ifdef FOG_EXP2
            clear *= exp(-fogDensity * fogDensity * away * away * 0.4);
          #endif
          float core = exp(-22.0 * r) * 2.4 + 0.42 * exp(-4.0 * r) * (1.0 - r);
          gl_FragColor = vec4(mix(warm, cool, hue) * core * lit * clear, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
    this.points = new Points(geometry, material);
    this.points.name = 'land-gleams';
    this.points.frustumCulled = false;
    this.points.visible = false;
    render.add(this.points, 'effects');
  }

  /** `tall` is the height of the drawing buffer. */
  update(land: Land, dt: number, tall: number): void {
    let any = false;
    this.swarms.forEach(({ at, spread, light }, i) => {
      this.core[i]?.set(at[0], at[1], at[2], spread);
      this.mood[i] = light;
      any ||= light > 0.004;
    });
    this.points.visible = any;
    this.time.value = (this.time.value + dt * (land.still ? 0.35 : 1)) % 7200;
    this.tall.value = tall;
    const { near, position: p } = land.visitor;
    this.body.value.set(p[0], near ? p[1] - 0.7 : -500, p[2]);
    this.gust.value.set(land.wind[0], 0, land.wind[2]);
  }

  dispose(): void {
    this.render.remove(this.points);
    this.points.geometry.dispose();
    this.points.material.dispose();
  }
}
