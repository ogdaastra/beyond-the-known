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
  type ColliderHandle,
  type CreatureHabit,
  type GameServices,
  type GameSystem,
  type QualityPreset,
  type Sway,
  type Unsubscribe,
  type Vec3,
} from '../contracts';
import { Around, bearing, wedgeOf, type Wedge } from './around';
import { clamp, dice, mix, smooth } from './growth';
import { heightFor, kinds, pageOf, type Kind, type Spot } from './kinds';
import {
  Openings,
  belongs,
  drift,
  lee,
  reaches,
  roomIn,
  stillWater,
  type Ball,
  type Clear,
} from './places';
import { createRest } from '../core/rest';
import { drawn, drawnFrom } from '../core/fewer';
import { fewerLater } from '../core/fewer-later';
import { triangles } from '../core/simplify';
import { shellOf, stood } from '../core/shell';
import { lotOf, poolSkin, seenFor, shared, skin, swayOf } from './skin';
import { pools } from './stone-forms';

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
/** Metres within which what is hard is solid too, and how far off that ends again. */
const [FIRM, SOFT] = [40, 56];
/** Metres to the middle of a square whose stones cannot wait, and milliseconds in a frame for the rest. */
const AT_ONCE = 24;
const FIRM_MS = 0.4;
/** Metres to go before looking again at what has to be solid. */
const PACE = 4;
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
/** Metres by which any of it moves up or down. */
const SWAY = 0.4;
/** Nothing reaches further than this out of its own square, in metres. */
const WIDEST = 24;
/** Metres to walk before asking again which squares are the nearest. */
const STRIDE = 8;
const HOLLOW_REACH = 44;
/** What grows on something built stays small, so its full shape is not needed from as far off. */
const SMALLER = 0.4;
/** Metres round something built from which plants can find their way to it. */
const ABOUT = 72;
/** This near to a way into a place under the land, it is planted already. */
const AHEAD = 130;
/** Nothing hangs lower than this over a floor, so that nobody has to walk through it. */
const HEADROOM = 2.2;
/** Metres over the ground that a room can reach. What grows higher than that has space over it. */
const ROOF = 6;
/** How far the shapes from fewer triangles stray, as shares of the height of a plant. */
const STRAYS = [0.0035, 0.007, 0.015, 0.03, 0.065, 0.14] as const;
/** Pixels that a shape may stray without anybody seeing it. */
const UNSEEN = 0.7;
/** Triangles that have to be saved for some of a kind to be drawn by themselves. */
const SAVING = 1500;
/** Lines of a picture whose size is not known. */
const LINES = 1080;
/** Out of view. */
const UNPICKED = 255;
/** Room in the list of a simpler shape at first. It grows. */
const FEW = 32;
/** The shares of its height for which it is known how far to its sides a shape reaches. */
const BANDS = 12;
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
  lies_in_wait: 0.75,
  guards_heat: 0.5,
  stands_in_ooze: 0.4,
  rears_up: 0.6,
  keeps_behind: 1,
  does_impressions: 1,
  carries_its_young: 1,
};

/** The square of how long one row of three is. */
const squared = (rows: Float32Array, at: number) =>
  (rows[at] ?? 0) ** 2 + (rows[at + 1] ?? 0) ** 2 + (rows[at + 2] ?? 0) ** 2;

/** The length of the longest row of three. */
const sizeOf = (rows: Float32Array, at: number) =>
  Math.sqrt(Math.max(squared(rows, at), squared(rows, at + 4), squared(rows, at + 8)));

interface Heights {
  readonly count: number;
  readonly low: number;
  readonly high: number;
  /** The same rows, from the largest to the smallest, and how large each of them is. */
  readonly rows: Float32Array;
  readonly sizes: Float32Array;
  readonly tones: Float32Array | null;
}
const heights = new WeakMap<Float32Array, Heights>();
/** Between which heights the first so many of these stand, and how large they are. */
function heightsOf(rows: Float32Array, count: number, tones: Float32Array | null): Heights {
  const known = heights.get(rows);
  if (known?.count === count) return known;
  let [low, high] = [Infinity, -Infinity];
  const own = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const y = rows[16 * i + 13] ?? 0;
    low = Math.min(low, y);
    high = Math.max(high, y);
    own[i] = sizeOf(rows, 16 * i);
  }
  const order = Uint32Array.from(own.keys()).sort((a, b) => (own[b] ?? 0) - (own[a] ?? 0));
  const sorted = (list: Float32Array, each: number) => {
    const into = new Float32Array(count * each);
    order.forEach((i, to) => {
      into.set(list.subarray(each * i, each * (i + 1)), each * to);
    });
    return into;
  };
  const found = {
    count,
    low,
    high,
    rows: sorted(rows, 16),
    sizes: own.sort().reverse(),
    tones: tones && sorted(tones, 3),
  };
  heights.set(rows, found);
  return found;
}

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

/** Some of a kind that lie the same way and can be drawn from the same shape. */
interface Run {
  readonly rows: Float32Array;
  readonly tones: Float32Array | null;
  readonly first: number;
  readonly count: number;
  readonly angle: number;
  readonly wide: number;
  readonly foot: number;
  readonly head: number;
  readonly near: number;
  readonly look: number;
}

/** The size up to which one can have this shape at so many metres. `scale` as in `lookFor`. */
const sizeFor = (looks: readonly Look<unknown>[], look: number, metres: number, scale: number) => {
  const error = looks[look]?.error;
  return error ? (UNSEEN * Math.max(0, metres)) / (scale * error) : 0;
};

/**
 * The shape from the fewest triangles that strays from the real one by less than can be seen.
 * `scale` is the height in pixels of one metre at one metre.
 */
function lookFor(
  looks: readonly Look<unknown>[],
  size: number,
  metres: number,
  scale: number,
): number {
  let look = 0;
  while (look + 1 < looks.length && size <= sizeFor(looks, look + 1, metres, scale)) look++;
  return look;
}

/** In which shape to draw what could have each of them: a few of one join those with a finer one. */
function worthwhile(looks: readonly Look<unknown>[], counts: readonly number[]): number[] {
  const into = looks.map((_, look) => look);
  let kept = 0;
  for (let look = 1; look < looks.length; look++) {
    const saved = (looks[kept]?.triangles ?? 0) - (looks[look]?.triangles ?? 0);
    if ((counts[look] ?? 0) * saved < SAVING) {
      into[look] = kept;
      continue;
    }
    kept = look;
  }
  return into;
}

interface Plot {
  readonly x: number;
  readonly z: number;
  /** What it lies in, if that is under the land. */
  readonly place: Hollow | null;
  /** It stands on something that was built, where a lot of small ones are close together. */
  readonly built?: true;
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
  readonly taken: {
    readonly x: number;
    readonly z: number;
    readonly r: number;
    /** Hangs from the roof, so there is still room under it. */
    readonly hung: boolean;
  }[];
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
  readonly girth: number;
  /** How it stands. */
  readonly pose: Matrix4;
  /** Nothing was built over it. */
  stands: boolean;
  /** Its hard parts, while somebody is near enough to walk into them. */
  handles: ColliderHandle[];
}

