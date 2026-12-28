import {
  Color,
  Euler,
  Group,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  ShaderMaterial,
  Vector3,
  type BufferGeometry,
  type Material,
} from 'three';
import {
  audioCueId,
  SYSTEM_ORDER,
  vehicleId,
  type GameServices,
  type GameSystem,
  type ItemAmount,
  type ModuleDefinition,
  type Unsubscribe,
  type Vec3,
  type VehicleDefinition,
} from '../contracts';
import { keyName, MENU } from '../core';
import { kneelingAtlas } from './atlas-view';
import { Chips } from './chips';
import { craftClass } from './crafts';
import type { Expedition } from './expedition';
import { HULL, type Launch, type Vessel } from './fleet';
import { habitatGround } from './habitat-ground';
import { layers, modelOf, type Layer } from './habitat-models';
import { shapeOf } from './habitat-shapes';
import { solidsOf } from './habitat-solids';
import { growthKey, type HabitatSystem } from './habitat-system';
import {
  TOO_CLOSE,
  type Candidate,
  type Ground,
  type Home,
  type Piece,
  type Pose,
} from './habitats';
import { horizonParts } from './horizon-model';
import { KEEL, TOP } from './horizon-plan';
import type { Inventory } from './inventory';
import { mantaCabin, mantaParts } from './manta-model';
import { striderParts } from './strider-model';
import './builder.css';

const BUILD_SECONDS = 2.2;
const UNDO_SECONDS = 0.9;
/** Hold this long to take a module apart. */
const HOLD_SECONDS = 1.1;
/** Seconds that it says how to use what has just come into the hand. */
const HINT = 10;
const TURN_DELAY = 0.4;
const TURN_EVERY = 0.09;

const clear = new Color(0x6fe8ff);
const refused = new Color(0xffa04a);

/** Solid enough to judge a gap by, light enough to see through. Stripes mean it cannot go there. */
function hologram(): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: {
      tint: { value: clear.clone() },
      time: { value: 0 },
      stripes: { value: 0 },
    },
    vertexShader: `
      varying vec3 vNormalView;
      varying vec3 vView;
      varying vec3 vPlace;
      void main() {
        vec4 view = modelViewMatrix * vec4(position, 1.0);
        vNormalView = normalize(normalMatrix * normal);
        vView = normalize(-view.xyz);
        vPlace = position;
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: `
      uniform vec3 tint;
      uniform float time;
      uniform float stripes;
      varying vec3 vNormalView;
      varying vec3 vView;
      varying vec3 vPlace;
      void main() {
        float rim = pow(1.0 - abs(dot(normalize(vNormalView), normalize(vView))), 2.0);
        float scan = 0.5 + 0.5 * sin(vPlace.y * 26.0 - time * 3.0);
        float bars = step(0.5, fract((vPlace.x + vPlace.y + vPlace.z) * 2.2));
        float body = mix(0.23 + 0.1 * scan, 0.14 + 0.34 * bars, stripes);
        gl_FragColor = vec4(tint * (0.7 + 0.6 * rim), body + 0.6 * rim);
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
  });
}

type Mode =
  | { readonly kind: 'place'; readonly module: ModuleDefinition }
  | { readonly kind: 'launch'; readonly vehicle: VehicleDefinition }
  | { readonly kind: 'undo' }
  | null;

