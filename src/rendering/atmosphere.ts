import {
  BackSide,
  BoxGeometry,
  Color,
  FogExp2,
  Material,
  Mesh,
  ShaderMaterial,
  Vector3,
  type Object3D,
  type Scene,
  type Texture,
} from 'three';
import type { createRelief } from './coast-relief';
import { shafts } from './shafts';
import { createSeaLight } from './sea-light';
import type { Medium, QualityPreset } from '../contracts';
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
  let preset: QualityPreset = 'medium';
  let amount = 0;
  let windX = 0,
    windZ = 0;
  let motes: ReturnType<typeof createMotes> | undefined;
  function refresh() {
    hasPanorama.value = panorama.value !== null && preset !== 'low';
    fog.color.copy(underwater.value ? deep : horizon);
    fog.density = underwater.value ? waterDensity : DENSITY * airFogScale.value;
    const limit = underwater.value || preset === 'low' ? 0 : preset === 'high' ? 192 : 96;
    const count = Math.round(amount * limit);
    if (count > 0) motes ??= createMotes(scene, sunlight);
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
    ${shafts}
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
      vec3 sky=mix(horizon,zenith,t);
      if (hasPanorama) {
        vec2 uv = vec2(atan(ray.z, ray.x) * 0.159154943 + 0.5,
                       0.5 - asin(clamp(ray.y, -1.0, 1.0)) * 0.318309886);
        vec3 hdr = textureLod(panorama, uv, 0.0).rgb;
        // Compress highlights without applying a second transfer function.
        vec3 radiance = hdr / (1.0 + hdr * 0.65);
        sky = mix(sky, radiance, 0.27 * smoothstep(0.087156, 0.32, ray.y));
      }
      float alignment=dot(ray,sunDirection);
      float edge=max(fwidth(alignment),0.000001);
      float disc=smoothstep(0.9998-edge,0.9998+edge,alignment);
      float glow=halo*0.35*exp(14.0*(alignment-1.0));
      // Below the horizon even the solar halo must converge to the same
      // colour as the sea and fog. The lowest sun centre is above 0.06.
      glow *= smoothstep(0.0, 0.06, ray.y);
      gl_FragColor=vec4(mix(sky+sunlight*glow,sunlight*1.4,disc),1.0);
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
      underwaterTint(depth, 1, overhead.value);
      waterDensity = Math.sqrt(Math.LN2) / halfContrast(depth);
      if (underwater.value) fog.density = waterDensity;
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
      const t = Math.min(1, Math.max(0, dusk));
      horizon.setHex(HORIZON).lerp(duskHorizon, t);
      zenith.setHex(0x396884).lerp(duskZenith, t);
      sunlight.setHex(0xffe1b2).lerp(duskSun, t);
      sunDirection.set(0.48, 0.32 - 0.25 * t, -1).normalize();
      airFogScale.value = Math.min(4, Math.max(0.5, fogScale));
      amount = reducedMotion ? 0 : Math.min(1, Math.max(0, particles));
      windX = wind[0];
      windZ = wind[1];
      refresh();
    },
    advance(dt: number) {
      motes?.advance(dt, windX, windZ);
    },
    setPanorama: (texture: Texture | null) => {
      panorama.value = texture;
      refresh();
    },
    setQuality(next: QualityPreset) {
      preset = next;
      halo.value = preset === 'low' ? 0 : 1;
      refresh();
    },
    dispose() {
      motes?.dispose();
      scene.remove(sky);
      if (scene.fog === fog) scene.fog = null;
      sky.geometry.dispose();
      material.dispose();
    },
  };
}
