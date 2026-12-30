import {
  BufferGeometry,
  Float32BufferAttribute,
  InstancedBufferAttribute,
  InstancedMesh,
  MathUtils,
  Matrix4,
  MeshBasicMaterial,
  type MeshLambertMaterial,
  OctahedronGeometry,
  Quaternion,
  Vector3,
  type MeshStandardMaterial,
} from 'three';
import {
  audioCueId,
  CLAM,
  COMES,
  entityId,
  FIXED_TIMESTEP_SECONDS,
  itemId,
  SYSTEM_ORDER,
  type AudioCueId,
  type ColliderHandle,
  type DepositDefinition,
  type EntityId,
  type GameServices,
  type GameSystem,
  type GatherMethod,
  type Groundwork,
  type InteractionVerb,
  type ItemDefinition,
  type ToolNeed,
  type Unsubscribe,
  type Vec3,
  type WaryClam,
} from '../contracts';
import { stood } from '../core/shell';
import { Chips } from './chips';
import { CuttingArc } from './cutting-arc';
import { depositModel, type DepositModel } from './deposit-models';
import { EmberJets, type Fire } from './ember-jet';
import { NOTICE, ventHeat, type Skin } from './ember-vent';
import type { Expedition } from './expedition';
import { emptyWords } from './tool-cell';
import { FindShapes } from './find-shapes';
import { findSkin } from './find-skin';
import { standing } from './opening';
import { beatCues, Plots } from './plots';
import { lookedAt, type Prize } from './prize';
import { crack, cracksAt, parts, rockRing, strike, type Answerer, type Blow } from './rock-rings';
import { alike, MOST as MAX_PINGS } from './surveys';
import { VentPlumes } from './vent-plume';
import { uneven } from '../core/uneven';

const REFRESH_SECONDS = 0.25;
const REACH = 3.1;
/** Great blocks further off than this become solid one after the other, because it takes a while. */
const AT_HAND = 60;
/** Interaction targets exist only this close, so a planet of sites costs nothing to aim past. */
const NEAR = 7;
/** Metres off at which a loose stone or a crystal becomes solid. */
const STEPS = 24;
const SURVEY_SECONDS = 1;
const PING_SECONDS = 14;
const VIEW = { low: 110, medium: 220, high: 400 } as const;
/** The water hides everything long before this, for an eye that is this far under it. */
const DROWNED = 130;
const [DIVES, RISES] = [-9, -7.5];
/** Metres over the eye to ask for water, so that there is some outside of a cabin too. */
const OVER = 6;
/** How far a vent can be heard, and how often it draws breath. */
const SEETHE_METRES = 13;
const SEETHE_SECONDS = 2.3;
/** How far off a dangerous site is heard as it gives notice. */
const NOTICE_METRES = 11;
/** How near they have to be for a shell that knows them to turn after them, and how fast it does. */
const WATCHES = 5;
const TURNS = 0.9;
/** Somebody who only just began has no hand in it yet. As a part of the work. */
const IN_IT = 0.08;
/** Sand that runs out between two hands. */
const TRICKLE = { colour: 0xe6d5a6, size: 0.0022, wide: 0.026, up: 0.02, out: 0.05 } as const;
/** Everything here that keeps time keeps this time. */
const CYCLE = 12;
const up = new Vector3(0, 1, 0);

interface Prompt {
  readonly text: string;
  readonly blocked?: boolean;
  readonly name?: string | undefined;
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

/** One drawing of a kind of site, and the sites that look like that now. */
interface Look {
  /** Null until somebody has been near enough to see one, and its shape is made. */
  mesh: InstancedMesh | null;
  /** The hard parts of it, if it is a stone that somebody could walk into. */
  shell: readonly Float32Array[];
  readonly shown: Node[];
}

interface Kind {
  readonly definition: DepositDefinition;
  readonly model: DepositModel;
  readonly looks: readonly Look[];
  readonly material: MeshLambertMaterial | MeshStandardMaterial;
  readonly skin: Skin | null;
  /** The shape of the one that is being looked at, if it is of a kind that opens. */
  stood?: BufferGeometry;
  /** Its shapes are there, or on their way. */
  asked: boolean;
  readonly nodes: Node[];
  /** Every site near enough to draw, whatever it looks like. */
  readonly present: Node[];
}

interface Node {
  readonly key: string;
  readonly target: EntityId;
  readonly kind: Kind;
  readonly x: number;
  readonly z: number;
  /** What stands in a cave asks for the highest ground under this. */
  readonly below: number | undefined;
  readonly size: number;
  yaw: number;
  /** Puts each one a little out of step with its neighbours. */
  readonly offset: number;
  y: number;
  spent: boolean;
  /** 0 is shut and 1 wide open. Always 1 for something that never shuts. */
  open: number;
  /** It can be worked now. */
  ready: boolean;
  /** Seconds for which a shell still waits for the hand that has emptied it. */
  lets: number;
  /** It has shut on nothing once. The next hand does not get away. */
  wary: boolean;
  /** How far open something else holds its lid, or null for one that goes by its own time. */
  held: number | null;
  /** How much of what is taken from it is there to be seen, and how much life is in it. */
  left: number;
  power: number;
  /** It has given notice for this round. */
  warned: boolean;
  look: number;
  /** What nobody walks through. */
  solids: ColliderHandle[];
  readonly pose: Matrix4;
  release: Unsubscribe | null;
}

/** A shell. It stays where it is with nothing left in it, and keeps shut until there is. */
const isShell = ({ model }: Kind): boolean => !!model.opens && !!model.stays;

/** How far open it is drawn. It starts and ends gently, and stays shut with nothing left in it. */
const wideOf = ({ spent, open, kind, held }: Node): number =>
  held ?? (spent && !isShell(kind) ? 0 : MathUtils.smoothstep(open, 0, 1));
/** The same, the other way round. */
const openFor = (wide: number): number => 0.5 - Math.sin(Math.asin(1 - 2 * wide) / 3);

/** A site that was struck, or that gives way to the hand that takes from it. */
interface Stir {
  /** Seconds since the last blow. */
  since: number;
  /** Away from whoever strikes it, and how far its top goes. */
  x: number;
  z: number;
  /** How it stood before something was taken, and for how long that is. */
  from: Matrix4 | null;
  given: number;
  /** As it is drawn now. */
  readonly shown: Matrix4;
}
/** Seconds from the last blow until the hand has closed on what came loose, and until it is out. */
const CLOSES = 0.34;
const GIVES = 0.2;
const SETTLES = 0.7;

/** Names the simplest tool that opens a site, with its article if it takes one. */
export function missingTool(
  items: Iterable<ItemDefinition>,
  tier: number,
  need?: ToolNeed,
): string {
  if (need === 'cutting') return 'something far heavier than a hand can hold';
  let best: ItemDefinition | null = null;
  const rank = (item: ItemDefinition) => item.equipment?.effects[need ?? 'toolTier'] ?? 0;
  const pace = (item: ItemDefinition) => item.equipment?.effects.gatherSpeed ?? 1;
  for (const item of items) {
    if (rank(item) < Math.max(1, tier)) continue;
    // Of two that open the same things, the slower is the one that comes first.
    const simpler = best && (rank(item) - rank(best) || pace(item) - pace(best));
    if (simpler === null || simpler < 0) best = item;
  }
  const name = best?.name ?? 'better tool';
  // A pair of anything takes no article.
  return name.endsWith('s') ? name : `${/^[aeiou]/i.test(name) ? 'an' : 'a'} ${name}`;
}

/** What the hands are doing, for the first-person kit. */
export interface GatherPose {
  /** 0 to 1 within one stroke, or null when idle. */
  readonly stroke: number | null;
  readonly material: DepositModel['material'];
  readonly method: GatherMethod;
  readonly needs: ToolNeed | undefined;
  /** It is done with the arc of a cutter, whatever it is. */
  readonly arc: boolean;
}

const strikes: Record<DepositModel['material'], AudioCueId> = {
  stone: audioCueId('gather_stone'),
  crystal: audioCueId('gather_crystal'),
  plant: audioCueId('gather_plant'),
  grain: audioCueId('gather_grain'),
};
/** Some ways of working have a sound of their own, whatever the material. */
const blows: Partial<Record<GatherMethod, AudioCueId>> = {
  harvest: audioCueId('harvest_snip'),
  // Only without an arc. With one it burns.
  cut: audioCueId('harvest_snip'),
  extract: audioCueId('tongs_work'),
};
const verbs: Record<GatherMethod, string> = {
  gather: 'Gather',
  break: 'Break',
  cut: 'Cut',
  harvest: 'Harvest',
  extract: 'Lift out',
};
const shutWords = {
  dark: 'opens after dark',
  rain: 'opens in the rain',
} as const;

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
  private arc: CuttingArc | null = null;
  /** What is worked with the hands and boots alone. */
  private plots: Plots | null = null;
  private plumes: VentPlumes | null = null;
  private jets: EmberJets | null = null;
  private readonly fires: Fire[] = [];
  private hot: Node[] = [];
  private seetheIn = 0;
  private seething = false;
  private pings: InstancedMesh<OctahedronGeometry, MeshBasicMaterial> | null = null;
  private pinged: readonly Node[] = [];
  private pingLeft = 0;
  private focus: Node | null = null;
  /** It is only looked at through a scanner, from a seat, with nobody's hands on it. */
  private afar = false;
  /** Told when a wary shell shuts on a hand. True for somebody who takes it from there. */
  onBite: ((clam: WaryClam) => boolean) | null = null;
  private readonly clams = new Map<Node, WaryClam>();
  private worked = 0;
  private struck = 0;
  private surveying = 0;
  private refreshIn = 0;
  private under = false;
  private refused = false;
  private readonly shapes = new FindShapes();
  /** One speck in each kind of paint, so that all of them are ready before they are needed. */
  private readonly specks: InstancedMesh[] = [];

