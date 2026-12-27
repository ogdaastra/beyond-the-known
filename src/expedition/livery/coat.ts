import { CanvasTexture, Color, Vector2, Vector3, Vector4, type Texture } from 'three';
import { WING, wingSweep } from '../manta-model';
import { chance, chanceLots } from '../stirring/skin';
import { paints, patterns, PRINTS, DRIES, type Coat, type Livery, type Paint } from './livery';

/**
 * Paint on a hull, put on by somebody with a roller, some tape and a set of stencils. It lies on
 * what the yard painted, under the cells of the film and under whatever comes through the skin. It
 * is worked out from the hull at rest, so it bends with the wings.
 */
export interface CoatUniforms {
  readonly aliveChance: { readonly value: Texture };
  /** Which of the skin, the trim and the wings have any paint on them, and how far the roller is. */
  readonly coatOn: { readonly value: Vector4 };
  readonly coatSkin: { readonly value: Color };
  readonly coatTrim: { readonly value: Color };
  readonly coatInk: { readonly value: Color };
  /** What was on it before, for as long as the roller is still going over that. */
  readonly coatHad: { readonly value: Vector4 };
  readonly coatHadSkin: { readonly value: Color };
  readonly coatHadTrim: { readonly value: Color };
  readonly coatHadInk: { readonly value: Color };
  /** The pattern on the wings, the one before it, and how wet it all is. */
  readonly coatKind: { readonly value: Vector3 };
  readonly coatName: { value: Texture };
  /** Half the metres that the name is long, or 0. Then how light the letters are. */
  readonly coatNamed: { readonly value: Vector2 };
  readonly coatPrints: { readonly value: Vector4[] };
  readonly coatAlong: { readonly value: Vector3[] };
  readonly coatAcross: { readonly value: Vector3[] };
  readonly coatPrinted: { value: number };
}

/** Seconds that it takes to go over all of it. */
const ROLLS = 1.7;
const tint = (key: Paint) => new Color(paints.find((one) => one.key === key)?.tint ?? 0xffffff);
const kind = ({ pattern }: Coat) => patterns.findIndex(({ key }) => key === pattern);

/** Pixels of the name, and metres that its letters are high. */
const [WIDE, HIGH] = [1024, 128];
const LETTER = 0.102;
/** Where on the flanks of the hull its middle is, and how high up. */
const [NAME_Z, NAME_Y] = [-0.16, 0.205];

const FACE = '"Saira Stencil One", Saira, sans-serif';
/** The stencils come with the first name that is written anywhere. */
export const stencils = (text: string): Promise<unknown> =>
  document.fonts.load(`400 ${String(HIGH)}px "Saira Stencil One"`, text).catch(() => null);

/** One name, held up letter by letter and dabbed on. No two of the same letter come out the same. */
class NamePlate {
  private readonly canvas = document.createElement('canvas');
  readonly texture = new CanvasTexture(this.canvas);
  /** Half its length in metres. */
  half = 0;
  private text = '';

  constructor() {
    this.canvas.width = WIDE;
    this.canvas.height = HIGH;
    this.texture.anisotropy = 8;
  }

  write(text: string): void {
    if (text === this.text) return;
    this.text = text;
    this.draw();
    if (text)
      void stencils(text).then(() => {
        if (this.text === text) this.draw();
      });
  }

