import { Euler, Quaternion, Vector3, type Matrix4, type Object3D } from 'three';
import {
  audioCueId,
  SYSTEM_ORDER,
  type GameServices,
  type GameSystem,
  type Unsubscribe,
  type Vec3,
} from '../../contracts';
import type { Expedition } from '../expedition';
import type { Adrift, HabitatSystem } from '../habitat-system';
import type { HomeView } from '../habitat-view';
import { berthKey, type Ground, type Home } from '../habitats';
import type { Bunk } from '../waking';
import { relocate, touchdown, type Aim } from './journey';
import type { Landing } from './landing';
import { Litter } from './litter';
import {
  casting,
  CLEAR,
  CLEARS,
  falling,
  HIGHEST,
  LAMPS,
  level,
  LOOSE,
  OUT_COLD,
  ramp,
  type Leg,
  type Pose,
} from './ride';
import './sinking.css';

const { cos, exp, hypot, max, min, PI, sin } = Math;

/** How much of what the home leans over their head leans with it. The rest is seen. */
const FOLLOWS = 0.38;
/** Seconds of black before anything can be seen of the way down, however fast the land is there. */
const BLACK = 2.6;
/** Metres over the place where it stood that a home comes into view again on the way back. */
const COMES_HOME = 11;
/** Metres that a home which finds nowhere to go lets itself down again. */
const LETS_DOWN = 4;
/** Room between the roof of a home and the waves, or the rock over it. */
const HEADROOM = 4;
/** Metres from the middle of a room to where no plant comes through its walls as it sways. */
const ROOMY = 8;
/** Seconds between two looks at what has to go along. */
const LOOKS = 0.5;
/** From the feet to the eyes of somebody on their back, and of somebody who sits, in metres. */
const [LIES, SITS] = [0.2, 0.78];

export interface Passage {
  readonly feet: () => Vec3 | null;
  readonly yaw: () => number;
  /** Loads the land round a place, and holds everybody where they are until `release`. */
  load(at: Vec3): Promise<void>;
  place(feet: Vec3, yaw: number): void;
  release(): void;
}
export interface Company {
  readonly passage: Passage;
  /** The land as it is, where it is loaded. */
  readonly ground: () => Ground;
  readonly still: () => boolean;
  /** How much the view may move by itself, from 0 to 1. */
  readonly share: () => number;
  /** Sand comes out of the ceiling. */
  sand(hard: number): void;
  wake(bunk: Bunk): Promise<void>;
  /** Puts whatever is docked at its berth again. */
  readonly moor: () => void;
}

type Stage = 'casts' | 'dark' | 'falls' | 'cold' | 'comes round';
interface Journey {
  readonly aims: readonly Aim[];
  readonly seed: number;
  adrift: Adrift;
  leavings: HomeView | null;
  leg: Leg;
  stage: Stage;
  time: number;
  /** Moments of this leg that have been. */
  told: number;
  jolt: number;
  /** Found while it is dark: where it comes down, or that there is nowhere. */
  found: { readonly aim: Aim; readonly landing: Landing } | 'nowhere' | null;
  aim: Aim;
  settles: boolean;
}

/** One thing in the scene that goes along, and where it really is. */
interface Carried {
  readonly object: Object3D;
  readonly position: Vector3;
  readonly quaternion: Quaternion;
  readonly matrix: Matrix4;
}

/**
 * A whole home goes down through the sea with whoever is in it. All of it is only a picture: the
 * rooms and the floor under them stand still in one place, and then, while nothing can be seen, in
 * the other. Just before each frame is drawn the rooms and the eyes in them are put where they look
 * to be, and they are back after it.
 */
export class SinkingSystem implements GameSystem {
  readonly id = 'sinking';
  /** Before the habitats, which light the rooms by what is said here. */
  readonly order = SYSTEM_ORDER.gameplay + 0.5;
  private services: GameServices | null = null;
  private journey: Journey | null = null;
  private readonly off: Unsubscribe[] = [];
  private readonly veil = document.createElement('div');

  constructor(
    private readonly root: HTMLElement,
    private readonly kit: Expedition,
    private readonly house: HabitatSystem,
    private readonly company: Company,
  ) {
    this.veil.className = 'sinking-veil';
    this.veil.setAttribute('aria-hidden', 'true');
  }