  constructor(
    private readonly interactions: Registrar,
    private readonly kit: Expedition,
    private readonly still: () => boolean = () => false,
  ) {}

  /** How far a survey has got, from 0 to 1. */
  get reading(): number {
    return this.surveying;
  }

  /** What this site looks like now, and where it stands. */
  form(target: EntityId): { readonly geometry: BufferGeometry; readonly matrix: Matrix4 } | null {
    const node = this.nodes.get(target);
    const mesh = node?.kind.looks[node.look]?.mesh;
    if (!node || !mesh) return null;
    const { model } = node.kind;
    const geometry = model.opens
      ? (node.kind.stood = standing(mesh.geometry, wideOf(node), node.kind.stood))
      : (this.plots?.shapeOf(node.key) ?? mesh.geometry);
    return { geometry, matrix: this.stirs.get(node)?.shown ?? node.pose };
  }

  /** The ground that somebody is at with their hands or boots, or null. */
  get groundwork(): Groundwork | null {
    return this.plots?.now ?? null;
  }

  /** What is drawn of it, and of the last one for a while after that. */
  get groundForm(): ReturnType<Deposits['form']> {
    return this.dug && this.form(this.dug.target);
  }
  private dug: Node | null = null;

  /** Some of what they have scooped up runs out of their hands. */
  spill(at: Vector3, grains: number): void {
    const { dug, plots } = this;
    if (dug) plots?.spill(at, dug.y + 0.03, dug.y < 0, { ...TRICKLE, grains });
  }

  /** A shell that they missed before, for as long as they are at it again. */
  get tempting(): WaryClam | null {
    const node = this.focus;
    return node?.wary && node.ready && this.worked > 0 && !node.spent ? this.clam(node) : null;
  }

  private clam(node: Node): WaryClam {
    let clam = this.clams.get(node);
    if (clam) return clam;
    clam = {
      key: node.key,
      size: node.size,
      get pose() {
        return node.pose;
      },
      get open() {
        return wideOf(node);
      },
      form: () => this.form(node.target),
      face: (x, z, most) => {
        this.turn(node, x, z, most);
      },
      gape: (open) => {
        node.held = open;
      },
      strike: (hard, from) => {
        const { x, y, z } = this.spot.fromArray(CLAM.lid(wideOf(node))).applyMatrix4(node.pose);
        const { chips } = node.kind.model;
        this.chips?.burst([x, y, z], chips, Math.round(1 + 4 * hard), node.y < 0, true);
        this.jolt(node, from);
      },
      shut: (seconds) => {
        node.open = openFor(wideOf(node));
        node.held = null;
        node.wary = node.ready = false;
        this.kit.resting.set(node.key, (this.services?.clock.elapsed ?? 0) + seconds);
        this.refreshIn = 0;
      },
    };
    this.clams.set(node, clam);
    return clam;
  }

  /** Turn it round where it lies, so that its mouth is towards them. */
  private turn(node: Node, x: number, z: number, most: number): void {
    const { services } = this;
    const mesh = node.kind.looks[node.look]?.mesh;
    const index = node.kind.looks[node.look]?.shown.indexOf(node) ?? -1;
    const away = Math.atan2(x - node.x, z - node.z) - node.yaw;
    const left = Math.atan2(Math.sin(away), Math.cos(away));
    if (!services || !mesh || index < 0 || Math.abs(left) < 0.004) return;
    node.yaw += MathUtils.clamp(left, -most, most);
    this.stand(node, node.y, services.world);
    mesh.setMatrixAt(index, node.pose);
    mesh.instanceMatrix.needsUpdate = true;
  }

  /** Fills the instrument ring, for gathering and for a survey. */
  get progress(): number {
    return Math.min(1, Math.max(this.worked, this.surveying));
  }

