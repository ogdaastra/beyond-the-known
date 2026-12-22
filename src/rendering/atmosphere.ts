import {
  BackSide,
  BoxGeometry,
  Color,
  DataTexture,
  FogExp2,
  Material,
  Matrix4,
  Mesh,
  ShaderMaterial,
  Vector3,
  Vector4,
  type Object3D,
  type Scene,
  type Texture,
} from 'three';
import type { createRelief } from './coast-relief';
import type { CloudPrint } from './cloud-light';
import { shafts } from './shafts';
import { createSeaLight } from './sea-light';
import type { Medium, QualityPreset, SkyService } from '../contracts';
import type { SkyLook } from './daylight';
import { cloudField, createStars } from './night-sky';
import { createMotes, type Weather } from './weather';
import { underwaterTint, waterTint } from './materials/water';

// Day study in ART_DIRECTION.md. Three converts the sRGB inputs to linear.
const HORIZON = 0xdfe8dd;
export const HALF_CONTRAST_DISTANCE = 150;
const DENSITY = Math.sqrt(Math.LN2) / HALF_CONTRAST_DISTANCE;

// Reuse Three's fog blending and uniforms. Projecting the view-space offset
// onto world up also handles instanced meshes without an extra varying.
const heightFog = `
  #include <fog_vertex>
  #ifdef USE_FOG
    float midHeight = cameraPosition.y + 0.5 * dot(viewMatrix[1].xyz, mvPosition.xyz);
    // Use the slant distance for wide views. Let the highest tips clear
    // the denser bank at their feet, even near the edge of the frame.
    float slant = length(mvPosition.xyz);
    float farAir = smoothstep(35.0, 125.0, slant) * smoothstep(0.0, 2.0, cameraPosition.y);
    vFogDepth = mix(vFogDepth, slant, 0.55 * farAir);
    float floorDensity = 0.7 - 0.19 * farAir * smoothstep(17.0, 48.0, midHeight);
    vFogDepth *= clamp(exp2(-midHeight / 55.0), floorDensity, 1.8);
  #endif
`;

type Relief = ReturnType<typeof createRelief>;
type SeaLight = ReturnType<typeof createSeaLight>;

function installFog(material: Material, sea: SeaLight, relief: Relief): void {
  // Leave authored shaders and material hooks under their owner's control.
  if (
    material.onBeforeCompile !== Material.prototype.onBeforeCompile ||
    !('fog' in material && material.fog) ||
    material instanceof ShaderMaterial
  )
    return;
  material.onBeforeCompile = (shader) => {
    sea.install(shader);
    relief.install(material, shader);
    shader.vertexShader = shader.vertexShader.replace('#include <fog_vertex>', heightFog);
  };
  material.needsUpdate = true;
}

export function applyHeightFog(object: Object3D, sea: SeaLight, relief: Relief): void {
  if (!(object instanceof Mesh)) return;
  const materials = (object as Mesh).material;
  if (Array.isArray(materials))
    materials.forEach((material) => {
      installFog(material, sea, relief);
    });
  else installFog(materials, sea, relief);
}

// A4's contrast targets, before the material height correction.
function halfContrast(depth: number): number {
  if (depth <= 2) return 12;
  if (depth <= 5) return 12 - (depth - 2) / 3;
  if (depth <= 12) return 11 - (2 * (depth - 5)) / 7;
  if (depth <= 35) return 9 - (3 * (depth - 12)) / 23;
  return 6 - (Math.min(50, depth) - 35) / 15;
}

