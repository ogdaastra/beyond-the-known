import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  IcosahedronGeometry,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  ShaderMaterial,
  type IUniform,
} from 'three';
import type { Well } from '../core';
import { seaOptics } from './sea-optics';

/** How the wall of the well behaves just now. All of it but `rings` goes from 0 to 1. */
export interface WellLook {
  /** Seconds, on a clock that stops with the game. */
  time: number;
  /** How much of it stands still. Then it is as clear as glass. */
  calm: number;
  /** White water: all of it at the rim and at its foot, and then all the way down. */
  broken: number;
  /** Rings that run out through it: metres from the middle of the sound, how strong, and its height. */
  rings: readonly [far: number, strong: number, height: number];
  /** Where something comes through it: a place, and how large the hole is. */
  hole: readonly [x: number, y: number, z: number, wide: number];
  /** Metres from its foot up to the bed, under which nobody sees any of it. */
  buried: number;
  /** Water that hangs in the air: for each drop where it is and how wide. */
  drops: Float32Array;
  hanging: number;
  /** How much of the bed is still in the water after it has come back. */
  silt: number;
  /** How much all of them quiver. */
  quiver: number;
}

const [ROUND, HIGH] = [220, 56];
/** The most drops that hang in the air at one time. */
export const DROPS = 130;

/** So far round, from 0 to 1, and so far up. The shader says where that is. */
function sheet(): BufferGeometry {
  const points = new Float32Array((ROUND + 1) * (HIGH + 1) * 3);
  const faces: number[] = [];
  for (let j = 0, k = 0; j <= HIGH; j++)
    for (let i = 0; i <= ROUND; i++, k += 3) points.set([i / ROUND, j / HIGH, 0], k);
  for (let j = 0; j < HIGH; j++)
    for (let i = 0; i < ROUND; i++) {
      const a = j * (ROUND + 1) + i;
      faces.push(a, a + 1, a + ROUND + 1, a + 1, a + ROUND + 2, a + ROUND + 1);
    }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(points, 3));
  geometry.setIndex(faces);
  return geometry;
}

/** The same swell for the points of the wall and for the light on it. */
const swell = /* glsl */ `
  uniform vec4 seaWell;
  uniform float wellTime, wellCalm, wellBroken, wellBuried;
  uniform vec3 wellRings;
  uniform vec4 wellHole;
  // Metres that the wall stands further in here than it would at rest.
  float wellSwell(float turn, float y, vec3 at) {
    float loose = 1.0 - 0.8 * wellCalm;
    // It is held up by a note, so it stands in waves: knots that stay, and bellies that go in and out.
    float beat = sin(wellTime * 1.9);
    float s = 0.30 * loose * sin(turn * 3.0 + wellTime * 0.21) * sin(y * 0.21 + wellTime * 0.34);
    s += 0.16 * loose * sin(turn * 11.0) * sin(y * 0.62) * beat;
    s += 0.07 * (0.35 + 0.65 * loose) * sin(turn * 26.0 + 0.6 * sin(y * 0.5)) * sin(y * 1.45) * cos(wellTime * 2.7);
    // As it lets go it comes in as a tumble of bulges, the largest of them low down.
    float fall = y * 0.55 + wellTime * 3.4;
    s += wellBroken * (0.5 + smoothstep(12.0, 0.0, y + seaWell.w - wellBuried - 6.0))
      * (0.75 * sin(turn * 7.0 + 1.3 * sin(fall * 0.7)) * sin(fall)
      + 0.55 * sin(turn * 19.0 + 1.7 * sin(fall * 0.9 + 1.0)) * sin(fall * 1.9 + turn * 5.0)
      + 0.26 * sin(turn * 47.0 + 2.0 * sin(fall * 1.3)) * sin(fall * 3.7 - turn * 9.0));
    float off = (length(at.y - wellRings.z) - wellRings.x) * 0.55;
    s += wellRings.y * 0.75 * sin(off * 3.2) * exp(-off * off);
    return s;
  }
`;

