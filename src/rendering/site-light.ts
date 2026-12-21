import {
  AdditiveBlending,
  DataTexture,
  Float32BufferAttribute,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LinearFilter,
  MathUtils,
  Mesh,
  RGFormat,
  ShaderMaterial,
  Vector4,
  type Scene,
  type WebGLProgramParametersWithUniforms,
} from 'three';
import type { DiscoveryDefinition, EventBus, GameEventMap, Vec3 } from '../contracts';
import type { createDiveLight } from './dive-light';
import type { createRelief } from './coast-relief';

// One metre per texel, with an empty border beyond the two playable regions.
// Store elevation as well as energy so the pool cannot light an overhead shelf.
function groundLight(points: readonly Vec3[]) {
  const width = 256,
    height = 384;
  const pixels = new Uint8Array(width * height * 2);
  for (const [x, y, z] of points) {
    const u = x + 128,
      v = z + 256;
    for (let j = Math.max(1, Math.floor(v - 5)); j < Math.min(height - 1, v + 5); j++) {
      for (let i = Math.max(1, Math.floor(u - 5)); i < Math.min(width - 1, u + 5); i++) {
        const r = Math.hypot(i + 0.5 - u, j + 0.5 - v);
        const power = Math.round(255 * (1 - MathUtils.smoothstep(r, 0, 5)) ** 2);
        const k = (j * width + i) * 2;
        if (power <= (pixels[k] ?? 0)) continue;
        pixels[k] = power;
        pixels[k + 1] = MathUtils.clamp(Math.round((y + 64) * 2), 0, 255);
      }
    }
  }
  const texture = new DataTexture(pixels, width, height, RGFormat);
  texture.magFilter = texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

// One lookup per receiver vertex, independent of the number of sites. Reuse
// the world point reconstructed by the sea pass (also handles instances).
export function installSiteBounce(shader: WebGLProgramParametersWithUniforms, field: DataTexture) {
  shader.uniforms['siteField'] = { value: field };
  shader.vertexShader =
    'uniform sampler2D siteField; varying float siteBounce;\n' +
    shader.vertexShader.replace(
      '#include <fog_vertex>',
      `
      #include <fog_vertex>
      vec2 pool = textureLod(siteField, (seaPosition.xz + vec2(128.,256.)) / vec2(256.,384.), 0.).rg;
      float heightGap = abs(seaPosition.y - (pool.g * 127.5 - 64.0) - 0.85);
      siteBounce = pool.r * (1.0 - smoothstep(0.9, 3.6, heightGap));`,
    );
  shader.fragmentShader =
    'varying float siteBounce;\n' +
    shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      vec3 incident = seaPosition.y < 0.0 ? vec3(0.27,1.12,0.76) : vec3(1.0,0.49,0.11);
      // Give the carried beam headroom when inspecting a lit surface up close.
      float gain = seaEyeDepth > 0.0 ? mix(0.05, 1.0, smoothstep(5.0, 12.0, distance(seaPosition, cameraPosition))) : 1.0;
      outgoingLight += gain * siteBounce * incident * (0.095 + diffuseColor.rgb * 0.86);
      #include <opaque_fragment>`,
    );
}

const layers = 16;
// One depth-tested batch of soft light and rising specks. Put the brightest
// centre just above the ground and let the air catch light around the art.
const vertexShader = `
  attribute vec4 emitter;
  attribute float degree;
  attribute vec2 plume;
  uniform float seconds;
  uniform vec4 response, localLight;
  uniform vec3 stageLight;
  varying vec2 local;
  varying vec3 energy;
  void main(){
    vec3 anchor = emitter.xyz;
    float rangeM = length(anchor-cameraPosition);
    bool wet = anchor.y < 0.0;
    float bloom = response.w * (1.0 - step(0.1, length(response.xyz-anchor)));
    float nearFade = wet ? smoothstep(5.6, 10.0, rangeM) : smoothstep(1.35, 4.5, rangeM);
    float fade = max(nearFade, bloom * 0.36) * (1.0-smoothstep(32.0, 44.0, rangeM));
    if (fade <= 0.0 || wet != (cameraPosition.y < 0.0)) {
      gl_Position = vec4(2.0,2.0,2.0,1.0);
      return;
    }
    float i = emitter.w;
    float seed = dot(anchor.xz, vec2(0.91,0.42));
    float a = seed + i*2.39996 + seconds*0.13;
    float rise = fract(i*0.618 + seed + seconds*0.088);
    vec3 centre = anchor;
    vec3 tint = wet ? vec3(0.48,1.0,0.83) : vec3(1.0,0.64,0.17);
    vec2 radius;
    float strength;
    if (i < 1.5) {
      centre.y += 1.05 + i*0.55;
      radius = i == 0.0 ? vec2(3.7,2.1) : vec2(1.1,2.6);
      strength = (i == 0.0 ? 0.29 : 0.20) + bloom*0.21;
    } else if (plume.x > 0.0) {
      // Scatter in three bands, each with its own depth test. From nearby
      // leave the view clear for the carving and its three pitch marks.
      float band = i - 5.0;
      centre.y += plume.x;
      centre.xz += vec2(cos(seed),sin(seed)) * (0.23*band*band);
      // A diver can be next to the crest but far from its source. Fade
      // against both before the billboard can fill the view.
      float clearance = distance(centre,cameraPosition);
      radius = vec2(0.48 + band*0.19, plume.y);
      strength = (0.48 - band*0.045) * smoothstep(10.0,21.0,rangeM)
                 * smoothstep(4.0,11.0,clearance);
      // Leave the three notes warmest. Cool the scattered light as it
      // spreads into the blue of the open water above them.
      tint = mix(tint,vec3(0.32,0.78,1.0),band*0.5);
    } else if (degree >= 0.0) {
      // Three of the original motes hang just off the rim. Space them across
      // the view plane so swimming around a site never reverses the phrase.
      centre.y += 2.06 + degree * 0.26;
      centre += vec3(viewMatrix[0].x, viewMatrix[1].x, viewMatrix[2].x) * (i-3.0) * 0.82;
      float fleck = 0.125 + rangeM * 0.009;
      radius = vec2(fleck * 0.86, fleck * 1.5);
      strength = 1.85 + bloom;
    } else {
      centre.xz += vec2(cos(a),sin(a))*(0.64+rise*1.15);
      centre.y += 0.36 + rise*(3.1+bloom);
      radius = vec2(0.09 + 0.009*rangeM) * (1.0+bloom);
      strength = sin(rise*3.141593) * 0.94;
    }
    vec4 eye = viewMatrix * vec4(centre,1.);
    eye.xy += position.xy*radius;
    local = position.xy;
    gl_Position = projectionMatrix*eye;
    if (wet && stageLight.x > 0.0) {
      float reach = 1.0-smoothstep(10.0,27.0,distance(anchor,localLight.xyz));
      tint = mix(tint,vec3(1.0,0.96,0.44),reach*stageLight.x);
    }
    energy = mix(tint,vec3(1.0,0.97,0.72),0.48*bloom) * strength * fade;
  }`;