  get pose(): GatherPose {
    const node = this.focus;
    const method = node?.kind.definition.method ?? 'gather';
    const busy = node && this.worked > 0 && !node.kind.model.by;
    const arc = !!node && this.burns(node);
    return {
      // An arc and a pair of tongs are held steady. Everything else is a swing or a pull.
      stroke: !busy
        ? null
        : arc
          ? 0.28 + 0.05 * Math.sin(this.worked * 40)
          : method === 'extract'
            ? 0.2 + 0.3 * this.worked
            : (this.worked * this.strokes(node)) % 1,
      material: node?.kind.model.material ?? 'stone',
      method,
      needs: node?.kind.definition.needs,
      arc,
    };
  }

  /** Whoever has a cutter in the hand burns through all that is hard. The soft is picked by hand. */
  private burns({ kind: { definition, model } }: Node): boolean {
    if (model.by) return false;
    const { method = 'gather', needs } = definition;
    if (needs || !(this.kit.loadout.toolTier > 1)) return false;
    if (method !== 'cut' && (method === 'harvest' || model.material === 'plant')) return false;
    return (this.kit.handCell()?.charge ?? 1) > 0;
  }

  init(services: GameServices): void {
    if (this.services) throw new Error('Gathering sites already active');
    this.services = services;
    const { bus, content, render } = services;
    this.chips = new Chips(render);
    this.arc = new CuttingArc(services);
    this.plots = new Plots(render);
    this.plumes = new VentPlumes(render);
    for (const definition of content.bundle.deposits ?? [])
      if (!definition.deprecated) this.kinds.push(this.build(definition, render));
    const paints = new Set<string>();
    for (const { material, skin } of this.kinds) {
      const paint = Object.keys(material.defines ?? {}).join();
      if (paints.has(paint)) continue;
      paints.add(paint);
      const speck = speckOf(material, !!skin);
      this.specks.push(speck);
      render.add(speck, 'world');
    }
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
    render.add(pings, 'signs');
    this.cleanup.push(
      bus.on('interaction:focus-changed', ({ target, verb }) => {
        const next = (target && this.nodes.get(target)) ?? null;
        this.afar = verb === 'scan';
        if (next === this.focus) return;
        this.focus = next;
        this.worked = this.struck = this.surveying = 0;
        this.refused = false;
      }),
      bus.on('save:loaded', () => {
        this.pingLeft = 0;
        this.refreshIn = 0;
        this.stirs.clear();
        this.plots?.clear();
        for (const node of this.nodes.values()) {
          node.left = node.power = NaN;
          // One that is still empty is found shut, and does not shut before their eyes.
          if (isShell(node.kind)) [node.open, node.ready] = [0, false];
          // The dents are gone, and it stands as it would have by itself.
          if (node.kind.model.by) node.y = NaN;
          [node.lets, node.wary, node.held] = [0, false, null];
        }
        this.worked = this.struck = this.surveying = 0;
      }),
      bus.on('loadout:changed', () => {
        this.interactions.relabel();
      }),
    );
  }

  private build(definition: DepositDefinition, render: GameServices['render']): Kind {
    const model = depositModel(definition.model);
    const skin = model.skin?.() ?? null;
    const material = skin?.material ?? findSkin(model);
    if (skin && definition.rhythm) this.jets ??= new EmberJets(render, definition.rhythm);
    const looks = (model.looks ?? [model.geometry]).map((): Look => ({
      mesh: null,
      shell: [],
      shown: [],
    }));
    const nodes: Node[] = [];
    const kind: Kind = {
      ...{ definition, model, looks, material, skin, nodes },
      ...{ asked: false, present: [] },
    };
    for (const [index, [x, z, size, below]] of definition.sites.entries()) {
      const key = `${definition.id}:${String(index)}`;
      const node: Node = {
        key,
        target: entityId(`${definition.id}_${String(index)}`),
        kind,
        x,
        z,
        below,
        size,
        yaw: model.faces
          ? Math.atan2(model.faces[0] - x, model.faces[1] - z)
          : (index * 2.39996 + x) % (Math.PI * 2),
        offset: (index * 0.618) % 1,
        y: 0,
        spent: false,
        open: 1,
        ready: true,
        ...{ lets: 0, wary: false, held: null },
        left: NaN,
        power: NaN,
        warned: false,
        look: 0,
        solids: [],
        pose: new Matrix4(),
        release: null,
      };
      nodes.push(node);
      this.nodes.set(node.target, node);
    }
    return kind;
  }

  /** Have the shapes of one kind made, with every look that it can have. */
  private shape(kind: Kind): void {
    kind.asked = true;
    for (const [i, look] of kind.looks.entries())
      this.shapes.ask(kind.definition.model, i, (geometry, shell) => {
        const { render } = this.services ?? {};
        if (!render) {
          geometry.dispose();
          return;
        }
        look.shell = shell;
        look.mesh = drawingOf(kind, geometry, i);
        render.add(look.mesh, 'world');
        look.shown.length = 0;
        this.deal(kind, true);
      });
  }

  private strokes({ kind }: Node): number {
    return Math.max(2, Math.round(kind.definition.seconds / 0.36));
  }

  private label(node: Node): Prompt {
    const { definition } = node.kind;
    const { toolTier, needs, method = 'gather', pieces } = definition;
    const { items, broken, surveyed } = this.kit;
    // A survey is what tells them its name.
    const name = surveyed.has(definition.id) ? definition.name : undefined;
    const refuse = (why: string) => ({
      name,
      text: name ? `${name} · ${why}` : why.charAt(0).toUpperCase() + why.slice(1),
      blocked: true,
    });
    // It looks like any other that is shut for a moment, and this one is not worth the wait.
    if (node.spent) return refuse('shut tight');
    const scan = name ? undefined : 'Survey';
    if (!this.kit.canWork(toolTier, needs)) {
      const why = this.flat(definition) ?? `needs ${missingTool(items.values(), toolTier, needs)}`;
      return { ...refuse(why), scan };
    }
    const why = this.shut(node);
    if (why) return { ...refuse(why), scan };
    const left = pieces && pieces - (broken.get(node.key) ?? 0);
    return {
      name,
      scan,
      text: `${verbs[method]}${name ? ` ${name}` : ''}${left ? ` · ${String(left)} left` : ''}`,
    };
  }

  /** What they look at waits for a charged battery. */
  get starved(): boolean {
    return !!this.focus && this.flat(this.focus.kind.definition) !== null;
  }

  /** The tool for it is there, and has nothing left in its battery. */
  private flat({ toolTier, needs }: DepositDefinition): string | null {
    return this.services && emptyWords(this.kit, this.services.input, toolTier, needs);
  }