  private draw(): void {
    const { canvas, texture } = this;
    const c = canvas.getContext('2d', { willReadFrequently: true });
    const letters = Array.from(this.text.toUpperCase());
    if (!c) return;
    c.globalCompositeOperation = 'source-over';
    c.filter = 'none';
    c.fillStyle = '#000';
    c.fillRect(0, 0, WIDE, HIGH);
    const size = 112;
    c.font = `400 ${String(size)}px ${FACE}`;
    c.textBaseline = 'alphabetic';
    c.textAlign = 'center';
    const gap = 9;
    const wide = letters.map((letter) => c.measureText(letter).width + gap);
    const long = wide.reduce((a, b) => a + b, 0);
    const fit = Math.min(1, (WIDE * 0.88) / Math.max(1, long));
    let seed = 7;
    const lot = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5;
    const all = (dab: (letter: string) => void) => {
      seed = 7;
      let x = WIDE / 2 - (long * fit) / 2;
      for (const [i, letter] of letters.entries()) {
        const w = (wide[i] ?? 0) * fit;
        seed = (seed + letter.charCodeAt(0) * 131) % 2147483647;
        c.save();
        c.translate(x + w / 2 + lot() * 3, HIGH * 0.8 + lot() * 5);
        c.rotate(lot() * 0.045);
        c.scale(fit, 1);
        dab(letter);
        c.restore();
        x += w;
      }
    };
    // Some of it creeps in under the plate.
    c.globalAlpha = 0.22;
    c.filter = 'blur(5px)';
    c.fillStyle = '#fff';
    all((letter) => {
      c.fillText(letter, 0, 0);
    });
    c.globalAlpha = 1;
    c.filter = 'blur(0.8px)';
    all((letter) => {
      const thin = 0.88 + 0.12 * (lot() + 0.5);
      c.fillStyle = `rgb(${String(Math.round(255 * thin))} 0 0)`;
      c.fillText(letter, 0, 0);
    });
    c.filter = 'none';
    // Letters are 0.7 of their size high. Those of a long name stand closer, and are as high.
    const pixel = LETTER / (size * 0.7);
    this.half = letters.length ? (WIDE * pixel) / 2 : 0;
    texture.needsUpdate = true;
  }
  dispose(): void {
    this.texture.dispose();
  }
}

/** The paint on one hull, as it is drawn. It follows what somebody has made of that hull. */
export class CoatOfPaint {
  /** Most of them are never called anything. */
  private plate: NamePlate | null = null;
  readonly uniforms: CoatUniforms = {
    aliveChance: { value: chance() },
    coatOn: { value: new Vector4(0, 0, 0, 1) },
    coatSkin: { value: new Color() },
    coatTrim: { value: new Color() },
    coatInk: { value: new Color() },
    coatHad: { value: new Vector4(0, 0, 0, 0) },
    coatHadSkin: { value: new Color() },
    coatHadTrim: { value: new Color() },
    coatHadInk: { value: new Color() },
    coatKind: { value: new Vector3() },
    coatName: { value: chance() },
    coatNamed: { value: new Vector2() },
    coatPrints: { value: Array.from({ length: PRINTS }, () => new Vector4()) },
    coatAlong: { value: Array.from({ length: PRINTS }, () => new Vector3()) },
    coatAcross: { value: Array.from({ length: PRINTS }, () => new Vector3()) },
    coatPrinted: { value: 0 },
  };
  private of: Livery | null = null;
  private worn: Coat | null = null;
  private rolled = 1;

  show(dt: number, livery: Livery, still: boolean): void {
    const { uniforms: u } = this;
    const { worn, prints, title, wet } = livery;
    if (livery !== this.of || worn !== this.worn) {
      const over = livery === this.of && !still;
      this.of = livery;
      this.worn = worn;
      this.rolled = over ? 0 : 1;
      this.lay(worn);
    }
    if (this.rolled < 1) this.rolled = Math.min(1, this.rolled + dt / ROLLS);
    u.coatOn.value.w = this.rolled;
    u.coatKind.value.z = wet / DRIES;
    if (title && !this.plate) {
      this.plate = new NamePlate();
      u.coatName.value = this.plate.texture;
    }
    this.plate?.write(title);
    u.coatNamed.value.x = this.plate?.half ?? 0;
    u.coatPrinted.value = prints.length;
    for (const [i, { at, along, across, deep }] of prints.entries()) {
      u.coatPrints.value[i]?.set(...at, deep);
      u.coatAlong.value[i]?.set(...along);
      u.coatAcross.value[i]?.set(...across);
    }
  }