/** What the habitat builder asks of whatever looks after the vehicles, and tells it. */
interface Slipway {
  changed(): void;
  /** The player is in one of them, where there is nothing to build on. */
  aboard?(): boolean;
  /** Its key was pressed. Asked for where a button is shared, and nothing answers it for a moment. */
  called?(): boolean;
  /** What the key is for where they look: something else to use, only a find to scan, or nothing. */
  focus?(): 'use' | 'scan' | null;
  /** Show what can be built. */
  list?(): void;
  /** Where something that stands on the ground would come to rest. Null for whatever floats. */
  stand?(
    vehicle: VehicleDefinition,
    aim: { readonly eye: Vec3; readonly look: Vec3 },
  ): Launch | null;
}
type Shell = Partial<Record<Layer, BufferGeometry>>;
interface Craft {
  /** Its own model, drawn in the same layers as a habitat module. */
  readonly shell: () => Shell;
  /** The heights that the work rises between, from its origin. */
  readonly foot: number;
  readonly top: number;
  readonly box: { readonly up: number; readonly half: Vec3 };
  readonly ready: string;
  /** Seconds that the work takes, where that is longer than for everything else. */
  readonly seconds?: number;
  /** Sparks fly over the whole of `box`, and not only round its middle. */
  readonly long?: boolean;
  /** Pieces that take a while to work out. One of them is done before each frame. */
  readonly plans?: readonly (() => unknown)[];
}
const crafts: Readonly<Record<string, Craft>> = {
  manta: {
    shell: () => {
      const { hull, tub, glow, glass } = mantaParts();
      return { hull, cabin: tub, glow, glass };
    },
    foot: -0.8,
    top: 1.1,
    box: { up: 0, half: [HULL.wide, 0.8, HULL.long] },
    ready: 'Swim up to its canopy to board.',
    plans: [mantaCabin, mantaParts],
  },
  strider: {
    shell: () => {
      const { whole, glass } = striderParts();
      return { hull: whole, glass };
    },
    foot: -0.6,
    top: 3.4,
    box: { up: 1.15, half: [1.5, 1.6, 2.6] },
    ready: 'The door is at the back.',
  },
  atlas: {
    shell: () => ({ hull: kneelingAtlas() }),
    foot: 0.9,
    top: 5,
    box: { up: 2.95, half: [1.9, 2, 1.7] },
    ready: 'Look up at its window to climb in.',
  },
  // Only her frame is put together like this. The rest of her is built from aboard.
  horizon: {
    shell: () => ({ hull: horizonParts().frame }),
    // Most of what is under water is there at once. From the shore nobody could see it grow.
    foot: KEEL + 1.6,
    top: TOP,
    box: { up: -0.9, half: [4.7, 3.2, 17.4] },
    ready: 'Swim out to her to climb aboard.',
    seconds: 9,
    long: true,
    plans: [
      () => horizonParts().skeleton,
      () => horizonParts().rig,
      () => horizonParts().outrigger,
      () => horizonParts().frame,
    ],
  },
};
function craftOf({ craft }: VehicleDefinition): Craft {
  const found = crafts[craft];
  if (!found) throw new Error(`No model for a ${craft}`);
  return found;
}

interface Assembly {
  readonly root: Group;
  readonly rise: { value: number };
  readonly materials: Material[];
  readonly foot: number;
  readonly top: number;
  /** Seconds that it takes. */
  readonly span: number;
  /** Half the width and length that sparks fly over. Null is a circle round the middle. */
  readonly over: readonly [x: number, z: number] | null;
  /** What happens once it stands. Null while something is being taken apart. */
  readonly done: ((at: Vec3) => void) | null;
  age: number;
}

type Mark = { readonly home: Home; readonly piece: Piece } | { readonly vessel: Vessel };

/** The habitat builder in use: a preview in the world, one line of help, and the work itself. */
export class Builder implements GameSystem {
  readonly id = 'builder';
  readonly order = SYSTEM_ORDER.gameplay + 3;
  private services: GameServices | null = null;
  private ground: Ground | null = null;
  private mode: Mode = null;
  private turns = 0;
  private held = 0;
  private loose = false;
  private turning = 0;
  private latch = false;
  private ghost: Group | null = null;
  private ghostShape = '';
  /** The vehicle whose plans are being worked out, and how many of them are. */
  private readonly drawn = { craft: '', count: 0 };
  private readonly paint = hologram();
  /** Drawn after the sky, or there would be a hole in it wherever the preview stands against it. */
  private readonly mask = new MeshBasicMaterial({
    colorWrite: false,
    fog: false,
    transparent: true,
  });
  private readonly works: Assembly[] = [];
  private sparks: Chips | null = null;
  private spit = 0;
  private readonly off: Unsubscribe[] = [];
  private readonly panel = document.createElement('div');
  private readonly line = document.createElement('span');
  private readonly note = document.createElement('small');
  private readonly keys = document.createElement('small');
  private readonly bar = document.createElement('i');
  private told = '';
  /** What the key was for a frame ago. What it was used on can be gone by now. */
  private focus: 'use' | 'scan' | null = null;
  /** It was in the hand a frame ago. */
  private out = false;
  /** Seconds for which it still says how to use it. */
  private hint = 0;

  constructor(
    private readonly root: HTMLElement,
    private readonly kit: Expedition,
    private readonly habitats: HabitatSystem,
    private readonly still: () => boolean = () => false,
    private readonly slipway: Slipway = { changed: () => undefined },
  ) {
    this.panel.className = 'build-prompt';
    this.panel.setAttribute('role', 'status');
    this.panel.hidden = true;
    this.bar.hidden = true;
    this.panel.append(this.line, this.note, this.keys, this.bar);
  }

