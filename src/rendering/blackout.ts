import { BufferGeometry, Float32BufferAttribute, Mesh, ShaderMaterial } from 'three';
import { SYSTEM_ORDER, type GameServices, type GameSystem } from '../contracts';

const { exp, max, min, PI, sin } = Math;
const ramp = (n: number, from: number, to: number) => {
  const t = max(0, min(1, (n - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** What somebody sees who has the bends that badly, each from 0 to 1. They come in this order. */
export const sightOf = (level: number) => ({
  red: ramp(level, 0.18, 0.75),
  split: ramp(level, 0.22, 0.8),
  swim: ramp(level, 0.32, 0.85),
});

const veil = {
  vertexShader: `
    varying vec2 at;
    void main() {
      at = position.xy;
      gl_Position = vec4(position.xy, 0.0, 1.0);
    }`,
  // Blood before the eyes, thickest at the rim, and over it the places where they see nothing at
  // all. Those are soft, because no part of an eye can look straight at them.
  fragmentShader: `
    uniform float red, dark, shut, seconds, aspect;
    varying vec2 at;
    float hash(vec2 p) {
      vec3 q = fract(vec3(p.xyx) * 0.1031);
      q += dot(q, q.yzx + 33.33);
      return fract((q.x + q.y) * q.z);
    }
    float noise(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
      return mix(
        mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
        mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
        f.y
      );
    }
    void main() {
      vec2 p = vec2(at.x * aspect, at.y);
      float rim = smoothstep(0.25, 1.35, length(at * vec2(0.92, 1.0)));
      float blood = red * (0.26 + 0.54 * rim);
      float black = 0.0;
      if (dark > 0.0) {
        // Round and uneven, each with a place and a size of its own. They run into each other as they
        // grow. The rim goes first, and the middle of the view last of all.
        vec2 q = p * 1.45 + 0.12 * sin(seconds * vec2(0.31, 0.23));
        q += 0.34 * (vec2(noise(p * 2.3 + 7.0), noise(p * 2.3 + 19.0)) - 0.5);
        vec2 home = floor(q);
        float clear = 1.0;
        for (int i = 0; i < 9; i++) {
          vec2 cell = home + vec2(float(i % 3), float(i / 3)) - 1.0;
          float own = hash(cell + 4.0);
          vec2 middle = cell + 0.5 + 0.62 * (vec2(hash(cell + 11.0), hash(cell + 23.0)) - 0.5);
          float grown = max(0.0, dark * (1.0 + 0.35 * rim) - 0.42 * own) * 1.25;
          clear *= smoothstep(0.35 * grown - 0.08, grown + 0.14, length(q - middle)) + step(grown, 0.0) * 9.0;
          clear = min(clear, 1.0);
        }
        black = max((1.0 - clear) * smoothstep(0.0, 0.2, dark), smoothstep(0.86, 1.0, dark));
      }
      if (shut > 0.0) {
        // Too little air: it gets dark from the rim inwards, softly, and never in the middle.
        float far = length(at * vec2(0.8, 1.0));
        black = max(black, 0.92 * smoothstep(1.12 - 0.72 * shut, 1.5 - 0.42 * shut, far) * smoothstep(0.0, 0.25, shut));
      }
      float a = black + blood * (1.0 - black);
      if (a < 0.004) discard;
      gl_FragColor = vec4(mix(vec3(0.0), vec3(0.3, 0.004, 0.006), blood * (1.0 - black) / a), a);
      #include <colorspace_fragment>
    }`,
};

/**
 * What the bends do to their eyes: the view reddens, its colours come apart, it sways, and in the end
 * dark patches grow until nothing is left. A sharp pain reddens it too. Nothing is drawn, and nothing is paid, while they are well.
 * With reduced motion nothing sways or drifts.
 */
export class Blackout implements GameSystem {
  readonly id = 'blackout';
  readonly order = SYSTEM_ORDER.render - 2;
  private readonly uniforms = {
    red: { value: 0 },
    dark: { value: 0 },
    shut: { value: 0 },
    seconds: { value: 0 },
    aspect: { value: 16 / 9 },
  };
  private readonly geometry = new BufferGeometry();
  private readonly material = new ShaderMaterial({
    ...veil,
    uniforms: this.uniforms,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  private readonly mesh = new Mesh(this.geometry, this.material);
  /** What is shown follows what is so, and a save or a rescue ends it softly. */
  private level = 0;
  private dark = 0;
  /** Drawn a few times at the start, clear, so that the first time costs nothing. */
  private warm = 3;
  private services: Pick<GameServices, 'render' | 'clock' | 'survival'> | null = null;

  constructor(
    private readonly still: () => boolean,
    /** How much the view may sway, from 0 to 1. */
    private readonly share: () => number,
    /** How red a sharp pain makes the view, from 0 to 1. */
    private readonly pain: () => number = () => 0,
    /** How far the view closes in on somebody who holds their breath, from 0 to 1. */
    private readonly airless: () => number = () => 0,
    /** How far their eyes still are from agreeing on what they see, from 0 to 1, after sleep. */
    private readonly drowsy: () => number = () => 0,
  ) {
    this.geometry.setAttribute(
      'position',
      new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3),
    );
    this.mesh.name = 'blackout';
    this.mesh.frustumCulled = false;
    // Under their eyelids.
    this.mesh.renderOrder = 58;
  }

  init(services: GameServices): void {
    this.services = services;
    services.render.add(this.mesh, 'viewmodel');
  }

  update(dt: number): void {
    const { services, uniforms, mesh } = this;
    if (!services) return;
    const { render, survival, clock } = services;
    const { bends, condition } = survival ?? {};
    const still = this.still();
    const k = 1 - exp(-6 * dt);
    this.level += ((bends?.level ?? 0) - this.level) * k;
    this.dark += ((bends?.dark(condition ?? 1) ?? 0) - this.dark) * k;
    if (!clock.paused && !still) uniforms.seconds.value = (uniforms.seconds.value + dt) % 3600;
    const { red, split, swim } = sightOf(this.level);
    const seconds = uniforms.seconds.value;
    const drowsy = still ? 0 : this.drowsy() * this.share();
    render.reel?.(
      max(split, 0.62 * drowsy),
      max(still ? 0 : swim * this.share(), 0.3 * drowsy),
      seconds,
    );
    // It comes and goes with a slow heart.
    const beats = still ? 0.92 : 0.9 + 0.1 * sin(seconds * 2 * PI * 0.9);
    const blood = max(red * beats, this.pain());
    uniforms.red.value = blood;
    uniforms.dark.value = this.dark < 0.004 ? 0 : this.dark;
    const shut = (uniforms.shut.value = this.airless());
    uniforms.aspect.value = render.camera.aspect;
    if (this.warm > 0) this.warm--;
    mesh.visible = blood > 0.002 || this.dark > 0.004 || shut > 0.004 || this.warm > 0;
  }

  dispose(): void {
    const { render } = this.services ?? {};
    render?.reel?.(0, 0, 0);
    render?.remove(this.mesh);
    this.geometry.dispose();
    this.material.dispose();
    this.services = null;
  }
}
