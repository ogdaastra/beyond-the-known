import {
  AdditiveBlending,
  Color,
  DoubleSide,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  Vector2,
  Vector3,
  Vector4,
  type IUniform,
  type Matrix4,
  type Scene,
} from 'three';
import type { Neighbour } from '../contracts';
import { cloudDecks } from './cloud-decks';
import { cloudField } from './night-sky';

/**
 * Other worlds of the same sun, a comet, and one faint wreath of gas among the stars. All of them
 * are small and a very long way off. Nothing here is a moon: there is none, and the tides say so.
 */
interface World {
  /**
   * Distance from the sun, with ours at 1, where it is on the way round, and radians a day. Then how far
   * its path leans from the sun's own, in radians. The nearer one is not here: the sky itself knows
   * where that is, because the light of the day depends on it.
   */
  readonly path: {
    readonly orbit: number;
    readonly start: number;
    readonly rate: number;
    readonly lean: number;
  } | null;
  /** Radians across half of it, seen from as far away as the sun. */
  readonly size: number;
  /** The slope of its axis on the sky, and how far the rings are open towards us. */
  readonly slope: number;
  readonly ring: number;
  readonly pale: number;
  readonly deep: number;
}
const worlds: readonly World[] = [
  // Follows the sun down on the first evening, large and slow, with its rings well open.
  {
    path: { orbit: 4.6, start: 2.1, rate: -0.055, lean: 0.21 },
    size: 0.064,
    slope: 0.52,
    ring: 0.34,
    pale: 0xf0dcc0,
    deep: 0xb98a74,
  },
  // Never far from the sun, so it belongs to dusk and dawn. It shows a phase, and grows as it thins.
  {
    path: null,
    size: 0,
    slope: 0.2,
    ring: 0,
    pale: 0xe9f3ff,
    deep: 0xb9d0e6,
  },
];

/** Half of the sun, in radians, as the sky paints it. */
const SUN = 0.02;
/** Radians from the pole to the wreath. The pole stands higher than this all night. */
const OFF_POLE = 0.42;

const cardVertex = `
  uniform vec3 at, along, across;
  uniform vec2 reach, offset;
  varying vec2 local;
  varying vec3 ray;
  void main() {
    local = position.xy * reach + offset;
    ray = at + along * local.x + across * local.y;
    vec4 clip = projectionMatrix * vec4(mat3(viewMatrix) * ray, 1.0);
    gl_Position = clip.xyww;
  }`;

const cardHead = `
  varying vec2 local;
  varying vec3 ray;
  uniform float strength;
  ${cloudField}
  ${cloudDecks}
  /** The air takes most of it near the horizon, and cloud takes the rest. */
  float seen(vec3 way) {
    return strength * smoothstep(0.015, 0.26, way.y) * (1.0 - skyCover(way)) * (1.0 - 0.45 * decks.x);
  }`;

