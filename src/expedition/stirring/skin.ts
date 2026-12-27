import {
  Color,
  DataTexture,
  LinearFilter,
  RepeatWrapping,
  Vector2,
  Vector4,
  type Texture,
} from 'three';
import { hueOf, SCRAPES, type Life } from './life';
import type { Manner } from './manner';

/**
 * How a hull looks that something has grown into, laid over whatever it is painted with. Veins run
 * out from the roots of the wings, the cells of the film lose their straight edges to them, and
 * freckles come through the skin, in a pattern that no other one has. It is all worked out from the
 * hull at rest, so it bends with the wings.
 */
export interface SkinUniforms {
  /** Four kinds of chance in every point, so that none has to be worked out while it is drawn. */
  readonly aliveChance: { readonly value: Texture };
  /** How far the freckles and the veins have come, what makes it unlike others, and its own light. */
  readonly alive: { readonly value: Vector4 };
  readonly aliveHue: { readonly value: Color };
  /** Where a hand is on it, and how much it feels of that. */
  readonly alivePalm: { readonly value: Vector4 };
  /** How far out a light has run along the wings. */
  readonly aliveRun: { value: number };
  /** For each scrape its place, the way it runs and half its length. Then how raw it is, and its scar. */
  readonly scrapes: { readonly value: Vector4[] };
  readonly scrapeAges: { readonly value: Vector2[] };
  readonly scrapeCount: { value: number };
}

const CHANCES = 64;
let chances: DataTexture | null = null;
/** The same for every hull, and made with the first one. */
export function chance(): DataTexture {
  if (chances) return chances;
  const all = new Uint8Array(CHANCES * CHANCES * 4);
  let seed = 20_261;
  for (let i = 0; i < all.length; i++) {
    seed = (Math.imul(seed, 1_664_525) + 1_013_904_223) >>> 0;
    all[i] = seed >>> 24;
  }
  chances = new DataTexture(all, CHANCES, CHANCES);
  chances.wrapS = chances.wrapT = RepeatWrapping;
  chances.magFilter = chances.minFilter = LinearFilter;
  chances.needsUpdate = true;
  return chances;
}

export const skinUniforms = (): SkinUniforms => ({
  aliveChance: { value: chance() },
  alive: { value: new Vector4() },
  aliveHue: { value: new Color(0, 0, 0) },
  alivePalm: { value: new Vector4() },
  aliveRun: { value: 9 },
  scrapes: { value: Array.from({ length: SCRAPES }, () => new Vector4()) },
  scrapeAges: { value: Array.from({ length: SCRAPES }, () => new Vector2()) },
  scrapeCount: { value: 0 },
});

/** `dark` is how little light there is where it is, from 0 to 1. Its own light is only seen then. */
export function showSkin(skin: SkinUniforms, life: Life, manner: Manner, dark: number): void {
  const light = 0.05 + 0.95 * dark;
  skin.alive.value.set(life.sign('freckles'), life.sign('veins'), life.own, light * manner.glow);
  if (life.company) skin.aliveHue.value.setRGB(...hueOf(life.deep));
  skin.alivePalm.value.set(...manner.palm, manner.pressed * (0.3 + 0.7 * dark));
  skin.aliveRun.value = manner.run;
  skin.scrapeCount.value = life.scrapes.length;
  for (const [i, { x, z, turn, long, raw, scar }] of life.scrapes.entries()) {
    skin.scrapes.value[i]?.set(x, z, turn, long);
    skin.scrapeAges.value[i]?.set(raw, scar);
  }
}

/** Chances for whatever is drawn on a hull. */
export const chanceLots = /* glsl */ `
  uniform sampler2D aliveChance;
  // Four of them that belong to one square of a grid.
  vec4 aliveLots(vec2 id) {
    return textureLod(aliveChance, (id + 0.5) / 64.0, 0.0);
  }
  // And four that go over smoothly from one square to the next.
  vec4 aliveDrifts(vec2 p) {
    vec2 i = floor(p), f = p - i;
    return textureLod(aliveChance, (i + f * f * (3.0 - 2.0 * f) + 0.5) / 64.0, 0.0);
  }
`;

