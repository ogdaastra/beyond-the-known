import {
  DoubleSide,
  FrontSide,
  ShaderMaterial,
  Vector2,
  Vector4,
  type Side,
  type Texture,
} from 'three';
import { CARD, DEVELOP, FRAME } from './photo';

/** What the head has done so far. The same for the glass of a thing as for the rest. */
export interface Laying {
  /** Times that the head has gone across, counting parts of one. */
  readonly passes: { value: number };
  /** Metres that each time across adds. */
  readonly rise: { value: number };
  /** Where it goes from and to, along X. */
  readonly span: { value: Vector2 };
  /** 1 while there is anything fresh on it, 0 once it is cold. */
  readonly heat: { value: number };
  /** 0 to 1 of what is there has come apart again. */
  readonly lost: { value: number };
  /** What is on a photo. Null for everything else. */
  readonly picture: { value: Texture | null };
}

export const laying = (): Laying => ({
  passes: { value: 1 },
  rise: { value: 10 },
  span: { value: new Vector2(-0.3, 0.3) },
  heat: { value: 0 },
  lost: { value: 0 },
  picture: { value: null },
});

const vertexShader = /* glsl */ `
  attribute vec4 finish;
  varying vec3 at, way, toEye, tint;
  varying vec4 kind;
  void main() {
    at = position;
    way = normal;
    tint = color;
    kind = finish;
    // Everything is lit in the space of the machine that it lies in.
    toEye = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz - position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;

const fragmentShader = /* glsl */ `
  uniform float passes, rise, heat, lost, clear;
  uniform vec2 span;
  varying vec3 at, way, toEye, tint;
  varying vec4 kind;
  #ifdef PICTURED
    uniform sampler2D picture;
    uniform vec4 frame;
    ${DEVELOP}
  #endif

  float hash(vec3 p) {
    p = fract(p * 0.3183099 + vec3(0.1, 0.23, 0.37));
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }
  float noise(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
      mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y),
      f.z);
  }

  /* How high it has been laid at this place across. Where the head has just been there is one more
     layer than where it is still on its way to, and the bead between them is soft. */
  float laid(float x) {
    float turn = floor(passes), part = passes - turn;
    float s = clamp((x - span.x) / (span.y - span.x), 0.0, 1.0);
    float along = mod(turn, 2.0) < 0.5 ? s : 1.0 - s;
    float now = turn + along, before = turn - along;
    float reached = 1.0 - smoothstep(part - 0.04, part + 0.015, along);
    return rise * mix(before, now, reached);
  }

  /* The room round it: a dark floor, a warm lamp over the front and a cool one behind. */
  vec3 room(vec3 d, float rough) {
    float soft = 0.05 + 0.9 * rough;
    vec3 c = mix(vec3(0.1, 0.125, 0.14), vec3(0.42, 0.44, 0.44), smoothstep(-0.35 - rough, 0.7 + rough, d.y));
    c += vec3(0.2, 0.19, 0.17) * smoothstep(0.5 + rough, 0.0, abs(d.y - 0.12)) * (0.6 + 0.4 * d.z);
    float lamp = smoothstep(soft, 0.0, abs(d.y - 0.62) - 0.16) * smoothstep(soft + 0.1, 0.0, abs(d.x + 0.12) - 0.55) * smoothstep(-0.25, 0.25, d.z);
    c += vec3(1.9, 1.7, 1.42) * lamp / (1.0 + 2.6 * rough);
    float edge = smoothstep(soft, 0.0, abs(d.x - 0.86) - 0.07) * smoothstep(0.75, 0.2, abs(d.y - 0.1));
    c += vec3(0.4, 0.95, 1.05) * edge / (1.0 + 2.4 * rough);
    c += vec3(0.16, 0.34, 0.38) * smoothstep(-0.55, -0.95, d.y) * (1.0 - rough);
    return c;
  }

  void main() {
    float top = laid(at.x);
    if (at.y > top) discard;
    if (lost > 0.0 && noise(at * 190.0) * 0.75 + 0.25 * at.y / 0.4 < lost) discard;
    vec3 v = normalize(toEye);
    float fresh = exp(-(top - at.y) / 0.012) * heat;
    float warm = exp(-(top - at.y) / 0.055) * heat;
    vec3 hot = vec3(1.0, 0.36, 0.07);

    if (!gl_FrontFacing && clear < 0.5) {
      /* Looked into from above, it is not hollow: this is the layer that was laid last, and the
         lattice in it. The point is on that layer, over the far side that is really here. */
      vec3 p = at + v * ((top - at.y) / max(v.y, 0.05));
      vec2 q = mat2(0.7071, 0.7071, -0.7071, 0.7071) * p.xz / 0.013;
      vec2 line = abs(fract(q) - 0.5);
      float wall = smoothstep(0.32, 0.44, max(line.x, line.y));
      vec3 c = mix(tint * 0.16, tint * 0.6, wall);
      float near = exp(-abs(laid(p.x) - rise * passes) / 0.02);
      c += hot * heat * (0.16 + 0.5 * wall) * (0.35 + 0.9 * near);
      gl_FragColor = vec4(c, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      return;
    }

    vec3 n = normalize(way) * (gl_FrontFacing ? 1.0 : -1.0);
    vec3 albedo = tint;
    #ifdef PICTURED
      /* A photo comes out of the machine with its colours still on their way. */
      if (way.z > 0.7) {
        vec2 on = vec2(at.x / ${CARD.wide.toFixed(4)} + 0.5, at.y / ${CARD.high.toFixed(4)});
        albedo = texture2D(picture, on).rgb;
        vec2 inner = step(frame.xy, on) * step(on, frame.zw);
        if (inner.x * inner.y > 0.5) albedo = developed(albedo, 0.62 - 0.3 * heat);
      }
    #endif
    float metal = kind.x, rough = kind.y, glow = kind.z, weave = kind.w;
    /* Fine work, gone where it would be finer than the picture. */
    float px = length(fwidth(at));
    vec3 along = abs(n);
    vec2 flat2 = along.y > max(along.x, along.z) ? at.xz : along.x > along.z ? at.zy : at.xy;
    if (weave > 3.5) {
      float hair = noise(vec3(flat2.x * 900.0, flat2.y * 130.0, at.z * 300.0));
      float shown = smoothstep(0.004, 0.0008, px);
      albedo *= mix(0.94, 0.72 + 0.5 * hair, shown);
      n = normalize(n + 0.35 * shown * (hair - 0.5) * vec3(1.0, 0.0, 0.6));
    } else if (weave > 2.5) {
      float big = noise(at * 60.0), small = noise(at * 420.0);
      albedo *= 0.74 + 0.36 * big + 0.24 * (small - 0.5);
      rough = clamp(rough + 0.3 * (small - 0.5), 0.05, 1.0);
      n = normalize(n + 0.22 * (vec3(noise(at * 210.0 + 3.0), noise(at * 210.0 + 9.0), small) - 0.5));
    } else if (weave > 1.5) {
      float streak = noise(vec3(flat2.x * 60.0, flat2.y * 1500.0, 2.0));
      rough = clamp(rough + 0.24 * (streak - 0.5), 0.05, 1.0);
      albedo *= 0.93 + 0.14 * streak;
    } else if (weave > 0.5) {
      vec2 q = flat2 / 0.0034;
      float shown = smoothstep(0.0022, 0.0007, px);
      float over = step(0.5, fract((floor(q.x) + floor(q.y)) * 0.5));
      vec2 f = fract(q) - 0.5;
      float thread = 1.0 - 1.7 * mix(f.x * f.x, f.y * f.y, over);
      albedo *= mix(0.86, 0.5 + 0.5 * thread, shown) * (0.92 + 0.16 * noise(at * 90.0));
    }

    float facing = max(dot(n, v), 0.0);
    /* Light from everywhere, more of it from above and in front. */
    vec3 lamp = normalize(vec3(-0.35, 0.75, 0.6));
    float wrap = max(0.0, (dot(n, lamp) + 0.35) / 1.35);
    vec3 fill = mix(vec3(0.13, 0.17, 0.19), vec3(0.44, 0.43, 0.4), n.y * 0.5 + 0.5);
    vec3 diffuse = albedo * (fill + vec3(1.02, 0.93, 0.8) * wrap * wrap + vec3(0.06, 0.2, 0.22) * max(0.0, dot(n, vec3(0.86, 0.1, 0.5))));
    /* What a fresh layer shines on just under it. */
    diffuse += albedo * hot * warm * 0.5;

    vec3 r = reflect(-v, n);
    float rim = pow(1.0 - facing, 5.0);
    vec3 mirror = mix(vec3(0.045), albedo, metal);
    mirror += (max(vec3(1.0 - rough), mirror) - mirror) * rim;
    vec3 c = diffuse * (1.0 - metal) + room(r, rough) * mirror * (metal > 0.5 ? 1.25 : 1.0);
    if (weave > 0.5 && weave < 1.5) c += albedo * 0.35 * pow(1.0 - facing, 3.0);
    c += tint * glow * (1.1 + 0.9 * facing);
    c = mix(c, hot * 2.2 + vec3(0.5, 0.42, 0.2) * fresh, min(1.0, fresh * 0.92));

    float cover = 1.0;
    if (clear > 0.5) {
      cover = clamp(0.26 + 0.75 * pow(1.0 - facing, 1.7) + 0.7 * dot(room(r, rough), vec3(0.2)), 0.0, 0.94);
      c = mix(tint * (0.42 + 0.5 * wrap) + room(r, rough) * (0.12 + 0.8 * rim), c, 0.35);
      cover = max(cover, fresh);
    }
    gl_FragColor = vec4(c, cover);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

/** Two materials for everything that is printed: what is solid, and what is seen through. */
export function printSkins(state: Laying): readonly [solid: ShaderMaterial, clear: ShaderMaterial] {
  const make = (clear: boolean, side: Side) =>
    new ShaderMaterial({
      name: clear ? 'printed-glass' : 'printed',
      vertexShader,
      fragmentShader,
      uniforms: {
        ...state,
        clear: { value: Number(clear) },
        frame: { value: new Vector4(...FRAME) },
      },
      vertexColors: true,
      side,
      transparent: clear,
      depthWrite: !clear,
    });
  return [make(false, DoubleSide), make(true, FrontSide)];
}
