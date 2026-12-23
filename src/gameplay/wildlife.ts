import { LOD, Group, type Object3D, Mesh, MeshStandardMaterial, SphereGeometry } from 'three';
import {
  audioCueId,
  creatureId,
  discoveryId,
  entityId,
  SYSTEM_ORDER,
  type ColliderHandle,
  type GameServices,
  type GameSystem,
  type Unsubscribe,
  type Vec3,
} from '../contracts';
import type { InteractionSystem } from './interaction-system';
import type { ScannerSystem } from './scanner-system';

type Services = {
  render: Pick<GameServices['render'], 'add' | 'remove' | 'camera' | 'assets'>;
  physics: Pick<GameServices['physics'], 'addCollider' | 'removeCollider'>;
  world: Pick<GameServices['world'], 'heightAt'>;
  content: Pick<GameServices['content'], 'creature'>;
  bus: GameServices['bus'];
  clock: Pick<GameServices['clock'], 'paused'>;
};
const species = creatureId('basin_chime_shell');
const cue = audioCueId('range_pulse');
/** The middle of the ground they graze, on the floor of the sea cave, and the roof over it. */
const middle = [104.6, -55.4] as const;
const ROOF = 5;
const RANGE = 5.5;
const homes = [
  [103, -57.4],
  [105.6, -54],
  [107.4, -56.6],
] as const;
const geo = () => new SphereGeometry(1, 12, 6);

class Animal {
  readonly target;
  readonly view = new Group();
  private sensor: ColliderHandle | null = null;
  private sx = Infinity;
  private sz = Infinity;
  private heading: number;
  private turn = 0;
  private wait: number;
  private travel = 0;
  private quiet = 0;
  private resting = false;
  private calm = false;
  private cooldown = 0;
  private glow = 0;
  private lowering = 0;
  /** Seconds left of taking somebody else's word for it. */
  private told = 0;
  private readonly rim;
  private readonly shell;
  private readonly detail = new LOD();
  install(source: Object3D, distance: number) {
    const model = source.clone();
    model.name = 'wildlife-model';
    // The model faces -Z, while the steering vector advances along +Z.
    model.rotation.y = Math.PI;
    this.detail.addLevel(model, distance, 0.1);
    this.shell.visible = false;
  }
  constructor(
    index: number,
    shape: SphereGeometry,
    stone: MeshStandardMaterial,
    light: MeshStandardMaterial,
  ) {
    this.target = entityId('basin_wildlife_' + String(index + 1));
    const [x, z] = homes[index] ?? homes[0];
    this.view.position.set(x, 0, z);
    this.view.visible = false;
    this.heading = index * 2;
    this.wait = 3 + index;
    this.shell = new Mesh(shape, stone);
    this.shell.scale.set(0.23, 0.14, 0.19);
    this.shell.position.y = 0.14;
    this.rim = new Mesh(shape, light);
    this.rim.scale.set(0.235, 0.028, 0.19);
    this.rim.position.y = 0.09;
    this.view.name = this.target;
    this.view.add(this.shell, this.rim, this.detail);
  }
  call(s: Services) {
    if (this.cooldown || !this.view.visible) return;
    this.cooldown = 8;
    this.glow = 5.5;
    const { x, y, z } = this.view.position;
    s.bus.emit('audio:cue', { cue, position: [x, y, z] });
  }
  /** Something else took fright within `metres` of here. */
  heed(s: Services, [x, , z]: Vec3, metres: number) {
    const { x: px, z: pz } = this.view.position;
    if (!this.view.visible || Math.hypot(px - x, pz - z) > metres) return;
    this.told = 4;
    this.calm = false;
    if (this.resting) return;
    this.resting = true;
    this.quiet = 0;
    this.call(s);
  }
  hide(s: Services) {
    if (this.sensor) s.physics.removeCollider(this.sensor);
    this.sensor = null;
    this.view.visible = false;
  }
  step(s: Services, dt: number, loud: boolean, moving: boolean) {
    const p = this.view.position;
    const y = s.world.heightAt(p.x, p.z, ROOF);
    if (y === null || y <= 0.5) {
      this.hide(s);
      return;
    }
    this.view.visible = true;
    const eye = s.render.camera.position;
    const distance = Math.hypot(eye.x - p.x, eye.z - p.z, Math.max(0, Math.abs(eye.y - y) - 1.62));
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.glow = Math.max(0, this.glow - dt);
    if (distance > 4.5 || moving || loud) this.calm = false;
    if (!this.resting && !this.calm && (distance < 3.5 || (loud && distance < 6))) {
      this.resting = true;
      this.quiet = 0;
      p.y = y;
      this.call(s);
    }
    this.told = Math.max(0, this.told - dt);
    if (this.resting && !this.told) {
      this.quiet = moving || loud ? 0 : this.quiet + dt;
      if ((distance > 4.5 && !loud) || distance >= 6 || this.quiet >= 5) {
        this.resting = false;
        this.calm = this.quiet >= 5;
      }
    }
    this.lowering = this.resting
      ? Math.min(1, this.lowering + dt / 0.35)
      : Math.max(0, this.lowering - dt / 0.5);
    this.rim.visible = this.glow > 0;
    this.rim.scale.y = 0.028 * Math.min(1, this.glow / 1.5);
    let ground = y;
    if (!this.resting && !this.lowering) {
      if (this.wait > 0) this.wait -= dt;
      else {
        if (this.travel <= 0) {
          this.travel = 3;
          this.turn += 2.4;
        }
        const angle = this.turn - this.heading;
        this.heading += Math.max(
          -1.2 * dt,
          Math.min(1.2 * dt, Math.atan2(Math.sin(angle), Math.cos(angle))),
        );
        const step = 0.32 * dt;
        const x = p.x + Math.sin(this.heading) * step;
        const z = p.z + Math.cos(this.heading) * step;
        const next = s.world.heightAt(x, z, ROOF);
        if (
          next === null ||
          next <= 0.5 ||
          Math.abs(next - y) > 0.57735 * step ||
          Math.hypot(x - middle[0], z - middle[1]) > RANGE
        ) {
          this.turn = Math.atan2(middle[0] - p.x, middle[1] - p.z);
        } else {
          p.x = x;
          p.z = z;
          ground = next;
        }
        this.travel -= dt;
        if (this.travel <= 0) this.wait = 4.5;
      }
    }
    p.y = ground - 0.05 * this.lowering;
    this.view.rotation.y = this.heading;
    // The physics contract only provides static handles. Bound sensor drift to 5 cm.
    if (!this.sensor || Math.hypot(p.x - this.sx, p.z - this.sz) >= 0.05) {
      if (this.sensor) s.physics.removeCollider(this.sensor);
      this.sx = p.x;
      this.sz = p.z;
      this.sensor = s.physics.addCollider({
        group: 'creature',
        sensor: true,
        userData: this.target,
        position: [p.x, ground + 0.12, p.z],
        shape: { kind: 'sphere', radius: 0.25 },
      });
    }
  }
}

