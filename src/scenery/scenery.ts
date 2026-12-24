import {
  Color,
  DynamicDrawUsage,
  Frustum,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Quaternion,
  Sphere,
  Vector3,
  type BufferGeometry,
  type Camera,
  type Material,
  type MeshBasicMaterial,
  type MeshLambertMaterial,
} from 'three';
import {
  SYSTEM_ORDER,
  type ColliderDesc,
  type ColliderHandle,
  type CreatureHabit,
  type GameServices,
  type GameSystem,
  type QualityPreset,
  type Unsubscribe,
  type Vec3,
} from '../contracts';
import { Around, bearing, wedgeOf, type Wedge } from './around';
import { clamp, dice, mix, smooth } from './growth';
import { heightFor, kinds, type Kind, type Spot } from './kinds';
import { Openings, belongs, drift, lee, reaches, stillWater, type Clear } from './places';
import { lotOf, poolSkin, seenFor, shared, skin } from './skin';
import { pool } from './stone-forms';

/** Metres across one square of ground. Growth is planted and culled a square at a time. */
const SQUARE = 16;
/** All the land there is. What is built in the east is kept open by whoever built it. */
const FIELD: Readonly<Record<'minX' | 'maxX' | 'minZ' | 'maxZ', number>> = {
  minX: -768,
  maxX: 768,
  minZ: -768,
  maxZ: 768,
};
/** Whatever does not say where it lives is from one of these. */
const HOMES: readonly string[] = ['arrival_basin', 'submerged_ruins', 'silent_city'];
/** Metres of water that anything stops at, if it is not made for the dark. */
const SUNLESS = 95;
/** Growth is kept this near, in metres. Squares further off are planted when somebody comes. */
const PLANTED = 340;
/** Kinds that nobody can see from further off than this wait until somebody is about to. */
const SMALL = 110;
const PLANTED_SMALL = 190;
/** New growth is taken into view this many frames after the last time, not at once. */
const PATIENCE = 8;
/** The same for growth further off than `CLOSE` metres, which nobody is waiting for. */
const PATIENCE_FAR = 45;
const CLOSE = 60;
/** Milliseconds between two frames for squares that nobody is waiting for, if there is nothing to do. */
const REST_MS = 2;
/** Metres to walk before what stands around is put together again. */
const STEP = 2;
/** Metres for which it stays right without that. It has to be done by then, however long it takes. */
const SLACK = 4.5;
/** Milliseconds a frame to spend on it until then. */
const PACE_MS = 0.8;
/** Whatever is nearer than this in metres is picked out one by one as the view turns. */
const RIM = 9;
/** Metres past the corner of a square that something standing in it can reach. */
const LEAN = 2;
/** Metres to walk before asking again which squares are the nearest. */
const STRIDE = 8;
const HOLLOW_REACH = 44;
/** Nothing hangs lower than this over a floor, so that nobody has to walk through it. */
const HEADROOM = 2.2;
/** A floor this far under another is a level of its own. */
const LEVEL = 2.4;
/** How much of it each preset grows, how far off it is drawn, and how far the full shapes last. */
const PRESETS: Readonly<Record<QualityPreset, readonly [share: number, reach: number]>> = {
  low: [0.34, 0.62],
  medium: [0.8, 1],
  high: [1, 1.4],
};

/** How much of its ground each of these is given to itself. */
const BARE: Readonly<Partial<Record<CreatureHabit, number>>> = {
  burrows: 0.45,
  comes_with_rain: 0.45,
  stands_ground: 0.5,
  keeps_ground: 0.4,
  furls: 0.6,
  veils: 0.8,
};

/** The square of how long one row of three is. */
const squared = (rows: Float32Array, at: number) =>
  (rows[at] ?? 0) ** 2 + (rows[at + 1] ?? 0) ** 2 + (rows[at + 2] ?? 0) ** 2;

/** Whether a kind can wait until somebody is near. What is solid cannot: small things avoid it. */
const isSmall = (kind: Kind | undefined) => !kind?.solid && (kind?.reach ?? 0) <= SMALL;

/** Leave this out of every drawing but the one that the player's own eye sees. */
function unmirrored(mesh: InstancedMesh, eye: Camera): void {
  let held = 0;
  mesh.onBeforeRender = (_renderer, _scene, camera) => {
    held = mesh.count;
    if (camera !== eye) mesh.count = 0;
  };
  mesh.onAfterRender = () => {
    mesh.count = held;
  };
}

interface Plot {
  readonly x: number;
  readonly z: number;
  /** Lies in the hollow, under the land. */
  readonly under: boolean;
  readonly middle: Vector3;
  radius: number;
  /** Matrices of every kind that took here, in random order. Null until the ground is known. */
  grown: (Float32Array | null)[] | null;
  /** The same, less whatever a room now stands on. */
  shown: (Float32Array | null)[];
  /** How many of each kind shown are solid. They come first. */
  firm: number[];
  hollows: Float32Array | null;
  halos: Float32Array | null;
  /** Colours of the same. */
  lights: Float32Array | null;
  solids: Solid[];
  /** The lowest and the highest of what grows there. */
  low: number;
  high: number;
  /** Where the solid ones leave no room. */
  readonly taken: { readonly x: number; readonly z: number; readonly r: number }[];
}

/** Squares to plant, the nearest last, and the first of them that was found to have no ground yet. */
interface Queue {
  plots: Plot[];
  asked: number;
  /** Metres within which they are planted. */
  readonly within: number;
  /** Whether these are the squares that already have everything large. */
  readonly small: boolean;
}

/** What stops anybody from walking through one large thing, for as long as it stands there. */
interface Solid {
  readonly kind: number;
  readonly x: number;
  readonly z: number;
  readonly girth: number;
  readonly shape: ColliderDesc;
  handle: ColliderHandle | null;
}