  private shut(node: Node): string | null {
    const { opens, rhythm } = node.kind.definition;
    if (node.ready) return null;
    return opens && !this.fits(node) ? shutWords[opens] : rhythm?.harm ? 'too hot now' : 'shut';
  }

  /** The light and the weather suit it. */
  private fits({ kind, offset }: Node): boolean {
    const { opens } = kind.definition;
    const sky = this.services?.sky;
    // Each makes up its own mind, so that a bed of them opens one after another.
    if (opens === 'dark') return (sky?.daylight ?? 1) < 0.2 + 0.14 * offset;
    if (opens === 'rain') return (sky?.rain ?? 0) > 0.08 + 0.12 * offset;
    return true;
  }

  /** An easier game gives more for the same work. */
  private haul({ yields }: DepositDefinition) {
    const times = this.kit.survival.rules.yields;
    return this.kit.haul(
      times === 1 ? yields : yields.map(({ item, count }) => ({ item, count: count * times })),
    );
  }

  private stand(node: Node, y: number, world: GameServices['world']): void {
    const stir = this.stirs.get(node);
    if (stir && node.spent && !stir.from) stir.from = node.pose.clone();
    node.y = y;
    const { seam, sway, great, stays } = node.kind.model;
    const reach = (seam ? 0.7 : 0.42) * node.size;
    const at = (x: number, z: number) => world.heightAt(node.x + x, node.z + z, node.below) ?? y;
    const slope = new Vector3(
      at(-reach, 0) - at(reach, 0),
      2 * reach,
      at(0, -reach) - at(0, reach),
    ).normalize();
    const turn = new Quaternion();
    if (seam) {
      // Across the face and level, as the beds of the rock are.
      const along = new Vector3(slope.z, 0, -slope.x);
      if (along.lengthSq() < 1e-6) along.set(1, 0, 0);
      along.normalize().multiplyScalar(node.offset > 0.5 ? 1 : -1);
      const down = new Vector3().crossVectors(along, slope);
      turn.setFromRotationMatrix(new Matrix4().makeBasis(along, slope, down));
    } else {
      // Loose material settles with the slope. Plants keep growing mostly upright.
      slope.lerp(up, sway ? 0.72 : 0.12).normalize();
      turn.setFromUnitVectors(up, slope).multiply(new Quaternion().setFromAxisAngle(up, node.yaw));
    }
    // What is left of a seam is a slot in the rock, as long as it ever was.
    const whole = !node.spent || !!seam || !!great || !!stays || !!this.plots?.has(node.key);
    const size = whole ? node.size : node.size * 0.42;
    node.pose.compose(
      new Vector3(node.x, y - (seam ? 0.02 : 0.045) * node.size, node.z),
      turn,
      new Vector3(
        size,
        node.spent && !great && !stays && !whole ? node.size * 0.2 : node.size,
        size,
      ),
    );
  }

  /** Which of its drawings a site needs now. */
  private lookOf(node: Node): number {
    const { definition, looks } = node.kind;
    const last = looks.length - 1;
    if (!definition.pieces) return 0;
    return node.spent ? last : Math.min(last, this.kit.broken.get(node.key) ?? 0);
  }

  /** Sort the sites of one kind among its drawings. */
  private deal(kind: Kind, afresh = false): void {
    kind.looks.forEach(({ mesh, shown }, look) => {
      if (!mesh) return;
      let count = 0;
      let changed = afresh;
      for (const node of kind.present) {
        // One that they have worked has a shape of its own.
        if (node.look !== look || this.plots?.has(node.key)) continue;
        if (shown[count] !== node) changed = true;
        shown[count++] = node;
      }
      if (shown.length !== count) {
        shown.length = count;
        changed = true;
      }
      mesh.visible = count > 0;
      if (!changed) return;
      mesh.count = count;
      for (const [i, node] of shown.entries()) mesh.setMatrixAt(i, node.pose);
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    });
  }

  /** Solid, in the shape that it is drawn in now. */
  private harden(services: GameServices, node: Node, look: number): void {
    this.soften(services, node);
    const { mesh } = node.kind.looks[look] ?? {};
    if (!mesh) return;
    if (!node.kind.model.great) {
      const { elements } = node.pose;
      for (const part of node.kind.looks[look]?.shell ?? [])
        node.solids.push(
          services.physics.addCollider({
            group: 'growth',
            position: [elements[12], elements[13], elements[14]],
            shape: { kind: 'hull', points: stood(part, node.pose) },
            userData: node.target,
          }),
        );
      return;
    }
    const { position } = mesh.geometry.attributes;
    if (!position) return;
    const vertices = new Float32Array(position.count * 3);
    for (let i = 0; i < position.count; i++)
      this.spot
        .fromBufferAttribute(position, i)
        .applyMatrix4(node.pose)
        .toArray(vertices, i * 3);
    const { index } = mesh.geometry;
    node.solids.push(
      services.physics.addCollider({
        group: 'static',
        position: [0, 0, 0],
        shape: {
          kind: 'trimesh',
          vertices,
          indices: index
            ? new Uint32Array(index.array)
            : new Uint32Array(position.count).map((_, i) => i),
        },
        userData: node.target,
      }),
    );
  }
  private soften({ physics }: GameServices, node: Node): void {
    for (const solid of node.solids.splice(0)) physics.removeCollider(solid);
  }

  private readonly spot = new Vector3();
  /** Where to aim. A seam is reached for straight out of the rock, and not above it. */
  private aimAt(node: Node): { position: Vec3; aim: number } {
    const { aim, seam } = node.kind.model;
    if (!seam)
      // Keep the aim point clear of the ground, so a glance at the foot still counts.
      return { position: [node.x, node.y, node.z], aim: Math.max(0.42, aim * node.size) };
    const { x, y, z } = this.spot.set(0, aim + 0.1, 0).applyMatrix4(node.pose);
    return { position: [x, y, z], aim: 0 };
  }

