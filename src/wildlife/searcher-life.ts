import { Mesh, type BufferGeometry, type MeshStandardMaterial } from 'three';
import {
  audioCueId,
  discoveryId,
  SYSTEM_ORDER,
  type CreatureDefinition,
  type GameServices,
  type GameSystem,
  type Looming,
  type Unsubscribe,
  type Vec3,
} from '../contracts';
import { shoved } from './bulk';
import { Cast, type Part } from './cast';
import { Lessons } from './lessons';
import type { LivingSea, Senses } from './living-sea';
import type { Point } from './round';
import { apart, clamp, type Sea } from './sea';
import { LAMPS, Searcher, SPINE, type Heard, type Watched } from './searcher';
import { searcherLaid, searcherLook } from './searcher-body';
import { enliven } from './skin';
import { Torches } from './torches';
import { uneven } from '../core/uneven';

const { cos, hypot, max, sin } = Math;

/** Metres round somebody in which there may be nothing else that is large. */
const ALONE = 95;
/** How far its own hush goes, and where that is as deep as it gets. */
const HUSH = [27, 9] as const;
/** With less than this share of their air nobody is kept in the dark. */
const AIR = 0.45;
/** Seconds without words for a voice that is one of many. */
const WORDS = 45;
/** Whoever it holds out, for the scanner: a chest and two legs under the eyes. */
const parts: readonly Part[] = [
  [0, -0.35, 0.42],
  [0, -1.05, 0.4],
];

/** Somebody in a suit, whom it can hold out into the dark. */
export interface Figure {
  /** Where the light of their torch is. */
  readonly lamp: Vec3;
  show(
    dt: number,
    how: Pick<Searcher, 'at' | 'face' | 'torch' | 'kick' | 'kicking' | 'limp' | 'bubbles'> & {
      readonly stiff: boolean;
      readonly same: boolean;
    },
  ): void;
  hide(): void;
  update(dt: number): void;
  dispose(): void;
}

export interface Ways extends Pick<Senses, 'watch' | 'struck'> {
  /** They are breathing out just now. */
  breathing(): boolean;
  /** Something is going on that this must not get in the way of. */
  busy(at: Vec3): boolean;
  figure(render: GameServices['render']): Figure;
}

/** The one that calls from out in deep water. */
export class SearcherLife implements GameSystem {
  readonly id = 'searcher-life';
  /** After the small ones, and before anybody asks who is about. */
  readonly order = SYSTEM_ORDER.gameplay;
  readonly lessons = new Lessons();
  readonly one = new Searcher(this.lessons);
  private readonly laid = searcherLaid();
  private services: GameServices | null = null;
  private cast: Cast<'goes_looking'> | null = null;
  private mesh: Mesh<BufferGeometry, MeshStandardMaterial> | null = null;
  private torches: Torches | null = null;
  private figure: Figure | null = null;
  private readonly off: Unsubscribe[] = [];
  private readonly sea: Sea;
  private readonly spot: Point = [0, 0, 0];
  private readonly way: Point = [0, 0, 1];
  private seen = false;
  /** How much of their air they have left. */
  private air = 1;

  constructor(
    private readonly ways: Ways,
    private readonly living: LivingSea,
  ) {
    this.sea = living.sea;
  }

  init(services: GameServices): void {
    if (this.services) throw new Error('It is out there already');
    this.services = services;
    const { bus, content, render, world } = services;
    const kind = content.bundle.creatures.find(
      (one: CreatureDefinition) => one.habit === 'goes_looking' && !one.deprecated,
    );
    if (!kind) return;
    const cast = (this.cast = new Cast(services, this.ways));
    cast.offer('goes_looking', kind);
    const mesh = (this.mesh = new Mesh(searcherLook.body(), searcherLook.material?.()));
    mesh.name = searcherLook.name;
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    mesh.visible = false;
    render.add(mesh, 'world');
    enliven(mesh.material, { ...searcherLook.hide, uniforms: this.laid }, cast.time);
    veiled(mesh.material);
    this.torches = new Torches(render, 2 * LAMPS + 2);
    this.figure = this.ways.figure(render);
    const known = kind.scanDiscovery ? discoveryId(kind.scanDiscovery) : null;
    this.off.push(
      bus.on('player:dive-changed', ({ breath }) => (this.air = breath)),
      bus.on('save:loaded', () => {
        this.one.reset();
      }),
      bus.on('discovery:recorded', ({ discovery }) => {
        if (discovery === known) this.one.found(this.hour);
      }),
    );
    if (world.addWaterMover) this.off.push(world.addWaterMover((at, out) => this.flow(at, out)));
  }