/** One kind of thing, all around the player: the near ones, and the rest. */
interface Bed {
  readonly material: Material;
  /** The full shape, for the near ones that are in view. */
  readonly full: InstancedMesh<BufferGeometry, Material>;
  /** The plain shape, for all the others, whichever way they lie. */
  readonly plain: Around;
  /** How far its shape reaches from its foot, as a share of its size. */
  readonly span: number;
  /** Metres at which the plain shape takes over, and at which nothing is left. */
  readonly near: number;
  readonly reach: number;
  /** Large things are never thinned, or a view would lose its shape on a slower machine. */
  readonly whole: boolean;
  readonly rows: (plot: Plot) => Float32Array | null | undefined;
  readonly tones?: (plot: Plot) => Float32Array | null;
  readonly firm?: (plot: Plot) => number;
  /** The near ones on every side, as they were when this was last put together. */
  close: Float32Array;
  closeTones: Float32Array;
  held: number;
  /** Something has changed since. */
  stale: boolean;
}

/** A round of putting together what stands around the player, a kind at a time. */
interface Round {
  readonly from: Vector3;
  readonly seen: readonly { readonly plot: Plot; readonly metres: number }[];
  readonly beds: Bed[];
}

/** A room or a berth, as something that growth cannot be inside. */
export interface Built {
  readonly position: Vec3;
  readonly size: number;
}

export interface Hollow {
  readonly id: string;
  readonly field: typeof FIELD;
  /** Level of the sea in it, and one that all of its floors are below. */
  readonly sea: number;
  readonly top: number;
  /** What everything in it grows towards. */
  readonly heart: Vec3;
  /** Whether a place is in it. */
  within(at: Vec3): boolean;
  /** Whether the player is. Nothing of the open land can be seen from there. */
  inside(): boolean;
}

const isBeside = ({ middle }: Plot, { position: [x, , z], size }: Built) =>
  Math.hypot(x - middle.x, z - middle.z) < size * 1.5 + SQUARE;

export interface SceneryOptions {
  /** Finds, wreckage and landings that have to be left open. */
  readonly open: readonly Clear[];
  readonly built: () => readonly Built[];
  readonly still: () => boolean;
  /** The region that a place on the open land is in. */
  readonly regionAt?: (x: number, z: number) => string | undefined;
  /** The land under the land. It is planted by itself. */
  readonly hollow?: Hollow;
  /** Something on wheels near the player, which presses flat whatever is under it. */
  readonly under?: () => { readonly at: Vec3; readonly heading: number } | null;
  /** Puts the coast's own stone on a material. */
  readonly stone?: (material: MeshLambertMaterial) => void;
}

/**
 * Everything that grows or lies on the land and that nobody has to find. Each kind takes where its
 * ground suits it: trees where the soil is deep and damp, ferns where the sun does not reach, stones
 * at the foot of what they fell from, and next to nothing on ash and bare rock.
 */
export class Scenery implements GameSystem {
  readonly id = 'scenery';
  // After the camera has settled for this frame, and before it is drawn.
  readonly order = SYSTEM_ORDER.render - 2;
  private services: GameServices | null = null;
  private readonly beds: Bed[] = [];
  private halos: Bed | null = null;
  readonly plots: Plot[] = [];
  private readonly all = shared();
  private readonly off: Unsubscribe[] = [];
  private readonly frustum = new Frustum();
  private readonly view = new Matrix4();
  /** Where the last round was put together from, and the one before it until that is done. */
  private readonly lastAt = new Vector3(Infinity, 0, 0);
  private readonly settledAt = new Vector3(Infinity, 0, 0);
  private round: Round | null = null;
  /** From where, and which way, the near ones were last picked out. */
  private readonly pickedAt = new Vector3(Infinity, 0, 0);
  private readonly wedge: Wedge = { middle: 0, half: Math.PI };
  private readonly lastWay = new Vector3();
  private readonly way = new Vector3();
  private readonly large: Queue = { plots: [], asked: 0, within: PLANTED, small: false };
  private readonly rest: Queue = { plots: [], asked: 0, within: PLANTED_SMALL, small: true };
  /** Where somebody stood when those were put in order. */
  private readonly sorted = new Vector3(Infinity, 0, 0);
  /** Frames since the last round, and how many to wait for the next now that more has grown. */
  private since = 0;
  private patience = Infinity;
  /** The square that is half planted. */
  private growing: { readonly plot: Plot; readonly work: Generator<undefined, void> } | null = null;
  /** The browser's promise of a moment between two frames, and whether the last one was used. */
  private resting = 0;
  private rested = false;
  /** Everything has to be put together again, at once. */
  private stale = true;
  private inside = false;
  private rooms = new Map<string, Built>();
  private built: readonly Built[] = [];
  private preset: QualityPreset = 'medium';
  private open: readonly Clear[] = [];

  constructor(private readonly options: SceneryOptions) {}

