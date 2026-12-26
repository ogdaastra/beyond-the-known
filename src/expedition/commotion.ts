import {
  Color,
  CustomBlending,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  PlaneGeometry,
  ShaderMaterial,
  Vector3,
} from 'three';

const COUNT = 640;
/** What a puff is made of. The card works each of them out in its own way. */
export const DUST = 0;
export const CLOD = 1;
/** Water, which is a stone that shines and is drawn out as it flies. */
export const DROP = 1.25;
export const SPARK = 2;
export const BUBBLE = 3;

const CLEAR = new Color(1, 1, 1);
const BLUE = new Color(0.42, 0.82, 0.95);

/** Dust, silt, pebbles, sparks, bubbles and steam in one draw, worked out on the card. */
export class Commotion {
  private readonly lists: Readonly<
    Record<'born' | 'moving' | 'tint' | 'made', InstancedBufferAttribute>
  >;
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  readonly uniforms = {
    now: { value: 0 },
    light: { value: new Color(1, 1, 1) },
    /** Where its lamps are and look, and how strong they are. Silt shows in their beam. */
    lamp: { value: new Vector3() },
    beam: { value: new Vector3(0, 0, -1) },
    glare: { value: 0 },
  };
  private readonly colour = new Color();
  private next = 0;
  private until = 0;