  get active(): boolean {
    return this.mode !== null;
  }
  /** Whether holding the key now takes something apart. */
  get loosens(): boolean {
    return this.mode?.kind === 'undo' && this.loose;
  }
  /** 0 to 1 while something is being taken apart, for the reticle. */
  get progress(): number {
    return this.held / HOLD_SECONDS;
  }

  init(services: GameServices): void {
    this.services = services;
    this.ground = habitatGround(services);
    this.root.append(this.panel);
    this.sparks = new Chips(services.render, 'spark');
    this.off.push(
      services.bus.on('survival:collapsed', () => {
        this.stop();
      }),
      services.bus.on('save:loaded', () => {
        this.stop();
        for (const work of this.works.splice(0)) this.drop(work);
        // Whoever comes back with it in hand has read this before.
        this.out = this.kit.buildReach > 0;
        this.hint = 0;
      }),
    );
  }

  /** Storage that building may draw from as well as the pack. */
  stores(): readonly Inventory[] {
    const home = this.habitats.here();
    return home ? [home.storage] : [];
  }

  /** There is nothing to build on inside something that moves. */
  private barred(): boolean {
    if (!this.slipway.aboard?.()) return false;
    this.cue('denied');
    this.services?.bus.emit('ui:notification', { kind: 'answer', text: 'Step out first.' });
    return true;
  }
  /** Take it in hand, or say why not. Nothing else happens until they use it. */
  takeOut(): string | null {
    if (this.slipway.aboard?.()) return 'Step out first.';
    if (this.kit.takeUpBuilder()) return null;
    return this.kit.hasBuilder
      ? 'Clear some space in the pack first.'
      : 'You need a brickie to build. Make one at the bodger in the survey craft.';
  }
  private refuse(text: string): void {
    this.cue('denied');
    this.services?.bus.emit('ui:notification', { kind: 'answer', text });
  }

  /** In the hand with nothing chosen. The key takes it out, and puts it away again. */
  private rest(services: GameServices, dt: number): void {
    const { input } = services;
    const { kit, slipway } = this;
    const menu = !!this.root.querySelector(MENU);
    if (!menu && (slipway.called?.() ?? input.wasPressed('build'))) {
      if (kit.buildReach) kit.putAwayBuilder();
      else {
        const refusal = this.takeOut();
        if (refusal) this.refuse(refusal);
      }
    }
    const out = kit.buildReach > 0;
    if (out && !this.out) this.hint = HINT;
    this.out = out;
    // While somebody chooses from the list there is nothing to say about it.
    if (menu) this.hint = 0;
    this.hint = Math.max(0, this.hint - dt);
    const focus = slipway.focus?.() ?? null;
    const other = focus === 'use' || this.focus === 'use';
    this.focus = focus;
    const free = out && !menu && !slipway.aboard?.() && !other;
    if (!free || focus || !this.hint) this.quiet();
    else
      this.say(
        `${this.key('interact')} · Choose what to build`,
        '',
        `${this.key('build')} put away`,
        false,
      );
    if (free && input.wasPressed('interact')) slipway.list?.();
  }
  private quiet(): void {
    this.panel.hidden = true;
    this.told = '';
  }

  start(module: string): void {
    this.stop();
    if (this.barred()) return;
    this.kit.takeUpBuilder();
    this.mode = { kind: 'place', module: this.kit.habitats.module(module) };
    this.turns = 0;
    this.latch = true;
  }
  launch(vehicle: string): void {
    const definition = this.kit.vehicles.get(vehicle);
    this.stop();
    if (!definition || this.barred()) return;
    this.kit.takeUpBuilder();
    this.mode = { kind: 'launch', vehicle: definition };
    this.latch = true;
  }
  takeApart(): void {
    this.stop();
    if (this.barred()) return;
    // Nobody needs one to take something apart, but whoever has one does it with that.
    if (this.kit.hasBuilder) this.kit.takeUpBuilder();
    this.mode = { kind: 'undo' };
    this.latch = true;
  }
  stop(): void {
    this.mode = null;
    this.held = this.turning = 0;
    this.quiet();
    this.hide();
  }

  private hide(): void {
    if (!this.ghost) return;
    this.services?.render.remove(this.ghost);
    this.ghost.clear();
    this.ghost = null;
    this.ghostShape = '';
  }

