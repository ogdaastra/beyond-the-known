import {
  BackSide,
  Color,
  Mesh,
  RepeatWrapping,
  ShaderMaterial,
  SphereGeometry,
  type MeshLambertMaterial,
  type MeshStandardMaterial,
  type Texture,
} from 'three';
import grain from '../../../assets/textures/coast-grain.ktx2?url';
import gravel from '../../../assets/textures/coast-gravel.ktx2?url';
import cliff from '../../../assets/textures/coast-cliff.ktx2?url';
import rock from '../../../assets/textures/coast-rock.ktx2?url';
import vane from '../../../assets/textures/coast-vane.ktx2?url';
import cloud from '../../../assets/textures/coast-cloud.ktx2?url';
import type { GameServices, RenderService } from '../../contracts';

const sources = { grain, gravel, rock, cliff, vane };
type Surface = MeshLambertMaterial | MeshStandardMaterial;
export type Finish = (material: Surface, key: keyof typeof sources) => void;

// A transparent cloud print on the renderer's sky. Preserve the weather gradient,
// fog, sun disc and water pass. Only the sky can pass the far-plane depth test.
function cloudPrint(mask: Texture) {
  const material = new ShaderMaterial({
    uniforms: {
      mask: { value: mask },
      highRim: { value: new Color(0xebfffd) },
      lowRim: { value: new Color(0xffe6bd) },
    },
    transparent: true,
    depthWrite: false,
    side: BackSide,
    toneMapped: false,
    vertexShader: `
      varying vec2 atlas;
      varying float altitude;
      void main() {
        atlas = vec2(uv.x, 1.0 - uv.y);
        altitude = position.y;
        vec4 clip = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
        gl_Position = clip.xyww;
      }`,
    fragmentShader: `
      varying vec2 atlas;
      varying float altitude;
      uniform sampler2D mask; uniform vec3 lowRim,highRim;
      void main() {
        float cover = texture2D(mask, atlas).r;
        float fade = smoothstep(0.015, 0.18, altitude);
        // Low banks catch amber light. The higher, thinner cover
        // borrows its blue from the sea. Leave the horizon to the fog.
        float high = smoothstep(0.08, 0.68, altitude);
        vec3 shade = mix(vec3(0.34, 0.23, 0.24), vec3(0.09, 0.24, 0.33), high);
        vec3 rim = mix(lowRim, highRim, high);
        float edge = smoothstep(0.42, 0.85, cover);
        vec3 lit = mix(shade, rim, edge);
        gl_FragColor = vec4(lit, fade * (cover * 0.66 + high * 0.19));
        #include <colorspace_fragment>
      }`,
  });
  material.allowOverride = false;
  const sky = new Mesh(new SphereGeometry(1, 48, 12, 1.2, Math.PI * 2, 0, Math.PI / 2), material);
  sky.frustumCulled = false;
  sky.renderOrder = -100;
  sky.name = 'coast-cloud';
  return sky;
}

/** One set per active basin. Borrowers can come and go while the atlas decodes. */
export function createCoastFinishes(
  bus: GameServices['bus'],
  render: Pick<RenderService, 'assets' | 'add' | 'remove'>,
) {
  const { assets } = render;
  const holds: (() => void)[] = [];
  let disposed = false;
  let air = true;
  let sky: ReturnType<typeof cloudPrint> | undefined;
  const off = bus.on('player:medium-changed', ({ medium, around }) => {
    air = medium === 'air' && around === undefined;
    if (sky) sky.visible = air;
  });

  async function load(url: string, install: (texture: Texture) => void) {
    if (!assets) return;
    try {
      const lease = await assets.loadTexture(url);
      if (disposed) {
        lease.release();
        return;
      }
      holds.push(() => {
        lease.release();
      });
      install(lease.asset);
    } catch (error) {
      if (!disposed) console.warn('Coastal detail unavailable', error);
    }
  }
  void load(cloud, (texture) => {
    sky = cloudPrint(texture);
    sky.visible = air;
    render.add(sky);
  });

  function surface(key: keyof typeof sources) {
    const borrowers = new Set<Surface>();
    let map: Texture | undefined;
    function apply(material: Surface) {
      if (!map) return;
      material.map = map;
      material.needsUpdate = true;
    }
    void load(sources[key], (texture) => {
      // Never change a leased sampler. One clone serves every streamed tile.
      map = texture.clone();
      map.name = 'coast-' + key;
      if (key !== 'vane') map.wrapS = map.wrapT = RepeatWrapping;
      map.needsUpdate = true;
      borrowers.forEach(apply);
    });
    function forget(event: { target: Surface }) {
      event.target.removeEventListener('dispose', forget);
      borrowers.delete(event.target);
    }
    return {
      bind(material: Surface) {
        borrowers.add(material);
        material.addEventListener('dispose', forget);
        apply(material);
      },
      dispose() {
        for (const material of borrowers) {
          material.removeEventListener('dispose', forget);
          if (material.map === map) {
            material.map = null;
            material.needsUpdate = true;
          }
        }
        borrowers.clear();
        map?.dispose();
      },
    };
  }
  const maps = {
    grain: surface('grain'),
    gravel: surface('gravel'),
    cliff: surface('cliff'),
    rock: surface('rock'),
    vane: surface('vane'),
  };
  const finish: Finish = (material, key) => {
    if (!disposed) maps[key].bind(material);
  };
  return {
    finish,
    dispose() {
      if (disposed) return;
      disposed = true;
      off();
      if (sky) {
        render.remove(sky);
        sky.geometry.dispose();
        sky.material.dispose();
      }
      for (const entry of Object.values(maps)) entry.dispose();
      for (const release of holds) release();
    },
  };
}