  private lay(worn: Coat): void {
    const { uniforms: u } = this;
    u.coatHad.value.copy(u.coatOn.value);
    u.coatHadSkin.value.copy(u.coatSkin.value);
    u.coatHadTrim.value.copy(u.coatTrim.value);
    u.coatHadInk.value.copy(u.coatInk.value);
    u.coatKind.value.y = u.coatKind.value.x;
    const skin = tint(worn.skin);
    u.coatOn.value.x = worn.skin === 'magnolia' ? 0 : 1;
    u.coatOn.value.y = worn.trim === 'hi_vis' ? 0 : 1;
    u.coatOn.value.z = worn.pattern === 'plain' ? 0 : 1;
    u.coatSkin.value.copy(skin);
    u.coatTrim.value.copy(tint(worn.trim));
    u.coatInk.value.copy(tint(worn.ink));
    u.coatKind.value.x = kind(worn);
    // Dark letters, or light ones where nobody could read those.
    u.coatNamed.value.y = 0.21 * skin.r + 0.72 * skin.g + 0.07 * skin.b < 0.2 ? 1 : 0;
  }
  dispose(): void {
    this.plate?.dispose();
  }
}

const float = (value: number) => value.toFixed(4);

/**
 * `coatOver(part, at, up, paint, gloss)` lays all of it over what the yard painted. `part` is what
 * sort of skin it is: 1 and 2 for the skin itself and 3 for its trim. With `HULL` there are wings
 * to put a pattern on, and flanks for a name.
 */