  private refresh(services: GameServices): void {
    const { render, world, clock } = services;
    const eye = render.camera.position;
    this.under =
      eye.y < (this.under ? RISES : DIVES) &&
      world.sampleWater([eye.x, eye.y + OVER, eye.z]).submerged;
    const view = Math.min(VIEW[render.quality.preset], this.under ? DROWNED : Infinity);
    let busy = false;
    const fresh: (readonly [kind: Kind, distance: number])[] = [];
    const spare = this.plots?.spare;
    for (const kind of this.kinds) {
      const { nodes, present } = kind;
      let nearest = Infinity;
      let changed = false;
      let count = 0;
      for (const node of nodes) {
        const distance = Math.hypot(node.x - eye.x, node.z - eye.z);
        if (node.key === spare) {
          this.plots?.forget(spare);
          node.y = NaN;
        }
        const y = distance < view ? world.heightAt(node.x, node.z, node.below) : null;
        const until = this.kit.resting.get(node.key);
        const spent = until !== undefined && until > clock.elapsed;
        if (until !== undefined && !spent) this.kit.resting.delete(node.key);
        if (y !== null) {
          nearest = Math.min(nearest, distance);
          const turned = node.spent !== spent;
          // It has grown back over the marks that they left.
          if (turned && !spent) this.plots?.forget(node.key);
          const stale = turned || node.y !== y || present[count] !== node;
          node.spent = spent;
          if (turned && this.focus === node) this.interactions.relabel();
          if (stale) {
            this.stand(node, y, world);
            present[count] = node;
            changed = true;
          }
          const look = this.lookOf(node);
          const changedLook = stale || look !== node.look;
          if (kind.model.great && (changedLook || !node.solids.length)) {
            const later = busy && distance > AT_HAND;
            if (later) this.soften(services, node);
            else this.harden(services, node, look);
            busy = true;
          } else if (!kind.model.great) {
            const near = distance < STEPS && (!spent || !!kind.model.stays);
            if (!near || changedLook) this.soften(services, node);
            if (near && !node.solids.length) this.harden(services, node, look);
          }
          node.look = look;
          count++;
        }
        const offered =
          y !== null && (!spent || isShell(kind)) && Math.hypot(distance, y - eye.y) < NEAR;
        if (offered && !node.release)
          node.release = this.interactions.register(
            node.target,
            'take',
            { ...this.aimAt(node), radius: REACH },
            () => this.label(node),
          );
        else if (!offered && node.release) this.withdraw(node);
        if (y === null && node.solids.length) this.soften(services, node);
      }
      if (present.length !== count) {
        present.length = count;
        changed = true;
      }
      if (count && !kind.asked) fresh.push([kind, nearest]);
      this.deal(kind, changed);
    }
    for (const [kind] of fresh.sort(([, a], [, b]) => a - b)) this.shape(kind);
    const far = (node: Node) => Math.hypot(node.x - eye.x, node.y - eye.y, node.z - eye.z);
    const hot = this.kinds
      .filter(({ definition }) => definition.heatMetres)
      .flatMap(({ present }) => present)
      .sort((a, b) => far(a) - far(b));
    if (hot.length || this.hot.length) this.plumes?.stand(hot);
    this.hot = hot;
  }

  /** Flowers, funnels, shells and vents that open and shut in their own time. */
  private breathe(services: GameServices, dt: number): void {
    const { clock, render } = services;
    const eye = render.camera.position;
    for (const kind of this.kinds) {
      const { opens, rhythm } = kind.definition;
      if (!opens && !rhythm) continue;
      for (const node of kind.present) {
        const round = rhythm ? rhythm.open + rhythm.shut : 1;
        const at = rhythm ? (clock.elapsed + node.offset * round) % round : 0;
        node.lets = Math.max(0, node.lets - dt);
        // It lets the hand out with what it came for, and slams right behind it.
        const ready =
          isShell(kind) && node.spent
            ? node.lets > 0
            : this.fits(node) && (!rhythm || at < rhythm.open);
        const far = Math.hypot(node.x - eye.x, node.y - eye.y, node.z - eye.z);
        if (node.held === null && !ready && this.bites(node)) node.ready = false;
        if (node.held !== null) continue;
        const busy = node === this.focus && this.worked > 0;
        if (node.wary && !busy && far < WATCHES && !this.still())
          this.turn(node, eye.x, eye.z, TURNS * dt);
        if (rhythm?.harm) {
          const soon = ready && at > rhythm.open - NOTICE;
          if (soon && !node.warned && !node.spent && far < NOTICE_METRES)
            this.cue(audioCueId('vent_notice'), node);
          node.warned = soon;
          // It coughs up a few sparks first, and a great many when it goes.
          if (
            !kind.skin &&
            !node.spent &&
            (soon || !ready) &&
            far < 26 &&
            Math.random() < dt * (ready ? 9 : 26)
          )
            this.chips?.burst(
              [node.x, node.y + 0.35, node.z],
              kind.model.chips,
              ready ? 1 : 3,
              true,
              true,
            );
        }
        if (ready !== node.ready) {
          node.ready = ready;
          if (rhythm && (!node.spent || isShell(kind)) && far < NOTICE_METRES)
            this.cue(
              audioCueId(
                rhythm.harm
                  ? ready
                    ? 'vent_settle'
                    : 'vent_burst'
                  : ready
                    ? 'shell_part'
                    : 'shell_clap',
              ),
              node,
            );
          if (this.focus === node) this.interactions.relabel();
        }
        const goal = Number(ready);
        if (node.open === goal) continue;
        // Shells and vents go at once. A flower takes a few seconds over it.
        const pace = rhythm ? (ready ? 1.6 : 7) : 0.3;
        node.open = this.still()
          ? goal
          : Math.max(0, Math.min(1, node.open + Math.sign(goal - node.open) * dt * pace));
      }
    }
  }

  /** Tell the drawings how far each one is open, or how hot it is, afresh for every picture. */
  private enliven({ render }: GameServices, dt: number, now: number): void {
    const eye = render.camera.position;
    const { fires } = this;
    fires.length = 0;
    for (const { looks, model, skin, definition } of this.kinds) {
      if (!model.opens && !skin) continue;
      skin?.update(dt, this.still());
      const { rhythm } = definition;
      for (const { mesh, shown } of looks) {
        const instanceColor = mesh?.instanceColor;
        if (!instanceColor) continue;
        for (const [i, node] of shown.entries()) {
          if (!skin || !rhythm) {
            const open = wideOf(node);
            if (Math.abs(instanceColor.getX(i) - open) < 1e-5) continue;
            instanceColor.setX(i, open);
            instanceColor.needsUpdate = true;
            continue;
          }
          this.empty(node, dt);
          const round = rhythm.open + rhythm.shut;
          const time = now + node.offset * round;
          const at = time % round;
          const heat = node.power * ventHeat(at, rhythm.open, rhythm.shut);
          instanceColor.setXYZ(i, heat, node.left, node.offset);
          instanceColor.needsUpdate = true;
          const { pose, size, power, x, y, z } = node;
          const far = Math.hypot(x - eye.x, y - eye.y, z - eye.z);
          fires.push({ pose, size, at, turn: Math.floor(time / round), heat, power, far });
        }
      }
    }
    fires.sort((a, b) => a.far - b.far);
    this.jets?.show(fires, this.still());
  }