  private cue(name: string, position: Vec3 | null = null): void {
    this.services?.bus.emit('audio:cue', { cue: audioCueId(name), position });
  }

  private readonly look = new Vector3();
  private aim({ render }: GameServices) {
    const { camera } = render;
    camera.getWorldDirection(this.look);
    const { x, y, z } = camera.position;
    return {
      eye: [x, y, z] as Vec3,
      look: [this.look.x, this.look.y, this.look.z] as Vec3,
      feet: [x, y - 1.62, z] as Vec3,
      reach: this.kit.buildReach,
      turns: this.turns,
    };
  }

  /** The preview, drawn over a depth mask so that only its nearest surface shows. */
  private preview(shape: string, parts: Shell, matrix: Matrix4, problem: string | null): void {
    const { services } = this;
    if (!services) return;
    if (this.ghostShape !== shape) {
      this.hide();
      const root = new Group();
      root.name = 'build-preview';
      root.matrixAutoUpdate = false;
      for (const layer of layers) {
        const geometry = parts[layer];
        if (!geometry || (layer === 'cabin' && parts.hull)) continue;
        const mask = new Mesh(geometry, this.mask);
        mask.renderOrder = 8;
        const body = new Mesh(geometry, this.paint);
        body.renderOrder = 9;
        for (const mesh of [mask, body]) mesh.frustumCulled = false;
        root.add(mask, body);
      }
      services.render.add(root, 'effects');
      this.ghost = root;
      this.ghostShape = shape;
    }
    if (this.ghost) {
      this.ghost.matrix.copy(matrix);
      this.ghost.matrixWorldNeedsUpdate = true;
    }
    this.uniform('stripes', problem ? 1 : 0);
    (this.paint.uniforms['tint']?.value as Color).copy(problem ? refused : clear);
  }
  private uniform(name: string, value: number): void {
    const uniform = this.paint.uniforms[name];
    if (uniform) uniform.value = value;
  }

  private place(origin: Vec3, heading: number, pose: Pose): Matrix4 {
    return new Matrix4()
      .makeRotationY(heading)
      .setPosition(...origin)
      .multiply(new Matrix4().makeRotationY(pose.angle).setPosition(pose.x, pose.y, pose.z));
  }

  private key(action: 'interact' | 'scan' | 'build'): string {
    return this.services ? keyName(this.services.input, action) : '';
  }

  private say(line: string, note: string, keys: string, blocked: boolean): void {
    const told = [line, note, keys, blocked].join('|');
    if (told === this.told) return;
    this.told = told;
    this.line.textContent = line;
    this.note.textContent = note;
    this.keys.textContent = keys;
    this.panel.toggleAttribute('data-blocked', blocked);
    this.panel.hidden = false;
  }

  /** "2 more alloy plates" for each thing that is short, or nothing. */
  private missing(needs: readonly ItemAmount[], stores: readonly Inventory[]): string {
    return this.kit
      .tally(needs, stores)
      .filter(({ held, count }) => held < count)
      .map(({ item, held, count }) => `${String(count - held)} ${this.kit.name(item)}`)
      .join(', ');
  }

  update(dt: number): void {
    const { services, ground } = this;
    if (!services || !ground) return;
    if (services.clock.paused) return;
    this.uniform('time', this.still() ? 0 : services.clock.elapsed);
    this.assemble(dt);
    this.sparks?.update(dt);
    const { mode } = this;
    this.loose = false;
    if (!mode) {
      this.rest(services, dt);
      return;
    }
    // The key that chose the job in the menu must come up before it does anything here.
    const interact = services.input.isDown('interact');
    if (!interact) this.latch = false;
    if (
      services.input.wasPressed('build') ||
      (!this.kit.buildReach && (mode.kind !== 'undo' || this.kit.bareHanded)) ||
      this.slipway.aboard?.()
    ) {
      this.stop();
      this.hint = HINT;
      return;
    }
    if (mode.kind === 'place') this.placing(services, ground, mode.module, dt);
    else if (mode.kind === 'launch') this.launching(services, ground, mode.vehicle);
    else this.undoing(services, interact && !this.latch, dt);
  }

  // ----------------------------------------------------------------------------- Placing