  init(services: GameServices): void {
    this.services = services;
    const { render, bus, content } = services;
    this.preset = render.quality.preset;
    this.open = [
      ...this.options.open,
      // Whatever lives on the ground, or grows from it, needs to be seen there.
      ...content.bundle.creatures.flatMap(({ grounds, habit }) => {
        const share = habit && BARE[habit];
        return share
          ? (grounds ?? []).map(({ at: [x, , z], radius }) => ({
              at: [x, z] as const,
              radius: radius * share,
            }))
          : [];
      }),
    ];
    kinds.forEach((kind, k) => {
      const material = skin(kind, this.all);
      if (kind.stone) this.options.stone?.(material);
      this.lay(
        `scenery-${kind.name}`,
        [kind.form(false), kind.form(true)],
        material,
        kind.most,
        kind.mirrored ?? false,
        {
          near: kind.near,
          reach: kind.reach,
          whole: kind.tall ?? false,
          rows: ({ shown }) => shown[k],
          firm: ({ firm }) => firm[k] ?? 0,
        },
      );
    });
    const flat = (name: string, light: boolean, own: Pick<Bed, 'rows' | 'tones'>) => {
      const shape = light ? pool([1, 1, 1], 0.34) : pool([0.02, 0.02, 0.04], 0.6);
      return this.lay(name, [shape, shape], poolSkin(this.all, HOLLOW_REACH, light), 400, false, {
        near: 0,
        reach: HOLLOW_REACH,
        whole: true,
        ...own,
      });
    };
    flat('scenery-hollows', false, { rows: ({ hollows }) => hollows });
    this.halos = flat('scenery-halos', true, {
      rows: ({ halos }) => halos,
      tones: ({ lights }) => lights,
    });

    const { hollow } = this.options;
    for (const { minX, maxX, minZ, maxZ } of hollow ? [FIELD, hollow.field] : [FIELD])
      for (let x = minX; x < maxX; x += SQUARE)
        for (let z = minZ; z < maxZ; z += SQUARE)
          this.plots.push({
            x,
            z,
            under: minX === hollow?.field.minX,
            middle: new Vector3(x + SQUARE / 2, 0, z + SQUARE / 2),
            radius: SQUARE,
            grown: null,
            shown: [],
            firm: [],
            hollows: null,
            halos: null,
            lights: null,
            solids: [],
            low: Infinity,
            high: -Infinity,
            taken: [],
          });
    this.large.plots = [...this.plots];
    this.off.push(
      bus.on('engine:quality-changed', ({ preset }) => {
        this.preset = preset;
        this.stale = true;
        this.fit();
      }),
    );
    this.fit();
    // Behind the loading screen, so that nobody watches it come up.
    const [x, , z] = services.world.spawnPoint();
    this.lastAt.set(x, 0, z);
    this.plant(400);
    this.lastAt.set(Infinity, 0, 0);
  }

  /** Make the two lists that one kind of thing is drawn from. */
  private lay(
    name: string,
    [form, simple]: readonly [BufferGeometry, BufferGeometry],
    material: MeshLambertMaterial | MeshBasicMaterial,
    most: number,
    mirrored: boolean,
    own: Pick<Bed, 'near' | 'reach' | 'whole' | 'rows' | 'tones' | 'firm'>,
  ): Bed {
    const full = new InstancedMesh<BufferGeometry, Material>(form, material, most);
    full.instanceMatrix.setUsage(DynamicDrawUsage);
    if (own.tones)
      full.instanceColor = new InstancedBufferAttribute(new Float32Array(most * 3), 3).setUsage(
        DynamicDrawUsage,
      );
    const plain = new Around(simple, material, most, !!own.tones);
    const { render } = this.services ?? {};
    for (const mesh of [full, plain]) {
      mesh.name = name + (mesh === plain ? '-far' : '');
      mesh.frustumCulled = false;
      // Only for its middle, which says when it is drawn.
      mesh.boundingSphere = new Sphere();
      mesh.count = 0;
      mesh.visible = false;
      if (!render) continue;
      if (!mirrored) unmirrored(mesh, render.camera);
      render.add(mesh, 'world');
    }
    // What is near hides much of the rest, and what is hidden costs next to nothing.
    full.renderOrder = -1;
    if (material.transparent) plain.renderOrder = -1;
    form.computeBoundingSphere();
    const { center, radius } = form.boundingSphere ?? new Sphere();
    const bed: Bed = {
      ...own,
      material,
      full,
      plain,
      span: 1.15 * (center.length() + radius),
      close: new Float32Array(0),
      closeTones: new Float32Array(0),
      held: 0,
      stale: true,
    };
    this.beds.push(bed);
    return bed;
  }

  private fit(): void {
    const [, further] = PRESETS[this.preset];
    for (const { material, reach } of this.beds)
      (material.userData['reach'] as { value: number }).value = reach * further;
  }

  /** Grow the nearest squares first, for no longer than `budget` milliseconds. */
  private plant(budget: number): void {
    const { services, large, rest, lastAt } = this;
    if (!services || !(large.plots.length || rest.plots.length || this.growing)) return;
    const from = lastAt.x === Infinity ? services.render.camera.position : lastAt;
    const range = ({ middle, under }: Plot) =>
      under === this.inside ? Math.hypot(middle.x - from.x, middle.z - from.z) : Infinity;
    if (Math.hypot(this.sorted.x - from.x, this.sorted.z - from.z) > STRIDE) {
      this.sorted.copy(from);
      for (const queue of [large, rest]) {
        const far = new Map(queue.plots.map((plot) => [plot, range(plot)]));
        queue.plots.sort((a, b) => {
          const [m, n] = [far.get(a) ?? 0, far.get(b) ?? 0];
          return m === n ? 0 : n - m;
        });
        queue.asked = 0;
      }
    }
    const until = performance.now() + budget;
    // One square can take longer than there is, so it is left half done and gone on with later.
    const work = () => {
      while (this.growing && performance.now() < until)
        if (this.growing.work.next().done) {
          this.patience = Math.min(
            this.patience,
            range(this.growing.plot) < CLOSE ? PATIENCE : PATIENCE_FAR,
          );
          this.growing = null;
        }
    };
    work();
    // From the nearest, past any whose ground is not here yet, and round again once all were asked.
    const next = ({ plots, asked }: Queue) => plots[plots.length - 1 - asked];
    const urgency = (queue: Queue) => {
      const plot = next(queue);
      return plot ? range(plot) / queue.within : Infinity;
    };
    for (let looks = 0; looks < 64 && performance.now() < until; looks++) {
      const queue = urgency(rest) < urgency(large) ? rest : large;
      const plot = next(queue);
      if (!plot || urgency(queue) > 1) {
        large.asked = rest.asked = 0;
        return;
      }
      const { x, z } = plot.middle;
      const y = services.world.heightAt(x, z, plot.under ? this.options.hollow?.top : Infinity);
      // Caves are measured with rays, so their rock has to be solid first.
      if (y === null || !services.physics.raycast([x, y + 1, z], [0, -1, 0], 2, ['terrain'])) {
        queue.asked++;
        continue;
      }
      queue.plots.splice(queue.plots.length - 1 - queue.asked, 1);
      this.growing = { plot, work: this.grow(services, plot, queue.small) };
      work();
      if (!queue.small) this.queueSmall(plot, range);
    }
  }