const worldFragment = `
  ${cardHead}
  uniform float size, ring;
  uniform vec3 sunward, pale, deep;
  float grain(float x) { return textureLod(folds, vec2(x, 0.37), 1.0).b; }
  float disc(vec2 p, float soft) {
    float r = dot(p, p);
    if (r >= 1.0) return 0.0;
    vec3 n = vec3(p, sqrt(1.0 - r));
    float day = smoothstep(-0.05, 0.42, dot(n, sunward));
    if (ring > 0.0) {
      // The rings leave a thin dark line across the face of it.
      vec3 up = vec3(0.0, sqrt(1.0 - ring * ring), ring);
      float height = dot(n, up);
      float slant = dot(sunward, up);
      vec3 hit = n - sunward * (height / (abs(slant) < 0.02 ? 0.02 : slant));
      float far = length(hit - up * dot(hit, up));
      day *= 1.0 - 0.6 * smoothstep(1.3, 1.4, far) * (1.0 - smoothstep(2.1, 2.2, far)) * step(height * slant, 0.0);
    }
    return day * (1.0 - smoothstep(1.0 - soft, 1.0, sqrt(r))) * (0.66 + 0.34 * n.z);
  }
  vec3 paint(vec2 p, float soft) {
    float lit = disc(p, soft);
    float tilt = ring > 0.0 ? p.y * sqrt(1.0 - ring * ring) + sqrt(max(0.0, 1.0 - dot(p, p))) * ring : p.y;
    float band = smoothstep(0.32, 0.68, grain(tilt * 0.62 + 0.2) * 0.7 + grain(tilt * 1.7) * 0.3);
    vec3 light = mix(pale, deep, band) * lit;
    if (ring > 0.0) {
      vec2 q = vec2(p.x, p.y / ring);
      float r = length(q);
      float edge = soft * 1.6;
      float body = smoothstep(1.38 - edge, 1.38 + edge, r) * (1.0 - smoothstep(2.32 - edge, 2.32 + edge, r));
      body *= 1.0 - 0.85 * smoothstep(1.90 - edge, 1.93, r) * (1.0 - smoothstep(1.98, 2.02 + edge, r));
      body *= 0.42 + 0.7 * grain(r * 0.9);
      // Its own shadow lies across the far side of them.
      vec3 spot = vec3(q.x, q.y * ring, -q.y * sqrt(1.0 - ring * ring));
      float ahead = dot(spot, sunward);
      float off = length(spot - sunward * ahead);
      if (ahead < 0.0) body *= smoothstep(0.92, 1.08, off);
      bool near = p.y < 0.0;
      float hidden = near ? 0.0 : 1.0 - smoothstep(1.0 - soft, 1.0 + soft, length(p));
      vec3 dust = mix(pale, vec3(0.92, 0.94, 1.0), 0.4) * 0.74;
      light = near ? mix(light, dust * max(body, 0.0), min(1.0, body * 0.86)) : light + dust * body * (1.0 - hidden);
    }
    return light;
  }
  void main() {
    float clear = seen(normalize(ray));
    if (clear < 0.004) discard;
    vec2 p = local / size;
    float soft = clamp(fwidth(p.x) * 1.2, 0.02, 0.9);
    // Everything beyond the air is drawn out a little into its colours, as the stars are.
    vec2 split = vec2(0.055, 0.0);
    vec3 light = vec3(paint(p + split, soft).r, paint(p, soft).g, paint(p - split, soft).b);
    light += pale * 0.05 * exp(-dot(p, p) * 0.32);
    gl_FragColor = vec4(light * clear, 1.0);
  }`;

const cometFragment = `
  ${cardHead}
  uniform float size;
  void main() {
    float x = local.x / size, y = local.y / size;
    float clear = seen(normalize(ray));
    if (clear < 0.004) discard;
    float along = max(x, 0.0);
    // Dust falls behind and curves. The thin one is blown straight out.
    float bend = y - 0.16 * along * along;
    float broad = 0.012 + 0.15 * along;
    float strand = textureLod(folds, vec2(bend / (0.05 + along) * 0.5, along * 0.35), 1.0).b;
    float dust = exp(-bend * bend / (broad * broad)) * exp(-along * 3.1) * (0.45 + strand);
    float thin = 0.006 + 0.022 * along;
    float gas = exp(-y * y / (thin * thin)) * exp(-along * 2.3)
      * (0.55 + 0.8 * textureLod(folds, vec2(along * 1.4, 0.21), 1.0).b);
    float behind = smoothstep(-0.012, 0.012, x);
    float head = exp(-(x * x + y * y) * 5200.0) + 0.22 * exp(-(x * x + y * y) * 420.0);
    float end = 1.0 - smoothstep(0.7, 1.0, along);
    vec3 light = (vec3(1.0, 0.86, 0.68) * dust * 0.62 + vec3(0.45, 0.68, 1.0) * gas * 0.4) * behind * end;
    light += vec3(0.92, 1.0, 0.96) * head;
    gl_FragColor = vec4(light * clear, 1.0);
  }`;

const wreathFragment = `
  ${cardHead}
  uniform float size;
  void main() {
    vec2 p = local / size;
    float r = length(p);
    if (r > 1.0) discard;
    float clear = seen(normalize(ray));
    if (clear < 0.004) discard;
    float wisp = textureLod(folds, p * 0.42 + 0.3, 1.0).b * 0.6 + textureLod(folds, p * 1.1, 1.0).b * 0.4;
    float wave = r + (wisp - 0.5) * 0.34;
    float shell = exp(-pow((wave - 0.62) * 6.4, 2.0)) * (0.3 + 1.3 * smoothstep(0.36, 0.7, wisp));
    float inner = exp(-wave * wave * 5.0) * 0.22;
    vec3 tint = mix(vec3(0.30, 0.52, 0.56), vec3(0.58, 0.34, 0.44), smoothstep(0.45, 0.8, wave));
    float seed = exp(-r * r * 2600.0);
    gl_FragColor = vec4((tint * (shell + inner) + seed * 0.7) * clear * (1.0 - smoothstep(0.8, 1.0, r)), 1.0);
  }`;