/** A shape in which some of a kind are drawn. */
interface Look<M> {
  readonly mesh: M;
  /** How far it strays from the finest, as a share of its size. */
  readonly error: number;
  readonly triangles: number;
}

type Looks<M> = [Look<M>, ...Look<M>[]];

/** One kind of thing, all around the player: the near ones, and the rest. */
interface Bed {
  readonly material: Material;
  /**
   * The full shape, for the near ones that are in view, and after it the same from fewer and fewer
   * triangles, for those that look so small that nobody can tell.
   */
  readonly full: Looks<InstancedMesh<BufferGeometry, Material>>;
  /** The plain shape, for all the others, whichever way they lie, and the same after it. */
  readonly plain: Looks<Around>;
  /** How far its shape reaches from its foot, as a share of its size. */
  readonly span: number;
  /** The same to its sides only, which is less for whatever is long and thin. */
  readonly across: number;
  /** How far it may reach below its foot, as a share of its size. */
  readonly falls: number;
  /** The same for as much of it as stands under each share of its height, from the ground up. */
  readonly girths: readonly number[];
  /** Whether it hangs straight down, so that it never reaches further to a side than that. */
  readonly hangs: boolean;
  /** Metres past the corner of a square that one standing in it can reach. */
  readonly lean: number;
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
  /** Have both shapes drawn from fewer triangles, once there is anything of this kind to be seen. */
  simplify: (() => void) | null;
}

/** One kind in one square, as it is drawn: a matrix of 16 numbers for each. */
export interface Stand {
  readonly kind: Kind;
  readonly rows: Float32Array;
  readonly count: number;
  /** How far its shape reaches from its foot, as a share of its size. */
  readonly span: number;
  readonly form: BufferGeometry;
  readonly material: Material;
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
  /** People live in it, so not even a leaf may reach in through a wall. */
  readonly lived?: true;
}

/** A place under the land, or under the bed of the sea. There can be several, one below the other. */
export interface Hollow {
  /** What the kinds that live in it know it by. */
  readonly id: string;
  readonly field: typeof FIELD;
  /** Whether it has any floor about here. Left out, it has some all over its field. */
  covers?(x: number, z: number): boolean;
  /** Level of the sea in it, and one that all of its floors are below. */
  readonly sea: number;
  readonly top: number;
  /** One that all of its floors are above. What is below that is another place. */
  readonly foot?: number;
  /** Water so salt that it lies in the hollows of the floor. Nothing grows in it. */
  readonly brine?: number;
  /** What everything in it grows towards. */
  readonly heart: Vec3;
  /** Seconds from one wave to the next of those that go out from the heart, if there are any. */
  readonly beat?: number;
  /** Light that thin leaves pass on, and how much the water swings. 1 is a bright day by the coast. */
  readonly sun: number;
  readonly swing?: number;
  /** How much there is of what everything in it lives on, from 0 to 1: warmth, or sand that falls. */
  riches?(x: number, z: number): number;
  /** Metres to the nearest edge of that brine, below 0 inside it. */
  brim?(x: number, z: number): number;
  /** Metres to the middle of the nearest crack in the floor, or of a track that is worn into it. */
  seam?(x: number, z: number): number;
  /** Where something eats the ends of what hangs from the roof: the level it gets up to. */
  browsed?(x: number, z: number): number | null;
  /** What nothing may grow into: gas under the roof, and the way of something large. */
  readonly free?: readonly Ball[];
  /** Where somebody comes in. It is planted before they do. */
  readonly doors?: readonly Vec3[];
  /** Whether a place is in it. */
  within(at: Vec3): boolean;
  /** Whether the player is. Nothing of the open land can be seen from there. */
  inside(): boolean;
}

/** The same for all that lies in the open. */
const OPEN: Pick<Hollow, 'sea' | 'top' | 'foot' | 'brine' | 'free'> = { sea: 0, top: Infinity };

/** What a kind is like, for whoever wants to grow it on something that was built. */
export interface Lodger {
  readonly stance: Kind['stance'];
  /** Width as a share of height, from the narrowest to the widest. */
  readonly girth: readonly [number, number];
  /** Its plain shape, one high. */
  readonly form: BufferGeometry;
  /** Triangles of the full one. */
  readonly weight: number;
}

const isBeside = ({ middle }: Plot, { position: [x, , z], size }: Built) =>
  Math.hypot(x - middle.x, z - middle.z) < size * 1.5 + SQUARE;

/** 1 for both leaves a kind as it is everywhere else. */
export interface Favour {
  readonly chance: number;
  readonly tall: number;
}
const AS_EVER: Favour = { chance: 1, tall: 1 };
const NOWHERE: Favour = { chance: 0, tall: 1 };

export interface SceneryOptions {
  /** Finds, wreckage and landings that have to be left open. */
  readonly open: readonly Clear[];
  readonly built: () => readonly Built[];
  readonly still: () => boolean;
  /** The region that a place on the open land is in. */
  readonly regionAt?: (x: number, z: number) => string | undefined;
  /**
   * How much more or less of a sea plant a place on the open sea bed has, and how tall it gets.
   * `open` is 1 under the whole sea and 0 deep in a cave.
   */
  readonly favour?: (kind: string, x: number, z: number, open: number) => Favour | undefined;
  /** The land under the land. Each of these is planted by itself, and drawn only from inside it. */
  readonly hollows?: readonly Hollow[];
  /** Something on wheels near the player, which presses flat whatever is under it. */
  readonly under?: () => { readonly at: Vec3; readonly heading: number } | null;
  /** Puts the coast's own stone on a material. */
  readonly stone?: (material: MeshLambertMaterial) => void;
}