  /** Go on between two frames, where that holds nothing up. In the frame only if there was no time. */
  private plantAtRest(): void {
    if (!this.rested) this.plant(1);
    this.rested = false;
    // Not every browser has this.
    if (this.resting || !('requestIdleCallback' in globalThis)) return;
    this.resting = requestIdleCallback((moment) => {
      this.resting = 0;
      const spare = Math.min(REST_MS, moment.timeRemaining() - 1);
      if (spare < 1 || this.round) return;
      this.plant(spare);
      this.rested = true;
    });
  }

  /** What is small in a square comes after what is large, so it queues up again. */
  private queueSmall(plot: Plot, range: (plot: Plot) => number): void {
    const { plots } = this.rest;
    const far = range(plot);
    let at = plots.length;
    while (at && range(plots[at - 1] ?? plot) < far) at--;
    plots.splice(at, 0, plot);
  }

  /** Plants the large or the small of one square, and stops for breath after every kind. */
  private *grow(
    { world, physics }: GameServices,
    plot: Plot,
    small: boolean,
  ): Generator<undefined, void> {
    const { hollow, regionAt } = this.options;
    /** Level of the sea here, and the most that a floor can be at. */
    const [sea, top] = plot.under && hollow ? [hollow.sea, hollow.top] : [0, Infinity];
    const heart = hollow?.heart ?? [0, 0, 0];
    const openings = new Openings(
      this.open.filter(({ at: [x, z], y, radius }) => {
        if (Math.hypot(x - plot.middle.x, z - plot.middle.z) > radius + 2 * SQUARE) return false;
        const below = y !== undefined && hollow?.within([x, y + 1, z]) === true;
        return below === plot.under;
      }),
      [plot.middle.x, plot.middle.z],
      SQUARE * 0.71,
    );
    const { taken } = plot;
    const list = (rows: Float32Array | null) => (rows ? [...rows] : []);
    const [soft, bright, tones] = [list(plot.hollows), list(plot.halos), list(plot.lights)];
    const tone = new Color();
    let [lowest, highest] = [plot.low, plot.high];
    const matrix = new Matrix4();
    const turn = new Quaternion();
    const spin = new Quaternion();
    const size = new Vector3();
    const at = new Vector3();
    const normal = new Vector3();
    const upright = new Vector3(0, 1, 0);
    const [side, down] = [new Vector3(), new Vector3()];
    const covered = (x: number, y: number, z: number, tall: number) =>
      physics.raycast([x, y + tall + 0.4, z], [0, -1, 0], tall + 0.34, ['static']) !== null;
    // What sort of square this is, so that nothing is tried where it could never take.
    let [dry, wet, layered] = [false, false, false];
    let shallow = -Infinity;
    for (let i = 0; i < 25; i++) {
      const [x, z] = [plot.x + SQUARE * ((i % 5) / 4), plot.z + SQUARE * (Math.floor(i / 5) / 4)];
      const y = world.heightAt(x, z, top);
      if (y === null) continue;
      if (y > sea - 0.4) dry = true;
      if (y < sea) wet = true;
      shallow = Math.max(shallow, y - sea);
      const floor = world.heightAt(x, z, y - LEVEL);
      // What lies under the land is another place, with squares of its own.
      if (floor === null || (!plot.under && hollow?.within([x, floor + 1, z]))) continue;
      layered = true;
      if (floor > sea - 0.4) dry = true;
      if (floor < sea) wet = true;
    }
    const homeAt = (x: number, z: number) => (plot.under ? hollow?.id : regionAt?.(x, z));
    // One border runs through few squares. In all the others every spot has the same answer.
    const corners = new Set(
      [0, 1, 2, 3, 4].map((i) =>
        homeAt(
          plot.x + (i === 4 ? 0.5 : (i % 2) * 1.8 - 0.4) * SQUARE,
          plot.z + (i === 4 ? 0.5 : (i >> 1) * 1.8 - 0.4) * SQUARE,
        ),
      ),
    );
    const lives = (kind: Kind, home: string | undefined) =>
      kind.home
        ? !!home && kind.home.includes(home)
        : plot.under
          ? !!kind.stone
          : !!kind.stone || !!kind.sea || !home || HOMES.includes(home);
    // Big things first. What is small then grows between them.
    const order = [...kinds.keys()]
      .filter((k) => isSmall(kinds[k]) === small)
      .sort((a, b) => (kinds[b]?.solid ? 1 : 0) - (kinds[a]?.solid ? 1 : 0));
    const grown = plot.grown ? [...plot.grown] : kinds.map(() => null);
    for (const k of order) {
      const kind = kinds[k];
      if (!kind || !(kind.sea ? wet : dry)) continue;
      const { stance, area } = kind;
      if (stance === 'roof' && !layered && !plot.under) continue;
      if (kind.sea && !kind.deep && shallow < -SUNLESS) continue;
      if (![...corners].some((home) => lives(kind, home))) continue;
      if (area && !reaches(area, plot.middle.x, plot.middle.z, SQUARE * 0.71)) continue;
      const roll = dice(
        Math.imul(plot.x + 997, 73856093) ^
          Math.imul(plot.z + 499, 19349663) ^
          Math.imul(k + 1, 83492791),
      );
      yield;
      const rows: number[][] = [];
      const firm = new Set<number[]>();
      for (let n = 0; n < kind.tries; n++) {
        // Every try asks the rock a few questions, which adds up.
        if (n % 6 === 5) yield;
        const cx = plot.x + SQUARE * roll();
        const cz = plot.z + SQUARE * roll();
        const lots = 1 + Math.floor(roll() * (kind.cluster?.[0] ?? 1));
        const luck = roll();
        // Along a border the two sides are mixed, more and more thinly.
        if (
          corners.size > 1 &&
          !lives(kind, homeAt(cx + 22 * (roll() - 0.5), cz + 22 * (roll() - 0.5)))
        )
          continue;
        let below = top;
        if (layered && kind.under && (stance === 'roof' || roll() < 0.6))
          below = (world.heightAt(cx, cz, top) ?? Infinity) - LEVEL;
        const first = this.look(world, cx, cz, normal, below, sea);
        if (!first || luck > kind.chance(first) || (area && luck > belongs(area, cx, cz))) continue;
        const [own, spread] = [roll(), kind.cluster?.[1] ?? 0];
        for (let i = 0; i < lots; i++) {
          const angle = roll() * Math.PI * 2;
          const far = i ? spread * Math.sqrt(roll()) : 0;
          const [lot, wide, yaw, tilt] = [roll(), roll(), roll(), roll()];
          const [x, z] = [cx + Math.cos(angle) * far, cz + Math.sin(angle) * far];
          // The rest of a cluster is on the same level as the first of it.
          const level = below === top ? top : first.y + sea + 1.2;
          const spot = i ? this.look(world, x, z, normal, level, sea) : first;
          if (!spot || (i && kind.chance(spot) < 0.08)) continue;
          // Reeds stand in fresh water, and stones lie in it. Nothing else does.
          const wades = plot.under || kind.stone || kind.name === 'reed' || stance === 'afloat';
          if (!wades && spot.y < (stillWater(x, z) ?? -Infinity) + 0.04) continue;
          const floor = spot.y + sea;
          at.set(x, floor, z);
          // One large one, and smaller ones around it.
          let tall = heightFor(kind, i ? lot * 0.6 * own : own, spot.y);
          if (stance === 'roof') {
            const roof = physics.raycast([x, floor + 1, z], [0, 1, 0], plot.under ? 140 : 22, [
              'terrain',
            ]);
            if (!roof || roof.normal[1] > -0.4) continue;
            at.y = roof.point[1];
            tall = Math.min(tall, at.y - Math.max(sea, floor) - HEADROOM);
            if (tall < kind.size[0]) continue;
          } else if (stance === 'wall') {
            const up = floor + 0.8 + (kind.climb ?? 10) * tilt * tilt;
            const way: Vec3 = [Math.cos(yaw * 6.283), 0, Math.sin(yaw * 6.283)];
            const rock = physics.raycast([x, up, z], way, 5, ['terrain']);
            if (!rock || Math.abs(rock.normal[1]) > 0.55) continue;
            if (kind.sea ? rock.point[1] > sea - 30 : rock.point[1] < sea + 1.2) continue;
            at.set(...rock.point);
            normal.set(...rock.normal);
          } else if (stance === 'afloat') {
            const level = stillWater(x, z);
            if (level === null || spot.y > level - 0.14) continue;
            at.y = level + 0.015;
          } else if (below !== top) {
            const roof = physics.raycast([x, floor + 0.2, z], [0, 1, 0], tall, ['terrain']);
            if (roof) tall = roof.distance * 0.8;
            if (tall < kind.size[0]) continue;
          }
          const girth = tall * mix(kind.girth?.[0] ?? 1, kind.girth?.[1] ?? 1, wide);
          const solid = kind.solid && tall >= kind.solid.from;
          const bulk = solid ? girth * Math.max(kind.solid.half[0], kind.solid.half[2]) : 0;
          if (openings.room(x, z) < kind.clear * Math.min(1, 0.4 + tall / 2) + bulk) continue;
          if (taken.some((t) => Math.hypot(t.x - x, t.z - z) < t.r + bulk * 0.6)) continue;
          const high = Math.min(tall, 7);
          if (stance !== 'wall' && stance !== 'roof' && covered(x, floor, z, high)) continue;
          if (
            (kind.tall || solid) &&
            [0, 1, 2, 3].some((q) =>
              covered(
                x + Math.cos(q * 1.571) * Math.max(0.5, bulk * 1.2),
                floor,
                z + Math.sin(q * 1.571) * Math.max(0.5, bulk * 1.2),
                high,
              ),
            )
          )
            continue;
          lowest = Math.min(lowest, floor, at.y);
          highest = Math.max(highest, at.y, at.y + (stance === 'roof' ? 0 : tall));
          const heading = kind.across
            ? 0.5 + 0.7 * (yaw - 0.5) + (yaw > 0.5 ? Math.PI : 0)
            : kind.lee
              ? Math.atan2(-lee[1], lee[0]) + 0.6 * (yaw - 0.5)
              : kind.faces
                ? Math.atan2(z - heart[2], heart[0] - x) + 0.7 * (yaw - 0.5)
                : yaw * Math.PI * 2;
          if (stance === 'roof' || stance === 'afloat') turn.setFromAxisAngle(upright, heading);
          else if (stance === 'hang' || stance === 'wall') {
            // Down the rock, also where it leans out over whoever looks at it.
            down.set(0, -1, 0).addScaledVector(normal, normal.y);
            if (down.lengthSq() < 1e-6) down.set(1, 0, 0);
            down.normalize();
            side.crossVectors(normal, down).normalize();
            matrix.makeBasis(side, normal, down);
            turn.setFromRotationMatrix(matrix);
          } else {
            spin.setFromAxisAngle(upright, heading);
            // Stone sits into the slope a little. What grows only leans with it.
            const lean =
              stance === 'ground'
                ? 1
                : kind.stone
                  ? 0.45
                  : kind.tall
                    ? 0.1
                    : mix(0.85, 0.16, smooth(spot.up, 0.4, 0.8));
            down.copy(upright).lerp(normal, lean).normalize();
            if (stance !== 'ground')
              down.x += (tilt - 0.5) * (kind.stone ? 0.22 : kind.tall ? 0.08 : 0.2);
            turn.setFromUnitVectors(upright, down.normalize()).multiply(spin);
          }
          // Uphill of the middle a wide foot would hang in the air, so sink it by the fall across it.
          const slope = Math.sqrt(Math.max(0, 1 - spot.up * spot.up)) / Math.max(0.3, spot.up);
          const sunk = !stance || stance === 'up' ? slope * girth : 0;
          at.y -= Math.min(
            tall * 0.3,
            sunk * (kind.stone ? 0.24 : (kind.shade ?? 0) * 0.22 + 0.03),
          );
          size.set(girth, tall, girth);
          if (stance === 'ground' && !solid) size.y = Math.min(tall, 0.8);
          matrix.compose(at, turn, size);
          const row = matrix.toArray();
          rows.push(row);
          if (solid) {
            const [hx, hy, hz] = kind.solid.half;
            taken.push({ x, z, r: girth * Math.max(hx, hz) });
            firm.add(row);
            const shape: ColliderDesc = {
              group: 'static',
              shape: { kind: 'box', halfExtents: [girth * hx, tall * hy, girth * hz] },
              position: [at.x, at.y + tall * hy * 0.96, at.z],
              turn: heading,
            };
            const handle = physics.addCollider(shape);
            plot.solids.push({ kind: k, x, z, girth, shape, handle });
          }
          const shade = (kind.shade ?? 0) * girth;
          if (shade > 0.16) {
            spin.setFromUnitVectors(upright, normal);
            at.set(x, floor, z).addScaledVector(normal, 0.035);
            size.set(shade, 1, shade);
            matrix.compose(at, spin, size);
            soft.push(...matrix.elements);
          }
          const halo = (kind.halo ?? 0) * girth;
          if (halo > 0.3) {
            spin.setFromUnitVectors(upright, normal);
            at.set(x, floor, z).addScaledVector(normal, 0.05);
            size.set(halo, 1, halo);
            bright.push(...matrix.compose(at, spin, size).elements);
            tones.push(...tone.setHex(kind.glow ?? 0xffffff).toArray());
          }
        }
      }
      if (rows.length) {
        // Shuffled, so that any share of them from the front is spread over the whole square.
        for (let i = rows.length - 1; i > 0; i--) {
          const j = Math.floor(roll() * (i + 1));
          const [a, b] = [rows[i], rows[j]];
          if (a && b) [rows[i], rows[j]] = [b, a];
        }
        // What is solid comes first, so that thinning never leaves something there unseen.
        rows.sort((a, b) => Number(firm.has(b)) - Number(firm.has(a)));
        grown[k] = new Float32Array(rows.flat());
      }
    }
    [plot.low, plot.high] = [lowest, highest];
    if (lowest === Infinity) [lowest, highest] = [0, 0];
    plot.middle.y = (lowest + highest) / 2;
    plot.radius = Math.hypot(SQUARE * 0.71 + 2, (highest - lowest) / 2 + 1);
    // The dark and the light under them come after all the kinds.
    this.beds.forEach((bed, k) => {
      if (k >= kinds.length || grown[k] !== (plot.grown?.[k] ?? null)) bed.stale = true;
    });
    plot.grown = grown;
    plot.hollows = soft.length ? new Float32Array(soft) : null;
    plot.halos = bright.length ? new Float32Array(bright) : null;
    plot.lights = tones.length ? new Float32Array(tones) : null;
    this.clearRooms(plot);
  }

