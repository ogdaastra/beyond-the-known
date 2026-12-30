import { Mesh, Vector3, type BufferGeometry, type MeshStandardMaterial } from 'three';
import type { GameServices } from '../contracts';
import { colossus } from './bodies';
import { SPACING } from './colossus';
import type { PasserBy } from './passer-by';
import { enliven, hide, JOINTS, trail } from './skin';

/** Next to no light comes back from it. It is only ever a shadow in the haze. */
const DARK = -0.97;

/** What there is to see of the one that goes by, which is not much. */
export class PasserSkin {
  private readonly mesh: Mesh<BufferGeometry, MeshStandardMaterial>;
  private readonly spine = Array.from({ length: JOINTS }, () => new Vector3(0, -9999, 0));
  private readonly live = {
    skinSpine: { value: this.spine },
    skinBeat: { value: 0 },
    skinNight: { value: DARK },
    skinWave: { value: 0 },
  };

  constructor(
    private readonly render: GameServices['render'],
    time: { value: number },
  ) {
    const mesh = (this.mesh = new Mesh(colossus(), hide(0.5)));
    mesh.name = 'passer-by';
    // It is bent on the graphics card, which three.js does not know.
    mesh.frustumCulled = false;
    mesh.visible = false;
    render.add(mesh, 'world');
    const uniforms = this.live;
    const skin = { name: 'colossus', frame: trail(SPACING), marks: 0.9, depth: 0.55 };
    enliven(mesh.material, { ...skin, glow: 0xa9dcff, uniforms }, time);
  }

  follow(one: PasserBy): void {
    this.mesh.visible = one.about;
    if (!one.about) return;
    this.spine.forEach((joint, i) => joint.fromArray(one.spine[i] ?? [0, -9999, 0]));
    this.live.skinBeat.value = one.beat;
  }

  dispose(): void {
    this.render.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