const eclipseFragment = `
  ${cardHead}
  uniform vec2 sunAt; // The middle of the sun, seen from the middle of what hides it, whose half is 1.
  uniform vec4 stage; // The half of the sun, how much of the ring shows, the last splinter, and seconds.
  uniform float size, flicker;
  float beat(float x) { return fract(sin(x * 91.73) * 437.51); }
  void main() {
    vec2 p = local / size;
    float r = length(p);
    float clear = seen(normalize(ray));
    if (clear < 0.004) discard;
    float soft = clamp(fwidth(r) * 1.2, 0.004, 0.5);
    float beside = smoothstep(1.0 - soft, 1.0 + soft, r);
    vec2 d = p - sunAt;
    float far = length(d) / stage.x;
    vec2 way = d / max(length(d), 0.001);
    vec3 light = vec3(0.0);
    if (stage.y > 0.0) {
      // The sun's own air: pearl, combed out into long points along its waist and short ones over its
      // poles, and never quite the same on both sides.
      vec2 grain = way * 0.23 + 0.31;
      float comb = textureLod(folds, grain + way * far * 0.006, 0.0).b * 0.55
        + textureLod(folds, grain * 2.9 + way * far * 0.011, 0.0).b * 0.45;
      float waist = way.x * way.x;
      float reach = 0.72 + 1.15 * waist * smoothstep(0.30, 0.66, comb) + 0.35 * (comb - 0.4);
      float out_ = max(0.0, far - 1.0);
      float veil = 0.95 * exp(-out_ * 4.2) + 0.40 * exp(-out_ / (0.62 * reach)) * (0.45 + 1.1 * comb);
      veil *= 0.72 + 0.56 * smoothstep(0.34, 0.62, comb);
      light += vec3(0.86, 0.92, 1.0) * veil * beside * stage.y;
      // Where the sun is close behind the edge its light comes round through the air there. It is every
      // dawn and every dusk of that world at once.
      float edge = r - 1.0;
      float behind = distance(normalize(p + 1e-5), sunAt) - stage.x;
      float bent = exp(-max(0.0, behind) * 7.0);
      float line = exp(-pow((edge - 0.006) / max(0.011, soft), 2.0));
      float over = exp(-max(0.0, edge) / 0.034) * step(0.0, edge);
      light += (vec3(1.0, 0.52, 0.26) * line * 0.95 + vec3(0.30, 0.52, 0.62) * over * 0.22)
        * (0.20 + 1.1 * bent) * stage.y;
      // Three tongues of fire on the edge of the sun. They show only while that side of it is bare.
      for (int i = 0; i < 3; i++) {
        float turn = 0.7 + 2.35 * float(i) + 0.4 * beat(float(i) + 0.3);
        vec2 root = vec2(cos(turn), sin(turn));
        vec2 off = vec2(dot(way, vec2(-root.y, root.x)) * far, far - 1.0);
        float tongue = exp(-pow(off.x / 0.035, 2.0)) * exp(-pow((off.y - 0.02) / 0.045, 2.0)) * step(0.0, dot(way, root));
        light += vec3(1.0, 0.30, 0.36) * tongue * beside * 0.9 * stage.y;
      }
      // It is night over there, and in that night there is weather.
      if (flicker > 0.0 && r < 0.96) {
        for (int i = 0; i < 4; i++) {
          float n = float(i);
          float span = 3.1 + 1.7 * n;
          float turn = floor(stage.w / span + 0.37 * n);
          float age = fract(stage.w / span + 0.37 * n) * span;
          float a = 6.2831853 * beat(n * 3.1 + 0.2);
          vec2 storm = vec2(cos(a), sin(a)) * (0.25 + 0.5 * beat(n + 0.6));
          storm += 0.07 * (vec2(beat(turn + n), beat(turn * 1.7 + n)) - 0.5);
          float flash = smoothstep(0.0, 0.09, age) * exp(-age * 5.0) * step(0.35, beat(turn * 0.31 + n));
          vec2 q = (p - storm) / (0.030 + 0.035 * beat(turn + 0.5));
          light += vec3(0.62, 0.70, 1.0) * flash * exp(-dot(q, q)) * 0.42 * flicker * stage.y;
        }
      }
    }
    if (stage.z > 0.0) {
      // The last of it to go, and the first to come back.
      vec2 e = p - normalize(sunAt + 1e-5) * 1.005;
      float near = dot(e, e);
      float star = 0.030 / (near + 0.010) + 0.10 / (near * 2.2 + 0.24);
      star *= 1.0 - smoothstep(1.6, 3.4, length(e));
      light += vec3(1.0, 0.95, 0.86) * star * stage.z;
    }
    light *= 1.0 - smoothstep(3.6, 5.0, r);
    gl_FragColor = vec4(light * clear, 1.0);
  }`;
/** How many times its own half that card reaches. */
const RING = 5;