  /** What was taken goes with the hand that takes it, and it is a while before it is all back. */
  private empty(node: Node, dt: number): void {
    const goal = Number(!node.spent);
    if (Number.isNaN(node.left)) node.left = node.power = goal;
    const stir = this.stirs.get(node);
    if (stir?.from && stir.given < CLOSES) return;
    const toward = (value: number, down: number, up: number) =>
      goal > 0 ? Math.min(1, value + dt / up) : Math.max(0, value - dt / down);
    node.left = toward(node.left, GIVES, 8);
    node.power = toward(node.power, 2.4, 8);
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

  private readonly stirs = new Map<Node, Stir>();
  /** Shake a site that was struck, away from whoever did it. */
  private jolt(node: Node, eye: Vector3): void {
    const { great, seam, sway, material } = node.kind.model;
    if (great || seam || this.still()) return;
    const [x, z] = [node.x - eye.x, node.z - eye.z];
    const far = Math.hypot(x, z) || 1;
    const give = sway ? 0.17 : material === 'stone' || material === 'crystal' ? 0.035 : 0.07;
    // The matrix leans along its own axes, which are turned.
    const [cos, sin] = [Math.cos(node.yaw), Math.sin(node.yaw)];
    const [dx, dz] = [(x / far) * give, (z / far) * give];
    this.stirs.set(node, {
      ...{ since: 0, x: dx * cos - dz * sin, z: dx * sin + dz * cos },
      ...{ from: null, given: 0, shown: node.pose.clone() },
    });
  }
  private stir(dt: number, elapsed: number): void {
    for (const [node, stir] of this.stirs) {
      const look = node.kind.looks[node.look];
      const index = look?.shown.indexOf(node) ?? -1;
      stir.since += dt;
      if (stir.from) stir.given += dt;
      const done = stir.since > SETTLES && (!stir.from || stir.given > CLOSES + GIVES);
      if (done) this.stirs.delete(node);
      if (!look?.mesh || index < 0) continue;
      const shake = done ? 0 : Math.exp(-stir.since * 7) * Math.cos(stir.since * 31);
      const [wave, cross] = node.spent ? ([0, 0] as const) : this.waveOf(node, elapsed);
      this.lean.set(
        ...([1, stir.x * shake + wave, 0, 0] as const),
        ...([0, 1, 0, 0] as const),
        ...([0, stir.z * shake + cross, 1, 0] as const),
        ...([0, 0, 0, 1] as const),
      );
      this.bent.copy(node.pose);
      if (stir.from && !done) {
        const part = Math.min(1, Math.max(0, (stir.given - CLOSES) / GIVES));
        const gone = part * part * (3 - 2 * part);
        const { elements } = this.bent;
        for (const [i, was] of stir.from.elements.entries())
          elements[i] = was + ((elements[i] ?? 0) - was) * gone;
      }
      look.mesh.setMatrixAt(index, stir.shown.copy(this.bent.multiply(this.lean)));
      look.mesh.instanceMatrix.needsUpdate = true;
    }
  }
  private readonly wave: [number, number] = [0, 0];
  /** How far the wind or the current bends it now, to either side. */
  private waveOf(node: Node, elapsed: number): readonly [number, number] {
    const { sway = 0 } = node.kind.model;
    this.wave[0] = sway * uneven(elapsed * 1.15 + node.x * 0.7 + node.z * 0.4);
    this.wave[1] = sway * 0.6 * uneven(elapsed * 0.83 + node.z);
    return this.wave;
  }

  private readonly lean = new Matrix4();
  private readonly bent = new Matrix4();
  private animate(elapsed: number, eye: Vector3): void {
    const beat = elapsed % CYCLE;
    const rise = Math.exp(-(((beat < CYCLE / 2 ? beat : beat - CYCLE) / 0.7) ** 2));
    for (const { model, material } of this.kinds)
      if (model.pulse) material.emissiveIntensity = 0.55 + 1.5 * rise;
    if (this.still()) return;
    for (const { looks, model } of this.kinds) {
      if (!model.sway) continue;
      for (const { mesh, shown } of looks) {
        if (!mesh?.visible) continue;
        for (const [i, node] of shown.entries()) {
          if (Math.hypot(node.x - eye.x, node.z - eye.z) > 34 || node.spent) continue;
          const [wave, cross] = this.waveOf(node, elapsed);
          // Bend with height and keep the root where it grows.
          this.lean.set(1, wave, 0, 0, 0, 1, 0, 0, 0, cross, 1, 0, 0, 0, 0, 1);
          mesh.setMatrixAt(i, this.bent.multiplyMatrices(node.pose, this.lean));
        }
        mesh.instanceMatrix.needsUpdate = true;
      }
    }
  }

  private cue(cue: AudioCueId, node: Node, pace?: number): void {
    const position: Vec3 = [node.x, node.y + 0.4, node.z];
    this.services?.bus.emit('audio:cue', { cue, position, ...(pace && { pace }) });
  }
  private hear(blow: Blow | null, node: Node): void {
    if (blow) this.cue(blow.cue, node, blow.pace);
  }

  /** Whether a shell that has missed somebody before has them now. */
  private bites(node: Node): boolean {
    if (!node.wary || !node.ready || node !== this.focus || this.worked < IN_IT) return false;
    if (!this.onBite?.(this.clam(node))) return false;
    this.worked = this.struck = 0;
    this.refused = true;
    return true;
  }

  /** It shut on somebody who was still at it. */
  private missed(node: Node): void {
    const { rhythm } = node.kind.definition;
    this.worked = this.struck = 0;
    this.refused = true;
    if (isShell(node.kind)) node.wary = true;
    if (!rhythm?.harm) return;
    this.kit.survival.knock(rhythm.harm);
    this.services?.bus.emit('ui:notification', {
      kind: 'system',
      text: 'It cleared its throat with you beside it. It gives a rumble first.',
    });
  }

  private work(services: GameServices, node: Node, dt: number): void {
    const { definition, model } = node.kind;
    const { toolTier, needs, method = 'gather', pieces } = definition;
    const { input, bus } = services;
    if (!input.isDown('interact') || this.refused) {
      if (!input.isDown('interact')) this.refused = false;
      // The next go at it starts afresh.
      if (this.leave()) this.worked = 0;
      this.worked = Math.max(0, this.worked - dt * 2.5);
      if (this.worked === 0) this.struck = 0;
      return;
    }
    if (!node.ready) {
      if (this.worked > 0) this.missed(node);
      else {
        this.refused = true;
        this.cue(audioCueId('denied'), node);
      }
      return;
    }
    // What they hold is of no use inside a shell, and stays as it is.
    if (
      this.worked === 0 &&
      !isShell(node.kind) &&
      !model.by &&
      !this.kit.takeUpTool(toolTier, needs)
    ) {
      this.refused = true;
      this.cue(audioCueId('held_stone'), node);
      return;
    }
    const yields = this.haul(definition);
    if (!this.kit.pack.fits(yields)) {
      // Say so at once. Never let someone work a site for nothing.
      this.refused = true;
      this.kit.gather(yields);
      return;
    }
    if (model.by) {
      this.toil(services, node, yields, dt);
      return;
    }
    const before = this.worked;
    this.worked += (dt * this.kit.pace) / definition.seconds;
    const ring = rockRing(definition.model);
    const cracks = cracksAt(definition.seconds / this.kit.pace);
    if (ring && before < cracks && this.worked >= cracks) this.hear(crack(ring), node);
    if (!needs) this.kit.wear(toolTier, dt);
    const wet = node.y < 0;
    const top = this.topOf(node, this.worked, this.spot);
    const cutting = this.burns(node);
    if (cutting) this.arc?.burn(top, this.still());
    const beats = cutting ? definition.seconds * 9 : this.strokes(node);
    const stroke = Math.floor(this.worked * beats + 0.45);
    const crumbs: Vec3 = [top.x, top.y, top.z];
    if (stroke > this.struck) {
      this.struck = stroke;
      if (cutting) this.arc?.spit(top, wet);
      if (!cutting) {
        const blow = method !== 'cut' && ring && strike(ring, this.worked, node.size);
        if (blow) this.hear(blow, node);
        else this.cue(blows[method] ?? strikes[model.material], node);
        this.chips?.burst(crumbs, model.chips, 6, wet, model.material !== 'stone');
        this.jolt(node, services.render.camera.position);
      }
    }
    if (this.worked < 1) return;
    this.worked = this.struck = 0;
    if (!this.kit.gather(yields)) return;
    this.chips?.burst(crumbs, model.chips, 16, wet, model.material !== 'stone');
    bus.emit('audio:cue', { cue: audioCueId('item_gained'), position: null });
    if (model.seam) this.cue(audioCueId('seam_free'), node);
    else if (ring && (pieces || ring.cracks === 'spar')) this.hear(parts(ring), node);
    else if (pieces) this.cue(audioCueId('rock_fall'), node);
    this.spend(node);
  }

  /** With both hands, a fist or two boots, whatever tool they have. */
  private toil(
    services: GameServices,
    node: Node,
    yields: ReturnType<Deposits['haul']>,
    dt: number,
  ): void {
    const { definition, model } = node.kind;
    const { plots } = this;
    const { camera } = services.render;
    const wet = node.y < 0;
    const mesh = node.kind.looks[node.look]?.mesh;
    if (!plots || !model.by || !mesh) return;
    if (this.worked === 0 || !plots.now) {
      this.worked = 0;
      this.dug = node;
      const { key, pose } = node;
      plots.begin(
        {
          ...{ key, pose, wet, by: model.by, shape: mesh.geometry },
          ...{ material: node.kind.material, sunk: 0.045 * node.size },
        },
        camera.position,
        camera.getWorldDirection(this.middle),
      );
    }
    this.worked += dt / definition.seconds;
    // Nothing is done to it before they are there.
    if (plots.now?.waits) this.worked = Math.min(this.worked, COMES);
    const done = this.worked >= 1;
    plots.go(Math.min(1, this.worked), dt, ({ hard }, { x, y, z }) => {
      if (!model.by) return;
      this.cue(beatCues[model.by], node, 0.94 + 0.12 * Math.random());
      if (model.by !== 'scoop')
        this.chips?.burst([x, y, z], model.chips, Math.round(2 + 4 * hard), wet, true);
    });
    if (!done) return;
    this.worked = 0;
    plots.leave();
    if (!this.kit.gather(yields)) return;
    services.bus.emit('audio:cue', { cue: audioCueId('item_gained'), position: null });
    this.spend(node);
  }

  /** They have let go of the ground, if they were at any. */
  private leave(): boolean {
    if (!this.plots?.now) return false;
    this.plots.leave();
    return true;
  }

  /** Where the tool is on a site with this share of its next piece cut. */
  private topOf(node: Node, share: number, into: Vector3): Vector3 {
    const { definition, model } = node.kind;
    if (!model.seam) return into.set(node.x, node.y + model.aim * node.size, node.z);
    // The arc walks along the seam as the cut goes on.
    const along =
      ((this.kit.broken.get(node.key) ?? 0) + Math.min(1, share)) / (definition.pieces ?? 1);
    return into.set(-0.84 + 1.68 * along, 0.16, 0.1 * Math.sin(along * 5)).applyMatrix4(node.pose);
  }

  /** Where an arm that comes from there meets the next piece of something big. */
  private faceOf(node: Node, heart: Vec3, share: number, from: Vector3, into: Vector3): Vector3 {
    into.fromArray(heart).applyMatrix4(node.pose);
    const way = this.middle.copy(into).sub(from).normalize();
    // The cut goes down through it, and a little from side to side.
    into.y += (0.3 - 0.6 * share) * node.size;
    into.x += 0.12 * Math.sin(share * 9) * way.z;
    into.z -= 0.12 * Math.sin(share * 9) * way.x;
    way.copy(into).sub(from);
    const far = way.length();
    way.divideScalar(far || 1);
    const hit = this.services?.physics.raycast(from.toArray(), way.toArray(), far, ['static']);
    return hit?.userData === node.target ? into.fromArray(hit.point) : into;
  }

  /** One piece less, or all of it gone until it comes back. */
  private spend(node: Node): void {
    const { definition } = node.kind;
    const { pieces } = definition;
    const gone = this.kit.broken.get(node.key) ?? 0;
    if (pieces && gone + 1 < pieces) {
      // The rest of it stands, now and after a reload, until somebody comes back for it.
      this.kit.broken.set(node.key, gone + 1);
      node.look = this.lookOf(node);
      if (this.services) this.harden(this.services, node, node.look);
      this.deal(node.kind);
      this.interactions.relabel();
      return;
    }
    this.kit.broken.delete(node.key);
    this.kit.resting.set(
      node.key,
      (this.services?.clock.elapsed ?? 0) +
        this.kit.recovery(definition.yields, definition.regrowSeconds),
    );
    if (isShell(node.kind)) [node.lets, node.wary] = [CLOSES, false];
    else this.withdraw(node);
    this.refreshIn = 0;
  }

  /** What there is to be had round here that rings by itself after a beat. */
  *answering(ear: Vec3, metres: number): Generator<Answerer> {
    for (const { present, definition } of this.kinds) {
      const { answers: voice, pitch = 1 } = rockRing(definition.model) ?? {};
      if (!voice) continue;
      for (const { key, x, y, z, spent, ready } of present)
        if (!spent && ready && Math.hypot(x - ear[0], y - ear[1], z - ear[2]) < metres)
          yield { key, voice, pitch, at: [x, y + 0.4, z] };
    }
  }

  /** What a machine's arms could take from a site that somebody looks at, or null. */
  prize(eye: Vector3, look: Vector3, metres: number): (Prize & { readonly off: number }) | null {
    const found = lookedAt(eye, look, metres, this.within(eye, metres));
    if (!found) return null;
    const node = found.thing;
    const { definition, model } = node.kind;
    const { pieces = 0, toolTier, needs, seconds, name, method = 'gather' } = definition;
    const great = needs === 'cutting';
    return {
      ...{ key: node.key, name, seconds, great, shut: this.shut(node), off: found.off },
      ...{ tint: model.chips, model: definition.model, yields: this.haul(definition) },
      loose: !pieces && toolTier === 0 && needs !== 'sampling' && method !== 'cut',
      left: pieces && pieces - (this.kit.broken.get(node.key) ?? 0),
      size: great ? 0 : 0.3 * node.size,
      at: (share, from, into) => {
        const heart = model.great?.[this.kit.broken.get(node.key) ?? 0];
        return heart ? this.faceOf(node, heart, share, from, into) : this.topOf(node, share, into);
      },
      take: () => {
        if (node.spent) return false;
        const { x, y, z } = this.topOf(node, 1, this.spot);
        this.chips?.burst([x, y, z], model.chips, 22, node.y < 0, model.material !== 'stone');
        this.spend(node);
        return true;
      },
    };
  }
  private *within(eye: Vector3, metres: number) {
    for (const { present, model } of this.kinds)
      for (const thing of present) {
        const { x, y, z, size, spent } = thing;
        if (spent || Math.hypot(x - eye.x, y - eye.y, z - eye.z) > metres + 3) continue;
        const at = this.middle.set(x, y + model.aim * size, z);
        yield { at, size: (model.great ? 1.1 : 0.4) * size, thing };
      }
  }
  private readonly middle = new Vector3();

  private survey(services: GameServices, node: Node, dt: number): void {
    if (
      !services.input.isDown('scan') ||
      (this.surveying === 0 && this.kit.surveyed.has(node.kind.definition.id))
    ) {
      this.surveying = 0;
      return;
    }
    if (this.surveying >= 1) return;
    this.surveying = Math.min(1, this.surveying + dt / SURVEY_SECONDS);
    if (this.surveying < 1) return;
    const { definition, nodes } = node.kind;
    this.kit.surveyed.add(definition.id);
    this.pinged = alike(
      node,
      nodes,
      ({ x, z, below }) => services.world.heightAt(x, z, below) !== null,
    );
    this.pingLeft = PING_SECONDS;
    for (const other of this.pinged)
      other.y = services.world.heightAt(other.x, other.z, other.below) ?? other.y;
    services.bus.emit('site:surveyed', {
      name: definition.name,
      ...(definition.species && { species: definition.species }),
      item: itemId(definition.yields[0]?.item ?? ''),
      nearby: this.pinged.length,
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
    const lift = this.still() ? 0 : 0.07 * uneven(elapsed * 2.4);
    for (const [i, node] of live.entries()) {
      this.at.set(node.x, node.y + 1.5 * node.size + 0.35 + lift, node.z);
      const width = 0.0075 * Math.max(4, this.at.distanceTo(eye));
      this.size.set(width, width * 1.7, width);
      pings.setMatrixAt(i, this.lean.compose(this.at, this.upright, this.size));
    }
    pings.count = live.length;
    pings.instanceMatrix.needsUpdate = true;
  }

  update(dt: number, alpha = 0): void {
    const { services } = this;
    if (!services || services.clock.paused) return;
    this.refreshIn -= dt;
    if (this.refreshIn <= 0) {
      this.refreshIn = REFRESH_SECONDS;
      this.refresh(services);
    }
    this.arc?.hide();
    this.breathe(services, dt);
    // The clock goes on in steps of its own, which are not those of the screen.
    const now = services.clock.elapsed + alpha * FIXED_TIMESTEP_SECONDS;
    this.enliven(services, dt, now);
    const node = this.focus;
    if (node && !node.spent) {
      if (this.worked === 0) this.survey(services, node, dt);
      if (this.surveying === 0 && !this.afar) this.work(services, node, dt);
    } else this.worked = this.surveying = 0;
    if (this.worked === 0) this.leave();
    this.plots?.update(dt);
    const eye = services.render.camera.position;
    this.animate(services.clock.elapsed, eye);
    this.stir(dt, services.clock.elapsed);
    this.drawPings(dt, services.clock.elapsed, eye);
    this.chips?.update(dt);
    this.arc?.update(dt);
    this.vent(services, dt);
  }

  dispose(): void {
    const { services } = this;
    if (!services) return;
    for (const off of this.cleanup.splice(0)) off();
    for (const node of this.nodes.values()) {
      this.withdraw(node);
      this.soften(services, node);
    }
    for (const { looks, material, stood } of this.kinds.splice(0)) {
      stood?.dispose();
      for (const { mesh } of looks) {
        if (!mesh) continue;
        services.render.remove(mesh);
        mesh.geometry.dispose();
        mesh.dispose();
      }
      material.dispose();
    }
    this.shapes.dispose();
    for (const speck of this.specks.splice(0)) {
      services.render.remove(speck);
      speck.geometry.dispose();
      speck.dispose();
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
    this.arc?.dispose();
    this.arc = null;
    this.plots?.dispose();
    this.plots = null;
    this.plumes?.dispose();
    this.plumes = null;
    this.jets?.dispose();
    this.jets = null;
    this.fires.length = 0;
    this.hot = [];
    this.nodes.clear();
    this.stirs.clear();
    this.clams.clear();
    this.pinged = [];
    this.focus = this.dug = null;
    this.services = null;
  }
}

/** All sites that look the same are drawn as one. */
function drawingOf({ definition, model, material, skin }: Kind, shape: BufferGeometry, look = 0) {
  const { length } = definition.sites;
  const mesh = new InstancedMesh(shape, material, length);
  mesh.name = `deposit-${definition.model}${look ? `-${String(look)}` : ''}`;
  mesh.count = 0;
  mesh.visible = false;
  // All of it is rough or grown, so a simpler shape is not noticed from as near by. `scene-detail`
  // in src/rendering reads this.
  mesh.userData['loose'] = 2.5;
  // Not a colour here. It says how each of them is just now.
  if (model.opens || skin)
    mesh.instanceColor = new InstancedBufferAttribute(new Float32Array(length * 3), 3);
  return mesh;
}

/** Too small to be seen, but drawn with the same shader as what the material is for. */
function speckOf(material: Kind['material'], skinned: boolean): InstancedMesh {
  const shape = new BufferGeometry();
  for (const [name, each] of Object.entries({ position: 3, normal: 3, color: skinned ? 3 : 4 }))
    shape.setAttribute(name, new Float32BufferAttribute(new Float32Array(each * 3), each));
  const speck = new InstancedMesh(shape, material, 1);
  speck.name = 'find-speck';
  speck.visible = false;
  if (skinned || (material.defines && 'BTK_OPENS' in material.defines))
    speck.instanceColor = new InstancedBufferAttribute(new Float32Array(3), 3);
  return speck;
}