const fragmentShader = `
  uniform sampler2D grain;
  varying vec2 local;
  varying vec3 energy;
  void main() {
    float r = max(0.0,1.0-dot(local,local));
    float scatter = texture2D(grain, local*0.43).b;
    gl_FragColor = vec4(energy*r*r*r*(0.7+0.65*scatter),1.0);
  }`;

export function createSiteLights(
  scene: Scene,
  bus: EventBus,
  sites: readonly DiscoveryDefinition[],
  relief: ReturnType<typeof createRelief>,
  dive: ReturnType<typeof createDiveLight>['uniforms'],
) {
  const positions = new Map<string, Vec3>();
  for (const site of sites)
    if (site.location && !site.deprecated) positions.set(site.id, site.location.position);
  const points = [...positions.values()];
  const field = groundLight(points);
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute(
    'position',
    new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3),
  );
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  const emitters = new Float32Array(points.length * layers * 4);
  // Author once at upload. The low preset uses just the first eight layers.
  const degrees = new Float32Array(points.length * layers).fill(-1);
  const plumes = new Float32Array(points.length * layers * 2);
  let column = 0;
  for (const site of sites) {
    if (!site.location || site.deprecated) continue;
    site.storyMoment?.motif?.forEach((degree, note) => {
      degrees[(2 + note) * points.length + column] = degree;
    });
    // Low already draws these three motes. Lift them into the water column
    // without extending the site's range or crossing the surface.
    const depth = -site.location.position[1];
    if (site.storyMoment?.motif && depth > 7) {
      const span = Math.min(12, depth - 4.5);
      for (let band = 0; band < 3; band++) {
        const lift = 3 + (0.12 + 0.41 * band) * span;
        const index = 2 * ((5 + band) * points.length + column);
        plumes[index] = lift;
        plumes[index + 1] = Math.min(span * 0.46, depth - lift - 0.3);
      }
    }
    column++;
  }
  geometry.setAttribute('plume', new InstancedBufferAttribute(plumes, 2));
  geometry.setAttribute('degree', new InstancedBufferAttribute(degrees, 1));
  for (let i = 0; i < layers; i++)
    points.forEach((point, j) => {
      emitters.set([...point, i], (i * points.length + j) * 4);
    });
  geometry.setAttribute('emitter', new InstancedBufferAttribute(emitters, 4));
  const seconds = { value: 0 };
  const response = new Vector4(0, 0, 0, 0);
  const material = new ShaderMaterial({
    uniforms: { ...dive, seconds, response: { value: response }, grain: { value: relief.grain } },
    vertexShader,
    fragmentShader,
    depthWrite: false,
    transparent: true,
    toneMapped: false,
    blending: AdditiveBlending,
  });
  const lights = new Mesh(geometry, material);
  lights.name = 'site-light';
  lights.frustumCulled = false;
  lights.layers.set(1);
  scene.add(lights);
  let age = 2;
  const respond = ({ discovery }: Pick<GameEventMap['discovery:recorded'], 'discovery'>) => {
    const position = positions.get(discovery);
    if (!position) return;
    age = 0;
    response.set(...position, 0);
  };
  const off = bus.on('discovery:recorded', respond);
  // A5's additive presentation event also covers intentional replays.
  type Moments = { 'story:moment-experienced': Parameters<typeof respond>[0] };
  const offReplay = (bus as EventBus<GameEventMap & Moments>).on(
    'story:moment-experienced',
    respond,
  );
  return {
    field,
    setDetail(fine: boolean) {
      geometry.instanceCount = points.length * (fine ? layers : 8);
    },
    advance(dt: number, still: boolean) {
      if (still) {
        response.w = 0;
        age = 2;
        return;
      }
      if (relief.fine.value) seconds.value += dt;
      if (age < 2) {
        age = Math.min(2, age + dt);
        response.w = MathUtils.smoothstep(age, 0, 0.45) * (1 - MathUtils.smoothstep(age, 0.45, 2));
      }
    },
    dispose() {
      off();
      offReplay();
      scene.remove(lights);
      geometry.dispose();
      material.dispose();
      field.dispose();
    },
  };
}
