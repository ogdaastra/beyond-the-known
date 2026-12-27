import { Color, Vector2, Vector4 } from 'three';
import { hueOf, SCRAPES, type Life } from './life';
import type { Manner } from './manner';

/**
 * How a hull looks that something has grown into, laid over whatever it is painted with. Veins run
 * out from the roots of the wings, the cells of the film lose their straight edges to them, and
 * freckles come through the skin, in a pattern that no other one has. It is all worked out from the
 * hull at rest, so it bends with the wings.
 */
export interface SkinUniforms {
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

export const skinUniforms = (): SkinUniforms => ({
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

/**
 * `aliveSkin(at, up)` takes a point of the hull at rest and how far its skin faces up. It gives what
 * the paint there is multiplied by, and the light that comes out of it.
 * `aliveWarp(at)` says how far the pattern of the film has been pulled out of line there.
 */
export const aliveSkin = /* glsl */ `
  uniform vec4 alive;
  uniform vec3 aliveHue;
  uniform vec4 alivePalm;
  uniform float aliveRun;
  uniform vec4 scrapes[${String(SCRAPES)}];
  uniform vec2 scrapeAges[${String(SCRAPES)}];
  uniform int scrapeCount;
  float aliveLot(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  float aliveDrift(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(aliveLot(i), aliveLot(i + vec2(1.0, 0.0)), f.x),
      mix(aliveLot(i + vec2(0.0, 1.0)), aliveLot(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  vec3 aliveWarp(vec3 at) {
    if (alive.y <= 0.0) return vec3(0.0);
    vec2 p = at.xz * 3.1 + alive.z * 17.0;
    return vec3(aliveDrift(p) - 0.5, 0.0, aliveDrift(p + 9.7) - 0.5) * vec3(0.17, 0.0, 0.17) * alive.y;
  }
  // One order of veins: so many to a turn round the root of the wing, from so far out.
  float aliveVein(float turn, float far, float many, float from, float wide, float reach) {
    float t = turn * many;
    float off = abs(fract(t) - 0.5) / many * far * 6.2832;
    float lot = aliveLot(vec2(floor(t), many));
    float ends = 1.0 - smoothstep(reach * (0.55 + 0.45 * lot) - 0.3, reach * (0.55 + 0.45 * lot), far);
    float thin = wide * (1.0 - 0.6 * smoothstep(0.3, 2.3, far));
    float blur = max(fwidth(far) + fwidth(turn) * far * 6.2832, 1e-4);
    return ends * smoothstep(from, from + 0.25, far) * (1.0 - smoothstep(thin, thin + blur + 0.004, off))
      * min(1.0, thin / blur);
  }
  // A freckle in some of the squares of a grid, each of its own size and never in the middle.
  float aliveSpots(vec2 p, float size, float share) {
    vec2 id = floor(p / size);
    vec2 q = p / size - id;
    float lot = aliveLot(id + alive.z * 311.0);
    if (lot > share) return 0.0;
    vec2 off = vec2(aliveLot(id + 3.1), aliveLot(id + 7.9)) * 0.5 + 0.25;
    float own = aliveLot(id + 13.7);
    float round_ = (0.09 + 0.15 * own * own) * min(1.0, 3.0 * (1.0 - lot / share));
    vec2 d = (q - off) * vec2(1.0, 0.72 + 0.5 * own);
    float blur = max(fwidth(p.x) + fwidth(p.y), 1e-4) / size;
    return (0.5 + 0.5 * aliveLot(id + 21.3)) * (1.0 - smoothstep(0.4 * round_ - blur * 0.5, round_ + blur * 0.5, length(d)));
  }
  void aliveOn(vec3 at, float up, inout vec3 paint, inout vec3 light) {
    float out_ = abs(at.x);
    for (int i = 0; i < scrapeCount; i++) {
      vec4 s = scrapes[i];
      vec2 d = at.xz - s.xy;
      d = vec2(cos(s.z) * d.x + sin(s.z) * d.y, cos(s.z) * d.y - sin(s.z) * d.x);
      if (abs(d.x) > s.w || abs(d.y) > 0.075) continue;
      // A few grooves beside one another, no two as long or as deep, that wander a little.
      float t = d.y / 0.019 + 1.1 * aliveDrift(vec2(d.x * 5.0, s.x * 9.0)) - 0.5;
      float lot = aliveLot(vec2(floor(t) + 40.0, s.x * 31.0));
      float shift = (aliveLot(vec2(floor(t) + 7.0, s.y * 17.0)) - 0.5) * 0.7 * s.w;
      float long_ = s.w * (0.25 + 0.6 * lot) * (1.0 - 0.6 * smoothstep(0.02, 0.075, abs(d.y)));
      float ends = 1.0 - smoothstep(0.35 * long_, long_, abs(d.x - shift));
      float line = ends * step(0.35, lot) * (1.0 - smoothstep(0.03, 0.05 + 0.16 * lot * ends, abs(fract(t) - 0.5)));
      float torn = smoothstep(0.12, 0.6, aliveDrift(vec2(d.x * 38.0, t * 1.3)) + 0.3);
      paint = mix(paint, vec3(0.17, 0.19, 0.2), 0.85 * line * torn * smoothstep(0.0, 0.5, scrapeAges[i].x));
      float scar = line * scrapeAges[i].y * (1.0 - scrapeAges[i].x);
      paint = mix(paint, vec3(0.86, 0.8, 0.74) * (0.75 + 0.25 * aliveHue), 0.5 * scar);
      light += aliveHue * scar * 0.35 * alive.w;
    }
    if (alive.x <= 0.0) return;
    // Out over the wing from its root, a little uneven, as nothing that grows is straight.
    vec2 root = vec2(out_ - 0.42, at.z + 0.55);
    float wander = aliveDrift(at.xz * 1.7 + 4.0 + alive.z * 23.0) + 0.4 * aliveDrift(at.xz * 5.3);
    float far = length(root);
    float turn = atan(root.y, root.x) / 6.2832 + 0.05 * wander + 0.25;
    float reach = 0.4 + 2.9 * alive.y;
    float vein = 0.0;
    if (alive.y > 0.0 && out_ > 0.6) {
      vein = aliveVein(turn, far, 13.0, 0.3, 0.0062, reach);
      vein = max(vein, 0.8 * aliveVein(turn + 0.013 * wander, far, 29.0, 0.95, 0.0042, reach));
      vein = max(vein, 0.6 * aliveVein(turn - 0.02 * wander, far, 61.0, 1.45, 0.003, reach));
      // They are drawn from above, and would run down anything steep in broad smears.
      vein *= smoothstep(0.6, 0.85, out_) * smoothstep(0.0, 0.25, alive.y) * smoothstep(0.2, 0.6, abs(up));
    }
    // Many underneath, large and small, and only a few on its back towards the trailing edges.
    float under = smoothstep(0.1, -0.3, up);
    float crowd = smoothstep(0.32, 0.75, aliveDrift(at.xz * 1.35 + alive.z * 57.0));
    float share = alive.x * mix(0.5 * smoothstep(-0.1, 1.2, at.z + 0.2 * out_), 0.95, under) * (0.25 + 0.75 * crowd);
    float spot = max(aliveSpots(at.xz, 0.21, share * 0.7), aliveSpots(at.zx + 5.0, 0.085, share));
    paint *= mix(vec3(1.0), vec3(0.42, 0.44, 0.46) + 0.2 * aliveHue, 0.62 * spot);
    paint *= mix(vec3(1.0), vec3(0.66, 0.63, 0.6) + 0.22 * aliveHue, 0.5 * vein);
    // Skin that is alive is never of one colour from end to end.
    paint *= 1.0 + 0.13 * alive.y * (aliveDrift(at.xz * 2.3 + alive.z * 41.0) - 0.5);
    float hand = alivePalm.w * exp(-dot(at - alivePalm.xyz, at - alivePalm.xyz) * 7.0);
    float runs = exp(-pow((far - aliveRun) * 3.4, 2.0));
    // No light in it is even. It gathers in some places and is faint in others.
    float pools = aliveDrift(at.xz * 3.7 + alive.z * 71.0);
    float own = (0.12 + 0.36 * pools) * vein + 0.34 * spot;
    light += aliveHue * (own * alive.w + (0.1 + 1.6 * own) * (hand + 0.55 * runs * (0.25 + alive.w)));
  }
`;