  private placing(services: GameServices, ground: Ground, module: ModuleDefinition, dt: number) {
    this.turn(services, dt);
    const { habitats } = this.kit;
    const candidate = habitats.propose(module, this.aim(services), ground);
    const { home, origin, heading, pose } = candidate;
    const stores = home ? [home.storage] : [];
    const short = this.missing(module.ingredients, stores);
    const problem = candidate.problem ?? (short && `Still needs ${short}.`);
    // Drawn around the player it would only be a mess of lines.
    if (problem === TOO_CLOSE) this.hide();
    else
      this.preview(
        modelOf(module),
        this.habitats.shop.get(modelOf(module)),
        this.place(origin, heading, pose),
        problem || null,
      );
    const { socket } = shapeOf(module.shape);
    const turns = socket !== 'bay' && socket !== 'wall';
    const { way } = candidate;
    const name = `${module.name}${way ? `, going ${way}` : ''}`;
    const turn = way ? `go ${way === 'up' ? 'down' : 'up'}` : 'turn';
    this.say(
      problem ? name : `${this.key('interact')} · Build ${name.toLowerCase()}`,
      problem || '',
      `${turns ? `${this.key('scan')} ${turn} · ` : ''}${candidate.lifts ? 'look up to raise it · ' : ''}${this.key('build')} back`,
      !!problem,
    );
    if (this.latch || !services.input.wasPressed('interact')) return;
    if (problem || !this.kit.spend(module.ingredients, stores)) {
      this.cue('denied');
      return;
    }
    this.build(services, candidate);
  }

  /** A vehicle goes straight ahead, wherever there is water to float it or ground to carry it. */
  private launching(services: GameServices, ground: Ground, vehicle: VehicleDefinition): void {
    const { fleet } = this.kit;
    const aim = this.aim(services);
    const plan = this.slipway.stand?.(vehicle, aim) ?? fleet.propose(vehicle, aim, ground);
    const craft = craftOf(vehicle);
    if (!this.planned(vehicle.craft, craft)) return;
    const { shell, ready } = craft;
    const { make } = craftClass(vehicle.craft);
    const short = this.missing(vehicle.ingredients, this.stores());
    const problem = plan.problem ?? (short && `Still needs ${short}.`);
    this.preview(vehicle.craft, shell(), this.lying(plan), problem || null);
    this.say(
      problem ? vehicle.name : `${this.key('interact')} · ${make} the ${vehicle.name}`,
      problem || '',
      `${this.key('build')} back`,
      !!problem,
    );
    if (this.latch || !services.input.wasPressed('interact')) return;
    if (problem || !this.kit.spend(vehicle.ingredients, this.stores())) {
      this.cue('denied');
      return;
    }
    for (const work of this.works.splice(0)) this.finish(work);
    const vessel = fleet.launch(plan);
    // It can be boarded once it is whole. Until then only the work is there to see.
    this.raise(services, shell(), this.lying(plan), craft, (at) => {
      this.slipway.changed();
      this.cue('build_done', at);
      this.services?.bus.emit('ui:notification', {
        kind: 'system',
        text: `The ${vessel.name} is ready. ${ready}`,
      });
    });
    this.cue('build_start', plan.at);
    services.bus.emit('vehicle:changed', { vehicle: vehicleId(vehicle.id), change: 'built' });
    services.bus.emit('save:requested', { reason: 'checkpoint' });
    this.stop();
  }
  /** Works out one more plan, if there is one left to do. A large vehicle is not done in one frame. */
  private planned(name: string, { plans = [] }: Craft): boolean {
    const { drawn } = this;
    if (drawn.craft !== name) {
      drawn.craft = name;
      drawn.count = 0;
    }
    const plan = plans[drawn.count];
    if (!plan) return true;
    plan();
    drawn.count++;
    return false;
  }
  private lying({ at, heading, tilt = [0, 0] }: Pick<Launch, 'at' | 'heading' | 'tilt'>): Matrix4 {
    return new Matrix4()
      .makeRotationFromEuler(new Euler(tilt[0], heading, tilt[1], 'YXZ'))
      .setPosition(...at);
  }
  private parked({ position: at, heading, tilt }: Vessel): Matrix4 {
    return this.lying({ at, heading, tilt });
  }

  private turn({ input }: GameServices, dt: number): void {
    if (input.wasPressed('scan')) {
      this.turns++;
      this.turning = TURN_DELAY;
      this.cue('kit_move');
      return;
    }
    if (!input.isDown('scan')) return;
    this.turning -= dt;
    while (this.turning <= 0) {
      this.turning += TURN_EVERY;
      this.turns++;
    }
  }

