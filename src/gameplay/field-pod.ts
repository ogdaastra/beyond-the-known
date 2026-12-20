import {
  type Object3D,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  TorusGeometry,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  SYSTEM_ORDER,
  creatureId,
  discoveryId,
  entityId,
  type GameServices,
  type GameSystem,
  type Vec3,
  type Unsubscribe,
} from '../contracts';

type Model = (glow: MeshStandardMaterial) => { make(): Object3D; dispose(): void };

type Services = {
  render: Pick<GameServices['render'], 'camera' | 'add' | 'remove'>;
  world: Pick<GameServices['world'], 'heightAt'>;
  clock: Pick<GameServices['clock'], 'paused' | 'elapsed'>;
  bus: GameServices['bus'];
};

export function fieldPod(
  content: Pick<GameServices['content'], 'creature' | 'discovery'>,
  reduced: () => boolean,
  model?: Model,
  active?: () => boolean,
) {
  const species = content.creature(creatureId('ruins_phase_drifter'));
  if (!species?.scanDiscovery || species.deprecated || !species.regions.includes('submerged_ruins'))
    return null;
  const site = content.discovery(discoveryId(species.scanDiscovery));
  if (
    !site?.location ||
    site.deprecated ||
    site.trigger !== 'scan' ||
    site.region !== 'submerged_ruins'
  )
    return null;
  return new FieldPod(
    site.id,
    site.location.position,
    site.location.radius,
    reduced,
    model,
    active,
  );
}

/** Moving focus points share the same evidence ID. No contact forces or blocking sensors. */
export class FieldPod implements GameSystem {
  readonly id = 'field-pod';
  readonly order = SYSTEM_ORDER.gameplay - 1;
  readonly members;
  private services: Services | null = null;
  private release: Unsubscribe | null = null;
  private glow: MeshStandardMaterial | null = null;
  constructor(
    readonly site: string,
    private readonly origin: Vec3,
    radius: number,
    private readonly reduced: () => boolean,
    private readonly model?: Model,
    private readonly active?: () => boolean,
  ) {
    this.members = [0, 2.1, 4.2].map((phase, i) => {
      const target = entityId(i ? site + '_' + String(i + 1) : site);
      const view = new Group();
      view.name = target;
      view.visible = false;
      return {
        phase,
        target,
        view,
        rest: 0,
        speed: 0.5,
        position: [Infinity, 0, 0] as [number, number, number],
        radius,
      };
    });
  }
  init(s: Services) {
    if (this.services) throw new Error('Pod already mounted');
    this.services = s;
    const glow = (this.glow = new MeshStandardMaterial({ color: 0xeeffb1, emissive: 0xeaff91 }));
    const fallback = () => {
      const body = new SphereGeometry(1, 12, 8).scale(0.19, 0.14, 0.48);
      const pieces = [body];
      for (const side of [-1, 1]) {
        pieces.push(
          new SphereGeometry(1, 10, 5)
            .scale(0.27, 0.032, 0.11)
            .rotateY(-side * 0.52)
            .translate(side * 0.24, 0, -0.07),
        );
        pieces.push(
          new SphereGeometry(1, 8, 4)
            .scale(0.07, 0.034, 0.23)
            .rotateY(side * 0.36)
            .translate(side * 0.07, 0, -0.47),
        );
      }
      const shape = mergeGeometries(pieces);
      for (const piece of pieces) piece.dispose();
      const rim = new TorusGeometry(0.187, 0.024, 6, 18).scale(1, 0.76, 1);
      const skin = new MeshStandardMaterial({ color: 0x39716f, emissive: 0x328784 });

      return {
        make: () => new Group().add(new Mesh(shape, skin), new Mesh(rim, glow)),
        dispose() {
          for (const resource of [shape, rim, skin]) resource.dispose();
        },
      };
    };
    const model = this.model?.(glow) ?? fallback();
    const off = s.bus.on('scanner:scan-completed', ({ target }) => {
      if (this.members.some((member) => member.target === target))
        for (const member of this.members) member.rest = 3;
    });
    this.release = () => {
      off();
      for (const member of this.members) {
        s.render.remove(member.view);
        member.view.clear();
        member.view.visible = false;
        member.position[0] = Infinity;
      }
      model.dispose();
      glow.dispose();
    };
    try {
      for (const { view } of this.members) {
        view.add(model.make());
        s.render.add(view);
      }
    } catch (error) {
      this.dispose();
      throw error;
    }
  }
  update(dt: number) {
    const s = this.services;
    if (!s || !this.glow || s.clock.paused) return;
    const [x, y, z] = this.origin;
    const eye = s.render.camera.position;
    if ((eye.x - x) ** 2 + (eye.z - z) ** 2 > 48 ** 2) {
      for (const member of this.members) {
        member.view.visible = false;
        member.position[0] = Infinity;
      }
      return;
    }
    const still = this.reduced();
    const floorLight = this.active?.() ? 3 : 2.6;
    this.glow.emissiveIntensity = still
      ? floorLight
      : floorLight + 1.9 * Math.cos((s.clock.elapsed * Math.PI) / 6);
    for (const m of this.members) {
      m.rest = Math.max(0, m.rest - dt);
      m.speed += ((m.rest > 0 ? 0 : 0.5) - m.speed) * (1 - Math.exp(-5 * dt));
      // Arc-length correction keeps the animals near 0.5 m/s through each turn.
      m.phase += (dt * m.speed) / Math.hypot(9 * Math.cos(m.phase), 6 * Math.cos(2 * m.phase));
      const a = m.phase;
      const px = x + 9 * Math.sin(a),
        pz = z + 3 * Math.sin(2 * a);
      const floor = s.world.heightAt(px, pz);
      if (floor === null || floor >= -1.6) {
        m.view.visible = false;
        m.position[0] = Infinity;
        continue;
      }
      const py = Math.max(floor + 1, y + 1.4 + 0.25 * Math.sin(a * 2));
      m.view.visible = true;
      m.view.position.set(px, py, pz);
      m.view.rotation.y = Math.atan2(9 * Math.cos(a), 6 * Math.cos(2 * a));
      m.view.rotation.z = still ? 0 : 0.12 * Math.sin(3 * a);
      // Site targeting uses ground pivots, 90 cm below the visible centre.
      m.position[0] = px;
      m.position[1] = py - 0.9;
      m.position[2] = pz;
    }
  }
  dispose() {
    this.release?.();
    this.release = null;
    this.services = null;
    this.glow = null;
  }
}