export interface HeavenlyView {
  readonly sun: Vector3;
  readonly pole: Vector3;
  readonly neighbour: Neighbour | undefined;
  /** How far the light has gone behind it, from 0 to 1, and the seconds by which it flickers. */
  readonly eclipse: number;
  readonly seconds: number;
  /** Days since the landing. */
  readonly days: number;
  /** 0 by day, 1 with the stars out. */
  readonly dark: number;
  /** Turns the stars to where they are now. */
  readonly frame: Matrix4;
}

export function createBodies(scene: Scene, shared: Readonly<Record<string, IUniform>>) {
  const quad = new PlaneGeometry(2, 2);
  const ease = (value: number, from: number, to: number) => {
    const t = Math.max(0, Math.min(1, (value - from) / (to - from)));
    return t * t * (3 - 2 * t);
  };
  function card(name: string, fragmentShader: string, own: Record<string, IUniform> = {}) {
    const uniforms = {
      ...shared,
      ...own,
      at: { value: new Vector3(0, 1, 0) },
      along: { value: new Vector3(1, 0, 0) },
      across: { value: new Vector3(0, 0, 1) },
      reach: { value: new Vector2() },
      offset: { value: new Vector2() },
      size: { value: 1 },
      strength: { value: 0 },
    };
    const material = new ShaderMaterial({
      uniforms,
      vertexShader: cardVertex,
      fragmentShader,
      transparent: true,
      side: DoubleSide,
      depthWrite: false,
      toneMapped: false,
      blending: AdditiveBlending,
    });
    material.allowOverride = false;
    const mesh = new Mesh(quad, material);
    mesh.name = name;
    mesh.frustumCulled = false;
    // With the stars: behind anything else that can be seen through.
    mesh.renderOrder = -100;
    mesh.visible = false;
    scene.add(mesh);
    return { mesh, uniforms };
  }
  const planets = worlds.map((world, i) => ({
    world,
    sunward: new Vector3(),
    ...card(`far-world-${String(i)}`, worldFragment, {
      ring: { value: world.ring },
      sunward: { value: new Vector3() },
      pale: { value: new Color(world.pale) },
      deep: { value: new Color(world.deep) },
    }),
  }));
  const eclipsed = card('eclipse', eclipseFragment, {
    sunAt: { value: new Vector2() },
    stage: { value: new Vector4(0.7, 0, 0, 0) },
    flicker: { value: 1 },
  });
  const comet = card('comet', cometFragment);
  const wreath = card('wreath', wreathFragment);

  const trailing = new Vector3();
  const north = new Vector3();
  const path = new Vector3();
  const side = new Vector3();
  const up = new Vector3();
  const light = new Vector3();

  /** Unit axes on the sky at `at`: one towards `aim`, one square to it. */
  function frameAt(at: Vector3, aim: Vector3) {
    side.copy(aim).addScaledVector(at, -aim.dot(at)).normalize();
    up.crossVectors(at, side);
  }

  /** What there is to be seen round the edge of it, for a minute. */
  function crown(
    { sun, neighbour, eclipse, seconds }: HeavenlyView,
    cloudless: number,
    still: boolean,
  ) {
    const shows = ease(eclipse, 0.62, 0.97);
    eclipsed.mesh.visible = !!neighbour && shows > 0.002 && cloudless > 0.02;
    if (!eclipsed.mesh.visible || !neighbour) return;
    const { uniforms } = eclipsed;
    const { size, left } = neighbour;
    const at = uniforms.at.value.set(...neighbour.way);
    // The waist of the sun lies along the way that everything goes round it.
    frameAt(at, trailing);
    uniforms.along.value.copy(side);
    uniforms.across.value.copy(up);
    uniforms.size.value = size;
    uniforms.reach.value.setScalar(size * RING);
    uniforms.strength.value = cloudless;
    const own = uniforms as unknown as {
      sunAt: IUniform<Vector2>;
      stage: IUniform<Vector4>;
      flicker: IUniform<number>;
    };
    own.sunAt.value.set(sun.dot(side) / size, sun.dot(up) / size);
    const splinter = left > 0 ? ease(left, 0, 0.0012) * (1 - ease(left, 0.004, 0.05)) : 0;
    own.stage.value.set(SUN / size, shows * shows, splinter, seconds % 3600);
    own.flicker.value = still ? 0 : 1;
  }

  return {
    set(view: HeavenlyView, cloudless: number, still: boolean) {
      const { sun, pole, days, dark, frame, neighbour, eclipse } = view;
      trailing.crossVectors(pole, sun).normalize();
      north.crossVectors(sun, trailing);
      // By day they are as pale as a scrap of cloud.
      const glow = 0.26 + 0.74 * Math.max(ease(-sun.y, -0.16, 0.1), ease(eclipse, 0.5, 1));
      crown(view, cloudless, still);
      for (const { world, mesh, uniforms } of planets) {
        const { value: at } = uniforms.at;
        let [away, size] = [neighbour?.away ?? 1, neighbour?.size ?? 0];
        if (world.path) {
          const { orbit, start, rate, lean } = world.path;
          const angle = start + rate * days;
          const [px, py] = [1 + orbit * Math.cos(angle), orbit * Math.sin(angle)];
          away = Math.hypot(px, py);
          size = world.size / away;
          path.copy(trailing).multiplyScalar(Math.cos(lean)).addScaledVector(north, Math.sin(lean));
          at.copy(sun)
            .multiplyScalar(px / away)
            .addScaledVector(path, py / away);
        } else if (neighbour) at.set(...neighbour.way);
        const strength = glow * cloudless;
        mesh.visible = size > 0 && at.y > -0.05 && strength > 0.02;
        if (!mesh.visible) continue;
        frameAt(at, pole);
        const [cos, sin] = [Math.cos(world.slope), Math.sin(world.slope)];
        // `up` runs along the equator here, and `side` towards the pole.
        uniforms.along.value.copy(up).multiplyScalar(cos).addScaledVector(side, sin);
        uniforms.across.value.copy(side).multiplyScalar(cos).addScaledVector(up, -sin);
        light.copy(sun).addScaledVector(at, -away).normalize();
        const sunward = uniforms[
          'sunward' as keyof typeof uniforms
        ] as unknown as IUniform<Vector3>;
        sunward.value.set(
          light.dot(uniforms.along.value),
          light.dot(uniforms.across.value),
          -light.dot(at),
        );
        uniforms.size.value = size;
        uniforms.reach.value.setScalar(size * (world.ring ? 2.6 : 3.4));
        uniforms.strength.value = strength * (world.ring ? 0.95 : 1.25);
      }

      // Every ninth day or so it comes in, passes behind the sun, and goes out on the other side.
      const round = (((days + 7.75) % 9) + 9) % 9;
      const bright =
        ease(round, 0.1, 1.2) * (1 - ease(round, 4.6, 6)) * ease(dark, 0.25, 1) * cloudless;
      comet.mesh.visible = bright > 0.02;
      if (comet.mesh.visible) {
        const where = round < 3 ? 1.18 - 0.22 * round : -0.5 - 0.2 * (round - 3);
        path.copy(trailing).multiplyScalar(Math.cos(0.42)).addScaledVector(north, Math.sin(0.42));
        const { value: at } = comet.uniforms.at;
        at.copy(sun).multiplyScalar(Math.cos(where)).addScaledVector(path, Math.sin(where));
        comet.mesh.visible = at.y > -0.02;
        // The tail points away from the sun, wherever that is.
        frameAt(at, light.copy(sun).negate());
        comet.uniforms.along.value.copy(side);
        comet.uniforms.across.value.copy(up);
        const length = 0.2 + 0.16 * (1 - ease(Math.abs(round - 3), 0, 2.4));
        comet.uniforms.size.value = length;
        comet.uniforms.reach.value.set(length * 0.55, length * 0.4);
        comet.uniforms.offset.value.set(length * 0.48, length * 0.08);
        comet.uniforms.strength.value = 0.95 * bright;
      }

      // Close enough to the pole that it is up all night.
      const faint = ease(dark, 0.5, 1) * cloudless;
      wreath.mesh.visible = faint > 0.02;
      if (wreath.mesh.visible) {
        const { value: at } = wreath.uniforms.at;
        side.set(-pole.z, 0, pole.x).normalize();
        at.copy(pole)
          .multiplyScalar(Math.cos(OFF_POLE))
          .addScaledVector(side, Math.sin(OFF_POLE))
          .applyMatrix4(frame);
        frameAt(at, pole);
        wreath.uniforms.along.value.copy(up);
        wreath.uniforms.across.value.copy(side);
        wreath.uniforms.size.value = 0.078;
        wreath.uniforms.reach.value.setScalar(0.078);
        wreath.uniforms.strength.value = 0.5 * faint;
      }
    },
    hide() {
      for (const { mesh } of [...planets, eclipsed, comet, wreath]) mesh.visible = false;
    },
    dispose() {
      for (const { mesh } of [...planets, eclipsed, comet, wreath]) {
        mesh.removeFromParent();
        mesh.material.dispose();
      }
      quad.dispose();
    },
  };
}
