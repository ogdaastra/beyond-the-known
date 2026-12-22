import {
  Color,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  MeshLambertMaterial,
  OctahedronGeometry,
  Quaternion,
  Vector3,
} from 'three';
import {
  audioCueId,
  entityId,
  SYSTEM_ORDER,
  type AudioCueId,
  type DepositDefinition,
  type EntityId,
  type GameServices,
  type GameSystem,
  type InteractionVerb,
  type ItemDefinition,
  type Unsubscribe,
  type Vec3,
} from '../contracts';
import { Chips } from './chips';
import { depositModel, type DepositModel } from './deposit-models';
import type { Expedition } from './expedition';
import { VentPlumes } from './vent-plume';

const REFRESH_SECONDS = 0.25;
const REACH = 3.1;
/** Interaction targets exist only this close, so a planet of sites costs nothing to aim past. */
const NEAR = 7;
const SURVEY_SECONDS = 1;
const SURVEY_METRES = 48;
const PING_SECONDS = 14;
const MAX_PINGS = 24;
const VIEW = { low: 110, medium: 220, high: 400 } as const;
/** How far a vent can be heard, and how often it draws breath. */
const SEETHE_METRES = 13;
const SEETHE_SECONDS = 2.3;
const up = new Vector3(0, 1, 0);

interface Prompt {
  readonly text: string;
  readonly blocked?: boolean;
  readonly scan?: string | undefined;
}

interface Registrar {
  register(
    id: EntityId,
    verb: InteractionVerb,
    site?: { readonly position: Vec3; readonly radius: number; readonly aim?: number },
    label?: () => Prompt,
  ): Unsubscribe;
  relabel(): void;
}

interface Kind {
  readonly definition: DepositDefinition;
  readonly model: DepositModel;
  readonly mesh: InstancedMesh;
  readonly material: MeshLambertMaterial;
  readonly nodes: Node[];
  readonly shown: Node[];
}

interface Node {
  readonly key: string;
  readonly target: EntityId;
  readonly kind: Kind;
  readonly x: number;
  readonly z: number;
  readonly size: number;
  readonly yaw: number;
  y: number;
  spent: boolean;
  readonly pose: Matrix4;
  release: Unsubscribe | null;
}

/** Names the simplest tool that opens a site, with its article. */
export function missingTool(items: Iterable<ItemDefinition>, tier: number): string {
  let best: ItemDefinition | null = null;
  const rank = (item: ItemDefinition | null) => item?.equipment?.effects.toolTier ?? 0;
  for (const item of items)
    if (rank(item) >= tier && (!best || rank(item) < rank(best))) best = item;
  const name = best?.name ?? 'better tool';
  return `${/^[aeiou]/i.test(name) ? 'an' : 'a'} ${name}`;
}

/** What the hands are doing, for the first-person kit. */
export interface GatherPose {
  /** 0 to 1 within one stroke, or null when idle. */
  readonly stroke: number | null;
  readonly material: DepositModel['material'];
}

const strikes: Record<DepositModel['material'], AudioCueId> = {
  stone: audioCueId('gather_stone'),
  crystal: audioCueId('gather_crystal'),
  plant: audioCueId('gather_plant'),
  grain: audioCueId('gather_grain'),
};

/**
 * Every authored gathering site. Draws one batch per kind, offers the nearest sites to the
 * interaction system, and turns a held key into a complete haul or nothing at all.
 */
export class Deposits implements GameSystem {
  readonly id = 'deposits';
  readonly order = SYSTEM_ORDER.gameplay + 1;
  private services: GameServices | null = null;
  private readonly kinds: Kind[] = [];
  private readonly nodes = new Map<EntityId, Node>();
  private readonly cleanup: Unsubscribe[] = [];
  private chips: Chips | null = null;
  private plumes: VentPlumes | null = null;
  private hot: Node[] = [];
  private seetheIn = 0;
  private seething = false;
  private pings: InstancedMesh<OctahedronGeometry, MeshBasicMaterial> | null = null;
  private pinged: Node[] = [];
  private pingLeft = 0;
  private focus: Node | null = null;
  private worked = 0;
  private struck = 0;
  private surveying = 0;
  private refreshIn = 0;
  private refused = false;

  constructor(
    private readonly interactions: Registrar,
    private readonly kit: Expedition,
    private readonly still: () => boolean = () => false,
  ) {}

  /** Fills the instrument ring, for gathering and for a survey. */
  get progress(): number {
    return Math.min(1, Math.max(this.worked, this.surveying));
  }

  get pose(): GatherPose {
    const node = this.focus;
    return {
      stroke: node && this.worked > 0 ? (this.worked * this.strokes(node)) % 1 : null,
      material: node?.kind.model.material ?? 'stone',
    };
  }