const vertexShader = /* glsl */ `
  ${swell}
  varying vec3 point, wallIn;
  varying float ahead, aroundWall, lift;
  void main() {
    float from = clamp(wellBuried / max(0.01, seaWell.w), 0.0, 0.98);
    // Closer together at its foot, where it is round.
    float h = seaWell.w * (from + (1.0 - from) * pow(position.y, mix(2.0, 1.0, min(1.0, from * 3.0))));
    float turn = position.x * 6.283185307;
    vec2 way = vec2(cos(turn), sin(turn));
    float r = sqrt(max(0.0, seaWell.z * h));
    float y = h - seaWell.w;
    vec3 at = vec3(seaWell.x + way.x * r, y, seaWell.y + way.y * r);
    wallIn = normalize(vec3(-2.0 * r * way.x, seaWell.z, -2.0 * r * way.y) + vec3(0.0, 1e-4, 0.0));
    lift = wellSwell(turn, y, at) * smoothstep(0.0, mix(6.0, 24.0, wellBroken), r) * smoothstep(0.0, 1.5, -y);
    at += wallIn * lift;
    // The rim stands a little proud of the sea behind it.
    float rim = smoothstep(-1.6, 0.0, y);
    at.y += rim * (0.22 + 0.16 * sin(turn * 19.0 + wellTime * 1.7) + 0.12 * sin(turn * 43.0 - wellTime * 2.3));
    at.xz -= way * rim * 0.5;
    point = at;
    aroundWall = position.x;
    vec4 seen = viewMatrix * vec4(at, 1.0);
    ahead = -seen.z;
    gl_Position = projectionMatrix * seen;
  }
`;

