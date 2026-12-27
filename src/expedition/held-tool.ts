import {
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshLambertMaterial,
  type Material,
} from 'three';
import type { HeldReply } from './held.worker';
import { unpack } from './packed';
import { drawHeld, type DrawnName } from './printed/held';

/**
 * Paint, rubber, metal and glass on one drawing, told apart by what comes with each point. The
 * light is that of wherever the hands are, and what is smooth shows the sky or the water above.
 */
export const finished: Material['onBeforeCompile'] = (shader) => {
  shader.vertexShader =
    'attribute vec4 finish; varying vec4 toolKind; varying vec3 toolAt;\n' +
    shader.vertexShader.replace(
      '#include <project_vertex>',
      '#include <project_vertex>\n toolKind = finish; toolAt = position;',
    );
  shader.fragmentShader =
    'varying vec4 toolKind; varying vec3 toolAt;\n' +
    shader.fragmentShader
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec3 toolTint = diffuseColor.rgb;
        // Metal has hardly a colour of its own, and takes that of whatever it shows.
        diffuseColor.rgb *= 1.0 - 0.62 * toolKind.x;`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\n totalEmissiveRadiance += toolTint * toolKind.z;',
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        {
          float rough = toolKind.y, metal = toolKind.x;
          vec3 eye = normalize(vViewPosition);
          vec3 back = reflect(-eye, normal);
          float graze = pow(1.0 - clamp(dot(normal, eye), 0.0, 1.0), 4.0);
          vec3 show = mix(vec3(0.045), toolTint, metal);
          show += (1.0 - show) * graze * (1.0 - rough) * 0.7;
          #if NUM_HEMI_LIGHTS > 0
            float soft = 0.16 + 0.8 * rough;
            float over = dot(back, hemisphereLights[0].direction);
            vec3 room = mix(hemisphereLights[0].groundColor * 0.22, hemisphereLights[0].skyColor,
              smoothstep(-soft, soft, over));
            // The horizon is the brightest part of it.
            room += hemisphereLights[0].skyColor * mix(0.5, 0.9, metal) * smoothstep(soft * 0.9, 0.0, abs(over - 0.1));
            reflectedLight.directDiffuse += room * show * 0.42 * mix(1.0, 0.5, rough * (1.0 - metal))
              * mix(1.0, 0.8, metal);
          #endif
          #if NUM_DIR_LIGHTS > 0
            float sharp = mix(160.0, 7.0, sqrt(rough));
            float glint = pow(max(0.0, dot(back, directionalLights[0].direction)), sharp);
            reflectedLight.directDiffuse +=
              directionalLights[0].color * glint * show * (0.35 + sharp * 0.012);
          #endif
        }`,
      );
};

export const skin = (clear: boolean): MeshLambertMaterial => {
  const material = new MeshLambertMaterial({
    vertexColors: true,
    emissive: 0x111824,
    ...(clear && { transparent: true, opacity: 0.26, depthWrite: false }),
  });
  material.onBeforeCompile = finished;
  material.customProgramCacheKey = () => 'held-tool';
  return material;
};

export function speck(): BufferGeometry {
  const shape = new BufferGeometry();
  for (const [name, each] of Object.entries({ position: 3, normal: 3, color: 3, finish: 4 }))
    shape.setAttribute(name, new Float32BufferAttribute(new Float32Array(each * 3), each));
  return shape;
}

/**
 * The tools that a hand works with. The fabricator prints them from the same drawings. They are
 * made beside the game as soon as it starts, or at first use where there is no other thread.
 */
export class HeldTools {
  private readonly solid = skin(false);
  private readonly clear = skin(true);
  private readonly made = new Map<DrawnName, Mesh>();
  /** In place of a shape. Without normals, all that is drawn with a skin after it has flat faces. */
  private readonly speck = speck();
  private worker: Worker | null = null;
  /** Never seen. With it in the scene, what they are made of is ready before one is picked up. */
  readonly sample = new Group();

  constructor() {
    for (const material of [this.solid, this.clear])
      this.sample.add(new Mesh(this.speck, material));
    for (const child of this.sample.children) child.visible = false;
    if (typeof Worker === 'undefined') return;
    const worker = new Worker(new URL('./held.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data: { name, solid, clear } }: MessageEvent<HeldReply>) => {
      const { mesh, bare } = this.start(name);
      if (bare) this.shape(mesh, unpack(solid), clear && unpack(clear));
    };
    // Better a short halt than an empty hand.
    worker.onerror = () => {
      this.stop();
      for (const name of this.made.keys()) this.get(name);
    };
    this.worker = worker;
  }

  private start(name: DrawnName): { readonly mesh: Mesh; readonly bare: boolean } {
    let mesh = this.made.get(name);
    if (!mesh) {
      mesh = new Mesh(this.speck, this.solid);
      mesh.name = name;
      // The pick leans into the swing.
      if (name === 'survey-pick') mesh.rotation.x = -0.35;
      this.made.set(name, mesh);
    }
    return { mesh, bare: !mesh.geometry.index };
  }

  private shape(mesh: Mesh, solid: BufferGeometry, clear: BufferGeometry | null): void {
    mesh.geometry = solid;
    if (clear) mesh.add(new Mesh(clear, this.clear));
  }

  get(name: DrawnName): Mesh {
    const { mesh, bare } = this.start(name);
    if (bare && !this.worker) {
      const { solid, clear } = drawHeld(name);
      this.shape(mesh, solid, clear);
    }
    return mesh;
  }

  private stop(): void {
    this.worker?.terminate();
    this.worker = null;
  }

  dispose(): void {
    this.stop();
    for (const mesh of this.made.values()) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      for (const child of mesh.children)
        if (child instanceof Mesh) (child as Mesh).geometry.dispose();
    }
    this.made.clear();
    this.sample.removeFromParent();
    this.speck.dispose();
    this.solid.dispose();
    this.clear.dispose();
  }
}