  private build(services: GameServices, candidate: Candidate): void {
    const { habitats } = this.kit;
    const { module, origin, heading, pose } = candidate;
    const matrix = this.place(origin, heading, pose);
    // Whatever is still going up is finished at once. Only one job is animated at a time.
    for (const work of this.works.splice(0)) this.finish(work);
    const { home, piece } = habitats.add(candidate);
    this.habitats.changed(home, piece.id);
    this.raise(
      services,
      this.habitats.shop.get(modelOf(module)),
      matrix,
      { top: shapeOf(module.shape).top + 0.4, foot: -0.6 },
      ([x, y, z]) => {
        this.habitats.finished(home);
        this.cue('build_done', [x, y + 1, z]);
        this.advise(home);
      },
    );
    const at = new Vector3().setFromMatrixPosition(matrix);
    this.cue('build_start', [at.x, at.y + 1, at.z]);
    services.bus.emit('habitat:changed', {
      module: module.id,
      change: 'built',
      pieces: home.pieces.length,
    });
    services.bus.emit('save:requested', { reason: 'checkpoint' });
    // Arrays and passages come in rows. One of anything else is usually enough.
    const { socket, door, bays } = shapeOf(module.shape);
    const row = socket === 'yard' || (socket === 'port' && !door && !bays.length);
    if (!row || this.missing(module.ingredients, [home.storage])) {
      this.stop();
      return;
    }
    this.latch = true;
  }

  // ------------------------------------------------------------------------ Work in view