  private get hour(): number {
    const { sky, clock } = this.services ?? {};
    return sky?.seconds ?? clock?.elapsed ?? 0;
  }

  /** It is close enough to be felt, for the ear. Until its lamps are on nobody is told what it is. */
  get looming(): readonly Looming[] {
    const { one } = this;
    const { mood, far, since } = one;
    if (mood === 'away') return [];
    if (mood === 'calling')
      return far < HUSH[0] * 1.5
        ? [{ at: one.at, far, hush: HUSH, mood: 'calm', minds: true }]
        : [];
    const at = one.head;
    if (mood === 'going') {
      const off = apart(at, this.sea.visitor.position);
      return [{ at, far: off, hush: HUSH, mood: since < 4 ? 'striking' : 'spent', minds: true }];
    }
    const strikes = mood === 'opening' || mood === 'holding' || mood === 'spitting';
    return [{ at, far: 8, hush: HUSH, mood: strikes ? 'striking' : 'warning', minds: true }];
  }

  /** What it does to the water, and the room that it takes up in it. */
  private flow(at: Vec3, out: Point): boolean {
    const { one } = this;
    if (!one.about) return false;
    const [x, y, z] = one.pull;
    if (x || y || z) {
      [out[0], out[1], out[2]] = [x, y, z];
      return true;
    }
    if (one.mood === 'calling' && one.far > 40) return false;
    return shoved(at, one.balls, one.nose, 0.4, out);
  }

  update(dt: number): void {
    const { services, cast, one, sea, figure, ways } = this;
    if (!services || !cast || !figure || services.clock.paused || dt <= 0) return;
    cast.begin(dt);
    const { eye, gaze } = cast;
    const who: Watched = {
      ...{ eye, gaze, hour: this.hour },
      breathing: ways.breathing(),
      short: this.air < AIR,
      busy: () => this.crowded(eye),
    };
    one.update(sea, dt, who);
    for (const heard of one.heard.splice(0)) this.sound(heard);
    if (one.bit) this.bite();
    if (one.about) {
      if (!this.seen) this.expect(services);
      this.show(dt, eye);
      this.living.others.push({ position: one.head, reach: 7, hunts: true });
      this.seen = true;
    } else if (this.seen) this.vanish();
    figure.update(dt);
    cast.end();
  }

  /** All that it is going to say, while there is still time to fetch it. */
  private expect({ audio }: GameServices): void {
    const mine = ['a', 'b', 'sag'].map((what) => `stranger_${String(this.one.who + 1)}_${what}`);
    const rest = ['round', 'pass', 'many', 'roar', 'shut', 'inside'].map(
      (what) => `stranger_${what}`,
    );
    audio.expect?.([...mine, ...rest].map(audioCueId));
  }

  private crowded(eye: Vec3): boolean {
    return (
      this.living.giants.some(({ whereabouts }) => apart(whereabouts, eye) < ALONE) ||
      this.ways.busy(eye)
    );
  }

  private bite(): void {
    const { head } = this.one;
    this.ways.struck(this.sea.visitor.craft, [...head], 'knock');
  }

  private sound({ what, who, at, live }: Heard): void {
    const { cast } = this;
    if (!cast) return;
    const voice = `stranger_${String(who + 1)}`;
    if (what === 'call') cast.sing(`${voice}_${cast.time.value % 2 < 1 ? 'a' : 'b'}`, at, WORDS);
    else if (what === 'far') cast.sing(`${voice}_a`, at, WORDS);
    else if (what === 'sag') cast.sing(`${voice}_sag`, at, WORDS);
    else if (what === 'ring') cast.sing('stranger_many', at, 30);
    else cast.sing(`stranger_${what}`, at, 8, undefined, live);
  }