/** Slants the foot of something to the ground that it stands on, and leaves it as upright as it is. */
function follow(row: number[], normal: Vector3, tall: number): void {
  const [ux = 0, uy = 1, uz = 0] = [4, 5, 6].map((i) => (row[i] ?? 0) / tall);
  const rise = Math.max(0.5, ux * normal.x + uy * normal.y + uz * normal.z);
  for (const i of [0, 8]) {
    const [x = 0, y = 0, z = 0] = row.slice(i, i + 3);
    const drop = -(x * normal.x + y * normal.y + z * normal.z) / rise;
    row[i] = x + ux * drop;
    row[i + 1] = y + uy * drop;
    row[i + 2] = z + uz * drop;
  }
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
  /** Everything has to be put together again, at once. */
  private stale = true;
  /** The one that the player is in, and the ways into others that they are close to. */
  private inside: Hollow | null = null;
  private ahead: readonly { readonly place: Hollow; readonly door: Vec3; readonly left: number }[] =
    [];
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
          ? (grounds ?? []).map(({ at: [x, y, z], radius }) => ({
              at: [x, z] as const,
              y,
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
        [],
        material,
        kind.most,
        kind.mirrored ?? false,
        {
          near: kind.near,
          reach: kind.reach,
          whole: kind.tall ?? false,
          widest: kind.stance === 'roof' ? kind.size[1] * (kind.girth?.[1] ?? 1) : 0,
          rows: ({ shown }) => shown[k],
          firm: ({ firm }) => firm[k] ?? 0,
        },
      );
    });
    const flat = (name: string, light: boolean, own: Pick<Bed, 'rows' | 'tones'>) => {
      const [shape, ...simpler] = pools(light ? [1, 1, 1] : [0.02, 0.02, 0.04], light ? 0.34 : 0.6);
      const skin = poolSkin(this.all, HOLLOW_REACH, light);
      return this.lay(name, [shape.shape, shape.shape], simpler, skin, 400, false, {
        near: 0,
        reach: HOLLOW_REACH,
        whole: true,
        widest: 0,
        ...own,
      });
    };
    flat('scenery-hollows', false, { rows: ({ hollows }) => hollows });
    this.halos = flat('scenery-halos', true, {
      rows: ({ halos }) => halos,
      tones: ({ lights }) => lights,
    });

    for (const place of [null, ...(this.options.hollows ?? [])]) {
      const { minX, maxX, minZ, maxZ } = place?.field ?? FIELD;
      for (let x = minX; x < maxX; x += SQUARE)
        for (let z = minZ; z < maxZ; z += SQUARE) {
          if (place?.covers?.(x + SQUARE / 2, z + SQUARE / 2) === false) continue;
          this.plots.push({
            x,
            z,
            place,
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
        }
    }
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
    simpler: readonly { readonly shape: BufferGeometry; readonly error: number }[],
    material: MeshLambertMaterial | MeshBasicMaterial,
    most: number,
    mirrored: boolean,
    {
      widest,
      ...own
    }: Pick<Bed, 'near' | 'reach' | 'whole' | 'rows' | 'tones' | 'firm'> & {
      /** The most that one of them measures across, in metres, if it is long and hangs. */
      readonly widest: number;
    },
  ): Bed {
    const many = (shape: BufferGeometry) => {
      const mesh = new InstancedMesh<BufferGeometry, Material>(shape, material, most);
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      if (own.tones)
        mesh.instanceColor = new InstancedBufferAttribute(new Float32Array(most * 3), 3).setUsage(
          DynamicDrawUsage,
        );
      return mesh;
    };
    const { render } = this.services ?? {};
    const show = <M extends InstancedMesh>(mesh: M, shape: BufferGeometry, error = 0): Look<M> => {
      const plain = mesh instanceof Around;
      mesh.name = name + (plain ? '-far' : '');
      mesh.frustumCulled = false;
      // What is near hides much of the rest, and what is hidden costs next to nothing.
      if (!plain || material.transparent) mesh.renderOrder = -1;
      // Only for its middle, which says when it is drawn.
      mesh.boundingSphere = new Sphere();
      mesh.count = 0;
      mesh.visible = false;
      if (render) {
        if (!mirrored) unmirrored(mesh, render.camera);
        render.add(mesh, 'world');
      }
      return { mesh, error, triangles: triangles(shape) };
    };
    const full: Bed['full'] = [show(many(form), form)];
    const plain: Bed['plain'] = [show(new Around(simple, material, most, !!own.tones), simple)];
    const more = (shape: BufferGeometry, error: number, far: boolean) => {
      if (far) plain.push(show(new Around(shape, material, FEW, !!own.tones), shape, error));
      else full.push(show(many(shape), shape, error));
    };
    for (const { shape, error } of simpler) more(shape, error, true);
    form.computeBoundingSphere();
    const { center, radius } = form.boundingSphere ?? new Sphere();
    const points = form.getAttribute('position');
    let [across, drop] = [0, 0];
    const girths = new Array<number>(BANDS).fill(0);
    for (let i = 0; i < points.count; i++) {
      const out = Math.hypot(points.getX(i), points.getZ(i));
      across = Math.max(across, out);
      drop = Math.max(drop, -points.getY(i));
      const band = Math.min(BANDS - 1, Math.max(0, Math.floor(points.getY(i) * BANDS)));
      for (let b = band; b < BANDS; b++) girths[b] = Math.max(girths[b] ?? 0, out);
    }
    const bed: Bed = {
      ...own,
      material,
      full,
      plain,
      span: 1.15 * (center.length() + radius),
      across,
      // Standing on a slope it reaches down as far as it is wide.
      falls: widest > 0 ? 1.15 * (center.length() + radius) + across : across + drop,
      girths,
      hangs: widest > 0,
      lean: Math.max(LEAN, across * widest),
      close: new Float32Array(0),
      closeTones: new Float32Array(0),
      held: 0,
      stale: true,
      simplify: material.transparent
        ? null
        : () => {
            for (const shape of new Set([form, simple])) {
              const known = drawn(shape);
              if (!known) continue;
              void fewerLater(known, STRAYS).then((found) => {
                if (!found.length || !this.beds.includes(bed)) return;
                for (const { index, error } of found)
                  more(drawnFrom(shape, index), error, shape === simple);
                bed.stale = true;
                this.patience = Math.min(this.patience, PATIENCE);
              });
            }
          },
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
    const range = (plot: Plot) => this.away(plot, from);
    if (Math.hypot(this.sorted.x - from.x, this.sorted.z - from.z) > STRIDE) {
      this.sorted.copy(from);
      for (const queue of [large, rest]) {
        // Most of the world is too far off to have its turn before the next time, in whatever order.
        const [later, soon]: [Plot[], { plot: Plot; far: number }[]] = [[], []];
        for (const plot of queue.plots) {
          const far = range(plot);
          if (far > queue.within + 2 * STRIDE) later.push(plot);
          else soon.push({ plot, far });
        }
        soon.sort((a, b) => b.far - a.far);
        queue.plots = later;
        for (const { plot } of soon) later.push(plot);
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
      const at = this.footing(services.world, plot);
      // Rock from side to side. Nothing will ever grow there.
      const solid =
        !at &&
        plot.place?.foot !== undefined &&
        services.world.heightAt(plot.middle.x, plot.middle.z) !== null;
      // Caves are measured with rays, so their rock has to be solid first.
      if (
        !solid &&
        !(
          at &&
          services.world.firmAt?.(at[0], at[2]) !== false &&
          services.physics.raycast([at[0], at[1] + 1, at[2]], [0, -1, 0], 2, ['terrain'])
        )
      ) {
        queue.asked++;
        continue;
      }
      queue.plots.splice(queue.plots.length - 1 - queue.asked, 1);
      if (solid) continue;
      this.growing = { plot, work: this.grow(services, plot, queue.small) };
      work();
      if (!queue.small) this.queueSmall(plot, range);
    }
  }

  /** Metres from here to a square: straight there, or through the nearest way into where it lies. */
  private away({ middle, place }: Plot, from: Vector3): number {
    if (place === this.inside) return Math.hypot(middle.x - from.x, middle.z - from.z);
    let least = Infinity;
    for (const { place: next, door, left } of this.ahead)
      if (next === place)
        least = Math.min(least, left + Math.hypot(middle.x - door[0], middle.z - door[2]));
    return least;
  }

  /** Some ground in a square, or null as long as there is none. */
  private footing(world: GameServices['world'], { x, z, middle, place }: Plot): Vec3 | null {
    const y = world.heightAt(middle.x, middle.z, place?.top);
    const foot = place?.foot;
    if (y !== null && !(foot !== undefined && y < foot)) return [middle.x, y, middle.z];
    // Beside the wall of a room there may be ground on one side only.
    if (foot !== undefined)
      for (let i = 0; i < 9; i++) {
        const [px, pz] = [
          x + SQUARE * (0.1 + 0.4 * (i % 3)),
          z + SQUARE * (0.1 + 0.4 * Math.floor(i / 3)),
        ];
        const floor = world.heightAt(px, pz, place?.top);
        if (floor !== null && floor >= foot) return [px, floor, pz];
      }
    return null;
  }

  /** Go on between two frames, where that holds nothing up. In the frame only if there was no time. */
  private readonly atRest = createRest(REST_MS, (spare) => {
    const until = performance.now() + spare;
    // Long before anybody comes near one, and one at a time.
    const [bare] = this.unshelled;
    if (bare !== undefined) this.shellFor(bare);
    const left = until - performance.now();
    if (left > 0) this.plant(left);
  });
  private plantAtRest(): void {
    if (!this.atRest.ask()) this.plant(1);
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
    const { hollows = [], regionAt } = this.options;
    const { place } = plot;
    /** Level of the sea here, the most that a floor can be at, and the least. */
    const { sea, top, heart, foot = -Infinity, free = [] } = place ?? { ...OPEN, heart: [0, 0, 0] };
    const beside = free.filter(
      ([x, , z, r]) => Math.hypot(x - plot.middle.x, z - plot.middle.z) < r + 2 * SQUARE,
    );
    const openings = new Openings(
      this.open.filter(({ at: [x, z], y, radius }) => {
        if (Math.hypot(x - plot.middle.x, z - plot.middle.z) > radius + 2 * SQUARE) return false;
        const spot: Vec3 | null = y === undefined ? null : [x, y + 1, z];
        return place
          ? spot !== null && place.within(spot)
          : !spot || !hollows.some((one) => one.within(spot));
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
      physics.raycast([x, y + tall + 0.4, z], [0, -1, 0], tall + 0.34, ['built']) !== null;
    // What sort of square this is, so that nothing is tried where it could never take.
    let [dry, wet, layered] = [false, false, false];
    let shallow = -Infinity;
    for (let i = 0; i < 25; i++) {
      const [x, z] = [plot.x + SQUARE * ((i % 5) / 4), plot.z + SQUARE * (Math.floor(i / 5) / 4)];
      const y = world.heightAt(x, z, top);
      if (y === null || y < foot) continue;
      if (y > sea - 0.4) dry = true;
      if (y < sea) wet = true;
      shallow = Math.max(shallow, y - sea);
      const floor = world.heightAt(x, z, y - LEVEL);
      // What lies under the land is another place, with squares of its own.
      if (floor === null || floor < foot) continue;
      if (!place && hollows.some((one) => one.within([x, floor + 1, z]))) continue;
      layered = true;
      if (floor > sea - 0.4) dry = true;
      if (floor < sea) wet = true;
    }
    const homeAt = (x: number, z: number) => (place ? place.id : regionAt?.(x, z));
    // One border runs through few squares. In all the others every spot has the same answer.
    const corners = new Set(
      [0, 1, 2, 3, 4].map((i) =>
        homeAt(
          plot.x + (i === 4 ? 0.5 : (i % 2) * 1.8 - 0.4) * SQUARE,
          plot.z + (i === 4 ? 0.5 : (i >> 1) * 1.8 - 0.4) * SQUARE,
        ),
      ),
    );
    const wideOf = (k: number) => this.beds[k]?.across ?? 0;
    const lives = (kind: Kind, home: string | undefined) =>
      kind.home
        ? !!home && kind.home.includes(home)
        : place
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
      if (stance === 'roof' && !layered && !place) continue;
      if (kind.sea && !kind.deep && shallow < -SUNLESS) continue;
      if (![...corners].some((home) => lives(kind, home))) continue;
      if (area && !reaches(area, plot.middle.x, plot.middle.z, SQUARE * 0.71)) continue;
      const usual = kind.wild === false ? NOWHERE : AS_EVER;
      const favour = (x: number, z: number, open: number) =>
        (kind.sea && !place && this.options.favour?.(kind.name, x, z, open)) || usual;
      if (
        kind.wild === false &&
        [0, 1, 2, 3, 4].every((i) => {
          const [dx, dz] = i === 4 ? [0.5, 0.5] : [i % 2, i >> 1];
          const [x, z] = [plot.x + dx * SQUARE, plot.z + dz * SQUARE];
          return !favour(x, z, 1).chance && !favour(x, z, 0).chance;
        })
      )
        continue;
      const roll = dice(
        Math.imul(plot.x + 997, 73856093) ^
          Math.imul(plot.z + 499, 19349663) ^
          Math.imul(k + 1, 83492791),
      );
      yield;
      const rows: number[][] = [];
      const firm = new Set<number[]>();
      /** Where the others of this kind are, and how much room each takes. */
      const crowd: Ball[] = [];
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
        const first = this.look(world, cx, cz, normal, below, place);
        if (!first) continue;
        const here = favour(cx, cz, first.open);
        if (luck > here.chance * kind.chance(first) || (area && luck > belongs(area, cx, cz)))
          continue;
        const [own, spread] = [roll(), kind.cluster?.[1] ?? 0];
        let [high0, to0] = [0, 0];
        for (let i = 0; i < lots; i++) {
          const angle = roll() * Math.PI * 2;
          const far = i ? spread * Math.sqrt(roll()) : 0;
          const [lot, wide, yaw, tilt] = [roll(), roll(), roll(), roll()];
          const [x, z] = [cx + Math.cos(angle) * far, cz + Math.sin(angle) * far];
          // The rest of a cluster is on the same level as the first of it.
          const level = below === top ? top : first.y + sea + 1.2;
          const spot = i ? this.look(world, x, z, normal, level, place) : first;
          if (!spot) continue;
          let suits = 1;
          if (kind.stands) {
            suits = kind.chance(spot);
            if (i && roll() > 1.6 * suits) continue;
          } else if (i && kind.chance(spot) < 0.08) continue;
          // Reeds stand in fresh water, and stones lie in it. Nothing else does.
          const wades = place || kind.stone || kind.name === 'reed' || stance === 'afloat';
          if (!wades && spot.y < (stillWater(x, z) ?? -Infinity) + 0.04) continue;
          const floor = spot.y + sea;
          at.set(x, floor, z);
          // One large one, and smaller ones around it.
          let tall = heightFor(
            kind,
            (i ? lot * 0.6 * own : own) * mix(0.45, 1, suits),
            spot.y,
            here.tall,
          );
          if (stance === 'roof') {
            const roof = physics.raycast([x, floor + 1, z], [0, 1, 0], place ? 140 : 22, [
              'terrain',
            ]);
            if (!roof || roof.normal[1] > -0.4) continue;
            at.y = roof.point[1];
            tall = Math.min(
              tall,
              at.y - (kind.sea ? floor : Math.max(sea, floor)) - (kind.headroom ?? HEADROOM),
            );
            const line = place?.browsed?.(x, z) ?? null;
            // All of it comes down to about the same level there, and none of it any further.
            if (line !== null) tall = Math.min(at.y - line - 4 * lot, 1.4 * kind.size[1]);
            if (tall < kind.size[0]) continue;
          } else if (stance === 'wall') {
            let [up, to] = [floor + 0.8 + (kind.climb ?? 10) * tilt * tilt, yaw * 6.283];
            // A stand of them keeps together on the wall, round the first.
            if (!i) [high0, to0] = [up, to];
            else if (kind.stands) [up, to] = [high0 + 1.4 * spread * (tilt - 0.5), to0 + yaw - 0.5];
            const way: Vec3 = [Math.cos(to), 0, Math.sin(to)];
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
          if (kind.perch && roll() > kind.perch(this.jut(physics, at, normal, stance === 'roof')))
            continue;
          const share = mix(kind.girth?.[0] ?? 1, kind.girth?.[1] ?? 1, wide);
          if (beside.length) {
            const out = tall * share * wideOf(k);
            tall = Math.min(tall, roomIn(beside, [at.x, at.y, at.z], out, stance === 'roof'));
            if (tall < kind.size[0]) continue;
          }
          const girth = tall * share;
          const solid = kind.solid && tall >= kind.solid.from;
          const hard = !!kind.shell && tall >= kind.shell.from;
          const bulk = solid ? girth * Math.max(kind.solid.half[0], kind.solid.half[2]) : 0;
          if (openings.room(x, z) < kind.clear * Math.min(1, 0.4 + tall / 2) + bulk) continue;
          if (
            taken.some(
              (t) =>
                (!t.hung || stance === 'roof') && Math.hypot(t.x - x, t.z - z) < t.r + bulk * 0.6,
            )
          )
            continue;
          const high = Math.min(tall, 7);
          if (stance === 'roof' || stance === 'wall') {
            // What hangs down would come through a vault, or through the masonry before the rock.
            const out = 0.35 * girth * wideOf(k);
            const [px, pz] =
              stance === 'wall' ? [at.x + 0.3 * normal.x, at.z + 0.3 * normal.z] : [at.x, at.z];
            if (
              [0, 1, 2, 3, 4].some((q) => {
                const [a, b] = q ? [Math.cos(q * 1.571) * out, Math.sin(q * 1.571) * out] : [0, 0];
                return covered(px + a, at.y - tall, pz + b, tall);
              })
            )
              continue;
          } else if (covered(x, floor, z, high)) continue;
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
          if (kind.stands) {
            // What stands beside it had the light and the food first.
            const own = 0.42 * girth * wideOf(k);
            if (crowd.some((c) => Math.hypot(c[0] - at.x, c[1] - at.y, c[2] - at.z) < c[3] + own))
              continue;
            crowd.push([at.x, at.y, at.z, own]);
          }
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
          // It grows upwards, but its foot follows the fall of the ground from one side to the other.
          if (!stance || stance === 'up') if (!kind.stone && !kind.tall) follow(row, normal, tall);
          rows.push(row);
          if (solid) {
            const [hx, , hz] = kind.solid.half;
            const hung = stance === 'roof';
            taken.push({ x, z, r: girth * Math.max(hx, hz, hung ? 0.5 * wideOf(k) : 0), hung });
          }
          if (hard) {
            firm.add(row);
            if (!this.shells.has(k)) this.unshelled.add(k);
            const pose = new Matrix4().fromArray(row);
            plot.solids.push({ kind: k, girth, pose, stands: true, handles: [] });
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
    place: Hollow | null,
  ): Spot | null {
    if (x <= FIELD.minX || x >= FIELD.maxX || z <= FIELD.minZ || z >= FIELD.maxZ) return null;
    const ground = world.groundAt?.(x, z, below);
    if (!ground) return null;
    const { sea, foot = -Infinity, brine = -Infinity } = place ?? OPEN;
    if (ground.y < Math.max(foot, brine)) return null;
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
      rich: place?.riches?.(x, z) ?? 0,
      brim: place?.brim?.(x, z) ?? Infinity,
      seam: place?.seam?.(x, z) ?? Infinity,
      rise: () => {
        let high = y;
        for (let i = 0; i < 6; i++) {
          const [a, far] = [i * 1.047, i % 2 ? 3.2 : 6.4];
          const next = world.heightAt(x + far * Math.cos(a), z + far * Math.sin(a), below);
          if (next !== null) high = Math.max(high, next - sea);
        }
        return high - y;
      },
      crest: () => {
        let [sum, count] = [0, 0];
        for (let i = 0; i < 6; i++) {
          const a = i * 1.047;
          const next = world.heightAt(x + 4.5 * Math.cos(a), z + 4.5 * Math.sin(a), below + 4);
          if (next === null) continue;
          sum += clamp(y + sea - next, -4, 4);
          count++;
        }
        return count ? sum / count : 0;
      },
    };
  }

  /** Metres that the rock juts out at a place on a wall or a roof, past the rock round it. */
  private jut(
    physics: GameServices['physics'],
    { x, y, z }: Vector3,
    normal: Vector3,
    hangs: boolean,
  ): number {
    let sum = 0;
    // Down from a roof, or straight out of a wall.
    const [ox, oy, oz] = hangs ? [0, -1, 0] : [normal.x, normal.y, normal.z];
    const flat = Math.hypot(ox, oz) || 1;
    const [step, back] = hangs ? [3, 9] : [1.8, 3];
    for (const [a, b] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      // Along the rock: to both sides, and up and down a wall.
      const [px, py, pz] = hangs
        ? [a * step, 0, b * step]
        : [(-oz / flat) * a * step, b * step, (ox / flat) * a * step];
      const rock = physics.raycast(
        [x + px + ox * back, y + py + oy * back, z + pz + oz * back],
        [-ox, -oy, -oz],
        2 * back,
        ['terrain'],
      );
      sum += rock ? rock.distance - back : back;
    }
    return sum / 4;
  }

  /** Leave out whatever would come up through the floor of a room, and let nobody walk into it. */
  private clearRooms(plot: Plot): void {
    const { built } = this;
    const beside = built.filter((room) => isBeside(plot, room));
    const all = plot.grown ?? [];
    const inside = (x: number, z: number, wide: number, leaves = 0) =>
      beside.some(({ position, size, lived }) => {
        const spare = Math.max(Math.min(1, wide * 0.4), lived ? leaves : 0);
        return Math.hypot(position[0] - x, position[2] - z) < size * 1.32 + 0.4 + spare;
      });
    plot.firm = kinds.map(() => 0);
    for (const solid of plot.solids) {
      const { elements } = solid.pose;
      solid.stands = !inside(elements[12], elements[14], solid.girth);
      if (solid.stands) plot.firm[solid.kind] = (plot.firm[solid.kind] ?? 0) + 1;
      else this.soften(solid);
    }
    this.firmed.x = Infinity;
    if (!beside.length) {
      plot.shown = all;
      return;
    }
    plot.shown = all.map((rows, k) => {
      if (!rows) return null;
      const { stance } = kinds[k] ?? {};
      const girths = !stance || stance === 'up' ? this.beds[k]?.girths : undefined;
      const kept: number[] = [];
      for (let i = 0; i < rows.length; i += 16) {
        const [x, z] = [rows[i + 12] ?? 0, rows[i + 14] ?? 0];
        const wide = Math.hypot(rows[i] ?? 0, rows[i + 1] ?? 0, rows[i + 2] ?? 0);
        const tall = Math.hypot(rows[i + 4] ?? 0, rows[i + 5] ?? 0, rows[i + 6] ?? 0);
        const band = Math.min(BANDS - 1, Math.floor((ROOF / tall) * BANDS));
        const leaves = wide * (girths?.[band] ?? 0);
        if (!inside(x, z, wide, leaves)) kept.push(...rows.subarray(i, i + 16));
      }
      return kept.length ? new Float32Array(kept) : null;
    });
  }

  /** Where somebody was when this was last seen to. */
  private readonly firmed = new Vector3(Infinity, 0, 0);
  /** Every kind that has hard parts, and what those are. */
  private readonly shells = new Map<number, Float32Array[]>();
  /** Those that stand somewhere by now, and whose hard parts nobody has worked out yet. */
  private readonly unshelled = new Set<number>();

  /** The squares where any of it may be solid now. */
  private readonly hard = new Set<Plot>();
  /** What has to be solid next, the nearest last. */
  private readonly due: Solid[] = [];

  /** What somebody could walk into soon is solid, and nothing further off costs any time. */
  private firm({ x, z }: Vector3): void {
    const { firmed, due, hard } = this;
    if (Math.hypot(firmed.x - x, firmed.z - z) >= PACE) {
      firmed.set(x, 0, z);
      due.length = 0;
      const soon: { plot: Plot; off: number }[] = [];
      const offOf = ({ middle }: Plot) => Math.max(Math.abs(middle.x - x), Math.abs(middle.z - z));
      for (const plot of hard)
        if (offOf(plot) > SOFT) {
          for (const solid of plot.solids) this.soften(solid);
          hard.delete(plot);
        }
      for (const plot of this.plots) {
        if (!plot.solids.length) continue;
        const off = offOf(plot);
        if (off >= FIRM) continue;
        hard.add(plot);
        if (off < AT_ONCE) for (const solid of plot.solids) this.harden(solid);
        else soon.push({ plot, off });
      }
      // A square can have a hundred stones, and each takes a moment.
      for (const { plot } of soon.sort((a, b) => b.off - a.off))
        for (const solid of plot.solids) if (!solid.handles.length) due.push(solid);
    }
    if (!due.length) return;
    const until = performance.now() + FIRM_MS;
    do {
      const solid = due.pop();
      if (!solid) return;
      this.harden(solid);
    } while (performance.now() < until);
  }

  private shellFor(k: number): Float32Array[] | undefined {
    const { shells } = this;
    const [shell, form] = [kinds[k]?.shell, this.beds[k]?.full[0].mesh.geometry];
    this.unshelled.delete(k);
    if (!shells.has(k) && shell && form) shells.set(k, shellOf(form, shell));
    return shells.get(k);
  }

  private harden(solid: Solid): void {
    const { services } = this;
    const { kind: k, pose, stands, handles } = solid;
    if (!services || !stands || handles.length) return;
    const parts = this.shellFor(k);
    if (!parts) return;
    const { elements } = pose;
    for (const part of parts)
      handles.push(
        services.physics.addCollider({
          group: 'growth',
          shape: { kind: 'hull', points: stood(part, pose) },
          position: [elements[12], elements[13], elements[14]],
        }),
      );
  }

  private soften({ handles }: Solid): void {
    for (const handle of handles.splice(0)) this.services?.physics.removeCollider(handle);
  }

  private watchRooms(): void {
    const built = this.options.built();
    const keyOf = ({ position, size }: Built) =>
      `${position[0].toFixed(1)},${position[2].toFixed(1)},${size.toFixed(1)}`;
    if (built.length === this.rooms.size && built.every((room) => this.rooms.has(keyOf(room))))
      return;
    const before = this.rooms;
    this.built = built.map((room) => ({ ...room, position: [...room.position] }));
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

  /** What grows on whatever was built, as if each part of that were a square of its own. */
  private readonly grafts = new Map<string, Plot>();

  /**
   * What grows on something that was built, a kind at a time, and the first of each to stay the
   * longest where there is less of everything. Null takes it away again.
   */
  graft(id: string, rows: ReadonlyMap<string, Float32Array> | null, at: Vec3): void {
    const before = this.grafts.get(id);
    const shown = kinds.map(({ name }) => rows?.get(name) ?? null);
    if (rows?.size) {
      const middle = new Vector3(...at);
      const place = this.placeOf(at);
      this.grafts.set(id, {
        ...{
          built: true,
          x: at[0],
          z: at[2],
          place,
          middle,
          radius: SQUARE,
          grown: shown,
          shown,
          firm: [],
        },
        ...{ hollows: null, halos: null, lights: null, solids: [], taken: [] },
        ...{ low: at[1], high: at[1] },
      });
    } else this.grafts.delete(id);
    shown.forEach((next, k) => {
      const bed = this.beds[k];
      if (!bed || !(next ?? before?.shown[k])) return;
      bed.stale = true;
      this.patience = Math.min(this.patience, PATIENCE_FAR);
    });
  }

  private placeOf(at: Vec3): Hollow | null {
    return this.options.hollows?.find((one) => one.within(at)) ?? null;
  }

  lodger(name: string): Lodger | null {
    const k = kinds.findIndex((kind) => kind.name === name);
    const [kind, bed] = [kinds[k], this.beds[k]];
    if (!kind || !bed) return null;
    const { stance, girth = [1, 1] } = kind;
    const { index, attributes } = bed.full[0].mesh.geometry;
    const weight = ((index ?? attributes['position'])?.count ?? 0) / 3;
    return { stance, girth, form: bed.plain[0].mesh.geometry, weight };
  }

  /**
   * How much of every kind grows about a place on the sea bed, by name, and 0 for one that is at home
   * in that water and only happens not to grow there. Null for as long as it is not all planted.
   */
  neighbours([x, y, z]: Vec3): Map<string, number> | null {
    const place = this.placeOf([x, y + 1, z]);
    const near = this.plots
      .filter((plot) => plot.place === place)
      .map((plot) => ({ plot, metres: Math.hypot(plot.middle.x - x, plot.middle.z - z) }))
      .filter(({ metres }) => metres < ABOUT);
    const waiting = new Set([...this.large.plots, ...this.rest.plots, this.growing?.plot]);
    if (near.some(({ plot, metres }) => metres < 0.6 * ABOUT && waiting.has(plot))) return null;
    const home = place?.id ?? this.options.regionAt?.(x, z);
    const found = new Map<string, number>();
    kinds.forEach((kind, k) => {
      if (!kind.sea || kind.stone) return;
      let count = 0;
      // What is next to it counts for more than what is a swim away.
      for (const { plot, metres } of near)
        count += (plot.grown?.[k]?.length ?? 0) / 16 / (1 + (metres / 24) ** 2);
      const might = kind.home ? kind.home.includes(home ?? '') : !place && !kind.area;
      if (count || might) found.set(kind.name, count);
    });
    return found;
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
    // Long waves reach what grows far below them.
    const wind = Math.max(sky?.gust ?? sky?.wind ?? 0.3, sky?.local?.swell ?? 0);
    all.growGust.value = still ? 0 : 0.42 * (sky?.gustSlope ?? 0);
    const [wx, wz] = sky?.drift ?? [0.7, 0.7];
    all.growWind.value.set(
      wx,
      wz,
      (still ? 0.05 : 0.09) + (still ? 0.06 : 0.42) * wind,
      (still ? 0.12 : 0.62) * (this.inside?.swing ?? 1),
    );
    all.growBy.value.set(camera.position.x, camera.position.y - 1.6, camera.position.z);
    const under = options.under?.();
    if (under) all.growUnder.value.set(...under.at, under.heading);
    else all.growUnder.value.y = -999;
    const day = sky?.daylight ?? 1;
    const inside = options.hollows?.find((one) => one.inside()) ?? null;
    if (inside !== this.inside) {
      this.inside = inside;
      this.stale = true;
      // The nearest squares are other ones now.
      this.sorted.x = Infinity;
    }
    this.lookAhead(camera.position);
    all.growSea.value = inside?.sea ?? 0;
    if (inside?.beat)
      all.growBeat.value.set(
        inside.heart[0],
        inside.heart[2],
        (clock.elapsed % inside.beat) / inside.beat,
      );
    else all.growBeat.value.z = -1;
    // No plant in there has ever known an hour. What shines there always does.
    const dark = inside ? 0 : 1 - smooth(day, 0.03, 0.42);
    all.growDark.value = dark;
    all.growSun.value = inside?.sun ?? clamp(day);
    this.watchRooms();
    this.firm(camera.position);
    // Keep up with somebody moving fast, and otherwise cost next to nothing.
    // Growth close by is missed at once. The rest can take its time.
    const [large, small] = [this.large, this.rest].map(({ plots, asked }) => {
      const plot = plots[plots.length - 1 - asked];
      return plot ? this.away(plot, camera.position) : Infinity;
    }) as [number, number];
    const urgent = Math.min(large, small) < 90;
    // One thing at a time: what is far off can wait until what stands around is put together.
    if (urgent) this.plant(4);
    else if (!this.round) this.plantAtRest();
    camera.updateMatrixWorld();
    camera.getWorldDirection(this.way);
    this.scale =
      ((services.render.lines ?? LINES) / 2) * (camera.projectionMatrix.elements[5] || 1);
    const changed = this.gather();
    this.turn(changed);
  }

  /** Finds the ways into other places that somebody may be about to take. */
  private lookAhead({ x, y, z }: Vector3): void {
    const before = this.ahead.length;
    this.ahead = (this.options.hollows ?? []).flatMap((place) =>
      place === this.inside
        ? []
        : (place.doors ?? [])
            .map((door) => ({
              place,
              door,
              left: Math.hypot(door[0] - x, door[1] - y, door[2] - z),
            }))
            .filter(({ left }) => left < AHEAD),
    );
    if (this.ahead.length !== before) this.sorted.x = Infinity;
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

  private *growth(): Generator<Plot> {
    yield* this.plots;
    yield* this.grafts.values();
  }

  /** Every square with something on it, the nearest first. */
  private squares(from: Vector3): Round['seen'] {
    const seen: { plot: Plot; metres: number }[] = [];
    for (const plot of this.growth()) {
      if (!plot.grown || plot.place !== this.inside) continue;
      const metres = Math.hypot(plot.middle.x - from.x, plot.middle.z - from.z);
      if (metres < 460) seen.push({ plot, metres });
    }
    return seen.sort((a, b) => a.metres - b.metres);
  }

  /** How many of these rows are drawn. The rest is left out on slower machines. */
  private countOf(bed: Bed, plot: Plot, rows: Float32Array): number {
    const [share] = PRESETS[this.preset];
    return Math.max(bed.firm?.(plot) ?? 0, Math.ceil((rows.length / 16) * (bed.whole ? 1 : share)));
  }

  /**
   * Everything with a page of its own that is drawn in the squares that reach to within `metres`
   * of a place, a kind and a square at a time.
   */
  about({ x, z }: Vector3, metres: number): Stand[] {
    const found: Stand[] = [];
    for (const plot of this.growth()) {
      if (!plot.grown || plot.place !== this.inside) continue;
      const off = Math.hypot(
        Math.max(0, Math.abs(plot.middle.x - x) - SQUARE / 2),
        Math.max(0, Math.abs(plot.middle.z - z) - SQUARE / 2),
      );
      if (off > metres + WIDEST) continue;
      kinds.forEach((kind, k) => {
        const [bed, rows] = [this.beds[k], plot.shown[k]];
        if (!bed || !rows || !pageOf(kind) || off > metres + bed.lean) return;
        const { material, span } = bed;
        const count = this.countOf(bed, plot, rows);
        found.push({ kind, rows, count, span, form: bed.full[0].mesh.geometry, material });
      });
    }
    return found;
  }

  /** Every way in which something alive here moves, once. */
  ways(): Sway[] {
    const ways = new Map<string, Sway>();
    kinds.forEach((kind, k) => {
      const bed = this.beds[k];
      if (!bed || !pageOf(kind)) return;
      const way = swayOf(kind, bed.material);
      if (!ways.has(way.key)) ways.set(way.key, way);
    });
    return [...ways.values()];
  }

  /** Sort out one kind: the near ones into a list of their own, and the rest by the way they lie. */
  private arrange(bed: Bed, { from, seen }: Round): void {
    const [, further] = PRESETS[this.preset];
    const { plain, span, across, lean, hangs } = bed;
    const usual = Math.max(RIM, bed.near * further);
    const ends = bed.reach * further;
    const corner = SQUARE * 0.71;
    bed.stale = false;
    bed.held = 0;
    this.runs.length = 0;
    const { runs, scale } = this;
    const simpler = plain.length > 1;
    const add = (own: Omit<Run, 'look'>, metres: number, size: number) => {
      runs.push({ ...own, look: simpler ? lookFor(plain, size, metres - SLACK, scale) : 0 });
    };
    for (const { plot, metres } of seen) {
      if (metres > ends + corner) break;
      const rows = bed.rows(plot);
      if (!rows) continue;
      const tones = bed.tones?.(plot) ?? null;
      const count = this.countOf(bed, plot, rows);
      const near = plot.built ? Math.max(RIM, usual * SMALLER) : usual;
      if (metres >= near + corner && metres <= ends * seenFor(0) - corner) {
        const { x, z } = plot.middle;
        const reach = corner + lean + SLACK;
        const wide = reach < metres ? Math.asin(reach / metres) : Math.PI;
        const { low, high, rows: sorted, sizes, tones: paints } = heightsOf(rows, count, tones);
        const [size = 0] = sizes;
        const whole = {
          tones,
          angle: bearing(x - from.x, z - from.z),
          wide,
          foot: low - bed.falls * size - SWAY,
          head: high + span * size + SWAY,
          near: metres - corner - lean,
        };
        if (!simpler) {
          add({ ...whole, rows, first: 0, count }, 0, 0);
          continue;
        }
        // The smaller ones of a square can be drawn from fewer triangles than the larger ones.
        for (let first = 0; first < count;) {
          const look = lookFor(plain, sizes[first] ?? 0, metres - corner - SLACK, scale);
          const least = sizeFor(plain, look + 1, metres - corner - SLACK, scale);
          let stop = first + 1;
          while (stop < count && (sizes[stop] ?? 0) > least) stop++;
          runs.push({ ...whole, rows: sorted, tones: paints, first, count: stop - first, look });
          first = stop;
        }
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
        const reach =
          (hangs
            ? LEAN + across * Math.sqrt(squared(rows, at))
            : span * Math.sqrt(Math.max(squared(rows, at), squared(rows, at + 4)))) + SLACK;
        const y = rows[at + 13] ?? 0;
        const size = sizeOf(rows, at);
        add(
          {
            rows,
            tones,
            first: i,
            count: 1,
            angle: bearing(dx, dz),
            wide: reach < off ? Math.asin(reach / off) : Math.PI,
            foot: y - bed.falls * size - SWAY,
            head: y + span * size + SWAY,
            near: off + SLACK - reach,
          },
          off,
          size,
        );
      }
    }
    if (bed.simplify && (runs.length || bed.held)) {
      bed.simplify();
      bed.simplify = null;
    }
    const counts = plain.map(() => 0);
    for (const { look, count } of runs) counts[look] = (counts[look] ?? 0) + count;
    const into = worthwhile(plain, counts);
    for (const { mesh } of plain) mesh.begin(from.x, from.z);
    for (const run of runs) {
      const { rows, tones, first, count, angle, wide, foot, head, near } = run;
      plain[into[run.look] ?? 0]?.mesh.take(rows, tones, first, count, angle, wide, [
        foot,
        head,
        near,
      ]);
    }
    for (const { mesh } of plain) mesh.settle();
    runs.length = 0;
    // See-through ones are laid over each other, and would look different in another order.
    if (!bed.material.transparent) this.nearestFirst(bed, from);
  }

  /** So that leaves close to the eye hide the ones behind them before those are painted. */
  private nearestFirst(bed: Bed, { x, z }: Vector3): void {
    const { held, tones } = bed;
    if (held < 2) return;
    const rows = bed.close.slice(0, held * 16);
    const paints = tones && bed.closeTones.slice(0, held * 3);
    const far = Float32Array.from({ length: held }, (_, i) =>
      Math.hypot((rows[16 * i + 12] ?? 0) - x, (rows[16 * i + 14] ?? 0) - z),
    );
    const order = Uint32Array.from(far.keys()).sort((a, b) => (far[a] ?? 0) - (far[b] ?? 0));
    order.forEach((i, to) => {
      bed.close.set(rows.subarray(16 * i, 16 * i + 16), 16 * to);
      if (paints) bed.closeTones.set(paints.subarray(3 * i, 3 * i + 3), 3 * to);
    });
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
      for (const { mesh } of bed.plain) {
        mesh.aim(this.wedge);
        if (bed === this.halos && !lit) mesh.visible = false;
        mesh.boundingSphere?.center.copy(position).addScaledVector(way, bed.near * 1.4);
      }
    }
    if (this.halos && !lit) this.halos.full[0].mesh.visible = false;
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
    const { scale } = this;
    let { picks } = this;
    for (const { full, span, close, closeTones, held } of this.beds) {
      const [{ mesh: finest }] = full;
      const most = finest.instanceMatrix.count;
      const paint = finest.instanceColor?.array;
      if (picks.length < held) this.picks = picks = new Uint8Array(held * 2);
      const counts = full.map(() => 0);
      let count = 0;
      for (let i = 0; i < held; i++) {
        picks[i] = UNPICKED;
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
        if (count >= most) continue;
        count++;
        const look =
          full.length > 1
            ? lookFor(full, sizeOf(close, at), Math.hypot(off, y - position.y) - 1.8, scale)
            : 0;
        picks[i] = look;
        counts[look] = (counts[look] ?? 0) + 1;
      }
      const into = worthwhile(full, counts);
      counts.fill(0);
      for (let i = 0; i < held; i++) {
        const pick = picks[i] ?? UNPICKED;
        if (pick === UNPICKED) continue;
        const look = into[pick] ?? 0;
        const to = counts[look] ?? 0;
        counts[look] = to + 1;
        const list = full[look]?.mesh.instanceMatrix.array;
        if (list) for (let j = 0; j < 16; j++) list[16 * to + j] = close[16 * i + j] ?? 0;
        if (paint) for (let j = 0; j < 3; j++) paint[3 * to + j] = closeTones[3 * i + j] ?? 0;
      }
      full.forEach(({ mesh }, look) => {
        Scenery.show(mesh, counts[look] ?? 0);
      });
    }
    if (this.halos && !lit) this.halos.full[0].mesh.visible = false;
  }
  private wasLit = false;
  /** Which shape each of the near ones of a kind gets. */
  private picks = new Uint8Array(256);
  private readonly runs: Run[] = [];
  /** Height in pixels of one metre at one metre. */
  private scale = 0;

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
    this.atRest.dispose();
    this.off.splice(0).forEach((off) => {
      off();
    });
    if (!services) return;
    this.due.length = 0;
    this.hard.clear();
    for (const plot of this.plots) for (const solid of plot.solids.splice(0)) this.soften(solid);
    for (const { full, plain, material } of this.beds.splice(0)) {
      for (const { mesh } of [...full, ...plain]) {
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
