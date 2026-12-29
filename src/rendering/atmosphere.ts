import {
  BackSide,
  BoxGeometry,
  Color,
  DataTexture,
  FogExp2,
  Material,
  MathUtils,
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
import type { OpenSky } from './open-sky';
import { roomShare } from './deep-rooms';
import { createSeaLight } from './sea-light';
import { seaHue, seaOptics, seaSight } from './sea-optics';
import type { Medium, QualityPreset, SkyService } from '../contracts';
import { createShade } from './cloud-shade';
import { cloudDecks } from './cloud-decks';
import type { SkyLook } from './daylight';
import { createHeavens } from './heavens';
import { cloudField, createStars } from './night-sky';
import { createMotes, type Weather } from './weather';

const { smoothstep } = MathUtils;

// The day study. Three converts the sRGB inputs to linear.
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
    // The eye that draws a reflection stands as far below the water as this one is above it.
    float farAir = smoothstep(35.0, 125.0, slant) * smoothstep(0.0, 2.0, abs(cameraPosition.y));
    vFogDepth = mix(vFogDepth, slant, 0.55 * farAir);
    float floorDensity = 0.7 - 0.19 * farAir * smoothstep(17.0, 48.0, midHeight);
    vFogDepth *= clamp(exp2(-midHeight / 55.0), floorDensity, 1.8);
  #endif
`;

type Relief = ReturnType<typeof createRelief>;
type SeaLight = ReturnType<typeof createSeaLight>;

function installFog(material: Material, sea: SeaLight, relief: Relief, open?: OpenSky): void {
  // Leave authored shaders and material hooks under their owner's control.
  if (
    material.onBeforeCompile !== Material.prototype.onBeforeCompile ||
    !('fog' in material && material.fog) ||
    material instanceof ShaderMaterial
  )
    return;
  material.onBeforeCompile = (shader, renderer) => {
    sea.install(shader, material);
    relief.install(material, shader);
    open?.install(material, shader);
    shader.vertexShader = shader.vertexShader.replace('#include <fog_vertex>', heightFog);
    // A material can still move its own points and shine, on top of what the air and sea do to it.
    (material.userData['grow'] as typeof material.onBeforeCompile | undefined)?.(shader, renderer);
  };
  material.needsUpdate = true;
}

/** An authored shader that asks to be told where the water is, on a mesh or on points. */
function tellOfSea(object: Object3D, sea: SeaLight): void {
  const { material } = object as Partial<Mesh>;
  if (!(material instanceof ShaderMaterial) || !material.userData['inSea']) return;
  sea.weave();
  Object.assign(material.uniforms, sea.uniforms);
}

export function applyHeightFog(
  object: Object3D,
  sea: SeaLight,
  relief: Relief,
  open?: OpenSky,
): void {
  tellOfSea(object, sea);
  if (!(object instanceof Mesh)) return;
  const materials = (object as Mesh).material;
  if (Array.isArray(materials))
    materials.forEach((material) => {
      installFog(material, sea, relief, open);
    });
  else installFog(materials, sea, relief, open);
}

export function createAtmosphere(scene: Scene, sea = createSeaLight()) {
  const fog = new FogExp2(HORIZON, DENSITY);
  const underwater = { value: false };
  /** What haze with a single colour uses under water. The full model is in the sea's own light. */
  const water = seaHue(0, new Color());
  let waterDensity = Math.sqrt(Math.LN2) / seaSight(0);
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
  /** The same for what shines by it. Another world in front of the sun takes that away as well. */
  const shine = { value: 1 };
  /** What is left round it then, for the surface to show to somebody below. */
  const crown = { value: 0 };
  const low = { value: 0 };
  /** Which way whatever stands in front of the sun is, and the cosine of half its width. */
  const bite = { value: new Vector4(0, 1, 0, 2) };
  /** Where its shadow comes from, how far that has got from -1 to 1, and how dark it is here. */
  const umbra = { value: new Vector4(1, 0, 0, 0) };
  /** The panorama has the sun of the landing in it. It only belongs near that hour. */
  const painted = { value: 1 };
  const flash = { value: 0 };
  const heavens = createHeavens(scene, { folds, cover });
  const shade = createShade();
  const cloudLit = { value: new Color() };
  const cloudShade = { value: new Color() };
  const starFrame = { value: new Matrix4() };
  const moteTint = new Color().copy(sunlight);
  const daylight = sea.dive.uniforms.seaSun;
  const tint = sea.dive.uniforms.seaTint;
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
    const depth = sea.uniforms.seaEyeDepth.value;
    const least = Math.max(0.6 * Math.min(1, depth / 40), roomShare(depth));
    return (daylight.value + (1 - daylight.value) * least) * sea.rooms.lit();
  }
  function fit() {
    hasPanorama.value = panorama.value !== null && preset !== 'low';
  }
  function refresh() {
    if (underwater.value) fog.color.copy(water).multiply(tint.value).multiplyScalar(gloaming());
    else fog.color.copy(horizon);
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
      ...sea.uniforms,
      ...heavens.uniforms,
      dark,
      low,
      painted,
      disc,
      shine,
      bite,
      umbra,
      flash,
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
    uniform float seaEyeDepth, seaTime;
    uniform bool seaDetail;
    uniform float dark, disc, shine, flash, low, painted;
    uniform vec4 bite, umbra;
    uniform vec3 cloudLit, cloudShade;
    uniform mat4 starFrame;
    ${cloudField}
    ${cloudDecks}
    ${seaOptics}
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
    // In the shadow of another world there is evening on every side at once, because all round the
    // edge of it the day goes on. The side that it comes from is the first to go, and the last to
    // be dark is the side it leaves by.
    vec3 inShadow(vec3 sky, vec3 ray) {
      vec2 way = normalize(ray.xz + 1e-5);
      float out_ = length(way + umbra.xy * umbra.z * 0.95);
      float day = smoothstep(0.42, 1.06, out_);
      float height = max(ray.y, 0.0);
      float band = exp(-height * 7.5) * smoothstep(0.0, 0.028, ray.y);
      vec3 glow = mix(vec3(0.95, 0.49, 0.26), vec3(0.55, 0.40, 0.46), smoothstep(0.02, 0.17, height));
      sky = mix(sky, sky * (0.42 + 0.58 * day), umbra.w * exp(-height * 1.8));
      return mix(sky, glow, umbra.w * umbra.w * day * band * 0.82);
    }
    void main(){
      vec3 ray=normalize(direction);
      if (underwater) {
        gl_FragColor = vec4(seaSee(vec3(0.0), ray, 900.0, seaEyeDepth), 1.0);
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
      if (hasPanorama && painted > 0.0) {
        vec2 uv = vec2(atan(ray.z, ray.x) * 0.159154943 + 0.5,
                       0.5 - asin(clamp(ray.y, -1.0, 1.0)) * 0.318309886);
        vec3 hdr = textureLod(panorama, uv, 0.0).rgb;
        // Compress highlights without applying a second transfer function.
        vec3 radiance = hdr / (1.0 + hdr * 0.65);
        sky = mix(sky, radiance, 0.27 * smoothstep(0.087156, 0.32, ray.y) * painted);
      }
      // Nothing of it comes through a full sheet of cloud.
      if (dark > 0.0 && cover.x < 0.9 && ray.y > 0.02) sky += deepNight(ray) * dark * (1.0 - smoothstep(0.7, 0.9, cover.x));
      if (umbra.w > 0.0) sky = inShadow(sky, ray);
      float alignment=dot(ray,sunDirection);
      float edge=max(fwidth(alignment),0.000001);
      float body=smoothstep(0.9998-edge,0.9998+edge,alignment) * disc * smoothstep(-0.012, 0.004, ray.y);
      float glow=halo*0.35*exp(14.0*(alignment-1.0)) * (0.3 + 0.7 * disc);
      vec3 lights = sunlight;
      if (bite.w < 1.0) {
        float into = dot(ray, bite.xyz);
        float rim = max(fwidth(into), 0.000001);
        body *= 1.0 - smoothstep(bite.w - rim, bite.w + rim, into);
        float left = shine / max(disc, 0.001);
        glow *= left;
        // Nothing up there is lit any more either.
        lights = mix(cloudLit, sunlight, left);
      }
      // Below the horizon even the solar halo must converge to the same
      // colour as the sea and fog. The lowest sun centre is above 0.06.
      glow *= smoothstep(0.0, 0.06, ray.y);
      sky = mix(sky + sunlight * glow, sunlight * 1.4, body);
      if (decks.x > 0.02 && ray.y > 0.0) sky = iceCloud(sky, ray, cloudLit, lights, alignment);
      if (decks.y > 0.02 && ray.y > 0.0 && ray.y < 0.4)
        sky = heapedCloud(sky, ray, horizon, cloudLit, cloudShade, sunDirection, lights);
      if (ray.y > 0.0) sky = farWeather(sky, ray, horizon, zenith, cloudLit);
      if (cover.x > 0.1 && ray.y > 0.0) {
        vec2 sheet = cloudSheet(ray);
        float broad = texture2D(folds, sheet).b;
        float grain = broad * 0.72 + texture2D(folds, sheet * 2.7 + 0.31 + billow).b * 0.28;
        if (decks.z > 0.01) {
          // Some afternoons it breaks up into rows, like sand under shallow water.
          float row = sin(dot(sheet, vec2(118.0, 74.0)) + texture2D(folds, sheet * 1.9 + 0.6).b * 15.0);
          float cell = texture2D(folds, sheet * 6.1 + 0.2).b - 0.5;
          grain += decks.z * (0.085 * row + 0.3 * cell) * smoothstep(0.3, 0.5, grain);
        }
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
      if (wake.z > 0.01) sky = frontWall(sky, ray, horizon, zenith, cloudLit, wake, 0.0);
      // Its edge goes up over the head. Once that is past there is only cloud above.
      if (front.z > 0.0 && over < 1.0)
        sky = mix(sky, frontWall(sky, ray, horizon, zenith, cloudLit, front, flash), 1.0 - over);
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
  sea.weave();
  sea.aim(sunDirection, 1);
  return {
    horizon,
    zenith,
    airFogScale,
    sunlight,
    sunDirection,
    disc: shine,
    crown,
    setMedium(medium: Medium) {
      underwater.value = medium === 'water';
      refresh();
    },
    setImmersion(depth: number) {
      sea.uniforms.seaEyeDepth.value = depth;
      seaHue(depth, water).multiplyScalar(0.8);
      waterDensity = Math.sqrt(Math.LN2) / seaSight(depth);
      if (underwater.value) {
        fog.density = waterDensity;
        fog.color.copy(water).multiply(tint.value).multiplyScalar(gloaming());
      }
    },
    /** Cloud and stars are cut from the same grain as the stone. */
    setGrain(texture: Texture) {
      folds.value = texture;
      shade.setGrain(texture);
    },
    /** Take the hour and the weather from a sky that keeps its own. */
    follow(look: SkyLook, sky: SkyService, reducedMotion: boolean, pixel: number) {
      following = true;
      shade.fall(look, sky);
      horizon.copy(look.horizon);
      zenith.copy(look.zenith);
      sunlight.copy(look.sun);
      sunDirection.copy(look.sunDirection);
      airFogScale.value = look.fog;
      const [x, z] = sky.drift;
      // The wind takes it along, and it goes on while somebody sleeps.
      const [east, south] = sky.travel ?? [0, 0];
      cover.value.set(sky.cloud, sky.gloom, -east, -south);
      // No star comes through dust, however late it is.
      const clear = 1 - (sky.local?.dust ?? 0);
      const { eclipse } = look;
      dark.value = look.dark * clear;
      // By day only the brighter stars come out, and only at the very end.
      const starry = Math.max(look.dark, 0.72 * smoothstep(eclipse, 0.72, 1)) * clear;
      disc.value = look.disc;
      shine.value = look.disc * (1 - eclipse);
      crown.value = look.disc * smoothstep(eclipse, 0.8, 1);
      const { neighbour } = sky;
      if (neighbour && eclipse > 0) {
        bite.value.set(...neighbour.way, Math.cos(neighbour.size));
        const [east, south] = neighbour.comes;
        // The light goes at an uneven pace, and the edge of the shadow is here in the last of it.
        umbra.value.set(east, south, neighbour.along * 2.6, smoothstep(eclipse, 0.5, 0.98));
        // They run for a few seconds before the dark and after it, and never in the middle.
        const splinter = smoothstep(eclipse, 0.76, 0.9) * (1 - smoothstep(eclipse, 0.955, 0.99));
        const bands = reducedMotion ? 0 : 0.2 * splinter * look.disc;
        sea.uniforms.seaBands.value.set(east, south, bands, sky.seconds % 600);
      } else {
        bite.value.w = 2;
        umbra.value.w = sea.uniforms.seaBands.value.z = 0;
      }
      low.value = look.low;
      painted.value = look.painted;
      flash.value = reducedMotion ? 0 : sky.flash;
      cloudLit.value.copy(look.cloudLit);
      cloudShade.value.copy(look.cloudShade);
      daylight.value = look.sea;
      sea.aim(sunDirection, look.beam * (reducedMotion ? 1 : 1 + 0.3 * sky.flash));
      // By night the drifting specks carry a little light of their own.
      moteTint.copy(sunlight).lerp(moteGlow, look.dark);
      const { gust = sky.wind } = sky;
      windX = x * (0.1 + 4.5 * gust ** 1.4);
      windZ = z * (0.1 + 4.5 * gust ** 1.4);
      amount = reducedMotion ? 0 : 0.5;
      if (starry > 0 && !stars) {
        stars = createStars(scene, heavens.uniforms);
        stars.setDetail(preset !== 'low');
      }
      const [px, py, pz] = sky.pole;
      stars?.set(underwater.value ? 0 : starry, axis.set(px, py, pz), sky.turn, pixel);
      if (stars) starFrame.value.copy(stars.frame);
      heavens.follow(look, sky, reducedMotion, pixel, underwater.value);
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
      sea.aim(sunDirection, 1);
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
      heavens.advance(dt);
    },
    setPanorama: (texture: Texture | null) => {
      panorama.value = texture;
      fit();
    },
    setQuality(next: QualityPreset) {
      preset = next;
      halo.value = preset === 'low' ? 0 : 1;
      stars?.setDetail(preset !== 'low');
      heavens.setQuality(preset);
      fit();
      refresh();
    },
    dispose() {
      motes?.dispose();
      stars?.dispose();
      heavens.dispose();
      blank.dispose();
      scene.remove(sky);
      if (scene.fog === fog) scene.fog = null;
      sky.geometry.dispose();
      material.dispose();
    },
  };
}