  /** What the ground is like here. Writes which way it faces into `normal`. */
  private look(
    world: GameServices['world'],
    x: number,
    z: number,
    normal: Vector3,
    below: number,
    sea: number,
  ): Spot | null {
    if (x <= FIELD.minX || x >= FIELD.maxX || z <= FIELD.minZ || z >= FIELD.maxZ) return null;
    const ground = world.groundAt?.(x, z, below);
    if (!ground) return null;
    const { up, toward, kind, damp, open } = ground;
    const y = ground.y - sea;
    normal.set(toward[0], up, toward[1]);
    return {
      x,
      y,
      z,
      up,
      ground: kind,
      damp,
      open,
      broad: drift(x, z, 46, 3),
      patch: drift(x, z, 19, 11),
      tuft: drift(x, z, 7, 29),
      rise: () => {
        let high = y;
        for (let i = 0; i < 6; i++) {
          const [a, far] = [i * 1.047, i % 2 ? 3.2 : 6.4];
          const next = world.heightAt(x + far * Math.cos(a), z + far * Math.sin(a), below);
          if (next !== null) high = Math.max(high, next - sea);
        }
        return high - y;
      },
    };
  }

  /** Leave out whatever would come up through the floor of a room, and let nobody walk into it. */
  private clearRooms(plot: Plot): void {
    const { built, services } = this;
    const beside = built.filter((room) => isBeside(plot, room));
    const all = plot.grown ?? [];
    const inside = (x: number, z: number, wide: number) =>
      beside.some(
        ({ position, size }) =>
          Math.hypot(position[0] - x, position[2] - z) <
          size * 1.32 + 0.4 + Math.min(1, wide * 0.4),
      );
    plot.firm = kinds.map(() => 0);
    for (const solid of plot.solids) {
      const stands = !inside(solid.x, solid.z, solid.girth);
      if (stands) plot.firm[solid.kind] = (plot.firm[solid.kind] ?? 0) + 1;
      if (stands) solid.handle ??= services?.physics.addCollider(solid.shape) ?? null;
      else if (solid.handle) {
        services?.physics.removeCollider(solid.handle);
        solid.handle = null;
      }
    }
    if (!beside.length) {
      plot.shown = all;
      return;
    }
    plot.shown = all.map((rows) => {
      if (!rows) return null;
      const kept: number[] = [];
      for (let i = 0; i < rows.length; i += 16) {
        const [x, z] = [rows[i + 12] ?? 0, rows[i + 14] ?? 0];
        const wide = Math.hypot(rows[i] ?? 0, rows[i + 1] ?? 0, rows[i + 2] ?? 0);
        if (!inside(x, z, wide)) kept.push(...rows.subarray(i, i + 16));
      }
      return kept.length ? new Float32Array(kept) : null;
    });
  }