const fragmentShader = /* glsl */ `
  varying vec3 point, wallIn;
  varying float ahead, aroundWall, lift;
  ${swell}
  uniform vec3 horizon, zenith, sunlight, sunDirection;
  uniform bool detail;
  uniform sampler2D rippleMap, seaBehind, seaBehindDepth;
  uniform mat4 seaFrame;
  uniform float seaPasses, disc, seaTime, seaEyeDepth;
  uniform vec2 seaLens, seaPixels;
  ${seaOptics}
  vec3 shown(vec3 linear) { return linearToOutputTexel(vec4(max(linear, 0.0), 1.0)).rgb; }
  vec3 skyAt(vec3 ray) {
    float t = 1.0 - smoothstep(0.087156, 0.939693, ray.y);
    return mix(horizon, zenith, 1.0 - t * t * t);
  }
  float farAt(vec2 at, float path) {
    float raw = texture2D(seaBehindDepth, at).r;
    if (raw >= 0.999999) return -1.0;
    float z = seaLens.x * seaLens.y / (seaLens.y - (seaLens.y - seaLens.x) * raw);
    return z / ahead * path;
  }
  vec2 onScreen(vec3 at) {
    vec4 clip = seaFrame * vec4(at, 1.0);
    return clip.xy / clip.w * 0.5 + 0.5;
  }
  // Laid against the wall from two sides, so that there is no seam in it.
  vec4 laid(vec2 scale, vec2 run, vec2 w) {
    return texture2D(rippleMap, vec2(point.z, point.y) * scale + run) * w.x
      + texture2D(rippleMap, vec2(point.x, point.y) * scale + run + 0.37) * w.y;
  }
  vec4 soft(vec2 scale, vec2 run, vec2 w, float blur) {
    return texture2D(rippleMap, vec2(point.z, point.y) * scale + run, blur) * w.x
      + texture2D(rippleMap, vec2(point.x, point.y) * scale + run + 0.37, blur) * w.y;
  }
  // White water: soft heaps of it, drawn out into threads by the way that it falls.
  vec4 churn(vec2 w, float falls) {
    float t = wellTime * falls;
    vec4 a = soft(vec2(0.034, 0.021), vec2(0.004, 0.065) * t, w, 1.2);
    vec4 b = soft(vec2(0.12, 0.048), vec2(-0.009, 0.16) * t, w, 0.8);
    vec4 c = soft(vec2(0.42, 0.047), vec2(0.02, 0.19) * t, w, 0.4);
    vec4 d = soft(vec2(0.95, 0.31), vec2(0.03, 0.95) * t, w, 0.0);
    float heap = 0.34 * a.b + 0.27 * b.b + 0.26 * c.b + 0.13 * d.b;
    float lit = smoothstep(0.40, 0.585, heap) * 0.84 + 0.16 * d.b;
    return vec4(mix(vec3(0.30, 0.56, 0.62), vec3(1.05, 1.05, 1.06), lit), heap);
  }
  void main() {
    vec3 offset = cameraPosition - point;
    float path = length(offset);
    vec3 ray = -offset / max(path, 0.001);
    if (wellHole.w > 0.0 && distance(point, wellHole.xyz) < 0.55 * wellHole.w) discard;
    float deep = max(0.0, -point.y);
    vec2 w = wallIn.xz * wallIn.xz + 1e-4;
    w /= w.x + w.y;
    // Two sheets that run down it, two that run up, and a slow one that only leans.
    float t = wellTime;
    float lively = mix(1.0, 0.3, wellCalm) + 1.6 * wellBroken;
    float fine = 1.0 - smoothstep(9.0, 46.0, path);
    vec2 slope = 0.9 * (laid(vec2(0.021, 0.017), vec2(0.0, t * 0.006), w).rg - 0.5);
    slope += 0.8 * (laid(vec2(0.077, 0.051), vec2(0.004, 0.026) * t, w).rg - 0.5);
    slope += 0.7 * (laid(vec2(0.19, 0.085), vec2(-0.006, 0.071) * t, w).rg - 0.5) * lively;
    // Only the broad ripples bend what is behind them. The fine ones are for the light.
    vec2 broad = slope * 0.30 * (0.35 + 0.65 * lively);
    if (detail) slope += 0.75 * fine * (laid(vec2(0.55, 0.23), vec2(0.011, 0.19) * t, w).rg - 0.5) * lively;
    slope *= 0.30 * (0.35 + 0.65 * lively);
    // How the swell leans, from how it changes across the picture.
    vec3 px = dFdx(point), py = dFdy(point);
    vec3 flat_ = normalize(cross(px, py));
    vec3 inward = normalize(wallIn);
    if (dot(flat_, inward) < 0.0) flat_ = -flat_;
    vec3 across = normalize(vec3(-inward.z, 0.0, inward.x) + 1e-5);
    vec3 upward = cross(across, inward);
    vec3 normal = normalize(mix(inward, flat_, 0.85) + across * slope.x + upward * slope.y);
    bool within = dot(offset, wallIn) > 0.0;
    vec2 here = gl_FragCoord.xy * seaPixels;
    float hour = seaSun;
    vec4 spume = churn(w, 0.7 + 1.5 * wellBroken);
    vec3 white = shown(horizon) * spume.rgb * (0.70 + 0.36 * exp(-0.06 * deep)) * mix(vec3(1.0), vec3(0.74, 0.94, 0.97), min(1.0, deep * 0.045));
    // Close by there is so much spray before it that hardly anything of it can be made out.
    float mist = (1.0 - smoothstep(2.0, 15.0, path)) * smoothstep(0.35, 0.8, wellBroken);
    white = mix(white, shown(horizon) * vec3(0.93, 1.0, 1.0) * (0.92 + 0.10 * (spume.a - 0.5)), 0.72 * mist);
    if (within) {
      if (dot(normal, -ray) < 0.02) normal = normalize(normal - ray * (0.02 + max(0.0, dot(normal, ray))));
      float facing = clamp(dot(normal, -ray), 0.0, 1.0);
      float mirrored = 0.02 + 0.98 * pow(1.0 - facing, 5.0);
      vec3 bent = refract(ray, normalize(mix(normal, inward, 0.6)), 1.0 / 1.333);
      // The water beyond it. Looking up through it, that is the sea from below.
      float up = bent.y > 0.001 ? deep / bent.y : 1e4;
      vec3 through = seaVeil(ray, 60.0, deep);
      float far = -1.0;
      if (seaPasses > 0.5) {
        far = farAt(here, path);
        float column = far < 0.0 ? 9.0 : max(0.0, far - path);
        vec3 lens = ray - 0.36 * (across * broad.x + upward * broad.y) - 0.05 * (normal - inward);
        vec2 at = onScreen(point + normalize(lens) * min(column, 9.0));
        vec2 inside = smoothstep(0.0, 0.07, min(here, 1.0 - here));
        at = clamp(mix(here, at, inside.x * inside.y), 0.001, 0.999);
        float bentFar = farAt(at, path);
        if (bentFar > 0.0 && bentFar < path + 0.02) { at = here; bentFar = far; }
        // Where something far away ends, the sky behind it shines into the picture of its edge.
        if (bentFar - path > 12.0) {
          vec2 step_ = 1.5 * seaPixels;
          float least = min(
            min(farAt(at + vec2(step_.x, 0.0), path), farAt(at - vec2(step_.x, 0.0), path)),
            min(farAt(at + vec2(0.0, step_.y), path), farAt(at - vec2(0.0, step_.y), path))
          );
          if (least < 0.0) bentFar = -1.0;
        }
        if (bentFar > 0.0 && bentFar - path < up + 4.0)
          through = mix(texture2D(seaBehind, at).rgb, through, smoothstep(45.0, 90.0, bentFar - path));
        else far = -1.0;
      }
      if (far < 0.0 && up < 90.0) {
        vec2 over = point.xz + bent.xz * up;
        vec2 rough = 0.13 * (texture2D(rippleMap, over * 0.031 + t * 0.004).rg - 0.5 + texture2D(rippleMap, over.yx * 0.09 - t * 0.011).rg - 0.5);
        vec3 n = normalize(vec3(rough.x, -1.0, rough.y));
        vec3 out_ = refract(bent, n, 1.333);
        vec3 lit = seaVeil(reflect(bent, n), 24.0, 3.0);
        if (dot(out_, out_) > 0.0) {
          float open = 1.0 - (0.02 + 0.98 * pow(1.0 - clamp(out_.y, 0.0, 1.0), 5.0));
          float sun = clamp(dot(out_, sunDirection), 0.0, 1.0);
          lit = mix(lit, shown(skyAt(out_) * 1.16 + sunlight * disc * (0.5 * pow(sun, 14.0) + 2.0 * pow(sun, 260.0))), open);
        }
        through = seaSee(lit, bent, up, deep);
      }
      // Light that has got in and stands in the wall like curtains.
      if (detail) {
        vec3 a = point + bent * 2.5, b = point + bent * 7.0;
        float stand = seaCurtainAt(a, max(0.0, -a.y), seaTime * 2.0, 1.0) + 0.7 * seaCurtainAt(b, max(0.0, -b.y), seaTime * 2.0, 1.6);
        through += vec3(0.24, 0.42, 0.40) * stand * 0.26 * seaDirect * hour * exp(-0.045 * deep);
      }
      // Close under the surface it lets the day in.
      through = mix(through, vec3(0.62, 0.85, 0.84) * shown(horizon), 0.42 * exp(-0.30 * deep));
      vec3 bounce = reflect(ray, normal);
      // What it mirrors is the sky at the top of the well, the wall across from it, or the ground.
      vec3 other = seaOpenHue(0.75 * deep + 2.0) * hour * 0.9;
      float opening = smoothstep(0.25, 0.75, bounce.y + 0.012 * (10.0 - deep));
      vec3 above = mix(mix(vec3(0.10, 0.11, 0.10) * hour, other, smoothstep(-0.35, 0.05, bounce.y)), shown(skyAt(vec3(bounce.x, max(0.1, bounce.y), bounce.z))), opening);
      vec3 surface = mix(through, above, mirrored);
      // The sheet is made of flat pieces, and a glint would show every one of them.
      vec3 even = normalize(inward + across * slope.x * 1.3 + upward * slope.y * 1.3);
      float sun = clamp(dot(reflect(ray, even), sunDirection), 0.0, 1.0);
      surface += shown(sunlight) * disc * hour * (0.05 * pow(sun, 24.0) + 0.24 * pow(sun, 160.0)) * smoothstep(60.0, 12.0, path) * (1.0 - 0.8 * wellBroken);
      // White: a torn lip, threads of it running down, and a boil along the ground.
      vec4 froth = laid(vec2(0.46, 0.30), vec2(0.0, 0.31) * t, w);
      vec4 lumps = laid(vec2(0.10, 0.07), vec2(0.0, 0.10) * t, w);
      float lace = froth.a * smoothstep(0.24, 0.72, lumps.b) + 0.45 * smoothstep(0.35, 0.9, froth.b);
      float threads = laid(vec2(0.30, 0.018), vec2(0.0, 0.085) * t, w).b;
      float reach = 1.4 + 7.0 * smoothstep(0.52, 0.8, threads) * (1.0 - 0.6 * wellCalm) + 30.0 * wellBroken;
      float foam = smoothstep(reach, reach * 0.15, deep) * (0.30 + 0.9 * lace) * (0.45 + 0.75 * smoothstep(0.45, 0.72, threads));
      foam = max(foam, smoothstep(0.9, 0.1, deep) * (0.55 + 0.45 * lace));
      if (far > 0.0) {
        // Only along the ground, and not round every leaf that stands close behind it.
        vec2 aside = 5.0 * seaPixels;
        float back = max(max(farAt(here + vec2(aside.x, 0.0), path), farAt(here - vec2(aside.x, 0.0), path)), farAt(here + vec2(0.0, aside.y), path));
        float gap = (max(far, back) - path) * max(0.15, facing);
        float boil = 0.30 + 0.55 * lumps.b + 0.8 * wellBroken;
        foam = max(foam, (1.0 - smoothstep(boil * 0.25, boil, gap)) * (0.35 + 0.75 * lace));
      }
      // It breaks from the rim down and from the ground up, and last of all in the middle.
      float torn = spume.a + 0.10 * (lumps.b - 0.5) + 0.05 * lift + 0.10 * smoothstep(9.0, 0.0, deep);
      foam = max(foam, smoothstep(0.66 - 0.34 * wellBroken, 0.76 - 0.32 * wellBroken, torn) * smoothstep(0.0, 0.3, wellBroken));
      foam = max(foam, wellRings.y * 0.25 * smoothstep(0.2, 0.55, lift) * lace);
      if (wellHole.w > 0.0) {
        float near = distance(point, wellHole.xyz) / wellHole.w;
        foam = max(foam, smoothstep(1.25, 0.6, near + 0.5 * (lumps.b - 0.5)) * (0.5 + 0.6 * lace));
      }
      surface = mix(surface, white, min(0.97, foam));
      gl_FragColor = vec4(surface, 1.0);
      return;
    }
    // From the water: the underside of a surface like any other, only that it stands on end.
    vec3 n = normal;
    if (dot(n, ray) < 0.02) n = normalize(n + ray * 0.05);
    vec3 out_ = refract(ray, -n, 1.333);
    vec3 under = seaVeil(reflect(ray, -n), 18.0, max(0.0, deep - 2.0)) * 1.12;
    vec3 seen = under;
    float open = 0.0;
    if (dot(out_, out_) > 0.0) {
      open = 1.0 - (0.02 + 0.98 * pow(1.0 - clamp(dot(out_, n), 0.0, 1.0), 5.0));
      vec3 light = mix(seaOpenHue(0.5 * deep) * hour, shown(skyAt(vec3(out_.x, max(0.0, out_.y), out_.z)) * 1.16
        + sunlight * disc * (0.5 * pow(clamp(dot(out_, sunDirection), 0.0, 1.0), 14.0) + 3.0 * pow(clamp(dot(out_, sunDirection), 0.0, 1.0), 900.0))), smoothstep(-0.05, 0.3, out_.y));
      if (seaPasses > 0.5) {
        float far = farAt(here, path);
        if (far > path && far < 400.0) light = texture2D(seaBehind, clamp(onScreen(point + normalize(ray - 0.3 * (across * slope.x + upward * slope.y)) * 4.0), 0.001, 0.999)).rgb;
      }
      seen = mix(under, light, open);
    }
    vec4 froth = laid(vec2(0.46, 0.30), vec2(0.0, 0.31) * t, w);
    float foam = smoothstep(1.2, 0.0, deep) * (0.4 + 0.6 * froth.b) + wellBroken * smoothstep(0.42, 0.56, spume.a);
    seen = mix(seen, white, min(0.9, foam));
    gl_FragColor = vec4(seaSee(seen, ray, path, max(0.01, seaEyeDepth)), 1.0);
  }
`;

