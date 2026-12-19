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
} from 'three';
import type { Medium, QualityPreset } from '../contracts';
import { waterTint } from './materials';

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
    vFogDepth *= clamp(exp2(-midHeight / 55.0), 0.7, 1.8);
  #endif
`;

function installFog(material: Material): void {
  // Leave authored shaders and material hooks under their owner's control.
  if (
    material.onBeforeCompile !== Material.prototype.onBeforeCompile ||
    !('fog' in material && material.fog) ||
    material instanceof ShaderMaterial
  )
    return;
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <fog_vertex>', heightFog);
  };
  material.needsUpdate = true;
}

export function applyHeightFog(object: Object3D): void {
  if (!(object instanceof Mesh)) return;
  const materials = (object as Mesh).material;
  if (Array.isArray(materials)) materials.forEach(installFog);
  else installFog(materials);
}

export function createAtmosphere(scene: Scene) {
  const fog = new FogExp2(HORIZON, DENSITY);
  const underwater = { value: false };
  const deep = waterTint(50, new Color());
  const halo = { value: 1 };
  const material = new ShaderMaterial({
    uniforms: {
      horizon: { value: fog.color },
      zenith: { value: new Color(0x396884) },
      sunlight: { value: new Color(0xffe1b2) },
      sunDirection: { value: new Vector3(0.48, 0.32, -1).normalize() },
      halo,
      underwater,
      overhead: { value: waterTint(12, new Color()) },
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
    uniform float halo;
    uniform bool underwater;
    uniform vec3 overhead;
    void main(){
      vec3 ray=normalize(direction);
      if (underwater) {
        gl_FragColor = vec4(mix(horizon, overhead, smoothstep(0.0, 1.0, ray.y)), 1.0);
        #include <colorspace_fragment>
        return;
      }
      // sin(5 degrees) and sin(70 degrees).
      float t=smoothstep(0.087156,0.939693,ray.y);
      vec3 sky=mix(horizon,zenith,t);
      float alignment=dot(ray,sunDirection);
      float edge=max(fwidth(alignment),0.000001);
      float disc=smoothstep(0.9998-edge,0.9998+edge,alignment);
      float glow=halo*0.16*exp(32.0*(alignment-1.0));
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
    setMedium(medium: Medium) {
      underwater.value = medium === 'water';
      if (underwater.value) fog.color.copy(deep);
      else fog.color.setHex(HORIZON);
      fog.density = underwater.value ? Math.sqrt(Math.LN2) / 12 : DENSITY;
    },
    setQuality(preset: QualityPreset) {
      halo.value = preset === 'low' ? 0 : 1;
    },
    dispose() {
      scene.remove(sky);
      if (scene.fog === fog) scene.fog = null;
      sky.geometry.dispose();
      material.dispose();
    },
  };
}
