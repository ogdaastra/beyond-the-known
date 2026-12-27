import {
  BufferAttribute,
  BufferGeometry,
  Color,
  CustomBlending,
  OneFactor,
  OneMinusSrcAlphaFactor,
  Points,
  ShaderMaterial,
  UniformsLib,
  UniformsUtils,
} from 'three';
import type { GameServices, Vec3 } from '../contracts';

const COUNT = 420;
/** The first few are lamps that animals carry. They are written every frame. */
const HALOS = 14;
export type Mote = 'spark' | 'silt' | 'spray' | 'pale';
/** What colour a light in the water is. Without a word it is the warm one that most of them have. */
export type Hue = 'warm' | 'pale' | 'teal' | 'amber' | 'white';
const hues: readonly Hue[] = ['warm', 'pale', 'teal', 'amber', 'white'];
/** Three is a halo. From four on, the same again in the paler colour, and so on for each hue. */
const PALE = 4;
const kinds: Readonly<Record<Mote, number>> = { spark: 0, silt: 1, spray: 2, pale: PALE };

/**
 * Light that small life gives off when it is disturbed, silt lifted from the bed, and spray.
 * One draw. Each point is written once and moved by the graphics card.
 */
export class Motes {
  private readonly points: Points<BufferGeometry, ShaderMaterial>;
  private readonly from = new BufferAttribute(new Float32Array(COUNT * 4), 4);
  private readonly push = new BufferAttribute(new Float32Array(COUNT * 4), 4);
  /** Size in metres, then kind. */
  private readonly look = new BufferAttribute(new Float32Array(COUNT * 2), 2);
  private readonly time = { value: 0 };
  private readonly light = { value: 1 };
  private readonly tall = { value: 720 };
  private next = HALOS;
  private lamps = 0;
  private lit = 0;
  private until = 0;
  private dirty = false;