const dropVertex = /* glsl */ `
  attribute vec4 drop;
  uniform float wellTime, quiver;
  varying vec3 point, middle, out_;
  varying float girth;
  void main() {
    // A drop with nothing under it is never quite round.
    vec3 n = normalize(position);
    float own = drop.x * 7.3 + drop.z * 5.1;
    float rate = 3.4 / sqrt(0.2 + drop.w * 2.6);
    float a = wellTime * rate + own;
    float lobe = sin(a) * (n.y * n.y - 0.34) + 0.7 * sin(a * 1.31 + 1.0) * (n.x * n.x - n.z * n.z)
      + 0.8 * sin(a * 1.83) * n.x * n.y;
    float r = 1.0 + (0.10 + 0.05 * sin(own)) * lobe
      + quiver * 0.16 * sin(n.y * 9.0 + n.x * 4.0 - wellTime * 31.0 + own) * sin(n.z * 7.0 + wellTime * 23.0);
    middle = drop.xyz;
    girth = drop.w;
    point = drop.xyz + n * r * drop.w;
    out_ = normalize(n - 0.10 * vec3(n.x * (sin(a * 1.31 + 1.0) * 1.4), 2.0 * n.y * sin(a), -n.z * 1.4 * sin(a * 1.31 + 1.0)));
    gl_Position = projectionMatrix * viewMatrix * vec4(point, 1.0);
  }
`;