  private show(dt: number, eye: Vec3): void {
    const { one, laid, mesh, torches, figure, spot, way, cast, sea } = this;
    if (!mesh || !torches || !figure || !cast) return;
    const { mood } = one;
    // From far off there is nothing of it but a voice.
    const close = mood !== 'calling' || one.far < 72;
    mesh.visible = close;
    torches.begin();
    if (close) {
      laid.skinSpine.value.forEach((joint, i) => {
        const at = one.spine[i % SPINE];
        if (at) joint.set(at[0], at[1], at[2]);
      });
      laid.seekNose.value.set(...one.nose);
      one.lit.forEach((level, i) => (laid.seekLit.value[i] = level));
      laid.seekGape.value = one.gape;
      laid.seekFull.value = one.full;
      laid.seekEye.value = one.eyes;
      laid.seekEmber.value = max(one.gape, one.full);
      laid.seekBeat.value = one.beat;
      laid.seekVeil.value = one.veil;
      laid.seekHood.value = one.hood;
      const { at, face, torch, kick, kicking, limp, bubbles } = one;
      const how = { at, face, torch, kick, kicking, limp, bubbles };
      if (mood !== 'calling' && one.hood > 0.7) figure.hide();
      else figure.show(dt, { ...how, stiff: one.level === 1, same: one.level >= 3 });
      // By the back of their neck.
      laid.seekLure.value.set(at[0] - 0.14 * sin(face), at[1] + 0.06, at[2] - 0.14 * cos(face));
      if (mood === 'calling') {
        torches.light(figure.lamp, one.torch, one.shine, 1.5);
        spot[0] = 0.5 * (figure.lamp[0] + at[0]);
        spot[1] = 0.5 * (figure.lamp[1] + at[1]) - 0.45;
        spot[2] = 0.5 * (figure.lamp[2] + at[2]);
        torches.glow(spot, 0.16 * one.shine, 3.4);
        cast.trace('goes_looking', at, one.torch, parts);
      }
      this.shine(torches, eye, spot, way, sea.time);
    } else figure.hide();
    torches.end();
  }

  /** Every lamp on its flanks looks about by itself, until all of them have found the same thing. */
  private shine(torches: Torches, eye: Vec3, spot: Point, way: Point, time: number): void {
    const { one } = this;
    for (let i = 0; i < LAMPS; i++) {
      const level = one.lit[i] ?? 0;
      if (level <= 0) continue;
      for (const side of [-1, 1]) {
        one.place(i, side, spot, way);
        const own = i * 2.4 + side;
        const yaw = 0.95 * sin(time * 0.9 + own * 3.1) + 0.4 * sin(time * 2.1 + own);
        const tilt = 0.55 * uneven(time * 0.7 + own * 1.7);
        const [x, , z] = way;
        const beam: Vec3 = [
          (x * cos(yaw) - z * sin(yaw)) * cos(tilt),
          sin(tilt),
          (z * cos(yaw) + x * sin(yaw)) * cos(tilt),
        ];
        const far = max(0.01, apart(spot, eye));
        const last = i === LAMPS - 1 ? one.last : 0;
        const turned = max(last, clamp(one.aimed * 1.35 - 0.35 * (((i * 7) % 5) / 5)));
        for (const k of [0, 1, 2] as const)
          way[k] = beam[k] + ((eye[k] - spot[k]) / far - beam[k]) * turned;
        const long = max(0.01, hypot(...way));
        for (const k of [0, 1, 2] as const) way[k] /= long;
        // They flicker as they come on.
        const flicker = level < 1 && !this.sea.still ? 0.5 + 0.5 * sin(level * 34 + own) : 1;
        torches.light(spot, way, (0.8 + 0.9 * last) * level * flicker, 0.8 + 0.7 * last);
      }
    }
  }

  private vanish(): void {
    this.seen = false;
    if (this.mesh) this.mesh.visible = false;
    this.figure?.hide();
    this.torches?.begin();
    this.torches?.end();
  }

  dispose(): void {
    for (const off of this.off.splice(0)) off();
    if (this.mesh) {
      this.services?.render.remove(this.mesh);
      this.mesh.geometry.dispose();
      this.mesh.material.dispose();
    }
    this.torches?.dispose();
    this.figure?.dispose();
    this.cast?.dispose();
    this.mesh = this.torches = this.figure = this.cast = this.services = null;
  }
}

/** Lets it go into the colour of the water, however near it is, so that it only hides what is behind. */
function veiled(material: MeshStandardMaterial): void {
  const base = material.onBeforeCompile.bind(material);
  material.onBeforeCompile = (shader, renderer) => {
    base(shader, renderer);
    const end = shader.vertexShader.lastIndexOf('}');
    shader.vertexShader = `uniform float seekVeil, seekHood;\n${shader.vertexShader.slice(0, end)}
      float seekLost = seekKind > 9.0 ? seekHood : mix(seekVeil, seekHood, smoothstep(-9.0, -3.0, position.z));
      seaPosition = cameraPosition + (seaPosition - cameraPosition) * (1.0 + 60.0 * seekLost * seekLost);
    }`;
  };
}
