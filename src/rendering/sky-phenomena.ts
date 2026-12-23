import {
  AdditiveBlending,
  BackSide,
  BoxGeometry,
  DoubleSide,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  Vector3,
  Vector4,
  type IUniform,
  type Matrix4,
  type Scene,
} from 'three';
import { cloudDecks } from './cloud-decks';
import { cloudField } from './night-sky';

/**
 * What a night has in store. Written out like the weather, so that everybody can see everything,
 * and so that the same night is the same night after a load.
 */
type Show = 'quiet' | 'curtains' | 'shower' | 'ripples';
const nights: readonly Show[] = [
  'ripples',
  'curtains',
  'shower',
  'quiet',
  'curtains',
  'ripples',
  'shower',
];
/** Seconds between one ripple and the next, and how long each takes to cross the sky. */
const RIPPLE_EVERY = 48;
const RIPPLE = 17;
const METEORS = 6;
/** Where the shower comes from, among the stars. */
const RADIANT = new Vector3(-0.28, 0.86, -0.42).normalize();

const ease = (value: number, from: number, to: number) => {
  const t = Math.max(0, Math.min(1, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

export interface Occasion {
  readonly sun: Vector3;
  readonly pole: Vector3;
  readonly frame: Matrix4;
  /** Seconds and days since the landing. */
  readonly seconds: number;
  readonly days: number;
  readonly dark: number;
  /** How much of the sun's disc comes through. */
  readonly disc: number;
  readonly ice: number;
  readonly damp: number;
  readonly mist: number;
  readonly cloud: number;
  readonly still: boolean;
}

/** Light doing unusual things in the air and past the edge of it. All of it is added to the sky. */
export function createPhenomena(scene: Scene, shared: Readonly<Record<string, IUniform>>) {
  const sunDirection = new Vector3(0, 1, 0);
  const pole = new Vector3(0, 1, 0);
  /** Rings round the sun, a bow, a white bow, and silver cloud after sunset. */
  const day = new Vector4();
  /** Curtains, a ripple and how far it has got, and seconds for whatever moves. */
  const night = new Vector4();
  const dome = new Mesh(
    new BoxGeometry(2, 2, 2),
    new ShaderMaterial({
      uniforms: {
        ...shared,
        sunDirection: { value: sunDirection },
        pole: { value: pole },
        day: { value: day },
        night: { value: night },
      },
      side: BackSide,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      blending: AdditiveBlending,
      vertexShader: `
        varying vec3 direction;
        void main() {
          direction = position;
          vec4 clip = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
          gl_Position = clip.xyww;
        }`,
      fragmentShader: `
        varying vec3 direction;
        uniform vec3 sunDirection, pole;
        uniform vec4 day, night;
        ${cloudField}
        ${cloudDecks}
        float hump(float x) { return exp(-x * x); }
        /** A thin line of light with its colours side by side. */
        vec3 arc(float off, float width, float split) {
          return vec3(hump((off + split) / width), hump(off / width), hump((off - split) / width));
        }
        void main() {
          vec3 ray = normalize(direction);
          if (ray.y < 0.004) discard;
          float air = smoothstep(0.01, 0.12, ray.y);
          vec2 way = normalize(ray.xz + 1e-5);
          vec3 light = vec3(0.0);
          float toSun = acos(clamp(dot(ray, sunDirection), -1.0, 1.0));
          if (day.x > 0.01 && toSun < 0.95) {
            // Ice in the high cloud bends light through 22 degrees and no less, so it is dark inside.
            float d = toSun - 0.392;
            float ring = d < 0.0 ? hump(d / 0.012) : 0.62 * exp(-d * 13.0) + 0.38 * hump(d / 0.016);
            vec3 tint = mix(vec3(1.0, 0.74, 0.54), vec3(0.82, 0.92, 1.0), smoothstep(-0.012, 0.03, d));
            light += tint * ring * 0.13 * day.x;
            // Brighter patches either side, level with the sun, each with a tail.
            float level = hump((ray.y - sunDirection.y) / 0.026);
            vec3 dog = arc(d - 0.012, 0.020, 0.011) + vec3(0.5, 0.58, 0.68) * smoothstep(0.0, 0.02, d) * exp(-d * 11.0);
            light += dog * level * 0.26 * day.x;
            // And a small bright arc balanced on top.
            float over = hump((dot(way, normalize(sunDirection.xz + 1e-5)) - 1.0) * 26.0) * step(sunDirection.y, ray.y);
            light += arc(d - 0.008 - 0.35 * (1.0 - dot(way, normalize(sunDirection.xz + 1e-5))), 0.014, 0.007) * over * 0.12 * day.x;
          }
          float opposite = 3.14159265 - toSun;
          if (day.y > 0.01 && opposite < 1.05) {
            float feet = smoothstep(0.0, 0.05, ray.y) * (0.72 + 0.28 * (1.0 - smoothstep(0.1, 0.5, ray.y)));
            vec3 bow = arc(opposite - 0.728, 0.0105, -0.0115);
            // The second one is wider and fainter, with its colours the other way round.
            bow += 0.34 * arc(opposite - 0.898, 0.017, 0.018);
            bow += vec3(0.10, 0.11, 0.12) * (1.0 - smoothstep(0.68, 0.72, opposite));
            light += bow * 0.27 * feet * day.y;
          }
          if (day.z > 0.01 && opposite < 1.0)
            light += vec3(0.86, 0.90, 0.94) * hump((opposite - 0.68) / 0.055) * 0.13 * day.z;
          if (day.w > 0.01 && ray.y < 0.62) {
            // Far above the weather, where the sun has not set yet.
            float near = smoothstep(-0.25, 0.8, dot(way, normalize(sunDirection.xz + 1e-5)));
            vec2 p = ray.xz / (ray.y + 0.10) * 0.10 + night.w * vec2(0.00022, 0.00031);
            float warp = texture2D(folds, p * 0.9).b;
            float wave = 0.5 + 0.5 * sin(dot(p, vec2(61.0, 37.0)) + warp * 3.4);
            float cross_ = 0.5 + 0.5 * sin(dot(p, vec2(-29.0, 83.0)) + warp * 2.6);
            float sheet = smoothstep(0.40, 0.68, texture2D(folds, p * 0.37 + 0.5).b);
            float body = sheet * (0.22 + 0.62 * wave * wave + 0.28 * wave * cross_);
            float high = smoothstep(0.03, 0.12, ray.y) * (1.0 - smoothstep(0.24, 0.6, ray.y));
            light += vec3(0.34, 0.56, 0.68) * body * near * high * 0.62 * day.w;
          }
          if (night.x > 0.01) {
            // Tall folds that lean in towards one point overhead.
            for (int i = 0; i < 2; i++) {
              float f = float(i);
              float slow = night.w * (0.00055 + 0.0003 * f);
              // Long smooth bends. The grain alone would leave corners in the hem.
              float fold = 0.5 + 0.085 * sin(way.x * 3.1 + way.y * 2.3 + slow * 38.0 + f * 1.9)
                + 0.055 * sin(way.y * 6.3 - way.x * 4.7 - slow * 57.0 + f * 4.1)
                + 0.10 * (textureLod(folds, way * (0.31 + 0.05 * f) + vec2(slow, 0.37 + 0.4 * f), 2.0).b - 0.5);
              float hem = 0.10 + 0.17 * f + 0.9 * (fold - 0.44);
              float rise = ray.y - hem;
              float sheet = smoothstep(-0.018, 0.028, rise) * exp(-max(rise, 0.0) * (2.7 + f));
              float pleat = textureLod(folds, way * (0.9 + 0.3 * f) + vec2(rise * 0.05, -slow * 2.4), 0.5).b * 0.62
                + textureLod(folds, way * 2.3 + vec2(slow * 3.1, 0.2), 0.0).b * 0.38;
              float here = smoothstep(0.40, 0.60, textureLod(folds, way * 0.21 + vec2(0.11 - slow, 0.7 * f), 2.0).b);
              vec3 low = vec3(0.16, 0.46, 0.38), top = vec3(0.42, 0.20, 0.40);
              vec3 tint = mix(low, top, smoothstep(0.02, 0.5, rise));
              tint += vec3(0.30, 0.42, 0.30) * hump(rise / 0.03);
              light += tint * sheet * here * (0.22 + 0.78 * smoothstep(0.26, 0.74, pleat)) * (0.62 - 0.16 * f) * night.x;
            }
          }
          if (night.y > 0.01) {
            // A ring that opens out from the pole and pulls the colours apart as it goes by.
            float round = acos(clamp(dot(ray, pole), -1.0, 1.0));
            float off = round - night.z;
            float train = arc(off, 0.012, 0.0).g + 0.5 * hump((off + 0.055) / 0.016) + 0.25 * hump((off + 0.12) / 0.022);
            vec3 ring = arc(off, 0.014, 0.010) + 0.5 * arc(off + 0.055, 0.018, 0.013) + 0.25 * arc(off + 0.12, 0.024, 0.017);
            float grain = 0.55 + 0.9 * texture2D(folds, vec2(dot(ray, vec3(0.71, 0.1, 0.7)), round) * 0.8).b;
            light += (ring * 0.18 + vec3(0.03, 0.05, 0.07) * train) * grain * night.y;
          }
          float most = max(light.r, max(light.g, light.b));
          if (most < 0.002) discard;
          gl_FragColor = vec4(light * air * (1.0 - skyCover(ray)), 1.0);
        }`,
    }),
  );
  dome.name = 'sky-phenomena';
  dome.material.allowOverride = false;
  dome.frustumCulled = false;
  dome.renderOrder = -102;
  dome.visible = false;
  scene.add(dome);

  const strip = new PlaneGeometry(2, 2);
  const meteors = Array.from({ length: METEORS }, (_, i) => {
    const uniforms = {
      ...shared,
      from: { value: new Vector3(0, 1, 0) },
      to: { value: new Vector3(0, 1, 0) },
      age: { value: 1 },
      strength: { value: 0 },
      pixel: { value: 0.002 },
    };
    const mesh = new Mesh(
      strip,
      new ShaderMaterial({
        uniforms,
        transparent: true,
        side: DoubleSide,
        depthWrite: false,
        toneMapped: false,
        blending: AdditiveBlending,
        vertexShader: `
          uniform vec3 from, to;
          uniform float age, pixel;
          varying vec2 local;
          varying vec3 ray;
          void main() {
            local = position.xy;
            float head = min(1.0, age * 1.45);
            float tail = max(0.0, age * 1.7 - 0.7);
            vec3 along = normalize(to - from);
            ray = normalize(mix(from, to, mix(tail, head, position.x * 0.5 + 0.5)));
            vec3 across = normalize(cross(ray, along));
            float width = max(0.0026, 1.6 * pixel) * (0.35 + 0.65 * (position.x * 0.5 + 0.5));
            vec4 clip = projectionMatrix * vec4(mat3(viewMatrix) * (ray + across * position.y * width), 1.0);
            gl_Position = clip.xyww;
          }`,
        fragmentShader: `
          uniform float age, strength;
          varying vec2 local;
          varying vec3 ray;
          ${cloudField}
          ${cloudDecks}
          void main() {
            float along = local.x * 0.5 + 0.5;
            vec3 u = local.y + vec3(0.3, 0.0, -0.3);
            vec3 line = exp(-u * u * 5.0) * pow(along, 2.2);
            line += vec3(0.8, 1.0, 0.94) * smoothstep(0.94, 0.99, along) * exp(-local.y * local.y * 3.0);
            float life = smoothstep(0.0, 0.12, age) * (1.0 - smoothstep(0.62, 1.0, age));
            float clear = (1.0 - skyCover(normalize(ray))) * smoothstep(0.03, 0.2, ray.y);
            gl_FragColor = vec4(vec3(0.86, 0.95, 1.0) * line * life * clear * strength, 1.0);
          }`,
      }),
    );
    mesh.name = `meteor-${String(i)}`;
    mesh.material.allowOverride = false;
    mesh.frustumCulled = false;
    mesh.renderOrder = -99;
    mesh.visible = false;
    scene.add(mesh);
    return { mesh, uniforms, life: 1 };
  });

  let due = 6;
  let falling = 0;
  let showering = false;
  let allowed = false;
  const radiant = new Vector3();
  const spin = new Vector3();

  function launch() {
    const free = meteors.find(({ mesh }) => !mesh.visible);
    if (!free) return;
    const { uniforms } = free;
    const from = uniforms.from.value;
    const to = uniforms.to.value;
    const a = Math.random() * Math.PI * 2;
    const y = 0.25 + 0.65 * Math.random();
    from.set(Math.cos(a) * Math.sqrt(1 - y * y), y, Math.sin(a) * Math.sqrt(1 - y * y));
    if (showering && Math.random() < 0.85) spin.copy(from).sub(radiant);
    else spin.set(Math.random() - 0.5, -0.5 * Math.random(), Math.random() - 0.5);
    spin.addScaledVector(from, -spin.dot(from));
    if (spin.lengthSq() < 1e-4) return;
    // One in a dozen is worth calling out for.
    const grand = Math.random() < 0.08;
    to.copy(from).addScaledVector(
      spin.normalize(),
      (0.14 + 0.24 * Math.random()) * (grand ? 1.8 : 1),
    );
    to.normalize();
    uniforms.age.value = 0;
    uniforms.strength.value = falling * (grand ? 1.5 : 0.35 + 0.6 * Math.random());
    free.life = grand ? 1.7 : 0.55 + 0.5 * Math.random();
    free.mesh.visible = true;
  }

  return {
    set(now: Occasion, pixel: number) {
      const { sun, days, seconds, dark, disc, ice, damp, mist, cloud, still } = now;
      sunDirection.copy(sun);
      pole.copy(now.pole);
      const open = 1 - ease(cloud, 0.62, 0.95);
      day.set(
        ease(ice, 0.34, 0.8) * disc * ease(sun.y, 0.04, 0.2) * (1 - mist),
        // The sun has to be out, and low enough for the bow to stand above the ground.
        ease(damp, 0.05, 0.5) *
          ease(disc, 0.08, 0.6) *
          ease(sun.y, 0.0, 0.1) *
          (1 - ease(sun.y, 0.56, 0.68)),
        ease(mist, 0.3, 0.9) * ease(sun.y, 0.05, 0.25) * (1 - ease(sun.y, 0.52, 0.66)),
        ease(-sun.y, 0.035, 0.1) * (1 - ease(-sun.y, 0.2, 0.31)) * open * (days < 0.2 ? 0 : 1),
      );
      // Nights are counted from noon, so that one lasts from dusk to dawn.
      const count = Math.floor(days + 0.18);
      const show = nights[((count % nights.length) + nights.length) % nights.length] ?? 'quiet';
      night.x = show === 'curtains' ? dark * open * (0.72 + 0.28 * Math.sin(seconds / 21)) : 0;
      if (still && show === 'curtains') night.x = dark * open * 0.8;
      night.y = night.z = 0;
      if (show === 'ripples' && !still && dark > 0) {
        const age = (seconds % RIPPLE_EVERY) / RIPPLE;
        if (age < 1) {
          night.y = dark * open * ease(age, 0, 0.12) * (1 - ease(age, 0.6, 1));
          night.z = 0.04 + 1.9 * age;
        }
      }
      if (!still) night.w = seconds % 86_400;
      dome.visible = Math.max(day.x, day.y, day.z, day.w, night.x, night.y) > 0.01;

      showering = show === 'shower';
      falling = dark * open;
      allowed = !still && falling > 0.25;
      radiant.copy(RADIANT).applyMatrix4(now.frame);
      for (const { uniforms } of meteors) uniforms.pixel.value = pixel;
    },
    advance(dt: number) {
      if (allowed) {
        due -= dt;
        if (due <= 0) {
          launch();
          due = showering ? 0.7 + Math.random() * 3.4 : 11 + Math.random() * 26;
        }
      }
      for (const meteor of meteors) {
        if (!meteor.mesh.visible) continue;
        const age = meteor.uniforms.age.value + dt / meteor.life;
        meteor.uniforms.age.value = age;
        if (age >= 1 || !allowed) meteor.mesh.visible = false;
      }
    },
    hide() {
      dome.visible = false;
      allowed = false;
      for (const { mesh } of meteors) mesh.visible = false;
    },
    dispose() {
      dome.removeFromParent();
      dome.geometry.dispose();
      dome.material.dispose();
      for (const { mesh } of meteors) {
        mesh.removeFromParent();
        mesh.material.dispose();
      }
      strip.dispose();
    },
  };
}