  /** Draw one module by itself, solid up to a moving height. */
  private raise(
    services: GameServices,
    parts: Shell,
    matrix: Matrix4,
    { top, foot, seconds = BUILD_SECONDS, long, box }: Pick<Craft, 'top' | 'foot'> & Partial<Craft>,
    done: Assembly['done'],
  ): void {
    const root = new Group();
    root.name = 'assembly';
    root.matrixAutoUpdate = false;
    root.matrix.copy(matrix);
    root.matrixWorldNeedsUpdate = true;
    const rise = { value: done ? foot : 9 };
    const materials: Material[] = [];
    const wet = services.world.sampleWater([
      matrix.elements[12],
      matrix.elements[13] + 1,
      matrix.elements[14],
    ]);
    const make: Record<Layer, () => Material> = {
      hull: () =>
        new MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.06 }),
      cabin: () => new MeshBasicMaterial({ vertexColors: true, fog: !(wet.around ?? 0) }),
      glow: () => new MeshBasicMaterial({ vertexColors: true, fog: false }),
      glass: () =>
        new MeshBasicMaterial({
          vertexColors: true,
          transparent: true,
          depthWrite: false,
          fog: false,
        }),
    };
    for (const layer of layers) {
      const geometry = parts[layer];
      if (!geometry) continue;
      const material = make[layer]();
      materials.push(material);
      root.add(new Mesh(geometry, material));
    }
    services.render.add(root, 'world');
    // Cut above the working height, on top of whatever the renderer added to the material.
    for (const material of materials) {
      const base = material.onBeforeCompile.bind(material);
      material.onBeforeCompile = (shader, renderer) => {
        base(shader, renderer);
        shader.uniforms['rise'] = rise;
        shader.vertexShader =
          'varying float vRise;\n' +
          shader.vertexShader.replace(
            '#include <begin_vertex>',
            '#include <begin_vertex>\nvRise = position.y;',
          );
        shader.fragmentShader =
          'uniform float rise;\nvarying float vRise;\n' +
          shader.fragmentShader
            .replace('void main() {', 'void main() {\n  if (vRise > rise) discard;')
            .replace(
              '#include <opaque_fragment>',
              '#include <opaque_fragment>\ngl_FragColor.rgb += vec3(1.0, 0.62, 0.24) * 1.4 * smoothstep(rise - 0.09, rise, vRise);',
            );
      };
      material.customProgramCacheKey = () => `assembly-${material.type}`;
    }
    const span = done ? seconds : UNDO_SECONDS;
    const over = long && box ? ([box.half[0], box.half[2]] as const) : null;
    this.works.push({ root, rise, materials, foot, top, span, over, done, age: 0 });
  }

  private assemble(dt: number): void {
    for (let i = this.works.length - 1; i >= 0; i--) {
      const work = this.works[i];
      if (!work) continue;
      work.age += dt;
      const t = Math.min(1, work.age / work.span);
      work.rise.value = work.foot + (work.done ? t : 1 - t) * (work.top - work.foot);
      if (!this.still()) {
        this.spit += dt * (work.over ? 130 : 34);
        for (; this.spit >= 1; this.spit--) {
          const angle = Math.random() * Math.PI * 2;
          const radius = Math.sqrt(work.root.children.length ? Math.random() : 0) * work.top * 0.8;
          const [x, z] = work.over
            ? [(Math.random() * 2 - 1) * work.over[0], (Math.random() * 2 - 1) * work.over[1]]
            : [Math.cos(angle) * radius, Math.sin(angle) * radius];
          const at = new Vector3(x, Math.max(work.foot + 0.6, work.rise.value), z).applyMatrix4(
            work.root.matrix,
          );
          const wet = this.services?.world.sampleWater([at.x, at.y, at.z]).submerged ?? false;
          this.sparks?.burst([at.x, at.y, at.z], 0xffb869, 1, wet, true);
        }
      }
      if (t < 1) continue;
      this.works.splice(i, 1);
      this.finish(work);
    }
  }

  private finish(work: Assembly): void {
    this.drop(work);
    const at = new Vector3().setFromMatrixPosition(work.root.matrix);
    work.done?.([at.x, at.y, at.z]);
  }

  /** What a first habitat still needs before it is any use. Never said about a second one. */
  private advise(home: Home): void {
    const { habitats } = this.kit;
    if (habitats.homes.length > 1) return;
    const shapes = home.pieces.map((piece) => habitats.module(piece.module));
    const door = home.pieces.some((piece) => habitats.shape(piece).door);
    const text =
      home.pieces.length === 1 && !door
        ? 'It is sealed. Join an airlock to one side to get in.'
        : home.pieces.length <= 2 && !shapes.some(({ power }) => power > 0)
          ? 'It has a small charge to run on. Something outside has to make more.'
          : null;
    if (text) this.services?.bus.emit('ui:notification', { kind: 'system', text });
  }
  private drop(work: Assembly): void {
    this.services?.render.remove(work.root);
    for (const material of work.materials) material.dispose();
  }

  // ------------------------------------------------------------------------ Taking apart

  private undoing(services: GameServices, interact: boolean, dt: number): void {
    const { habitats } = this.kit;
    const { eye, look, feet, reach } = this.aim(services);
    const mark = this.pick(eye, look, Math.max(6, reach));
    const keys = `${this.key('build')} back`;
    if (!mark) {
      this.held = 0;
      this.hide();
      this.bar.hidden = true;
      this.say('Take apart', 'Aim at something you built.', keys, true);
      return;
    }
    if ('vessel' in mark) {
      this.scrapping(services, mark.vessel, interact, dt);
      return;
    }
    const { home, piece } = mark;
    const module = habitats.module(piece.module);
    const parts = habitats.cost(piece);
    const problem =
      habitats.hold(home, piece, feet) ??
      (this.works.length
        ? 'Wait for the brickie to finish.'
        : this.kit.pack.fits(parts)
          ? null
          : `Your pack needs room for its parts.`);
    const shell = this.habitats.shop.get(modelOf(module));
    this.preview(
      modelOf(module),
      shell,
      this.place(home.origin, home.heading, habitats.pose(home, piece)),
      problem,
    );
    if (!this.pull(module.name.toLowerCase(), parts, problem, interact, dt)) return;
    const matrix = this.place(home.origin, home.heading, habitats.pose(home, piece));
    this.kit.resting.delete(growthKey(home, piece));
    habitats.remove(home, piece);
    this.hide();
    this.habitats.changed(home);
    this.raise(services, shell, matrix, { top: shapeOf(module.shape).top + 0.4, foot: -0.6 }, null);
    const at = new Vector3().setFromMatrixPosition(matrix);
    this.cue('build_undo', [at.x, at.y + 1, at.z]);
    services.bus.emit('habitat:changed', {
      module: module.id,
      change: 'removed',
      pieces: home.pieces.length,
    });
    services.bus.emit('save:requested', { reason: 'checkpoint' });
    if (!habitats.homes.length && !this.kit.fleet.vessels.length) this.stop();
  }

  /** Holding the key takes something apart. True once it has come away and its parts are packed. */
  private pull(
    name: string,
    parts: readonly ItemAmount[],
    problem: string | null,
    interact: boolean,
    dt: number,
  ): boolean {
    const list = parts
      .map(({ item, count }) => `${String(count)} ${this.kit.name(item)}`)
      .join(', ');
    this.say(
      problem
        ? name
        : `${this.services?.input.once ? '' : 'Hold '}${this.key('interact')} · Take apart ${name}`,
      problem ?? `Returns ${list}.`,
      `${this.key('build')} back`,
      !!problem,
    );
    if (interact && problem && this.held === 0) {
      this.latch = true;
      this.cue('denied');
    }
    this.loose = !problem && !this.latch;
    this.held = interact && !problem ? this.held + dt : 0;
    this.bar.hidden = this.held === 0;
    this.bar.style.transform = `scaleX(${String(Math.min(1, this.progress))})`;
    if (this.held < HOLD_SECONDS) return false;
    this.held = 0;
    this.bar.hidden = true;
    this.latch = true;
    this.loose = false;
    return this.kit.reclaim(parts);
  }

  private scrapping(services: GameServices, vessel: Vessel, interact: boolean, dt: number): void {
    const { fleet, pack } = this.kit;
    const { ingredients: parts, craft, id } = vessel.definition;
    const problem =
      fleet.hold(vessel) ??
      (this.works.length
        ? 'Wait for the brickie to finish.'
        : pack.fits(parts)
          ? null
          : `Your pack needs room for its parts.`);
    const matrix = this.parked(vessel);
    const plan = craftOf(vessel.definition);
    const { shell } = plan;
    this.preview(craft, shell(), matrix, problem);
    if (!this.pull(`the ${vessel.name}`, parts, problem, interact, dt)) return;
    fleet.remove(vessel);
    this.hide();
    this.slipway.changed();
    this.raise(services, shell(), matrix, plan, null);
    this.cue('build_undo', vessel.position);
    services.bus.emit('vehicle:changed', { vehicle: vehicleId(id), change: 'removed' });
    services.bus.emit('save:requested', { reason: 'checkpoint' });
    if (!fleet.vessels.length && !this.kit.habitats.homes.length) this.stop();
  }

  /** The module under the centre of the view, by its own walls rather than by its bounds. */
  private pick(eye: Vec3, look: Vec3, reach: number): Mark | null {
    const { habitats } = this.kit;
    let best: Mark | null = null;
    let nearest = reach;
    const matrix = new Matrix4();
    const tilt = new Matrix4();
    const from = new Vector3();
    const along = new Vector3();
    for (const home of habitats.homes) {
      for (const piece of home.pieces) {
        const base = this.place(home.origin, home.heading, habitats.pose(home, piece));
        for (const { at, half, turn, lean = 0 } of solidsOf(habitats.module(piece.module).shape)) {
          matrix
            .makeRotationY(turn)
            .multiply(tilt.makeRotationZ(lean))
            .setPosition(...at)
            .premultiply(base)
            .invert();
          from.set(...eye).applyMatrix4(matrix);
          along.set(...look).transformDirection(matrix);
          const distance = through(from.toArray(), along.toArray(), half);
          if (distance === null || distance >= nearest) continue;
          nearest = distance;
          best = { home, piece };
        }
      }
    }
    for (const vessel of this.kit.fleet.vessels) {
      const { up, half } = craftOf(vessel.definition).box;
      matrix.copy(this.parked(vessel)).invert();
      from.set(...eye).applyMatrix4(matrix);
      along.set(...look).transformDirection(matrix);
      from.y -= up;
      const distance = through(from.toArray(), along.toArray(), half);
      if (distance === null || distance >= nearest) continue;
      nearest = distance;
      best = { vessel };
    }
    return best;
  }

  dispose(): void {
    this.stop();
    for (const work of this.works.splice(0)) this.drop(work);
    for (const off of this.off.splice(0)) off();
    this.sparks?.dispose();
    this.paint.dispose();
    this.mask.dispose();
    this.panel.remove();
    this.services = null;
  }
}

/** Distance along a ray to a box around the origin, or null when it misses. */
export function through(
  from: readonly [number, number, number],
  along: readonly [number, number, number],
  half: Vec3,
): number | null {
  let enter = 0;
  let leave = Infinity;
  for (const axis of [0, 1, 2] as const) {
    if (Math.abs(along[axis]) < 1e-9) {
      if (Math.abs(from[axis]) > half[axis]) return null;
      continue;
    }
    const a = (-half[axis] - from[axis]) / along[axis];
    const b = (half[axis] - from[axis]) / along[axis];
    enter = Math.max(enter, Math.min(a, b));
    leave = Math.min(leave, Math.max(a, b));
  }
  return enter <= leave ? enter : null;
}