  init(services: GameServices): void {
    if (this.services) throw new Error('Sinking already active');
    this.services = services;
    this.root.append(this.veil);
    this.off.push(
      services.bus.on('save:loaded', () => {
        this.stop();
      }),
      // Whoever collapses is brought round somewhere else. The home is wherever it is by then.
      services.bus.on('survival:collapsed', () => {
        this.stop();
      }),
    );
  }

  /** From the moment that the cables go until they are on their feet at the bottom. */
  get active(): boolean {
    return !!this.journey && this.journey.stage !== 'comes round';
  }

  /** How far they have come, or null for nobody on the way. */
  get stage(): Stage | null {
    return this.journey?.stage ?? null;
  }

  /** Nothing holds this home any more, and nothing that grows on it or round it is there. */
  loose(home: Home): boolean {
    const { journey } = this;
    if (!journey || journey.adrift.home !== home || journey.adrift.rests) return false;
    return journey.stage !== 'casts' || journey.time > LOOSE;
  }
  /** Where nothing may grow, because all of a home comes through there. */
  swept(): { readonly position: Vec3; readonly size: number }[] {
    const { journey } = this;
    if (!journey || journey.adrift.rests) return [];
    if (journey.stage === 'casts' && journey.time < CLEAR) return [];
    const { origin, pieces } = journey.adrift.home;
    const { habitats } = this.kit;
    const far = pieces.map((piece) =>
      habitats.shape(piece).inside ? hypot(piece.x, piece.z) + ROOMY : 0,
    );
    return [{ position: origin, size: max(ROOMY, ...far) }];
  }

  /** Why nothing can happen just now, or null. */
  refusal(home: Home): string | null {
    const { house, kit } = this;
    if (this.active) return 'It is still on its way.';
    if (!kit.habitats.homes.includes(home)) return 'It is not there any more.';
    if (house.here() !== home || !house.outlook) return 'You have to be inside, and dry.';
    if (!kit.habitats.wet(home)) return 'It stands on dry land. Only a home in the sea can sink.';
    return house.ajar(home);
  }

  /** The first of these places that will hold it is where it goes. */
  begin(home: Home, aims: readonly Aim[]): string | null {
    const { services, house, kit, company } = this;
    const refusal = this.refusal(home);
    const [aim] = aims;
    if (refusal || !services || !aim) return refusal ?? 'There is nowhere to go.';
    this.end();
    services.bus.emit('save:requested', { reason: 'checkpoint' });
    const seed = 1 + Math.floor(Math.random() * 9999);
    const litter = company.still() ? null : new Litter(kit.habitats, home, house.shop);
    const adrift: Adrift = { home, glow: null, off: [0, 0, 0], litter, rests: false };
    house.batten(home);
    house.setAdrift(adrift);
    this.journey = {
      ...{ aims, aim, seed, adrift, stage: 'casts', time: 0, told: 0, jolt: 0, found: null },
      ...{ leavings: house.leavings(home), leg: casting(seed, aim.to === 'back'), settles: false },
    };
    this.looked = -Infinity;
    return null;
  }

  private readonly pose: Pose = level();

  update(dt: number): void {
    const { services, journey } = this;
    if (!services || !journey || services.clock.paused) return;
    journey.time += dt;
    journey.jolt *= exp(-dt / 0.25);
    this.hear(services, journey);
    const { stage, leg, time } = journey;
    if (stage === 'casts' && time >= leg.seconds) this.goDark(journey);
    else if (stage === 'dark') this.arrive(services, journey);
    else if (stage === 'falls' && time >= leg.seconds) this.touch(services, journey);
    else if (stage === 'cold' && time >= OUT_COLD) this.comeRound(services, journey);
    else if (stage === 'comes round' && time >= CLEARS) {
      this.end();
      return;
    }
    if (this.journey !== journey) return;
    this.look(services, journey, dt);
  }

  /** What is seen of it: the pose, the light, and the water outside. */
  private look(services: GameServices, journey: Journey, dt: number): void {
    const { pose, company } = this;
    const { stage, leg, time, adrift } = journey;
    const moves = stage === 'casts' || stage === 'falls';
    if (moves) leg.pose(time, pose);
    else if (stage !== 'dark') Object.assign(pose, level());
    if (company.still()) pose.pitch = pose.roll = pose.yaw = pose.x = pose.z = 0;
    adrift.off.splice(0, 3, pose.x, pose.y, pose.z);
    let murk = 1;
    if (moves) {
      adrift.glow = leg.glow(time);
      murk = leg.murk(time);
    } else if (stage === 'comes round') {
      const quiet = journey.settles;
      adrift.glow = quiet || time > LAMPS ? null : 'out';
      murk = quiet ? 0 : 0.96 * (1 - ramp(time, 3, CLEARS));
    } else adrift.glow = 'dead';
    services.render.setDescent?.({ over: pose.y, murk });
    adrift.litter?.step(dt, pose, journey.jolt, (at, force) => {
      this.sound('mug_lands', adrift.home.toWorld(...at), 0.35 + 0.65 * force);
    });
  }