  constructor(private readonly render: Pick<GameServices['render'], 'add' | 'remove'>) {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(COUNT * 3), 3));
    geometry.setAttribute('from', this.from);
    geometry.setAttribute('push', this.push);
    geometry.setAttribute('look', this.look);
    const material = new ShaderMaterial({
      name: 'sea-motes',
      transparent: true,
      depthWrite: false,
      fog: true,
      userData: { inSea: true },
      // Premultiplied, so that one draw holds both glowing points and dull ones.
      blending: CustomBlending,
      blendSrc: OneFactor,
      blendDst: OneMinusSrcAlphaFactor,
      uniforms: {
        ...UniformsUtils.clone(UniformsLib.fog),
        time: this.time,
        light: this.light,
        tall: this.tall,
        spark: { value: new Color(0x7ffbe0) },
        silt: { value: new Color(0x8f8a6c) },
        spray: { value: new Color(0xe4f4f1) },
        halo: { value: new Color(0xffc877) },
        pale: { value: new Color(0xe6e88f) },
        others: { value: [new Color(0x3dffc0), new Color(0xff7a45), new Color(0xe4f0ff)] },
      },
      vertexShader: /* glsl */ `
        attribute vec4 from; // Where, and when it began.
        attribute vec4 push; // Which way, and how long it lasts.
        attribute vec2 look;
        uniform float time, tall;
        varying float kind, fade, away, turn, thick, tint;
        varying vec3 place;
        void main() {
          float age = time - from.w;
          float t = age / max(0.001, push.w);
          tint = floor(look.y * 0.25 + 0.01);
          kind = look.y - 4.0 * tint;
          bool silt = kind > 0.5 && kind < 1.5;
          bool spray = kind > 1.5 && kind < 2.5;
          bool halo = kind > 2.5;
          // Water stops a push within a second or two. Spray falls back.
          float run = spray ? age : (1.0 - exp(-1.4 * age)) / 1.4;
          vec3 at = from.xyz + push.xyz * run;
          // Drops fall back. Mist hangs, spreads and thins.
          bool mist = spray && look.x > 0.2;
          thick = mist ? 0.07 : 0.6;
          if (mist) at = from.xyz + push.xyz * (1.0 - exp(-1.9 * age)) / 1.9;
          else if (spray) at.y -= 4.4 * age * age;
          place = at;
          vec4 view = viewMatrix * vec4(at, 1.0);
          away = -view.z;
          fade = (t < 0.0 || t > 1.0 || away < 0.15) ? 0.0
            : silt ? smoothstep(0.0, 0.16, t) * (1.0 - t) : (1.0 - t) * (1.0 - t);
          if (halo) fade = push.w;
          fade *= smoothstep(0.2, silt ? 2.2 : 0.7, away);
          turn = from.x * 3.0 + from.z * 5.0;
          float size = look.x * (silt || mist ? 0.6 + 1.6 * sqrt(max(0.0, t)) : 1.0);
          gl_PointSize = fade > 0.0
            ? min(420.0, size * projectionMatrix[1][1] * tall / max(0.1, away)) : 0.0;
          gl_Position = fade > 0.0 ? projectionMatrix * view : vec4(2.0, 2.0, 2.0, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        #include <sea_from_above>
        varying vec3 place;
        uniform vec3 spark, silt, spray, halo, pale, others[3];
        uniform float light, time;
        #ifdef FOG_EXP2
          uniform float fogDensity;
        #endif
        varying float kind, fade, away, turn, thick, tint;
        void main() {
          vec2 at = gl_PointCoord * 2.0 - 1.0;
          float r = length(at);
          if (r > 1.0) discard;
          // A wave has gone on and left it in the air.
          bool lamp = kind < 0.5 || kind > 2.5;
          if (seaRough > 0.0 && lamp && abs(place.y) < 3.2 && seaDepthAt(place) <= 0.0) discard;
          float clear = 1.0;
          #ifdef FOG_EXP2
            float path = away * mix(1.0, 0.32, min(1.0, tint));
            clear = exp(-fogDensity * fogDensity * path * path);
          #endif
          if (kind < 0.5) {
            float core = exp(-7.0 * r * r);
            gl_FragColor = vec4(mix(spark, pale, tint) * core * fade * clear * 1.5, 0.0);
          } else if (kind > 2.5) {
            float core = 0.55 * exp(-26.0 * r * r) + 0.2 * exp(-4.5 * r * r) * (1.0 - r);
            vec3 hue = tint < 0.5 ? halo : tint < 1.5 ? pale : others[int(tint - 1.5)];
            gl_FragColor = vec4(hue * core * fade * clear, 0.0);
          } else {
            float curl = sin(at.x * 3.0 + turn) * sin(at.y * 3.6 - turn * 1.7);
            float soft = max(0.0, 1.0 - r * (1.0 + 0.3 * curl));
            float alpha = fade * clear * (kind > 1.5 ? thick * soft : 0.34 * soft * (0.8 + 0.4 * curl));
            gl_FragColor = vec4((kind > 1.5 ? spray * vec3(0.52, 0.47, 0.46) : silt) * light * alpha, alpha);
          }
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          // Seen through the surface, the air's thin haze would leave all of this as bright as it is
          // close by. The water takes most of the red and much of the rest.
          if (seaEyeDepth <= 0.0 && seaDepthAt(place) > 0.0) {
            gl_FragColor *= seaSunk(vec3(0.0), place).a;
            gl_FragColor.rgb *= kind > 0.5 && kind < 2.5
              ? vec3(0.45, 0.75, 0.8)
              : exp(-seaClear * 2.0 * seaDepthAt(place));
          }
        }
      `,
    });
    this.points = new Points(geometry, material);
    this.points.name = 'sea-motes';
    this.points.frustumCulled = false;
    this.points.visible = false;
    render.add(this.points, 'effects');
  }

  stir(kind: Mote, at: Vec3, push: Vec3, size: number, life: number): void {
    const { from, look } = this;
    const i = this.next;
    this.next = i + 1 < COUNT ? i + 1 : HALOS;
    from.setXYZW(i, at[0], at[1], at[2], this.time.value);
    this.push.setXYZW(i, push[0], push[1], push[2], life);
    look.setXY(i, size, kinds[kind]);
    this.until = Math.max(this.until, this.time.value + life);
    this.dirty = true;
  }

  /** Light in the water round an animal, for this frame only. */
  halo(at: Vec3, size: number, strength: number, hue: Hue = 'warm'): void {
    const i = this.lamps;
    if (i >= HALOS || strength <= 0) return;
    this.lamps++;
    this.from.setXYZW(i, at[0], at[1], at[2], 0);
    this.push.setXYZW(i, 0, 0, 0, strength);
    this.look.setXY(i, size, 3 + PALE * hues.indexOf(hue));
  }

  /** `tall` is the height of the drawing buffer. */
  update(dt: number, light: number, tall: number): void {
    this.time.value += dt;
    this.light.value = light;
    this.tall.value = tall;
    this.points.visible = this.time.value < this.until || this.lamps > 0;
    for (let i = this.lamps; i < this.lit; i++) this.look.setXY(i, 0, 3);
    const lit = Math.max(this.lamps, this.lit);
    this.lit = this.lamps;
    this.lamps = 0;
    if (!this.dirty && !lit) return;
    for (const attribute of [this.from, this.push, this.look]) {
      attribute.clearUpdateRanges();
      if (!this.dirty) attribute.addUpdateRange(0, lit * attribute.itemSize);
      attribute.needsUpdate = true;
    }
    this.dirty = false;
  }

  dispose(): void {
    this.render.remove(this.points);
    this.points.geometry.dispose();
    this.points.material.dispose();
  }
}