  private watchRooms(): void {
    const built = this.options.built();
    const keyOf = ({ position, size }: Built) =>
      `${position[0].toFixed(1)},${position[2].toFixed(1)},${size.toFixed(1)}`;
    if (built.length === this.rooms.size && built.every((room) => this.rooms.has(keyOf(room))))
      return;
    const before = this.rooms;
    this.built = built.map(({ position, size }) => ({ position: [...position], size }));
    this.rooms = new Map(this.built.map((room) => [keyOf(room), room]));
    // Only the squares beside one that came or went.
    const changed = [
      ...[...before].filter(([key]) => !this.rooms.has(key)),
      ...[...this.rooms].filter(([key]) => !before.has(key)),
    ].map(([, room]) => room);
    for (const plot of this.plots)
      if (plot.grown && changed.some((room) => isBeside(plot, room))) this.clearRooms(plot);
    this.stale = true;
  }

  /** The tops of all that stand near a place, of the kinds that are asked for. */
  tops(names: readonly string[], [x, z]: readonly [number, number], metres: number): Vec3[] {
    const found: Vec3[] = [];
    const wanted = [...kinds.keys()].filter((k) => names.includes(kinds[k]?.name ?? ''));
    for (const { middle, shown } of this.plots) {
      if (Math.hypot(middle.x - x, middle.z - z) > metres + SQUARE * 0.71) continue;
      for (const k of wanted) {
        const rows = shown[k];
        if (!rows) continue;
        for (let i = 0; i < rows.length; i += 16) {
          const [px = 0, py = 0, pz = 0] = rows.subarray(i + 12, i + 15);
          if (Math.hypot(px - x, pz - z) > metres) continue;
          const [ux = 0, uy = 0, uz = 0] = rows.subarray(i + 4, i + 7);
          found.push([px + ux * 0.9, py + uy * 0.9, pz + uz * 0.9]);
        }
      }
    }
    return found;
  }