  private hear(services: GameServices, journey: Journey): void {
    const { moments } = journey.leg;
    if (journey.stage !== 'casts' && journey.stage !== 'falls') return;
    for (
      let next = moments[journey.told];
      next && next.at <= journey.time;
      next = moments[journey.told]
    ) {
      journey.told++;
      const { cue, volume = 1, side, jolt = 0, sand = 0 } = next;
      const { x, y, z } = services.render.camera.position;
      if (cue)
        this.sound(
          cue,
          side === undefined
            ? null
            : [x + 4 * cos(side), y + 0.8 * sin(side * 3), z + 4 * sin(side)],
          volume,
        );
      journey.jolt = max(journey.jolt, jolt);
      if (sand && !this.company.still()) this.company.sand(sand);
    }
  }
  private sound(name: string, position: Vec3 | null, volume = 1): void {
    this.services?.audio.play(audioCueId(name), { volume, ...(position && { position }) });
  }

  /** Nothing can be seen, and the land on the other side is fetched. */
  private goDark(journey: Journey): void {
    journey.stage = 'dark';
    journey.time = 0;
    this.veil.toggleAttribute('data-shut', true);
    void this.travel(journey);
  }

  private async travel(journey: Journey): Promise<void> {
    const { company, kit } = this;
    const { home } = journey.adrift;
    const here = home.origin;
    for (const aim of journey.aims) {
      const at = aim.to === 'down' ? aim.site.at : home.stood?.origin;
      if (!at) continue;
      try {
        await company.passage.load(at);
      } catch {
        continue;
      }
      if (this.journey !== journey) return;
      const landing = touchdown(kit, home, aim, company.ground());
      if (landing) {
        journey.found = { aim, landing };
        return;
      }
    }
    // Nothing there will hold it. It has never left the place where it stood.
    for (let tries = 0; this.journey === journey; tries++)
      try {
        await company.passage.load(here);
        break;
      } catch {
        // The connection is gone for now. Without the ground under it nobody can go on.
        await new Promise((resolve) => setTimeout(resolve, min(8, 1 + tries) * 1000));
      }
    if (this.journey === journey) journey.found = 'nowhere';
  }

  /** The other side is there. The home is moved to it in one step, and comes into view over it. */
  private arrive(services: GameServices, journey: Journey): void {
    const { company, kit, house } = this;
    const { found, adrift, seed } = journey;
    if (!found || journey.time < BLACK) return;
    journey.leavings?.dispose();
    journey.leavings = null;
    const feet = company.passage.feet();
    if (found === 'nowhere' || !feet) {
      journey.settles = true;
      this.fall(journey, falling(seed, LETS_DOWN, true));
      return;
    }
    const done = relocate(kit, adrift.home, found.aim, found.landing, {
      ...{ feet, yaw: company.passage.yaw() },
    });
    if (!done) {
      journey.found = 'nowhere';
      return;
    }
    journey.aim = found.aim;
    journey.settles = found.aim.to === 'back';
    journey.adrift = { ...adrift, home: done.home, off: [0, 0, 0] };
    house.setAdrift(journey.adrift);
    // Their eyes go along at once, and the rooms are there before they are. A single frame of them in
    // the open sea would have put their mask on.
    const [x, y, z] = done.rider.feet;
    services.render.camera.position.add(this.shift.set(x - feet[0], y - feet[1], z - feet[2]));
    house.arrive(done.rider.feet);
    company.passage.place(done.rider.feet, done.rider.yaw);
    company.moor();
    const { saved } = found.landing;
    const top = max(
      ...saved.pieces.map((piece) => {
        const shape = kit.habitats.shape(piece);
        return shape.inside ? piece.y + shape.top : 0;
      }),
    );
    const [, floor] = saved.origin;
    const water =
      found.aim.to === 'down'
        ? found.aim.site.at[1] + found.aim.site.over - floor - top - HEADROOM
        : -floor - top - HEADROOM;
    const high = min(max(3, water), journey.settles ? COMES_HOME : HIGHEST);
    this.fall(journey, falling(seed, high, journey.settles));
    services.bus.emit('save:requested', { reason: 'checkpoint' });
  }