  constructor(name: string) {
    const plane = new PlaneGeometry(1, 1);
    const geometry = new InstancedBufferGeometry();
    geometry.index = plane.index;
    geometry.setAttribute('position', plane.getAttribute('position'));
    const list = (value = 0) =>
      new InstancedBufferAttribute(new Float32Array(COUNT * 4).fill(value), 4);
    this.lists = { born: list(-99), moving: list(), tint: list(), made: list() };
    for (const [name, attribute] of Object.entries(this.lists))
      geometry.setAttribute(name, attribute);
    geometry.instanceCount = COUNT;
    this.mesh = new Mesh(
      geometry,
      new ShaderMaterial({
        uniforms: this.uniforms,
        userData: { inSea: true },
        transparent: true,
        depthWrite: false,
        blending: CustomBlending,
        blendSrc: OneFactor,
        blendDst: OneMinusSrcAlphaFactor,
        vertexShader: `
          attribute vec4 born;   // Where, and when.
          attribute vec4 moving; // Which way, and for how long.
          attribute vec4 tint;
          attribute vec4 made;   // Of what, how wide at first and at last, and how fast it falls.
          uniform float now, glare;
          uniform vec3 light, lamp, beam;
          varying vec2 vAt;
          varying vec4 vTint;
          varying vec3 vMade;
          varying float vSeed;
          varying vec3 vWhere;
          void main() {
            float s = now - born.w;
            float t = s / max(0.01, moving.w);
            float kind = made.x;
            float soft = 1.0 - step(0.5, kind);
            float drop = step(0.5, kind) * step(kind, 2.5);
            float bubble = step(2.5, kind);
            vAt = position.xy * 2.0;
            vSeed = fract(born.x * 7.31 + born.z * 3.17 + born.w);
            // Dust is stopped by the air at once. Stones and sparks go on, and come down.
            float drag = mix(mix(2.6, 1.3, bubble), 0.5, drop);
            vec3 at = born.xyz + moving.xyz * (1.0 - exp(-drag * s)) / drag;
            at.y -= 0.5 * made.w * s * s * drop - soft * (-made.w) * s;
            at.y += bubble * (1.4 + 0.8 * vSeed) * s;
            at.xz += bubble * 0.06 * vec2(sin(s * 9.0 + vSeed * 40.0), cos(s * 7.0 + vSeed * 30.0));
            vWhere = at;
            float size = mix(made.y, made.z, soft * sqrt(clamp(t, 0.0, 1.0)) + bubble * t);
            vec4 view = viewMatrix * vec4(at, 1.0);
            float shows = mix(smoothstep(0.0, 0.1, t) * (1.0 - t) * (1.0 - t), 1.0 - smoothstep(0.75, 1.0, t), 1.0 - soft);
            // Nobody wants a face full of it.
            shows *= mix(1.0, smoothstep(0.9, 3.6, -view.z), soft);
            vec3 to = at - lamp;
            float far = length(to);
            float lit = glare * smoothstep(0.86, 0.97, dot(to / max(0.01, far), beam)) / (1.0 + 0.03 * far * far);
            float spark = step(1.5, kind) * step(kind, 2.5);
            vTint = vec4(tint.rgb * mix(light + lit * vec3(1.0, 0.94, 0.8), vec3(1.0), spark), tint.a * shows);
            float streak = max(spark, step(1.2, kind) * step(kind, 1.5));
            vMade = vec3(kind, spark, t);
            // A spark is drawn out along the way it flies.
            vec3 way = (viewMatrix * vec4(moving.xyz - vec3(0.0, made.w * s, 0.0), 0.0)).xyz;
            vec2 along = normalize(way.xy + vec2(0.0001, 0.0));
            vec2 flat_ = position.xy * size;
            vec2 long_ = (along * position.y * (1.0 + mix(0.22, 1.1, spark) * length(way.xy)) + vec2(along.y, -along.x) * position.x) * size;
            view.xy += mix(flat_, long_, streak);
            gl_Position = t < 0.0 || t > 1.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * view;
          }`,
        fragmentShader: `
          #include <sea_from_above>
          varying vec2 vAt;
          varying vec4 vTint;
          varying vec3 vMade;
          varying float vSeed;
          varying vec3 vWhere;
          float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
          float noise(vec2 p) {
            vec2 i = floor(p), f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
              mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
          }
          void main() {
            float far = length(vAt);
            float a = vTint.a;
            vec3 colour = vTint.rgb;
            if (vMade.x < 0.5) {
              // It billows: thick in some places and thin in others, and lit from above.
              vec2 own = vec2(vSeed * 37.0, vSeed * 91.0);
              float thick = 0.62 * noise(vAt * 1.7 + own) + 0.38 * noise(vAt * 4.4 + own * 1.7);
              a *= (1.0 - smoothstep(0.1, 1.0, far)) * smoothstep(0.12, 0.72, thick + 0.4 * (1.0 - far));
              colour *= 0.92 + 0.34 * vAt.y + 0.9 * (thick - 0.5);
            } else if (vMade.x > 1.2 && vMade.x < 1.5) {
              a *= 1.0 - smoothstep(0.35, 1.0, far);
              colour *= 0.85 + 0.4 * vAt.y;
            } else if (vMade.x < 1.5) {
              // A stone is not round.
              float round_ = atan(vAt.y, vAt.x);
              float edge = 0.78 + 0.1 * sin(round_ * 2.0 + vSeed * 20.0) + 0.08 * sin(round_ * 5.0 + vSeed * 50.0);
              a *= 1.0 - smoothstep(edge - 0.1, edge, far);
              colour *= 0.8 + 0.5 * vAt.y;
            } else if (vMade.x < 2.5) {
              a *= 1.0 - smoothstep(0.2, 1.0, far);
              colour *= mix(3.0, 1.0, vMade.z);
            } else {
              float ring = smoothstep(0.55, 0.85, far) * (1.0 - smoothstep(0.9, 1.0, far));
              float shine = 1.0 - smoothstep(0.0, 0.3, length(vAt - vec2(-0.35, 0.4)));
              a *= clamp(ring * 0.8 + shine + 0.1 * (1.0 - step(1.0, far)), 0.0, 1.0);
              colour *= 1.0 + shine;
            }
            if (a < 0.004) discard;
            gl_FragColor = vec4(colour, 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
            vec4 sunk = seaSunk(gl_FragColor.rgb, vWhere);
            gl_FragColor.rgb = sunk.rgb;
            a *= sunk.a;
            // Light of its own is added to what is behind it. Everything else covers it.
            gl_FragColor = vec4(gl_FragColor.rgb * a, a * (1.0 - vMade.y));
          }`,
      }),
    );
    this.mesh.name = name;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  /** One piece of something: where, how fast it goes, for how long, how wide, and how it falls. */
  puff(
    kind: number,
    at: Vector3,
    way: Vector3,
    life: number,
    [first, last]: readonly [number, number],
    tint: number,
    show: number,
    falls = 0,
  ): void {
    const { born, moving, tint: tints, made } = this.lists;
    const i = this.next;
    this.next = (i + 1) % COUNT;
    const now = this.uniforms.now.value;
    born.setXYZW(i, at.x, at.y, at.z, now);
    moving.setXYZW(i, way.x, way.y, way.z, life);
    this.colour.set(tint).multiplyScalar(0.86 + Math.random() * 0.28);
    tints.setXYZW(i, this.colour.r, this.colour.g, this.colour.b, show);
    made.setXYZW(i, kind, first, last, falls);
    for (const list of Object.values(this.lists)) list.needsUpdate = true;
    this.until = Math.max(this.until, now + life);
  }
  update(dt: number, daylight: number, wet: boolean): void {
    const { now, light } = this.uniforms;
    now.value += dt;
    // Water takes the red out of whatever light there is.
    light.value.copy(wet ? BLUE : CLEAR).multiplyScalar(0.06 + 0.94 * daylight);
    this.mesh.visible = now.value < this.until;
  }
  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