  update(dt: number): void {
    const { services, all, options } = this;
    if (!services) return;
    const { camera } = services.render;
    const { sky, clock } = services;
    const still = options.still();
    if (!clock.paused) all.growTime.value = (all.growTime.value + dt * (still ? 0.25 : 1)) % 3600;
    const wind = sky?.wind ?? 0.3;
    const [wx, wz] = sky?.drift ?? [0.7, 0.7];
    all.growWind.value.set(
      wx,
      wz,
      (still ? 0.05 : 0.09) + (still ? 0.06 : 0.42) * wind,
      still ? 0.12 : 0.62,
    );
    all.growBy.value.set(camera.position.x, camera.position.y - 1.6, camera.position.z);
    const under = options.under?.();
    if (under) all.growUnder.value.set(...under.at, under.heading);
    else all.growUnder.value.y = -999;
    const day = sky?.daylight ?? 1;
    const inside = options.hollow?.inside() ?? false;
    if (inside !== this.inside) {
      this.inside = inside;
      this.stale = true;
      // The nearest squares are other ones now.
      this.sorted.x = Infinity;
    }
    all.growSea.value = inside ? (options.hollow?.sea ?? 0) : 0;
    // No plant in there has ever known an hour. What shines there always does.
    const dark = inside ? 0 : 1 - smooth(day, 0.03, 0.42);
    all.growDark.value = dark;
    all.growSun.value = inside ? 0.7 : clamp(day);
    this.watchRooms();
    // Keep up with somebody moving fast, and otherwise cost next to nothing.
    // Growth close by is missed at once. The rest can take its time.
    const [large, small] = [this.large, this.rest].map(({ plots, asked }) => {
      const plot = plots[plots.length - 1 - asked];
      return plot ? Math.hypot(plot.x - camera.position.x, plot.z - camera.position.z) : Infinity;
    }) as [number, number];
    const urgent = Math.min(large, small) < 90;
    // One thing at a time: what is far off can wait until what stands around is put together.
    if (urgent) this.plant(4);
    else if (!this.round) this.plantAtRest();
    camera.updateMatrixWorld();
    camera.getWorldDirection(this.way);
    const changed = this.gather();
    this.turn(changed);
  }

  /** Put together what stands around, a few kinds a frame. Returns whether any of it changed. */
  private gather(): boolean {
    const { services, beds, lastAt, settledAt } = this;
    if (!services) return false;
    const { position } = services.render.camera;
    this.since++;
    if (this.stale) {
      this.round = null;
      for (const bed of beds) bed.stale = true;
    }
    if (!this.round) {
      const walked = !(lastAt.distanceToSquared(position) < STEP * STEP);
      if (walked || this.stale || this.since >= this.patience) {
        this.round = {
          from: position.clone(),
          seen: this.squares(position),
          beds: walked ? [...beds] : beds.filter(({ stale }) => stale),
        };
        if (walked) lastAt.copy(position);
        this.since = 0;
        this.patience = Infinity;
      }
    }
    const { round } = this;
    if (!round) return false;
    // What was put together longest ago is good for this many metres.
    const late = this.stale || !(settledAt.distanceToSquared(position) < (SLACK - 0.5) ** 2);
    const until = performance.now() + PACE_MS;
    do {
      const bed = round.beds.pop();
      if (!bed) break;
      this.arrange(bed, round);
    } while (late || performance.now() < until);
    if (!round.beds.length) {
      this.round = null;
      settledAt.copy(lastAt);
    }
    this.stale = false;
    return true;
  }

  /** Every square with something on it, the nearest first. */
  private squares(from: Vector3): Round['seen'] {
    const seen: { plot: Plot; metres: number }[] = [];
    for (const plot of this.plots) {
      if (!plot.grown || plot.under !== this.inside) continue;
      const metres = Math.hypot(plot.middle.x - from.x, plot.middle.z - from.z);
      if (metres < 460) seen.push({ plot, metres });
    }
    return seen.sort((a, b) => a.metres - b.metres);
  }