  private fall(journey: Journey, leg: Leg): void {
    journey.leg = leg;
    journey.stage = 'falls';
    journey.time = journey.told = 0;
    this.looked = -Infinity;
    this.company.passage.release();
    this.veil.toggleAttribute('data-shut', false);
  }

  /** It is down. */
  private touch(services: GameServices, journey: Journey): void {
    const { house } = this;
    const { settles } = journey;
    journey.time = 0;
    house.comeToRest();
    services.bus.emit('save:requested', { reason: 'checkpoint' });
    if (settles) {
      journey.stage = 'comes round';
      services.bus.emit('ui:notification', {
        kind: 'system',
        text:
          journey.found === 'nowhere'
            ? 'There was nothing down there to stand on. Your home has settled back where it was.'
            : 'Your home is back where you built it.',
      });
      return;
    }
    journey.stage = 'cold';
    this.veil.toggleAttribute('data-shut', true);
    this.sound('home_settles', null, 1);
  }

  private comeRound(services: GameServices, journey: Journey): void {
    const { company, kit } = this;
    const { home } = journey.adrift;
    journey.stage = 'comes round';
    journey.time = 0;
    this.veil.toggleAttribute('data-shut', false);
    const bunk = this.floor(home);
    const up = bunk ? company.wake(bunk) : Promise.resolve();
    void up.then(() => {
      if (!this.services || !kit.habitats.homes.includes(home)) return;
      const metres = Math.round(max(0, ...home.pieces.map(({ depth }) => depth)));
      const lost =
        journey.found && journey.found !== 'nowhere' ? journey.found.landing.lost.length : 0;
      services.bus.emit('ui:notification', {
        kind: 'system',
        text: `${String(metres)} metres down. ${
          lost ? 'What came off on the way is in your lockers, in parts. ' : ''
        }The bath plug can float you back up.`,
      });
    });
  }

  /** Where they lie: on the floor beside their own feet, along whichever way there is most room. */
  private floor(home: Home): Bunk | null {
    const { passage } = this.company;
    const [x, y, z] = passage.feet() ?? [];
    if (x === undefined || y === undefined || z === undefined) return null;
    const yaw = passage.yaw();
    let [best, way] = [0, yaw];
    for (let i = 0; i < 12; i++) {
      const angle = yaw + (i * PI) / 6;
      const to: Vec3 = [sin(angle), 0, cos(angle)];
      const free = min(
        ...[0.25, 0.7].map((up) => this.house.wall([x, y + up, z], to, 1.4)?.distance ?? 1.4),
      );
      // Behind them comes first, because that is how they fall.
      if (free > best + 0.05) [best, way] = [free, angle];
    }
    const out = max(0, min(0.62, best - 0.3));
    const at = (far: number, up: number): Vec3 => [x + sin(way) * far, y + up, z + cos(way) * far];
    return {
      bare: true,
      lie: () =>
        this.kit.habitats.homes.includes(home)
          ? { lying: at(out, LIES), sitting: at(out * 0.45, SITS), foot: way, room: yaw }
          : null,
    };
  }

  private end(): void {
    const { journey, services } = this;
    if (!journey) return;
    this.journey = null;
    journey.leavings?.dispose();
    this.house.setAdrift(null);
    services?.render.setDescent?.(null);
    this.veil.toggleAttribute('data-shut', false);
  }
  /** Something else has moved them. Everything stands where it really is. */
  private stop(): void {
    if (!this.journey) return;
    this.settle();
    const waits = this.journey.stage === 'dark';
    this.end();
    if (waits) this.company.passage.release();
  }

  // ------------------------------------------------------------------------------ Picture

  private readonly carried: Carried[] = [];
  private looked = -Infinity;
  private moved = false;
  private readonly eye = new Vector3();
  private readonly gaze = new Quaternion();
  private readonly pivot = new Vector3();
  private readonly shift = new Vector3();
  private readonly turn = new Quaternion();
  private readonly lean = new Quaternion();
  private readonly part = new Quaternion();
  private readonly angles = new Euler();

