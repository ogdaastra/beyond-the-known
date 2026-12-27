import { Group, Mesh, type BufferGeometry, type MeshLambertMaterial } from 'three';
import { itemId, type Heavy, type HeavyThings, type ItemId } from '../contracts';
import { finished, skin, speck } from './held-tool';
import type { HeavyReply } from './heavy.worker';
import { unpack } from './packed';
import { drawHeavy, heldBy, isHeavy, type HeavyName } from './printed/heavy';

/** Grains in what is stone, so that it is no smoother from close by than it was in the ground. */
const GRAINS = /* glsl */ `
  float grainAt(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    vec4 h = vec4(0.0, 157.0, 113.0, 270.0) + dot(i, vec3(1.0, 157.0, 113.0));
    vec4 a = fract(sin(h) * 43758.5453), b = fract(sin(h + 1.0) * 43758.5453);
    vec4 m = mix(a, b, f.x);
    return mix(mix(m.x, m.y, f.y), mix(m.z, m.w, f.y), f.z);
  }`;

function grained(material: MeshLambertMaterial): MeshLambertMaterial {
  material.onBeforeCompile = (shader, renderer) => {
    finished(shader, renderer);
    shader.fragmentShader =
      GRAINS +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `float grain = 0.5;
          if (toolKind.w > 2.5) {
            grain = 0.55 * grainAt(toolAt * 260.0) + 0.45 * grainAt(toolAt * 720.0);
            float pits = smoothstep(0.3, 0.16, grainAt(toolAt * 95.0 + 9.0));
            diffuseColor.rgb *= (0.62 + 0.76 * grain) * (1.0 - 0.45 * pits);
          }
          #include <color_fragment>`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
          if (toolKind.w > 2.5) {
            vec3 across = dFdx(vViewPosition), along = dFdy(vViewPosition);
            vec3 slope = cross(along, normal) * dFdx(grain) + cross(normal, across) * dFdy(grain);
            float size = dot(across, cross(along, normal));
            normal = normalize(abs(size) * normal - 0.0011 * sign(size) * slope);
          }`,
        );
  };
  material.customProgramCacheKey = () => 'heavy-in-hand';
  return material;
}

/** One of them, across both hands. */
class Load implements Heavy {
  readonly root = new Group();
  readonly half: number;
  readonly low: number;
  ready = false;

  constructor(
    readonly name: HeavyName,
    private readonly material: MeshLambertMaterial,
  ) {
    ({ half: this.half, low: this.low } = heldBy(name));
    this.root.name = `heavy-${name}`;
  }
  fill(shape: BufferGeometry): void {
    this.ready = true;
    this.root.add(new Mesh(shape, this.material));
  }
  dispose(): void {
    this.root.removeFromParent();
    for (const child of this.root.children) if (child instanceof Mesh) (child as Mesh).geometry.dispose(); // prettier-ignore
  }
}

/**
 * Whatever takes both hands, as it looks in them. Each is drawn beside the game once somebody is
 * takes one, which they do not have to wait for, or at once where there is no other thread.
 */
export class HeavyInHand implements HeavyThings {
  private readonly material = grained(skin(false));
  private readonly loads = new Map<HeavyName, Load>();
  private readonly speck = speck();
  private worker: Worker | null = null;
  /** Never seen. With it in the scene, what they are made of is ready before one is picked up. */
  readonly sample = new Group();

  constructor() {
    const one = new Mesh(this.speck, this.material);
    one.visible = false;
    this.sample.add(one);
  }

  /** Have it drawn by the time that they lift it. */
  expect(item: string): void {
    if (!isHeavy(item) || this.loads.has(item)) return;
    this.loads.set(item, new Load(item, this.material));
    if (typeof Worker === 'undefined') return;
    if (!this.worker) {
      const worker = new Worker(new URL('./heavy.worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data: { name, shape } }: MessageEvent<HeavyReply>) => {
        const load = this.loads.get(name);
        if (load && !load.ready) load.fill(unpack(shape));
      };
      // From then on this thread draws them itself.
      worker.onerror = () => {
        this.worker?.terminate();
        this.worker = null;
        for (const name of this.loads.keys()) this.get(itemId(name));
      };
      this.worker = worker;
    }
    this.worker.postMessage(item);
  }

  get(item: ItemId): Heavy | null {
    if (!isHeavy(item)) return null;
    this.expect(item);
    const load = this.loads.get(item);
    if (load && !load.ready && !this.worker) load.fill(drawHeavy(item));
    return load ?? null;
  }

  dispose(): void {
    this.worker?.terminate();
    this.worker = null;
    for (const load of this.loads.values()) load.dispose();
    this.loads.clear();
    this.sample.removeFromParent();
    this.speck.dispose();
    this.material.dispose();
  }
}