const dropFragment = /* glsl */ `
  varying vec3 point, middle, out_;
  varying float girth;
  uniform vec3 horizon, zenith, sunlight, sunDirection;
  uniform sampler2D seaBehind, seaBehindDepth;
  uniform mat4 seaFrame;
  uniform vec4 seaWell;
  uniform float seaPasses, disc;
  ${seaOptics}
  vec3 shown(vec3 linear) { return linearToOutputTexel(vec4(max(linear, 0.0), 1.0)).rgb; }
  // What there is that way: the picture behind it where that is known, or else sky, water and ground.
  vec3 worldAt(vec3 way, float deep) {
    float t = 1.0 - smoothstep(0.087156, 0.939693, way.y);
    vec3 sky = shown(mix(horizon, zenith, 1.0 - t * t * t));
    // The rim of the well, seen from here.
    float rim = deep / sqrt(deep * deep + seaWell.z * seaWell.w);
    vec3 wall = seaOpenHue(max(0.5, deep - max(0.0, way.y) * 22.0) * 0.8 + 1.0) * seaSun;
    vec3 ground = vec3(0.17, 0.22, 0.20) * seaSun;
    vec3 all = mix(mix(ground, wall, smoothstep(-0.16, -0.02, way.y)), sky, smoothstep(rim - 0.04, rim + 0.05, way.y));
    if (seaPasses > 0.5) {
      vec4 clip = seaFrame * vec4(point + way * 14.0, 1.0);
      vec2 at = clip.xy / max(0.01, clip.w) * 0.5 + 0.5;
      float held = step(0.01, clip.w) * smoothstep(0.0, 0.06, min(min(at.x, 1.0 - at.x), min(at.y, 1.0 - at.y)));
      if (held > 0.0 && texture2D(seaBehindDepth, at).r < 0.999999) all = mix(all, texture2D(seaBehind, at).rgb, held);
    }
    return all;
  }
  void main() {
    vec3 ray = normalize(point - cameraPosition);
    vec3 n = normalize(out_);
    if (dot(n, ray) > -0.02) n = normalize(n - ray * (dot(n, ray) + 0.02));
    float facing = clamp(-dot(n, ray), 0.0, 1.0);
    float deep = max(0.0, -point.y);
    // In at the front of it and out at the back, which turns the world over.
    vec3 into = refract(ray, n, 1.0 / 1.333);
    vec3 back = normalize(n - 2.0 * dot(n, into) * into);
    vec3 way = refract(into, -back, 1.333);
    if (dot(way, way) < 0.01) way = reflect(into, -back);
    vec3 through = worldAt(way, deep) * mix(vec3(1.0), vec3(0.80, 0.97, 0.98), min(1.0, girth * 1.6));
    float sun = max(0.0, dot(way, sunDirection));
    through += shown(sunlight) * disc * seaSun * (0.35 * pow(sun, 18.0) + 1.2 * pow(sun, 160.0));
    vec3 up = reflect(ray, n);
    float mirrored = 0.02 + 0.98 * pow(1.0 - facing, 5.0);
    vec3 colour = mix(through, worldAt(up, deep), min(0.85, mirrored));
    // Dark just inside its edge, where hardly any light finds its way out to the eye.
    colour *= mix(0.62, 1.0, smoothstep(0.08, 0.42, facing)) + 0.5 * mirrored;
    colour += vec3(1.6) * disc * seaSun * smoothstep(0.985, 0.998, dot(up, sunDirection));
    colour += vec3(0.5) * smoothstep(0.93, 0.99, dot(up, normalize(vec3(0.25, 1.0, 0.1))));
    gl_FragColor = vec4(colour, 1.0);
  }
`;