  /** Puts everything where it looks to be. The head and the lids do what they do from there. */
  readonly picture: GameSystem = {
    id: 'sinking-picture',
    order: SYSTEM_ORDER.render - 2,
    update: () => {
      this.settle();
      const { services, journey, pose } = this;
      if (!services || !journey || !this.active) return;
      const { camera } = services.render;
      const now = performance.now() / 1000;
      if (now - this.looked > LOOKS) {
        this.looked = now;
        this.gather(journey);
      }
      const [x, y, z] = journey.adrift.home.origin;
      this.pivot.set(x, y + 1.4, z);
      this.shift.set(pose.x, pose.y, pose.z);
      this.turn.setFromAxisAngle(UP, pose.yaw);
      this.lean.setFromEuler(this.angles.set(pose.pitch, 0, pose.roll));
      const follows = 1 - (1 - FOLLOWS) * this.company.share();
      this.eye.copy(camera.position);
      this.gaze.copy(camera.quaternion);
      this.moved = true;
      this.part.identity().slerp(this.lean, follows).premultiply(this.turn);
      const all = this.lean.premultiply(this.turn);
      this.carry(camera.position, all);
      camera.quaternion.premultiply(this.part);
      camera.updateMatrixWorld();
      for (const { object, position, quaternion, matrix } of this.carried) {
        position.copy(object.position);
        quaternion.copy(object.quaternion);
        matrix.copy(object.matrix);
        if (!object.matrixAutoUpdate) {
          object.matrix.decompose(object.position, object.quaternion, FULL);
          this.carry(object.position, all);
          object.quaternion.premultiply(all);
          object.matrix.compose(object.position, object.quaternion, FULL);
          object.matrixWorldNeedsUpdate = true;
        } else {
          this.carry(object.position, all);
          object.quaternion.premultiply(all);
        }
      }
    },
  };
  private carry(at: Vector3, turn: Quaternion): void {
    at.sub(this.pivot).applyQuaternion(turn).add(this.pivot).add(this.shift);
  }

  /** It has to run as well, after the frame is drawn. */
  readonly home: GameSystem = {
    id: 'sinking-home',
    order: SYSTEM_ORDER.render + 1,
    update: () => {
      this.settle();
    },
  };
  private settle(): void {
    if (!this.moved || !this.services) return;
    this.moved = false;
    const { camera } = this.services.render;
    camera.position.copy(this.eye);
    camera.quaternion.copy(this.gaze);
    camera.updateMatrixWorld();
    for (const { object, position, quaternion, matrix } of this.carried) {
      object.position.copy(position);
      object.quaternion.copy(quaternion);
      if (object.matrixAutoUpdate) continue;
      object.matrix.copy(matrix);
      object.matrixWorldNeedsUpdate = true;
    }
  }

  /** Whatever stands in a room, hangs on its walls or holds on to the outside of it. */
  private gather(journey: Journey): void {
    const { kit, house } = this;
    const { home } = journey.adrift;
    const view = house.viewOf(home);
    this.carried.length = 0;
    const layer = view?.root.parent;
    if (!layer) return;
    const berths = new Set(home.pieces.map((piece) => berthKey(home, piece)));
    const docks = kit.fleet.vessels.filter(({ berth }) => berth && berths.has(berth.key));
    const at: [number, number, number] = [0, 0, 0];
    for (const object of layer.children) {
      if (object === journey.leavings?.root) continue;
      object.position.toArray(at);
      const inside =
        object === view.root ||
        ALONG.test(object.name) ||
        (hypot(...at) > 0 && kit.habitats.roomAt(at)?.home === home) ||
        docks.some(({ position: [x, y, z] }) => hypot(x - at[0], y - at[1], z - at[2]) < 0.6);
      if (inside)
        this.carried.push({
          ...{ object, position: new Vector3(), quaternion: new Quaternion() },
          matrix: object.matrix.clone(),
        });
    }
  }

  dispose(): void {
    this.stop();
    for (const off of this.off.splice(0)) off();
    this.veil.remove();
    this.services = null;
  }
}
/** What belongs to a room but is drawn by itself, with its places given in the world. */
const ALONG =
  /^(photos-|home-figure|ceiling-sand|first-person-kit|suit$|sea-(piggyback|brood-egg)$)/;
const UP = new Vector3(0, 1, 0);
const FULL = new Vector3(1, 1, 1);