export class Wildlife implements GameSystem {
  readonly id = 'wildlife';
  readonly order = SYSTEM_ORDER.gameplay + 4;
  private services: Services | null = null;
  private readonly animals: Animal[] = [];
  private readonly release: Unsubscribe[] = [];
  private running = false;
  private landed = false;
  private x = 0;
  private z = 0;
  constructor(
    private readonly interactions: Pick<InteractionSystem, 'register'>,
    private readonly scanner?: Pick<ScannerSystem, 'register'>,
  ) {}
  init(s: Services) {
    if (this.services) throw new Error('Wildlife already active');
    const definition = s.content.creature(species);
    if (definition?.deprecated) return;
    this.services = s;
    const shape = geo();
    const stone = new MeshStandardMaterial({ color: 0x728d90, flatShading: true });
    const light = new MeshStandardMaterial({ color: 0xdadc8d, emissive: 0xdadc8d });
    this.release.push(() => {
      shape.dispose();
      stone.dispose();
      light.dispose();
    });
    this.release.push(
      s.bus.on('player:movement-mode-changed', ({ mode, previous }) => {
        this.running = mode === 'running';
        if (
          previous === 'airborne' &&
          (mode === 'walking' || mode === 'running' || mode === 'crouching')
        )
          this.landed = true;
      }),
    );
    const heed = (at: Vec3, metres: number) => {
      for (const animal of this.animals) animal.heed(s, at, metres);
    };
    this.release.push(
      s.bus.on('wildlife:alarm', ({ position, metres }) => {
        heed(position, metres);
      }),
      // Thunder overhead does as well as any alarm.
      s.bus.on('weather:thunder', ({ distance }) => {
        if (distance < 0.5) heed([middle[0], 0, middle[1]], 40);
      }),
    );
    try {
      for (let i = 0; i < homes.length; i++) {
        const animal = new Animal(i, shape, stone, light);
        this.animals.push(animal);
        s.render.add(animal.view);
        const scan = definition?.scanDiscovery;
        this.release.push(
          this.interactions.register(animal.target, scan && this.scanner ? 'scan' : 'listen'),
        );
        if (scan && this.scanner)
          this.release.push(this.scanner.register(animal.target, discoveryId(scan), true));
      }
      const assets = s.render.assets;
      if (assets) {
        const first = this.animals[0];
        const load = async (url: string, distance: number) => {
          const lease = await assets.loadModel(url);
          if (!first || this.animals[0] !== first) {
            lease.release();
            return;
          }
          this.release.push(() => {
            lease.release();
          });
          for (const animal of this.animals) animal.install(lease.asset.scene, distance);
        };
        // Independent loads leave the other level usable if one fails.
        void load(
          new URL('../../assets/models/placeholder/chime-shell.glb', import.meta.url).href,
          0,
        ).catch(() => undefined);
        void load(
          new URL('../../assets/models/placeholder/chime-shell-far.glb', import.meta.url).href,
          16,
        ).catch(() => undefined);
      }
      this.release.push(
        s.bus.on('scanner:scan-completed', ({ target }) => {
          this.animals.find((a) => a.target === target)?.call(s);
        }),
        s.bus.on('interaction:performed', ({ target, verb }) => {
          if (verb === 'listen') this.animals.find((a) => a.target === target)?.call(s);
        }),
      );
    } catch (error) {
      this.dispose();
      throw error;
    }
  }
  fixedUpdate(dt: number) {
    const s = this.services;
    if (!s || s.clock.paused) return;
    const pos = s.render.camera.position;
    const moving = Math.hypot(pos.x - this.x, pos.z - this.z) > 0.001;
    this.x = pos.x;
    this.z = pos.z;
    for (const a of this.animals) a.step(s, dt, this.running || this.landed, moving);
    this.landed = false;
  }
  dispose() {
    if (!this.services) return;
    for (const a of this.animals) {
      a.hide(this.services);
      this.services.render.remove(a.view);
    }
    for (const off of this.release.reverse()) off();
    this.animals.length = this.release.length = 0;
    this.services = null;
    this.running = this.landed = false;
  }
}