  init(services: GameServices): void {
    if (this.services) throw new Error('Gathering sites already active');
    this.services = services;
    const { bus, content, render } = services;
    this.chips = new Chips(render);
    this.plumes = new VentPlumes(render);
    for (const definition of content.bundle.deposits ?? [])
      if (!definition.deprecated) this.kinds.push(this.build(definition, render));
    const pings = new InstancedMesh(
      new OctahedronGeometry(1),
      new MeshBasicMaterial({
        color: 0x8dfff0,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        fog: false,
      }),
      MAX_PINGS,
    );
    pings.name = 'survey-pings';
    pings.visible = pings.frustumCulled = false;
    pings.renderOrder = 900;
    this.pings = pings;
    render.add(pings, 'effects');
    this.cleanup.push(
      bus.on('interaction:focus-changed', ({ target }) => {
        const next = (target && this.nodes.get(target)) ?? null;
        if (next === this.focus) return;
        this.focus = next;
        this.worked = this.struck = this.surveying = 0;
        this.refused = false;
      }),
      bus.on('save:loaded', () => {
        this.pingLeft = 0;
        this.refreshIn = 0;
        this.worked = this.struck = this.surveying = 0;
      }),
      bus.on('loadout:changed', () => {
        this.interactions.relabel();
      }),
    );
  }

  private build(definition: DepositDefinition, render: GameServices['render']): Kind {
    const model = depositModel(definition.model);
    const geometry = model.geometry();
    const material = new MeshLambertMaterial({ vertexColors: true, flatShading: true });
    if (model.glow)
      material.emissive.copy(new Color(model.chips)).multiplyScalar(model.glow * 0.55);
    const mesh = new InstancedMesh(geometry, material, definition.sites.length);
    mesh.name = `deposit-${definition.model}`;
    mesh.count = 0;
    mesh.visible = false;
    const nodes: Node[] = [];
    const kind: Kind = { definition, model, mesh, material, nodes, shown: [] };
    for (const [index, [x, z, size]] of definition.sites.entries()) {
      const key = `${definition.id}:${String(index)}`;
      const node: Node = {
        key,
        target: entityId(`${definition.id}_${String(index)}`),
        kind,
        x,
        z,
        size,
        yaw: (index * 2.39996 + x) % (Math.PI * 2),
        y: 0,
        spent: false,
        pose: new Matrix4(),
        release: null,
      };
      nodes.push(node);
      this.nodes.set(node.target, node);
    }
    render.add(mesh, 'world');
    return kind;
  }

  private strokes({ kind }: Node): number {
    return Math.max(2, Math.round(kind.definition.seconds / 0.36));
  }

  private label(node: Node): Prompt {
    const { definition } = node.kind;
    const { surveyed, items } = this.kit;
    const scan = surveyed.has(definition.id) ? undefined : 'Survey';
    if (this.kit.canWork(definition.toolTier)) return { text: `Gather ${definition.name}`, scan };
    return {
      text: `${definition.name} · needs ${missingTool(items.values(), definition.toolTier)}`,
      blocked: true,
      scan,
    };
  }

  /** An easier game gives more for the same work. */
  private haul({ yields }: DepositDefinition) {
    const times = this.kit.survival.rules.yields;
    return this.kit.haul(
      times === 1 ? yields : yields.map(({ item, count }) => ({ item, count: count * times })),
    );
  }

  private stand(node: Node, y: number, world: GameServices['world']): void {
    node.y = y;
    const reach = 0.42 * node.size;
    const at = (x: number, z: number) => world.heightAt(node.x + x, node.z + z) ?? y;
    const slope = new Vector3(
      at(-reach, 0) - at(reach, 0),
      2 * reach,
      at(0, -reach) - at(0, reach),
    ).normalize();
    // Loose material settles with the slope. Plants keep growing mostly upright.
    slope.lerp(up, node.kind.model.sway ? 0.72 : 0.12).normalize();
    const turn = new Quaternion()
      .setFromUnitVectors(up, slope)
      .multiply(new Quaternion().setFromAxisAngle(up, node.yaw));
    const size = node.spent ? node.size * 0.42 : node.size;
    node.pose.compose(
      new Vector3(node.x, y - 0.045 * node.size, node.z),
      turn,
      new Vector3(size, node.spent ? node.size * 0.2 : node.size, size),
    );
  }

