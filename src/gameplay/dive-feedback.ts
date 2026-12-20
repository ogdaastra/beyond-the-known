import {
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  RingGeometry,
} from 'three';
import { SYSTEM_ORDER, type GameServices, type GameSystem, type Unsubscribe } from '../contracts';

type Services = Pick<GameServices, 'bus'> & {
  world: Pick<GameServices['world'], 'sampleWater'>;
  render: Pick<GameServices['render'], 'add' | 'remove' | 'camera'>;
  clock: Pick<GameServices['clock'], 'paused'>;
};
// Automatic restore can place the camera underwater before listeners mount.
export function eyeSubmerged(s: {
  world: Services['world'];
  render: Pick<GameServices['render'], 'camera'>;
}) {
  const { x, y, z } = s.render.camera.position;
  return s.world.sampleWater([x, y, z]).submerged;
}

const lifetime = 1.15;
const halfHeight = Math.tan((29 * Math.PI) / 180);

function ink(color: number) {
  return new MeshBasicMaterial({
    color,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    fog: false,
    toneMapped: false,
  });
}

// Two joined strokes, legible even with colour or sound removed.
function tick() {
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    'position',
    new Float32BufferAttribute(
      [
        -0.54, -0.02, 0, -0.4, 0.12, 0, -0.14, -0.16, 0, -0.14, -0.45, 0, 0.55, 0.28, 0, 0.4, 0.42,
        0,
      ],
      3,
    ),
  );
  geometry.setIndex([0, 3, 2, 0, 2, 1, 3, 4, 5, 3, 5, 2]);
  return new Mesh(geometry, ink(0xb6ffdb));
}

/** Confirm new underwater records only. No marker before the player acts. */
export class DiveFeedback implements GameSystem {
  readonly id = 'dive-feedback';
  readonly order = SYSTEM_ORDER.gameplay + 5;
  private readonly root = new Group();
  private readonly mark = tick();
  private readonly bubbles = new InstancedMesh(new RingGeometry(0.76, 1, 14), ink(0xd3faff), 6);
  private readonly transform = new Matrix4();
  private readonly off: Unsubscribe[] = [];
  private services: Services | null = null;
  private wet = false;
  private remaining = 0;
  constructor(private readonly reducedMotion: () => boolean) {
    this.root.name = this.id;
    this.root.position.set(0, 0.095 * halfHeight, -1);
    this.root.scale.setScalar(0.057 * halfHeight);
    this.root.visible = false;
    this.root.renderOrder = 1001;
    this.bubbles.name = 'confirmation-bubbles';
    this.bubbles.frustumCulled = false;
    this.root.add(this.mark, this.bubbles);
  }
  init(s: Services) {
    this.services = s;
    this.wet = eyeSubmerged(s);
    s.render.add(this.root, 'viewmodel');
    this.off.push(
      s.bus.on('player:medium-changed', ({ medium }) => {
        this.wet = medium === 'water';
        if (!this.wet) this.clear();
      }),
      s.bus.on('discovery:recorded', () => {
        if (this.wet && !s.clock.paused) this.remaining = lifetime;
      }),
      s.bus.on('save:loaded', () => {
        this.clear();
      }),
    );
  }
  private clear() {
    this.root.visible = false;
    this.remaining = 0;
  }
  update(dt: number) {
    if (!this.remaining || !this.services) return;
    this.remaining -= dt;
    if (this.services.clock.paused || this.remaining <= 0) {
      this.clear();
      return;
    }
    this.root.visible = true;
    const t = 1 - this.remaining / lifetime;
    this.mark.material.opacity = Math.min(1, 4 * (1 - t));
    this.bubbles.visible = !this.reducedMotion();
    if (!this.bubbles.visible) return;
    this.bubbles.material.opacity = 0.82 * this.mark.material.opacity;
    for (let i = 0; i < this.bubbles.count; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const radius = (0.17 + 0.055 * (i % 3)) * (1 + 0.4 * t);
      const x = side * (1.6 + 0.47 * (i % 3) + 0.18 * Math.sin(i + 5 * t));
      const y = -0.38 * i + (3.8 + 0.44 * i) * t;
      this.transform.makeScale(radius, radius, 1).setPosition(x, y, 0);
      this.bubbles.setMatrixAt(i, this.transform);
    }
    this.bubbles.instanceMatrix.needsUpdate = true;
  }
  dispose() {
    if (!this.services) return;
    for (const off of this.off) off();
    this.off.length = 0;
    this.clear();
    this.services.render.remove(this.root);
    this.services = null;
    this.bubbles.dispose();
    for (const mesh of [this.bubbles, this.mark]) {
      mesh.material.dispose();
      mesh.geometry.dispose();
    }
  }
}