  /** Sort out one kind: the near ones into a list of their own, and the rest by the way they lie. */
  private arrange(bed: Bed, { from, seen }: Round): void {
    const [share, further] = PRESETS[this.preset];
    const { plain, span } = bed;
    const near = Math.max(RIM, bed.near * further);
    const ends = bed.reach * further;
    const corner = SQUARE * 0.71;
    bed.stale = false;
    bed.held = 0;
    plain.begin();
    for (const { plot, metres } of seen) {
      if (metres > ends + corner) break;
      const rows = bed.rows(plot);
      if (!rows) continue;
      const tones = bed.tones?.(plot) ?? null;
      const count = Math.max(
        bed.firm?.(plot) ?? 0,
        Math.ceil((rows.length / 16) * (bed.whole ? 1 : share)),
      );
      if (metres >= near + corner && metres <= ends * seenFor(0) - corner) {
        const { x, z } = plot.middle;
        const reach = corner + LEAN + SLACK;
        const wide = reach < metres ? Math.asin(reach / metres) : Math.PI;
        plain.take(rows, tones, 0, count, bearing(x - from.x, z - from.z), wide);
        continue;
      }
      // The edge between the two shapes runs through this square, or the end of all of it.
      for (let i = 0; i < count; i++) {
        const at = 16 * i;
        const x = rows[at + 12] ?? 0,
          z = rows[at + 14] ?? 0;
        const dx = x - from.x,
          dz = z - from.z;
        const off = Math.sqrt(dx * dx + dz * dz);
        // Working out the lot of each takes longer than all the rest.
        if (off > ends * seenFor(1) + SLACK) continue;
        if (off > ends * seenFor(0) + SLACK && off > ends * seenFor(lotOf(x, z)) + SLACK) continue;
        if (off < near) {
          this.keep(bed, rows, tones, i);
          continue;
        }
        const size = Math.sqrt(Math.max(squared(rows, at), squared(rows, at + 4)));
        const reach = span * size + SLACK;
        const wide = reach < off ? Math.asin(reach / off) : Math.PI;
        plain.take(rows, tones, i, 1, bearing(dx, dz), wide);
      }
    }
    plain.settle();
  }

  private keep(bed: Bed, rows: Float32Array, tones: Float32Array | null, i: number): void {
    const to = bed.held++;
    if (bed.close.length < bed.held * 16) {
      const room = Math.max(64, to * 2);
      const [close, colours] = [bed.close, bed.closeTones];
      bed.close = new Float32Array(room * 16);
      bed.close.set(close);
      if (bed.tones) {
        bed.closeTones = new Float32Array(room * 3);
        bed.closeTones.set(colours);
      }
    }
    for (let j = 0; j < 16; j++) bed.close[to * 16 + j] = rows[i * 16 + j] ?? 0;
    if (tones) for (let j = 0; j < 3; j++) bed.closeTones[to * 3 + j] = tones[i * 3 + j] ?? 0;
  }

  /** Follow the view. Only the near ones, which are few, have to be copied out for that. */
  private turn(changed: boolean): void {
    const { services, frustum, view, pickedAt, way } = this;
    if (!services) return;
    const { camera } = services.render;
    const { position } = camera;
    wedgeOf(camera, this.wedge);
    // By day there is nothing to see of these.
    const lit = this.all.growDark.value > 0.01 || position.y < 2;
    for (const bed of this.beds) {
      const { plain, near } = bed;
      plain.aim(this.wedge);
      if (bed === this.halos && !lit) plain.visible = false;
      plain.boundingSphere?.center.copy(position).addScaledVector(way, near * 1.4);
    }
    if (this.halos && !lit) this.halos.full.visible = false;
    if (
      !changed &&
      pickedAt.distanceToSquared(position) < 1.4 &&
      this.lastWay.dot(way) > 0.9986 &&
      this.wasLit === lit
    )
      return;
    this.wasLit = lit;
    pickedAt.copy(position);
    this.lastWay.copy(way);
    frustum.setFromProjectionMatrix(
      view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    );
    // The two sides of the view. Whatever is behind lies outside both. A tree above them can still be seen in the water.
    const [left, right] = frustum.planes;
    if (!left || !right) return;
    const { x: ax, y: ay, z: az } = left.normal;
    const { x: bx, y: by, z: bz } = right.normal;
    const [ad, bd] = [left.constant, right.constant];
    for (const { full, span, close, closeTones, held } of this.beds) {
      const into = full.instanceMatrix.array;
      const most = full.instanceMatrix.count;
      const paint = full.instanceColor?.array;
      let count = 0;
      for (let i = 0; i < held && count < most; i++) {
        const at = 16 * i;
        const x = close[at + 12] ?? 0,
          y = close[at + 13] ?? 0,
          z = close[at + 14] ?? 0;
        const off = Math.hypot(x - position.x, z - position.z);
        // Wide enough that nothing is missed before the next time this is asked.
        const give =
          -span * Math.sqrt(Math.max(squared(close, at), squared(close, at + 4))) -
          1.8 -
          off * 0.06;
        if (ax * x + ay * y + az * z + ad < give || bx * x + by * y + bz * z + bd < give) continue;
        const to = 16 * count;
        for (let j = 0; j < 16; j++) into[to + j] = close[at + j] ?? 0;
        if (paint) for (let j = 0; j < 3; j++) paint[3 * count + j] = closeTones[3 * i + j] ?? 0;
        count++;
      }
      Scenery.show(full, count);
    }
    if (this.halos && !lit) this.halos.full.visible = false;
  }
  private wasLit = false;

  private static show(mesh: InstancedMesh, count: number): void {
    mesh.count = count;
    mesh.visible = count > 0;
    if (!count) return;
    const { instanceMatrix, instanceColor } = mesh;
    instanceMatrix.clearUpdateRanges();
    instanceMatrix.addUpdateRange(0, count * 16);
    instanceMatrix.needsUpdate = true;
    if (instanceColor) instanceColor.needsUpdate = true;
  }

  dispose(): void {
    const { services } = this;
    if (this.resting) cancelIdleCallback(this.resting);
    this.off.splice(0).forEach((off) => {
      off();
    });
    if (!services) return;
    for (const plot of this.plots)
      for (const { handle } of plot.solids.splice(0))
        if (handle) services.physics.removeCollider(handle);
    for (const { full, plain, material } of this.beds.splice(0)) {
      for (const mesh of [full, plain]) {
        services.render.remove(mesh);
        mesh.geometry.dispose();
        mesh.dispose();
      }
      material.dispose();
    }
    this.halos = null;
    this.services = null;
  }
}