  private refresh(services: GameServices): void {
    const { render, world, clock } = services;
    const eye = render.camera.position;
    const view = VIEW[render.quality.preset];
    for (const kind of this.kinds) {
      const { nodes, shown, mesh } = kind;
      let changed = false;
      let count = 0;
      for (const node of nodes) {
        const distance = Math.hypot(node.x - eye.x, node.z - eye.z);
        const y = distance < view ? world.heightAt(node.x, node.z) : null;
        const until = this.kit.resting.get(node.key);
        const spent = until !== undefined && until > clock.elapsed;
        if (until !== undefined && !spent) this.kit.resting.delete(node.key);
        if (y !== null) {
          const stale = node.spent !== spent || node.y !== y || shown[count] !== node;
          node.spent = spent;
          if (stale) {
            this.stand(node, y, world);
            shown[count] = node;
            changed = true;
          }
          count++;
        }
        const offered = y !== null && !spent && Math.hypot(distance, y - eye.y) < NEAR;
        if (offered && !node.release)
          node.release = this.interactions.register(
            node.target,
            'take',
            {
              position: [node.x, y, node.z],
              radius: REACH,
              // Keep the aim point clear of the ground, so a glance at the foot still counts.
              aim: Math.max(0.42, kind.model.aim * node.size),
            },
            () => this.label(node),
          );
        else if (!offered && node.release) this.withdraw(node);
      }
      if (shown.length !== count) {
        shown.length = count;
        changed = true;
      }
      mesh.visible = count > 0;
      if (!changed) continue;
      mesh.count = count;
      for (const [i, node] of shown.entries()) mesh.setMatrixAt(i, node.pose);
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
    const far = (node: Node) => Math.hypot(node.x - eye.x, node.y - eye.y, node.z - eye.z);
    const hot = this.kinds
      .filter(({ definition }) => definition.heatMetres)
      .flatMap(({ shown }) => shown)
      .sort((a, b) => far(a) - far(b));
    if (hot.length || this.hot.length) this.plumes?.stand(hot);
    this.hot = hot;
  }

  /** Hot water shows and sounds before it burns. */
  private vent({ render, world, sky, bus }: GameServices, dt: number): void {
    const { x, y, z } = render.camera.position;
    this.plumes?.update(dt, sky?.daylight ?? 1, this.still());
    const near = this.hot[0];
    const heard =
      near &&
      Math.hypot(near.x - x, near.y - y, near.z - z) < SEETHE_METRES &&
      world.sampleWater([x, y, z]).submerged;
    this.seetheIn -= dt;
    if (!heard) {
      // Leave it a while before saying so again.
      if (this.seetheIn < -20) this.seething = false;
      return;
    }
    if (this.seetheIn > 0) return;
    this.seetheIn = SEETHE_SECONDS;
    bus.emit('audio:cue', {
      cue: audioCueId(this.seething ? 'vent_seethe_on' : 'vent_seethe'),
      position: [near.x, near.y + 0.5, near.z],
    });
    this.seething = true;
  }

  private withdraw(node: Node): void {
    const release = node.release;
    node.release = null;
    release?.();
  }

  private readonly lean = new Matrix4();
  private readonly bent = new Matrix4();
  private animate(elapsed: number, eye: Vector3): void {
    if (this.still()) return;
    for (const { shown, mesh, model } of this.kinds) {
      if (!model.sway || !mesh.visible) continue;
      for (const [i, node] of shown.entries()) {
        if (Math.hypot(node.x - eye.x, node.z - eye.z) > 34 || node.spent) continue;
        const wave = model.sway * Math.sin(elapsed * 1.15 + node.x * 0.7 + node.z * 0.4);
        const cross = model.sway * 0.6 * Math.sin(elapsed * 0.83 + node.z);
        // Bend with height and keep the root where it grows.
        this.lean.set(1, wave, 0, 0, 0, 1, 0, 0, 0, cross, 1, 0, 0, 0, 0, 1);
        mesh.setMatrixAt(i, this.bent.multiplyMatrices(node.pose, this.lean));
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  private cue(cue: AudioCueId, node: Node): void {
    this.services?.bus.emit('audio:cue', { cue, position: [node.x, node.y + 0.4, node.z] });
  }

  private work(services: GameServices, node: Node, dt: number): void {
    const { definition, model } = node.kind;
    const { input, bus, clock } = services;
    if (!input.isDown('interact') || this.refused) {
      if (!input.isDown('interact')) this.refused = false;
      this.worked = Math.max(0, this.worked - dt * 2.5);
      if (this.worked === 0) this.struck = 0;
      return;
    }
    if (this.worked === 0 && !this.kit.takeUpTool(definition.toolTier)) {
      this.refused = true;
      this.cue(audioCueId('denied'), node);
      return;
    }
    const yields = this.haul(definition);
    if (!this.kit.pack.fits(yields)) {
      // Say so at once. Never let someone work a site for nothing.
      this.refused = true;
      this.kit.gather(yields);
      return;
    }
    this.worked += (dt * this.kit.loadout.gatherSpeed) / definition.seconds;
    const wet = node.y < 0;
    const top: Vec3 = [node.x, node.y + model.aim * node.size, node.z];
    const stroke = Math.floor(this.worked * this.strokes(node) + 0.45);
    if (stroke > this.struck) {
      this.struck = stroke;
      this.cue(strikes[model.material], node);
      this.chips?.burst(top, model.chips, 6, wet, model.material !== 'stone');
    }
    if (this.worked < 1) return;
    this.worked = this.struck = 0;
    if (!this.kit.gather(yields)) return;
    this.chips?.burst(top, model.chips, 16, wet, model.material !== 'stone');
    this.kit.resting.set(
      node.key,
      clock.elapsed + this.kit.recovery(definition.yields, definition.regrowSeconds),
    );
    this.withdraw(node);
    this.refreshIn = 0;
    bus.emit('audio:cue', { cue: audioCueId('item_gained'), position: null });
  }

  private survey(services: GameServices, node: Node, dt: number): void {
    if (!services.input.isDown('scan')) {
      this.surveying = 0;
      return;
    }
    if (this.surveying >= 1) return;
    this.surveying = Math.min(1, this.surveying + dt / SURVEY_SECONDS);
    if (this.surveying < 1) return;
    const { definition, nodes } = node.kind;
    this.kit.surveyed.add(definition.id);
    this.pinged = nodes
      .filter(
        (other) =>
          other !== node &&
          !other.spent &&
          Math.hypot(other.x - node.x, other.z - node.z) < SURVEY_METRES &&
          services.world.heightAt(other.x, other.z) !== null,
      )
      .slice(0, MAX_PINGS);
    this.pingLeft = PING_SECONDS;
    for (const other of this.pinged) other.y = services.world.heightAt(other.x, other.z) ?? other.y;
    const source = this.kit.items.get(definition.yields[0]?.item ?? '')?.source;
    const found = this.pinged.length;
    const count = found ? `${String(found)} more nearby.` : 'No others within range.';
    services.bus.emit('ui:notification', {
      kind: 'system',
      text: [`${definition.name}.`, source, count].filter(Boolean).join(' '),
    });
    services.bus.emit('audio:cue', { cue: audioCueId('survey_ping'), position: null });
    this.interactions.relabel();
  }

  private readonly at = new Vector3();
  private readonly size = new Vector3();
  private readonly upright = new Quaternion();
  private drawPings(dt: number, elapsed: number, eye: Vector3): void {
    const { pings } = this;
    if (!pings) return;
    this.pingLeft = Math.max(0, this.pingLeft - dt);
    const live = this.pingLeft > 0 ? this.pinged.filter((node) => !node.spent) : [];
    pings.visible = live.length > 0;
    if (!pings.visible) return;
    pings.material.opacity = 0.86 * Math.min(1, this.pingLeft / 3);
    const lift = this.still() ? 0 : 0.07 * Math.sin(elapsed * 2.4);
    for (const [i, node] of live.entries()) {
      this.at.set(node.x, node.y + 1.5 * node.size + 0.35 + lift, node.z);
      const width = 0.0075 * Math.max(4, this.at.distanceTo(eye));
      this.size.set(width, width * 1.7, width);
      pings.setMatrixAt(i, this.lean.compose(this.at, this.upright, this.size));
    }
    pings.count = live.length;
    pings.instanceMatrix.needsUpdate = true;
  }

  update(dt: number): void {
    const { services } = this;
    if (!services || services.clock.paused) return;
    this.refreshIn -= dt;
    if (this.refreshIn <= 0) {
      this.refreshIn = REFRESH_SECONDS;
      this.refresh(services);
    }
    const node = this.focus;
    if (node && !node.spent) {
      if (this.worked === 0) this.survey(services, node, dt);
      if (this.surveying === 0) this.work(services, node, dt);
    } else this.worked = this.surveying = 0;
    const eye = services.render.camera.position;
    this.animate(services.clock.elapsed, eye);
    this.drawPings(dt, services.clock.elapsed, eye);
    this.chips?.update(dt);
    this.vent(services, dt);
  }

  dispose(): void {
    const { services } = this;
    if (!services) return;
    for (const off of this.cleanup.splice(0)) off();
    for (const node of this.nodes.values()) this.withdraw(node);
    for (const { mesh, material } of this.kinds.splice(0)) {
      services.render.remove(mesh);
      mesh.geometry.dispose();
      material.dispose();
      mesh.dispose();
    }
    if (this.pings) {
      services.render.remove(this.pings);
      this.pings.geometry.dispose();
      this.pings.material.dispose();
      this.pings.dispose();
      this.pings = null;
    }
    this.chips?.dispose();
    this.chips = null;
    this.plumes?.dispose();
    this.plumes = null;
    this.hot = [];
    this.nodes.clear();
    this.pinged = [];
    this.focus = null;
    this.services = null;
  }
}
