import { Group, Mesh, MeshBasicMaterial, RingGeometry } from 'three';
import { SYSTEM_ORDER, type GameServices, type GameSystem } from '../contracts';
import type { ScannerSystem } from './scanner-system';

type Render = Pick<GameServices['render'], 'add' | 'remove' | 'camera'>;
const segments = 64;

function ring(inner: number, outer: number, color: number) {
  const geometry = new RingGeometry(inner, outer, segments, 1, Math.PI / 2);
  const material = new MeshBasicMaterial({
    color,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    fog: false,
    toneMapped: false,
  });
  return new Mesh(geometry, material);
}

/** A stationary instrument readout, visible only during a valid hold. */
export class ScanFeedback implements GameSystem {
  readonly id = 'scan-feedback';
  // Once the camera is wherever this frame is drawn from.
  readonly order = SYSTEM_ORDER.render - 1;
  private readonly root = new Group();
  private readonly track = ring(0.59, 1, 0x102331);
  private readonly fill = ring(0.69, 0.9, 0x71ddff);
  private render: Render | null = null;

  constructor(
    private readonly scanner: Pick<ScannerSystem, 'progress'>,
    private readonly diving = () => false,
  ) {
    this.root.name = this.id;
    this.fill.name = 'scan-progress';
    this.track.material.opacity = 0.84;
    this.fill.scale.x = -1;
    this.root.renderOrder = 1000;
    this.fill.renderOrder = 1;
    this.root.add(this.track, this.fill);
    this.root.visible = false;
  }

  init({ render }: { render: Render }) {
    this.render = render;
    render.add(this.root, 'effects');
  }

  update() {
    const progress = this.scanner.progress;
    this.root.visible = progress > 0;
    if (!this.render || !this.root.visible) return;
    // Draw whole segments only. Keep a constant fraction of the vertical view
    // above the interaction prompt, including on low-resolution presets.
    const count = Math.max(1, Math.floor(progress * segments));
    this.fill.geometry.setDrawRange(0, count * 6);
    const wet = this.diving();
    this.fill.material.color.setHex(progress === 1 ? 0x8fffc3 : wet ? 0xffdf8e : 0x71ddff);
    const { camera } = this.render;
    const halfHeight = Math.tan((camera.fov * Math.PI) / 360) / camera.zoom;
    this.root.position
      .set(0, halfHeight * 0.095, -1)
      .applyQuaternion(camera.quaternion)
      .add(camera.position);
    this.root.quaternion.copy(camera.quaternion);
    this.root.scale.setScalar(halfHeight * (wet ? 0.071 : 0.057));
  }

  dispose() {
    if (!this.render) return;
    this.render.remove(this.root);
    this.render = null;
    for (const part of [this.track, this.fill]) {
      part.geometry.dispose();
      part.material.dispose();
    }
  }
}