const rolled = /* glsl */ `
  uniform vec4 coatOn, coatHad;
  uniform vec3 coatSkin, coatTrim, coatInk, coatHadSkin, coatHadTrim, coatHadInk, coatKind;
  // Metres from the edge of the pattern, and less than nothing inside it.
  float coatShape(vec3 at, float shape) {
    float o = abs(at.x);
    float sweep = max(0.0, o - ${float(WING.root)});
    // Along the hull, as it is before the wings are swept back. Less than nothing is ahead.
    float a = at.z - sweep * sweep * ${float(wingSweep)};
    float side = step(0.0, at.x) * 7.0;
    // Nobody tapes a line quite straight, nor the same on both wings.
    vec2 off = aliveDrifts(vec2(o * 3.0 + side, a * 3.0)).xy - 0.5;
    if (shape < 1.5) return abs(o - 1.66 + 0.012 * off.x) - 0.2;
    if (shape < 2.5) {
      float n = clamp(floor((o - 1.3) / 0.2 + 0.5), 0.0, 3.0);
      return abs(o - 1.3 - 0.2 * n + 0.01 * off.x) - 0.052;
    }
    if (shape < 3.5) {
      float v = a - 0.62 * o + 0.014 * off.x;
      float n = clamp(floor((v + 1.5) / 0.42 + 0.5), 0.0, 2.0);
      return (abs(v + 1.5 - 0.42 * n) - 0.105) * 0.85;
    }
    if (shape < 4.5) return 1.93 + 0.1 * a * a - o + 0.012 * off.x;
    // The rest is done by hand, with a brush.
    off += 0.5 * (aliveDrifts(vec2(o * 9.0 + side, a * 9.0)).xy - 0.5);
    if (shape < 5.5) {
      // The two pale marks that many a manta has behind its head.
      vec2 p = vec2(o - 1.32, a + 0.5) + 0.05 * off;
      float body = length(p * vec2(0.8, 1.25)) - 0.34;
      float bite = 0.3 - length((p - vec2(0.18, 0.34)) * vec2(0.9, 1.1));
      return max(body, bite);
    }
    if (shape < 6.5) {
      vec2 p = vec2(o - 1.62, (a - 0.12) * 1.06) + 0.035 * off;
      float r = length(p);
      // Heavier on the side that the pupil looks to.
      return min(abs(r - 0.265) - 0.04 + 0.065 * (p.x + p.y), length(p + vec2(0.045, 0.05)) - 0.12);
    }
    float n = clamp(floor((a + 0.3) / 0.3 + 0.5), -1.0, 2.0);
    float run = a + 0.3 - 0.3 * n + 0.055 * sin(o * 10.0 + n * 1.3 + side) + 0.03 * off.x;
    // A brush runs dry on the way out.
    return max((abs(run) - 0.045 * (1.15 - 0.3 * smoothstep(1.0, 2.2, o))) * 0.85, 1.0 + 0.06 * n - o);
  }
  // One whole coat. The last number says how much of what is here is paint.
  vec4 coatLaid(vec3 yard, float part, vec3 at, vec4 on, vec3 skin, vec3 trim, vec3 ink, float shape, float blur) {
    vec4 grain = aliveDrifts(at.xz * vec2(19.0, 3.7));
    vec4 fine = aliveDrifts(at.xz * 71.0 + at.y * 53.0);
    // Lanes of a roller, that lie a little over one another and take more or less with them.
    float lane = fract(abs(at.x) / 0.21 + 0.04 * grain.y);
    float lap = smoothstep(0.07, 0.0, min(lane, 1.0 - lane));
    float body_ = (0.965 + 0.05 * grain.x + 0.035 * (fine.x - 0.5)) * (1.0 - 0.05 * lap);
    // Where it was rolled out too far, what is under it comes through.
    float thin = 0.065 * smoothstep(0.62, 0.95, grain.z) * (1.0 - lap);
    bool edge = part > 2.5;
    vec4 laid = vec4(yard, 0.0);
    if ((edge ? on.y : on.x) > 0.5) laid = vec4(mix(edge ? trim : skin * (part > 1.5 ? 1.05 : 1.0), yard, thin) * body_, 1.0);
    #ifdef HULL
      if (on.z > 0.5 && !edge && abs(at.x) > 0.86 && at.z < 1.25) {
        float d = coatShape(at, shape) + 0.003 * (fine.y - 0.5);
        float ink_ = 1.0 - smoothstep(-blur, blur, d);
        laid = mix(laid, vec4(mix(ink, laid.rgb, 0.8 * thin) * body_, 1.0), ink_);
      }
    #endif
    return laid;
  }
  float coatOver(float part, vec3 at, float up, inout vec3 paint, inout float gloss) {
    // Most of them have never been painted, and that must not cost anything.
    if (coatOn.x + coatOn.y + coatOn.z <= 0.0 && coatOn.w >= 1.0) return 0.0;
    float blur = max(0.6 * (fwidth(at.x) + fwidth(at.z)), 1e-4);
    if (part < 0.5) return 0.0;
    vec3 yard = paint;
    vec4 laid = vec4(yard, 0.0);
    if (coatOn.x + coatOn.y + coatOn.z > 0.0)
      laid = coatLaid(yard, part, at, coatOn, coatSkin, coatTrim, coatInk, coatKind.x, blur);
    float wet = coatKind.z;
    if (coatOn.w < 1.0) {
      // It is put on lane by lane from the middle outwards, each of them from the nose to the tail.
      float lane = floor(abs(at.x) / 0.21);
      float far = clamp((at.z + 2.4) / 4.6, 0.0, 1.0);
      float front = coatOn.w * 1.02 - lane * 0.045 - 0.42 * far - 0.035 * aliveDrifts(vec2(at.x * 47.0, at.z * 1.6)).x;
      vec4 had = vec4(yard, 0.0);
      if (coatHad.x + coatHad.y + coatHad.z > 0.0)
        had = coatLaid(yard, part, at, coatHad, coatHadSkin, coatHadTrim, coatHadInk, coatKind.y, blur);
      laid = mix(had, laid, smoothstep(0.0, 0.012, front));
    }
    // It has worn through in small places, most of them where the hull curves away and is knocked.
    vec2 on = at.xz * 34.0 + at.y * vec2(19.0, 7.0);
    vec4 lots = aliveLots(floor(on));
    if (laid.a > 0.5 && lots.x < 0.004 + 0.09 * smoothstep(0.7, 0.3, abs(up))) {
      vec2 q = (fract(on) - 0.3 - 0.4 * lots.yz) * vec2(1.0, 0.5 + lots.w);
      float chip = 1.0 - smoothstep(0.0, 34.0 * blur + 0.04, length(q) - 0.05 - 0.12 * lots.w * lots.w);
      laid.rgb = mix(laid.rgb, vec3(0.2, 0.2, 0.18), 0.7 * chip * (1.0 - wet));
    }
    paint = laid.rgb;
    gloss = laid.a * (0.05 + 0.33 * smoothstep(0.0, 0.5, wet));
    return laid.a;
  }
`;