export function createAtmosphere(scene: Scene, sea = createSeaLight()) {
  const fog = new FogExp2(HORIZON, DENSITY);
  const underwater = { value: false };
  const deep = waterTint(50, new Color());
  const overhead = { value: underwaterTint(0, 1, new Color()) };
  let waterDensity = Math.sqrt(Math.LN2) / 12;
  const panorama = { value: null as Texture | null };
  const hasPanorama = { value: false };
  const halo = { value: 1 };
  const horizon = new Color(HORIZON);
  const zenith = new Color(0x396884);
  const sunlight = new Color(0xffe1b2);
  const sunDirection = new Vector3(0.48, 0.32, -1).normalize();
  const duskHorizon = new Color(0xdc8779);
  const duskZenith = new Color(0x393554);
  const duskSun = new Color(0xffa064);
  const airFogScale = { value: 1 };
  // Weather and the night. All of it is off until a sky with its own hours is followed.
  const blank = new DataTexture(new Uint8Array([128, 128, 128, 128]), 1, 1);
  blank.needsUpdate = true;
  const folds = { value: blank as Texture };
  const cover = { value: new Vector4() };
  const dark = { value: 0 };
  const disc = { value: 1 };
  const low = { value: 0 };
  /** The panorama has the sun of the landing in it. It only belongs near that hour. */
  const painted = { value: 1 };
  const flash = { value: 0 };
  const front = { value: new Vector3() };
  const cloudLit = { value: new Color() };
  const cloudShade = { value: new Color() };
  const starFrame = { value: new Matrix4() };
  const moteTint = new Color().copy(sunlight);
  const daylight = sea.dive.uniforms.seaSun;
  const deepWater = new Color();
  const overheadWater = overhead.value.clone();
  const print: CloudPrint = {
    lit: { value: new Color(1, 1, 1) },
    shaded: { value: new Color(1, 1, 1) },
    veil: { value: 1 },
  };
  let stars: ReturnType<typeof createStars> | undefined;
  let following = false;
  let still = false;
  const axis = new Vector3();
  const moteGlow = new Color(0x8ff0cf);
  let preset: QualityPreset = 'medium';
  let amount = 0;
  let windX = 0,
    windZ = 0;
  let motes: ReturnType<typeof createMotes> | undefined;
  /** The sea never goes quite black near the top. What is far down hardly notices the hour. */
  function gloaming() {
    const below = Math.min(1, sea.uniforms.seaEyeDepth.value / 40);
    return daylight.value + (1 - daylight.value) * 0.6 * below;
  }
  function refresh() {
    hasPanorama.value = panorama.value !== null && preset !== 'low';
    fog.color.copy(underwater.value ? deepWater.copy(deep).multiplyScalar(gloaming()) : horizon);
    fog.density = underwater.value ? waterDensity : DENSITY * airFogScale.value;
    const limit = underwater.value || preset === 'low' ? 0 : preset === 'high' ? 192 : 96;
    const count = Math.round(amount * limit);
    if (count > 0) motes ??= createMotes(scene, moteTint);
    motes?.setCount(count);
  }
  const material = new ShaderMaterial({
    uniforms: {
      horizon: { value: fog.color },
      zenith: { value: zenith },
      sunlight: { value: sunlight },
      sunDirection: { value: sunDirection },
      panorama,
      hasPanorama,
      halo,
      underwater,
      overhead,
      ...sea.dive.uniforms,
      ...sea.passages.uniforms,
      seaEyeDepth: sea.uniforms.seaEyeDepth,
      seaTime: sea.uniforms.seaTime,
      seaDetail: sea.uniforms.seaDetail,
      folds,
      cover,
      dark,
      low,
      painted,
      disc,
      flash,
      front,
      cloudLit,
      cloudShade,
      starFrame,
    },
    side: BackSide,
    depthWrite: false,
    // The sky is a display palette, like Three's fog colour. Lit surfaces use ACES.
    toneMapped: false,
    vertexShader: `
    varying vec3 direction;
    void main(){
      direction=position;
      vec4 clip=projectionMatrix*vec4(mat3(viewMatrix)*position,1.0);
      gl_Position=clip.xyww;
    }`,
    fragmentShader: `
    varying vec3 direction;
    uniform vec3 horizon, zenith, sunlight, sunDirection;
    uniform sampler2D panorama;
    uniform bool hasPanorama;
    uniform float halo;
    uniform bool underwater;
    uniform vec3 overhead;
    uniform float seaEyeDepth, seaTime;
    uniform bool seaDetail;
    uniform float dark, disc, flash, low, painted;
    uniform vec3 front, cloudLit, cloudShade; // Front: where it comes from, and how high it stands.
    uniform mat4 starFrame;
    ${cloudField}
    ${shafts}
    // The thick of the stars: a river across the whole sky with dark islands in it, and a slow
    // shimmer of pearl colours lower down.
    vec3 deepNight(vec3 ray) {
      vec3 q = ray * mat3(starFrame);
      float across = dot(q, vec3(0.54, 0.31, -0.783));
      float round = atan(dot(q, vec3(0.176, -0.951, -0.255)), dot(q, vec3(0.823, 0.0, 0.568)));
      vec2 along = vec2(round * 0.477464829, across * 1.3);
      float cloud = textureLod(folds, along, 2.0).b * 0.6 + textureLod(folds, along * 2.0 + 0.3, 1.0).b * 0.4;
      float dust = textureLod(folds, along * vec2(2.0, 2.6) + 0.4, 1.0).b * 0.6
        + textureLod(folds, along * vec2(5.0, 6.1), 1.0).b * 0.4;
      float river = exp(-across * across * 15.0) * (0.35 + 1.3 * smoothstep(0.26, 0.78, cloud));
      river *= 1.0 - 0.8 * smoothstep(0.40, 0.72, dust) * exp(-across * across * 60.0);
      vec3 tint = mix(vec3(0.15, 0.20, 0.36), vec3(0.37, 0.28, 0.32), smoothstep(0.3, 0.8, cloud));
      vec3 light = tint * river * 0.30;
      vec2 way = normalize(ray.xz + 1e-5);
      // One long ribbon that folds as it goes round, brightest along its lower hem.
      float fold = textureLod(folds, way * 0.16 + vec2(seaTime * 0.0009, 0.17), 2.0).b;
      float hem = 0.16 + 0.75 * (fold - 0.42);
      float rise = ray.y - hem;
      float ribbon = smoothstep(-0.03, 0.05, rise) * exp(-max(0.0, rise) * 5.2);
      float pleat = 0.5;
      if (seaDetail) pleat = textureLod(folds, way * 0.62 + vec2(rise * 0.10, seaTime * 0.0013), 1.5).b;
      vec3 pearl = mix(vec3(0.07, 0.30, 0.27), vec3(0.30, 0.15, 0.32), smoothstep(0.0, 0.34, rise));
      light += pearl * ribbon * (0.25 + 1.5 * smoothstep(0.38, 0.68, pleat))
        * smoothstep(0.38, 0.62, textureLod(folds, way * 0.23 + 0.61, 2.0).b) * 0.34;
      return light * smoothstep(0.02, 0.36, ray.y);
    }
    void main(){
      vec3 ray=normalize(direction);
      if (underwater) {
        gl_FragColor = vec4(mix(horizon, overhead, smoothstep(0.0, 1.0, ray.y)), 1.0);
        #include <colorspace_fragment>
        gl_FragColor.rgb += seaScatter(ray, 14.0, seaEyeDepth, seaTime, seaDetail);
        return;
      }
      // sin(5 degrees) and sin(70 degrees).
      float t=smoothstep(0.087156,0.939693,ray.y);
      t = 1.0 - (1.0 - t) * (1.0 - t) * (1.0 - t);
      // A low sun warms its own side of the sky. Opposite, the night is already coming up.
      float toward = 1.0;
      if (low > 0.0) {
        toward = smoothstep(-0.75, 0.85, dot(normalize(ray.xz + 1e-5), normalize(sunDirection.xz)));
        t = mix(t, pow(t, 0.42), low * (1.0 - toward));
      }
      vec3 sky=mix(horizon,zenith,t);
      if (hasPanorama) {
        vec2 uv = vec2(atan(ray.z, ray.x) * 0.159154943 + 0.5,
                       0.5 - asin(clamp(ray.y, -1.0, 1.0)) * 0.318309886);
        vec3 hdr = textureLod(panorama, uv, 0.0).rgb;
        // Compress highlights without applying a second transfer function.
        vec3 radiance = hdr / (1.0 + hdr * 0.65);
        sky = mix(sky, radiance, 0.27 * smoothstep(0.087156, 0.32, ray.y) * painted);
      }
      if (dark > 0.0) sky += deepNight(ray) * dark;
      float alignment=dot(ray,sunDirection);
      float edge=max(fwidth(alignment),0.000001);
      float body=smoothstep(0.9998-edge,0.9998+edge,alignment) * disc * smoothstep(-0.012, 0.004, ray.y);
      float glow=halo*0.35*exp(14.0*(alignment-1.0)) * (0.3 + 0.7 * disc);
      // Below the horizon even the solar halo must converge to the same
      // colour as the sea and fog. The lowest sun centre is above 0.06.
      glow *= smoothstep(0.0, 0.06, ray.y);
      sky = mix(sky + sunlight * glow, sunlight * 1.4, body);
      if (cover.x > 0.1 && ray.y > 0.0) {
        vec2 sheet = cloudSheet(ray);
        float broad = texture2D(folds, sheet).b;
        float grain = broad * 0.72 + texture2D(folds, sheet * 2.7 + 0.31).b * 0.28;
        if (seaDetail) grain += (texture2D(folds, sheet * 7.3).b - 0.5) * 0.12;
        // Thin edges on the side of the sun take its colour. The thick middle keeps its own.
        float lee = texture2D(folds, sheet + sunDirection.xz * 0.035).b;
        float lit = clamp(0.42 + (broad - lee) * 3.4 - cover.y * 0.34 + (0.5 - grain) * 0.9, 0.0, 1.0);
        lit = mix(lit, 1.0, 0.45 * exp(5.0 * (alignment - 1.0)) * (1.0 - cover.y));
        vec3 cloud = mix(cloudShade, cloudLit, lit) + vec3(0.42, 0.46, 0.62) * flash * smoothstep(0.3, 0.75, grain);
        // Far cloud stands behind as much air as the far hills do.
        cloud = mix(horizon, cloud, smoothstep(0.0, 0.42, ray.y));
        sky = mix(sky, cloud, cloudBody(grain) * smoothstep(0.01, 0.17, ray.y) * mix(0.72, 0.97, cover.x));
      }
      if (front.z > 0.0) {
        vec2 way = normalize(ray.xz + 1e-5);
        float facing = smoothstep(-0.45, 0.9, dot(way, front.xy));
        float rag = texture2D(folds, way * 0.34 + vec2(0.0, ray.y * 0.5) + cover.zw * 0.5).b - 0.5;
        float top = front.z * facing * (0.10 + 0.52 * front.z) + rag * 0.16 * front.z * facing;
        float wall = (1.0 - smoothstep(top - 0.035, top + 0.012, ray.y)) * smoothstep(0.02, 0.2, facing);
        // A pale lip along the top, the dark shelf under it, and rain hanging below that.
        float lip = smoothstep(top - 0.10, top - 0.015, ray.y) * (0.5 + rag * 1.6);
        float fall = texture2D(folds, vec2(dot(way, vec2(-front.y, front.x)) * 2.3, 0.2 + ray.y * 0.12)).b;
        float under = 1.0 - smoothstep(0.0, max(0.03, top * 0.52), ray.y);
        vec3 slate = mix(zenith, horizon, 0.36) * 0.62;
        vec3 mass = mix(slate, cloudLit * 0.92, clamp(lip, 0.0, 1.0) * 0.8);
        mass = mix(mass, mix(slate, horizon, 0.36 + 0.5 * (fall - 0.3)), under * 0.85);
        sky = mix(sky, mass + vec3(0.3, 0.34, 0.46) * flash, wall * mix(0.62, 0.95, smoothstep(0.0, 0.07, ray.y)));
      }
      gl_FragColor=vec4(sky,1.0);
      #include <colorspace_fragment>
    }`,
  });
  material.allowOverride = false; // Keep the camera-relative sky out of debug wireframe.
  const sky = new Mesh(new BoxGeometry(2, 2, 2), material);
  sky.name = 'day-sky';
  sky.frustumCulled = false;
  sky.renderOrder = 10000;
  scene.add(sky);
  scene.fog = fog;
  return {
    horizon,
    print,
    airFogScale,
    sunlight,
    sunDirection,
    setMedium(medium: Medium) {
      underwater.value = medium === 'water';
      refresh();
    },
    // Keep the overhead direction legible even at maximum attenuation.
    setImmersion(depth: number) {
      sea.uniforms.seaEyeDepth.value = depth;
      underwaterTint(depth, 1, overheadWater);
      overhead.value.copy(overheadWater).multiplyScalar(daylight.value);
      waterDensity = Math.sqrt(Math.LN2) / halfContrast(depth);
      if (underwater.value) {
        fog.density = waterDensity;
        fog.color.copy(deep).multiplyScalar(gloaming());
      }
    },
    /** Cloud and stars are cut from the same grain as the stone. */
    setGrain(texture: Texture) {
      folds.value = texture;
    },
    /** Take the hour and the weather from a sky that keeps its own. */
    follow(look: SkyLook, sky: SkyService, reducedMotion: boolean, pixel: number) {
      following = true;
      horizon.copy(look.horizon);
      zenith.copy(look.zenith);
      sunlight.copy(look.sun);
      sunDirection.copy(look.sunDirection);
      airFogScale.value = look.fog;
      const [x, z] = sky.drift;
      // Cloud keeps pace with the clock, so sleeping moves it on as well.
      const sheet = sky.turn * 0.62;
      cover.value.set(sky.cloud, sky.gloom, (-x * sheet) % 1, (-z * sheet) % 1);
      dark.value = look.dark;
      disc.value = look.disc;
      low.value = look.low;
      painted.value = look.painted;
      flash.value = reducedMotion ? 0 : sky.flash;
      front.value.set(-x, -z, sky.front);
      cloudLit.value.copy(look.cloudLit);
      cloudShade.value.copy(look.cloudShade);
      print.lit.value.copy(look.printLit);
      print.shaded.value.copy(look.printShade);
      print.veil.value = look.printVeil;
      daylight.value = look.sea;
      overhead.value.copy(overheadWater).multiplyScalar(look.sea);
      // By night the drifting specks carry a little light of their own.
      moteTint.copy(sunlight).lerp(moteGlow, look.dark);
      windX = x * (0.08 + 1.6 * sky.wind);
      windZ = z * (0.08 + 1.6 * sky.wind);
      amount = reducedMotion ? 0 : 0.5;
      if (look.dark > 0 && !stars) {
        stars = createStars(scene, { folds, cover });
        stars.setDetail(preset !== 'low');
      }
      const [px, py, pz] = sky.pole;
      stars?.set(underwater.value ? 0 : look.dark, axis.set(px, py, pz), sky.turn, pixel);
      if (stars) starFrame.value.copy(stars.frame);
      refresh();
    },
    setWeather(weather: Weather) {
      const {
        dusk = 0,
        fogScale = 1,
        wind = [0, 0],
        particles = 0,
        reducedMotion = false,
      } = weather;
      if (![dusk, fogScale, ...wind, particles].every(Number.isFinite))
        throw new RangeError('Invalid weather');
      still = reducedMotion;
      if (following) return;
      const t = Math.min(1, Math.max(0, dusk));
      horizon.setHex(HORIZON).lerp(duskHorizon, t);
      zenith.setHex(0x396884).lerp(duskZenith, t);
      sunlight.setHex(0xffe1b2).lerp(duskSun, t);
      sunDirection.set(0.48, 0.32 - 0.25 * t, -1).normalize();
      airFogScale.value = Math.min(4, Math.max(0.5, fogScale));
      amount = reducedMotion ? 0 : Math.min(1, Math.max(0, particles));
      windX = wind[0];
      windZ = wind[1];
      moteTint.copy(sunlight);
      refresh();
    },
    advance(dt: number) {
      motes?.advance(dt, windX, windZ);
      stars?.advance(dt, still);
    },
    setPanorama: (texture: Texture | null) => {
      panorama.value = texture;
      refresh();
    },
    setQuality(next: QualityPreset) {
      preset = next;
      halo.value = preset === 'low' ? 0 : 1;
      stars?.setDetail(preset !== 'low');
      refresh();
    },
    dispose() {
      motes?.dispose();
      stars?.dispose();
      blank.dispose();
      scene.remove(sky);
      if (scene.fog === fog) scene.fog = null;
      sky.geometry.dispose();
      material.dispose();
    },
  };
}