/**
 * `aliveSkin(at, up)` takes a point of the hull at rest and how far its skin faces up. It gives what
 * the paint there is multiplied by, and the light that comes out of it.
 * `aliveWarp(at)` says how far the pattern of the film has been pulled out of line there.
 */
export const aliveSkin = /* glsl */ `
  ${chanceLots}
  uniform vec4 alive;
  uniform vec3 aliveHue;
  uniform vec4 alivePalm;
  uniform float aliveRun;
  uniform vec4 scrapes[${String(SCRAPES)}];
  uniform vec2 scrapeAges[${String(SCRAPES)}];
  uniform int scrapeCount;
  vec3 aliveWarp(vec3 at) {
    if (alive.y <= 0.0) return vec3(0.0);
    vec4 drift = aliveDrifts(at.xz * 3.1 + alive.z * 17.0) - 0.5;
    return vec3(drift.x, 0.0, drift.y) * 0.17 * alive.y;
  }
  // One order of veins: so many to a turn round the root of the wing, from so far out.
  float aliveVein(float turn, float far, float many, float from, float wide, float reach, float blur) {
    float t = turn * many;
    float off = abs(fract(t) - 0.5) / many * far * 6.2832;
    float lot = aliveLots(vec2(floor(t) + floor(alive.z * 97.0), many)).x;
    float ends = 1.0 - smoothstep(reach * (0.55 + 0.45 * lot) - 0.3, reach * (0.55 + 0.45 * lot), far);
    float thin = wide * (1.0 - 0.6 * smoothstep(0.3, 2.3, far));
    return ends * smoothstep(from, from + 0.25, far) * (1.0 - smoothstep(thin, thin + blur + 0.004, off))
      * min(1.0, thin / blur);
  }
  // A freckle in some of the squares of a grid, each of its own size and never in the middle.
  float aliveSpots(vec2 p, float size, float share, float blur) {
    if (share < 0.004) return 0.0;
    vec2 id = floor(p / size);
    vec2 q = p / size - id;
    // Which way round the grid lies on this one, so that no two hulls share a pattern.
    id += floor(alive.z * vec2(3111.0, 1777.0));
    vec4 lots = aliveLots(id);
    float lot = lots.x;
    if (lot > share) return 0.0;
    vec2 off = lots.yz * 0.5 + 0.25;
    float own = lots.w;
    float round_ = (0.09 + 0.15 * own * own) * min(1.0, 3.0 * (1.0 - lot / share));
    vec2 d = (q - off) * vec2(1.0, 0.72 + 0.5 * own);
    blur /= size;
    return (0.5 + 0.5 * aliveLots(id + 21.0).y) * (1.0 - smoothstep(0.4 * round_ - blur * 0.5, round_ + blur * 0.5, length(d)));
  }
  void aliveOn(vec3 at, float up, inout vec3 paint, inout vec3 light) {
    float out_ = abs(at.x);
    for (int i = 0; i < scrapeCount; i++) {
      vec4 s = scrapes[i];
      vec2 d = at.xz - s.xy;
      if (dot(d, d) > s.w * s.w + 0.006) continue;
      d = vec2(cos(s.z) * d.x + sin(s.z) * d.y, cos(s.z) * d.y - sin(s.z) * d.x);
      if (abs(d.x) > s.w || abs(d.y) > 0.075) continue;
      // A few grooves beside one another, no two as long or as deep, that wander a little.
      float t = d.y / 0.019 + 1.1 * aliveDrifts(vec2(d.x * 5.0, s.x * 9.0)).x - 0.5;
      vec4 lots = aliveLots(floor(vec2(t + 40.0, s.x * 31.0)));
      float lot = lots.x;
      float shift = (lots.y - 0.5) * 0.7 * s.w;
      float long_ = s.w * (0.25 + 0.6 * lot) * (1.0 - 0.6 * smoothstep(0.02, 0.075, abs(d.y)));
      float ends = 1.0 - smoothstep(0.35 * long_, long_, abs(d.x - shift));
      float line = ends * step(0.35, lot) * (1.0 - smoothstep(0.03, 0.05 + 0.16 * lot * ends, abs(fract(t) - 0.5)));
      float torn = smoothstep(0.12, 0.6, aliveDrifts(vec2(d.x * 38.0, t * 1.3)).x + 0.3);
      paint = mix(paint, vec3(0.17, 0.19, 0.2), 0.85 * line * torn * smoothstep(0.0, 0.5, scrapeAges[i].x));
      float scar = line * scrapeAges[i].y * (1.0 - scrapeAges[i].x);
      paint = mix(paint, vec3(0.86, 0.8, 0.74) * (0.75 + 0.25 * aliveHue), 0.5 * scar);
      light += aliveHue * scar * 0.35 * alive.w;
    }
    if (alive.x <= 0.0) return;
    // Out over the wing from its root, a little uneven, as nothing that grows is straight.
    vec2 root = vec2(out_ - 0.42, at.z + 0.55);
    float wander = aliveDrifts(at.xz * 1.7 + 4.0 + alive.z * 23.0).x + 0.4 * aliveDrifts(at.xz * 5.3).x;
    float far = length(root);
    float turn = atan(root.y, root.x) / 6.2832 + 0.05 * wander + 0.25;
    float reach = 0.4 + 2.9 * alive.y;
    // How much of the hull goes into one point of the picture. It has to be asked before any branch.
    float blur = max(fwidth(at.x) + fwidth(at.z), 1e-4);
    float vein = 0.0;
    if (alive.y > 0.0 && out_ > 0.6 && far < reach && abs(up) > 0.2) {
      vein = aliveVein(turn, far, 13.0, 0.3, 0.0062, reach, blur);
      vein = max(vein, 0.8 * aliveVein(turn + 0.013 * wander, far, 29.0, 0.95, 0.0042, reach, blur));
      vein = max(vein, 0.6 * aliveVein(turn - 0.02 * wander, far, 61.0, 1.45, 0.003, reach, blur));
      // They are drawn from above, and would run down anything steep in broad smears.
      vein *= smoothstep(0.6, 0.85, out_) * smoothstep(0.0, 0.25, alive.y) * smoothstep(0.2, 0.6, abs(up));
    }
    // Many underneath, large and small, and only a few on its back towards the trailing edges.
    float under = smoothstep(0.1, -0.3, up);
    // Where they crowd, that skin which is alive is never of one colour, and that no light in it is
    // even: it gathers in some places and is faint in others.
    vec4 drift = aliveDrifts(at.xz * 1.35 + alive.z * 57.0);
    float crowd = smoothstep(0.32, 0.75, drift.x);
    float share = alive.x * mix(0.5 * smoothstep(-0.1, 1.2, at.z + 0.2 * out_), 0.95, under) * (0.25 + 0.75 * crowd);
    float spot = max(aliveSpots(at.xz, 0.21, share * 0.7, blur), aliveSpots(at.zx + 5.0, 0.085, share, blur));
    paint *= mix(vec3(1.0), vec3(0.42, 0.44, 0.46) + 0.2 * aliveHue, 0.62 * spot);
    paint *= mix(vec3(1.0), vec3(0.66, 0.63, 0.6) + 0.22 * aliveHue, 0.5 * vein);
    paint *= 1.0 + 0.13 * alive.y * (drift.y - 0.5);
    vec3 away = at - alivePalm.xyz;
    float hand = alivePalm.w * exp(-dot(away, away) * 7.0);
    float behind = (far - aliveRun) * 3.4;
    float runs = exp(-behind * behind);
    float own = (0.12 + 0.36 * drift.z) * vein + 0.34 * spot;
    light += aliveHue * (own * alive.w + (0.1 + 1.6 * own) * (hand + 0.55 * runs * (0.25 + alive.w)));
  }
`;
