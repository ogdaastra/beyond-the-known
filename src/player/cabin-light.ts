import {
  Mesh,
  MeshLambertMaterial,
  Quaternion,
  SkinnedMesh,
  Vector3,
  type BufferGeometry,
  type Object3D,
} from 'three';
import type { HeldLight } from '../contracts';
import { marksOn } from './suit-cloth';

const UP = new Vector3(0, 1, 0);

/**
 * Arms that stand in the world, because the controls that they hold do, are lit there just as they
 * are everywhere else that they are seen. Otherwise they would change colour with every grip.
 */
export class CabinLight {
  private readonly made = new Map<MeshLambertMaterial, MeshLambertMaterial>();
  private readonly given = new Map<MeshLambertMaterial, MeshLambertMaterial>();
  private readonly up = { value: new Vector3(0, 1, 0) };
  private readonly toward: { value: Vector3 };
  private readonly turn = new Quaternion();

  constructor(private readonly light: HeldLight) {
    this.toward = { value: light.toward.clone() };
  }

  /** The same stuff, for something that is drawn with the world. */
  private twin(material: MeshLambertMaterial): MeshLambertMaterial {
    const known = this.made.get(material);
    if (known) return known;
    const { light, up, toward } = this;
    const twin = material.clone();
    // It goes on glowing with the first one.
    twin.emissive = material.emissive;
    twin.fog = false;
    const marks = marksOn(material);
    twin.onBeforeCompile = (shader) => {
      marks?.(shader);
      Object.assign(shader.uniforms, {
        heldSky: { value: light.sky },
        heldGround: { value: light.ground },
        heldKey: { value: light.key },
        heldUp: up,
        heldToward: toward,
      });
      shader.fragmentShader =
        'uniform vec3 heldSky, heldGround, heldKey, heldUp, heldToward;\n' +
        shader.fragmentShader
          .replace(
            '#include <lights_fragment_begin>',
            `vec3 fall = mix(heldGround, heldSky, 0.5 * dot(normal, heldUp) + 0.5)
              + heldKey * max(0.0, dot(normal, heldToward));
            reflectedLight.directDiffuse += fall * BRDF_Lambert(diffuseColor.rgb);`,
          )
          .replace('#include <lights_fragment_maps>', '')
          .replace('#include <lights_fragment_end>', '');
    };
    twin.customProgramCacheKey = () => `held-in-the-world${marks ? ' worn' : ''}`;
    this.made.set(material, twin);
    this.given.set(twin, material);
    return twin;
  }

  /** Never seen. It has what they are made of there ready before anybody first sits down. */
  sample(mesh: Mesh<BufferGeometry, MeshLambertMaterial>): Mesh {
    const twin = this.twin(mesh.material);
    const bones = mesh instanceof SkinnedMesh ? mesh : null;
    const sample = bones ? new SkinnedMesh(mesh.geometry, twin) : new Mesh(mesh.geometry, twin);
    if (bones && sample instanceof SkinnedMesh) sample.bind(bones.skeleton, bones.bindMatrix);
    sample.name = 'cabin-sample';
    sample.visible = false;
    return sample;
  }

  /** Dress everything on that arm for the world, or for the layer in front of it again. */
  dress(root: Object3D, world: boolean, layers: number): void {
    root.traverse((child) => {
      child.layers.mask = layers;
      if (!(child instanceof Mesh)) return;
      const mesh = child as Mesh;
      if (!(mesh.material instanceof MeshLambertMaterial)) return;
      mesh.material = world
        ? this.given.has(mesh.material)
          ? mesh.material
          : this.twin(mesh.material)
        : (this.given.get(mesh.material) ?? mesh.material);
    });
  }

  /** The light comes from the same side of whoever sits there, wherever they look. */
  aim(seat: Quaternion, eyes: Quaternion): void {
    const turn = this.turn.copy(eyes).invert().multiply(seat);
    this.up.value.copy(UP).applyQuaternion(turn);
    this.toward.value.copy(this.light.toward).applyQuaternion(turn);
  }

  dispose(): void {
    for (const twin of this.made.values()) twin.dispose();
    this.made.clear();
    this.given.clear();
  }
}