/** The water that stands round a well. It is only drawn while there is one. */
export function createWellWall(shared: Readonly<Record<string, IUniform>>) {
  const own = {
    wellTime: { value: 0 },
    wellCalm: { value: 0 },
    wellBroken: { value: 0 },
    wellBuried: { value: 0 },
    wellRings: { value: [0, 0, 0] },
    wellHole: { value: [0, 0, 0, 0] },
    quiver: { value: 0 },
  };
  const material = new ShaderMaterial({
    transparent: true,
    side: DoubleSide,
    forceSinglePass: true,
    toneMapped: false,
    uniforms: { ...shared, ...own },
    vertexShader,
    fragmentShader,
  });
  const mesh = new Mesh(sheet(), material);
  mesh.name = 'well-wall';
  mesh.frustumCulled = false;
  mesh.visible = false;
  // Each of them is a lens, so they are drawn after everything that shows in them.
  const balls = new InstancedBufferGeometry();
  const ball = new IcosahedronGeometry(1, 5);
  balls.setAttribute('position', ball.getAttribute('position'));
  const places = new InstancedBufferAttribute(new Float32Array(4 * DROPS), 4);
  balls.setAttribute('drop', places);
  balls.instanceCount = 0;
  const wet = new ShaderMaterial({
    transparent: true,
    toneMapped: false,
    uniforms: material.uniforms,
    vertexShader: dropVertex,
    fragmentShader: dropFragment,
  });
  const drops = new Mesh(balls, wet);
  drops.name = 'well-drops';
  drops.frustumCulled = false;
  drops.visible = false;
  drops.renderOrder = 1;
  let look: WellLook | null = null;
  return {
    mesh,
    drops,
    set look(next: WellLook | null) {
      look = next;
    },
    /** Take over where it is and how it does, before anything is drawn. */
    stand(well: Well | undefined) {
      mesh.visible = !!well?.open && !!look;
      if (!look) return;
      own.wellTime.value = look.time;
      own.wellCalm.value = look.calm;
      own.wellBroken.value = look.broken;
      own.wellBuried.value = look.buried;
      own.wellRings.value = [...look.rings];
      own.wellHole.value = [...look.hole];
      own.quiver.value = look.quiver;
      drops.visible = mesh.visible && look.hanging > 0;
      if (!drops.visible) return;
      places.array.set(look.drops.subarray(0, 4 * look.hanging));
      places.needsUpdate = true;
      balls.instanceCount = look.hanging;
    },
    dispose() {
      mesh.geometry.dispose();
      material.dispose();
      balls.dispose();
      ball.dispose();
      wet.dispose();
    },
  };
}
