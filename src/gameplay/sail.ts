import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshLambertMaterial,
} from 'three';
import {
  SYSTEM_ORDER,
  audioCueId,
  type GameServices,
  type GameSystem,
  type Vec2,
  type Vec3,
} from '../contracts';

interface Draft {
  readonly at: Vec2;
  readonly radius: number;
  readonly from: number;
  readonly to: number;
  readonly rise: number;
}
type Services = Pick<GameServices, 'bus' | 'clock' | 'render'>;

/** Two panels on five ribs, seen from under them. Its middle is over the head of the pilot. */
function canopy() {
  const cloth: number[] = [];
  const cloths: number[] = [];
  const point = (u: number, v: number): Vec3 => [
    u * 2.7 * (1 - 0.18 * v),
    0.95 - 0.62 * u * u - 0.32 * (v - 0.2) ** 2 + 0.06 * Math.cos(u * 12.5),
    -0.55 + v * 1.35 + 0.55 * Math.abs(u),
  ];
  const across = 16;
  const down = 4;
  for (let i = 0; i < across; i++)
    for (let j = 0; j < down; j++) {
      const at = (a: number, b: number) => point(-1 + (2 * (i + a)) / across, (j + b) / down);
      const quad = [at(0, 0), at(1, 0), at(1, 1), at(0, 0), at(1, 1), at(0, 1)];
      const rib = i % 4 === 0 || i % 4 === 3;
      for (const p of quad) {
        cloth.push(...p);
        cloths.push(
          ...(rib ? [0.86, 0.62, 0.42] : j === 0 ? [0.94, 0.9, 0.98] : [0.7, 0.66, 0.86]),
        );
      }
    }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(cloth), 3));
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(cloths), 3));
  geometry.computeVertexNormals();
  const spars: number[] = [];
  const spar = (a: Vec3, b: Vec3) => {
    const w = 0.014;
    spars.push(a[0] - w, a[1], a[2], a[0] + w, a[1], a[2], b[0] + w, b[1], b[2]);
    spars.push(a[0] - w, a[1], a[2], b[0] + w, b[1], b[2], b[0] - w, b[1], b[2]);
  };
  for (const u of [-0.72, -0.3, 0.3, 0.72]) {
    spar(point(u, 0.1), [Math.sign(u) * 0.24, -0.35, -0.1]);
    spar(point(u, 0.95), [Math.sign(u) * 0.24, -0.35, 0.05]);
  }
  const frame = new BufferGeometry();
  frame.setAttribute('position', new BufferAttribute(new Float32Array(spars), 3));
  frame.computeVertexNormals();
  return { geometry, frame };
}

/** A folding sail worn on the back. It lifts nobody by itself: only air that is rising does. */
export class SailGear implements GameSystem {
  readonly id = 'sail-gear';
  readonly order = SYSTEM_ORDER.player + 2;
  private services: Services | null = null;
  private readonly group = new Group();
  private release: (() => void) | null = null;
  private shown = 0;
  private open = false;
  private hush = 0;
  private told = false;

  constructor(
    private readonly drafts: readonly Draft[],
    private readonly speed: () => number,
    private readonly pull: () => number,
    private readonly still: () => boolean,
    /** Whether the air over this column can get out. */
    private readonly clear: (draft: number) => boolean = () => true,
  ) {}

  /** Metres a second that the air rises here. */
  rise([x, y, z]: Vec3): number {
    let best = 0;
    this.drafts.forEach(({ at, radius, from, to, rise }, i) => {
      if (y < from || y > to || !this.clear(i)) return;
      const away = Math.hypot(x - at[0], z - at[1]) / radius;
      if (away >= 1) return;
      const top = Math.min(1, (to - y) / 10);
      best = Math.max(best, rise * Math.min(1, 1.6 * (1 - away)) * top);
    });
    return best;
  }

  readonly under = (feet: Vec3) => {
    const speed = this.speed();
    return speed ? { speed, rise: this.rise(feet) } : null;
  };

  init(services: Services) {
    this.services = services;
    const { render } = services;
    const { geometry, frame } = canopy();
    const cloth = new MeshLambertMaterial({
      vertexColors: true,
      side: DoubleSide,
      transparent: true,
      opacity: 0.9,
      emissive: 0x2a2436,
    });
    const metal = new MeshLambertMaterial({ color: 0xd9a066, side: DoubleSide });
    this.group.name = 'sail';
    this.group.visible = false;
    this.group.add(new Mesh(geometry, cloth), new Mesh(frame, metal));
    render.add(this.group, 'world');
    this.release = () => {
      render.remove(this.group);
      geometry.dispose();
      frame.dispose();
      cloth.dispose();
      metal.dispose();
    };
  }

  update(dt: number) {
    const { services, group } = this;
    if (!services || services.clock.paused) return;
    const pull = this.pull();
    const { bus, render } = services;
    if (pull > 0 !== this.open) {
      this.open = pull > 0;
      bus.emit('audio:cue', {
        cue: audioCueId(this.open ? 'sail_open' : 'sail_fold'),
        position: null,
      });
      this.hush = 1.4;
      if (this.open && !this.told) {
        this.told = true;
        bus.emit('ui:notification', {
          kind: 'system',
          text: 'Forward dives. Back slows you. Let go to drop.',
        });
      }
    }
    if (this.open) {
      this.hush -= dt;
      if (this.hush <= 0) {
        this.hush = 1.9;
        bus.emit('audio:cue', { cue: audioCueId('sail_air'), position: null });
      }
    }
    const goal = this.open ? 1 : 0;
    this.shown += (goal - this.shown) * Math.min(1, dt * (this.still() ? 60 : 7));
    group.visible = this.shown > 0.02;
    if (!group.visible) return;
    const { position, rotation } = render.camera;
    group.position.copy(position);
    group.position.y += 0.42 + 0.3 * this.shown;
    group.rotation.set(-0.12, rotation.y, 0, 'YXZ');
    group.scale.set(0.15 + 0.85 * this.shown, 0.4 + 0.6 * this.shown, 0.5 + 0.5 * this.shown);
  }

  dispose() {
    this.release?.();
    this.release = null;
    this.services = null;
  }
}
