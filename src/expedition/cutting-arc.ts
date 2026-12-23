import {
  AdditiveBlending,
  IcosahedronGeometry,
  Mesh,
  MeshBasicMaterial,
  type Vector3,
} from 'three';
import type { GameServices } from '../contracts';
import { Chips } from './chips';

type Render = Pick<GameServices['render'], 'add' | 'remove'>;

/** The point of blue-white light where a cutter meets its work, and what flies off it. */
export class CuttingArc {
  private readonly glow: Mesh<IcosahedronGeometry, MeshBasicMaterial>;
  private readonly core: Mesh<IcosahedronGeometry, MeshBasicMaterial>;
  private readonly sparks: Chips;

  constructor(private readonly render: Render) {
    this.sparks = new Chips(render, 'spark');
    this.glow = new Mesh(
      new IcosahedronGeometry(0.075, 2),
      new MeshBasicMaterial({
        color: 0x5fb4ff,
        transparent: true,
        opacity: 0.5,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    );
    this.core = new Mesh(new IcosahedronGeometry(0.02, 1), new MeshBasicMaterial());
    this.core.material.color.setRGB(5, 6, 7);
    this.glow.name = 'cutting-arc';
    this.glow.visible = false;
    this.glow.add(this.core);
    render.add(this.glow, 'effects');
  }

  hide(): void {
    this.glow.visible = false;
  }

  /** Burn here for this frame. */
  burn(at: Vector3, still: boolean): void {
    this.glow.position.copy(at);
    this.glow.visible = true;
    if (!still) this.glow.scale.setScalar(0.7 + 0.6 * Math.random());
  }

  spit({ x, y, z }: Vector3, wet: boolean): void {
    this.sparks.burst([x, y, z], 0xff8f3a, 5, wet, true);
  }

  update(dt: number): void {
    this.sparks.update(dt);
  }

  dispose(): void {
    this.render.remove(this.glow);
    this.sparks.dispose();
    for (const mesh of [this.glow, this.core]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  }
}