const named = /* glsl */ `
  uniform sampler2D coatName;
  uniform vec2 coatNamed;
  uniform vec4 coatPrints[${String(PRINTS)}];
  uniform vec3 coatAlong[${String(PRINTS)}];
  uniform vec3 coatAcross[${String(PRINTS)}];
  uniform int coatPrinted;
  void coatSigned(float part, vec3 at, float up, inout vec3 paint) {
    if (coatNamed.x <= 0.0) return;
    float side = sign(at.x);
    vec2 on = vec2(-side * (at.z - ${float(NAME_Z)}) / (2.0 * coatNamed.x) + 0.5,
      (at.y - ${float(NAME_Y)}) / ${float(LETTER / 0.7 / (112 / HIGH))} + 0.5);
    vec2 along = dFdx(on), over = dFdy(on);
    if (part < 0.5 || part > 2.5 || abs(at.x) > 0.9 || up > 0.8 || abs(on.x - 0.5) > 0.5 || abs(on.y - 0.5) > 0.5) return;
    // It reads from left to right on either side.
    float ink = textureGrad(coatName, on, along, over).r;
    ink *= 0.93 + 0.14 * (aliveDrifts(at.zy * 60.0).x - 0.5);
    paint = mix(paint, coatNamed.y > 0.5 ? vec3(0.74, 0.7, 0.57) : vec3(0.012, 0.02, 0.032), ink);
  }
  float coatFinger(vec2 p, vec2 from, vec2 to, float wide) {
    vec2 d = to - from;
    float t = clamp(dot(p - from, d) / dot(d, d), 0.0, 1.0);
    // Gloves leave their joints out.
    float pads = 0.0022 * smoothstep(0.25, 0.05, abs(fract(t * 3.0 + 0.5) - 0.5)) * step(0.1, t) * step(t, 0.92);
    return length(p - from - d * t) - wide + pads;
  }
  // How much of a hand is in the paint here, from 0 to 1.
  float coatHand(vec3 at) {
    float all = 0.0;
    for (int i = 0; i < coatPrinted; i++) {
      vec3 d = at - coatPrints[i].xyz;
      if (dot(d, d) > 0.04) continue;
      vec2 p = vec2(dot(d, coatAcross[i]), dot(d, coatAlong[i]));
      float palm = length(max(abs(p - vec2(0.0, -0.01)) - vec2(0.015 + 0.12 * (p.y + 0.01), 0.02), 0.0)) - 0.027;
      // The hollow of it does not touch.
      palm = max(palm, 0.011 - length((p - vec2(0.004, -0.014)) * vec2(1.25, 0.7)));
      float hand = min(palm, coatFinger(p, vec2(0.033, 0.045), vec2(0.045, 0.108), 0.0095));
      hand = min(hand, coatFinger(p, vec2(0.012, 0.05), vec2(0.016, 0.124), 0.0098));
      hand = min(hand, coatFinger(p, vec2(-0.01, 0.048), vec2(-0.013, 0.117), 0.0095));
      hand = min(hand, coatFinger(p, vec2(-0.031, 0.04), vec2(-0.043, 0.094), 0.0085));
      hand = min(hand, coatFinger(p, vec2(0.04, -0.018), vec2(0.083, 0.03), 0.0105));
      vec4 drift = aliveDrifts(p * 95.0 + float(i) * 9.0);
      hand += 0.004 * (drift.x - 0.5);
      // It slid off at the end, and drew some of the paint along.
      float slid = smoothstep(0.05, 0.0, abs(p.x)) * smoothstep(-0.13, -0.04, p.y) * smoothstep(-0.02, -0.045, p.y);
      slid *= smoothstep(0.45, 0.75, aliveDrifts(vec2(p.x * 210.0, p.y * 6.0)).y);
      float in_ = (1.0 - smoothstep(-0.003, 0.0015, hand)) * (0.72 + 0.4 * drift.y);
      all = max(all, coatPrints[i].w * max(in_, 0.45 * slid));
    }
    return min(1.0, all);
  }
`;

/** For a hull with wings and a name. */
export const coatHull = `#define HULL\n${rolled}${named}`;
/** For what is bolted to it. */
export const coatPart = `${chanceLots}${rolled}`;
