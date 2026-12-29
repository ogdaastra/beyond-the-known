import { Mesh, type BufferGeometry, type MeshStandardMaterial } from 'three';
import {
  SYSTEM_ORDER,
  type ColliderHandle,
  type CreatureHabit,
  type GameServices,
  type GameSystem,
  type LargeBody,
  type Looming,
  type Unsubscribe,
  type Vec3,
} from '../contracts';
import { shoved, type Ball } from './bulk';
import { Cast, type Part } from './cast';
import {
  bonesHide,
  elder,
  elderBones,
  elderHide,
  elderLaid,
  elderSkin,
  lampAt,
  laidOut,
} from './elder-body';
import { Clearers, CLEARERS, guestLooks, seatsOn, SittingTenants, TENANTS } from './elder-guests';
import { girthAt, LENGTH, LINKS, SPACING } from './elder-pose';
import { LAST, LastNight, type Said } from './last-night';
import type { LivingSea, Senses } from './living-sea';
import { restings } from './resting';
import type { Point } from './round';
import { apart, clamp, ease, type Sea } from './sea';
import { enliven, hide } from './skin';

const { cos, exp, max, min, PI, round, sin } = Math;

/** Further off than this nothing of it is drawn. */
const SEEN = 125;
/** The same for those that live on it. */
const CLOSE = 70;
/** Metres round it at which the sea begins to go quiet, and at which it can't get any quieter. */
const HUSH = [74, 34] as const;
/** Everything that is solid, and what is said of it to whoever runs into that. */
const SOLID = 'last-orders';
/** Seconds without words for a sound that comes again and again. */
const WORDS = 90;
/** The lamps that light up the water. There are not lights enough for all of them. */
const GLOWS = [0, 1, 3, 5, 7, 9, 11, 13, 15] as const;
const whole: readonly Part[] = [[0, 0, 1]];

export type ElderHabit = Extract<CreatureHabit, 'sings_last' | 'empties_rooms' | 'sits_on_bones'>;

/** How far everything has come, so many days after it fell. */
export const comesTo = (days: number) => ({
  /** How much of its flesh is gone, and how much has grown on what is left. */
  rot: ease(days, 1.4, 7.2),
  moss: clamp((days - 5) / 17),
  clearers: ease(days, 0.06, 0.8) * (1 - ease(days, 6, 8.4)),
  /** They get out of the way of whatever grows larger than they do, or most of them. */
  tenants: ease(days, 4.2, 10.5) * (1 - 0.42 * ease(days, 13, 23)),
});

export interface ElderWays extends Pick<Senses, 'watch'> {
  /** Metres below the surface that their suit is made for. */
  rated(): number;
  /** Something is going on there that this must not get in the way of. */
  busy(at: Vec3): boolean;
  /** Vehicles that stand about, which nothing may be put into. */
  parked(): readonly Vec3[];
}

/** The oldest of them, its last song, and all that comes to live on it afterwards. */
export class ElderLife implements GameSystem {
  readonly id = 'elder-life';
  /** After the small ones, and before anybody asks who is about. */
  readonly order = SYSTEM_ORDER.gameplay;
  readonly one: LastNight;
  /** It is heard part by part for as long as its heart beats. */
  readonly bodies: readonly LargeBody[];
  private readonly laid = elderLaid();
  private readonly moss = { value: 0 };
  private readonly clearers = new Clearers();
  private readonly tenants = new SittingTenants();
  private services: GameServices | null = null;
  private cast: Cast<ElderHabit> | null = null;
  private flesh: Mesh<BufferGeometry, MeshStandardMaterial> | null = null;
  private bones: Mesh<BufferGeometry, MeshStandardMaterial> | null = null;
  /** The bones as they are inside of it, for the eye and for whoever swims against them. */
  private rest: BufferGeometry | null = null;
  private plain: { readonly rest: BufferGeometry; readonly laid: BufferGeometry } | null = null;
  private readonly off: Unsubscribe[] = [];
  private readonly sea: Sea;
  private solid: { readonly kind: 'flesh' | 'bones'; readonly handles: ColliderHandle[] } | null =
    null;
  private looks = 0;
  /** It lies on the bed as that is, and everybody knows where on it they belong. */
  private settled = false;
  private readonly balls: readonly (Ball & { readonly at: Point })[] = Array.from(
    { length: 15 },
    (_, i) => {
      const [half, low, high] = girthAt(i * 2 + 1);
      return { at: [0, 0, 0] as Point, girth: 0.5 * (half + (high - low) / 2) };
    },
  );
  private readonly was: Point = [0, 0, 0];
  private readonly way: Point = [0, 0, 0];
  private speed = 0;
  private readonly spot: Point = [0, 0, 0];
  private groans = 20;

  constructor(
    private readonly ways: ElderWays,
    private readonly living: LivingSea,
    random: () => number = Math.random,
  ) {
    this.sea = living.sea;
    this.one = new LastNight(restings, random);
    const { one } = this;
    const at =
      (x: number, y: number, back: number, along = 0) =>
      (out: Point) => {
        one.pose.lay([x, y, -back], along, out);
      };
    this.bodies = [
      {
        get far() {
          return one.mood === 'singing' || one.mood === 'last' ? one.far : Infinity;
        },
        get still() {
          return one.mood === 'last' ? ease(one.since, 2, LAST) : 0;
        },
        // Slower than any other, and slower again towards the end.
        get beats() {
          return 6.4 + 7 * (one.mood === 'last' ? ease(one.since, 0, LAST) : 0);
        },
        pace: 0.78,
        chest: at(0, -0.6, 11),
        limbs: [at(0, 0, LENGTH), at(11.4, -1.1, 14, 0.95), at(-11.4, -1.1, 14, 0.95)],
      },
    ];
  }

  init(services: GameServices): void {
    if (this.services) throw new Error('It is out there already');
    this.services = services;
    const { bus, content, render, world } = services;
    const kinds = content.bundle.creatures.filter(({ deprecated }) => !deprecated);
    const kind = (habit: ElderHabit) => kinds.find((one) => one.habit === habit);
    const own = kind('sings_last');
    if (!own) return;
    const cast = (this.cast = new Cast(services, this.ways));
    cast.offer('sings_last', own);
    for (const [habit, most] of [
      ['empties_rooms', CLEARERS],
      ['sits_on_bones', TENANTS],
    ] as const) {
      const guest = kind(habit);
      if (!guest) continue;
      cast.offer(habit, guest);
      cast.draw(habit, guestLooks[habit], most);
    }
    const lay = (name: string, geometry: BufferGeometry, material: MeshStandardMaterial) => {
      const mesh = new Mesh(geometry, material);
      mesh.name = name;
      mesh.frustumCulled = false;
      mesh.visible = false;
      render.add(mesh, 'world');
      return mesh;
    };
    const flesh = (this.flesh = lay('elder', elder(), elderSkin()));
    flesh.matrixAutoUpdate = false;
    enliven(flesh.material, { ...elderHide, uniforms: this.laid }, cast.time);
    this.rest = elderBones();
    const bones = (this.bones = lay('elder-bones', this.rest.clone(), hide(0.82)));
    enliven(bones.material, { ...bonesHide, uniforms: { fallMoss: this.moss } }, cast.time);
    const plain = elderBones(false);
    this.plain = { rest: plain, laid: plain.clone() };
    this.off.push(
      bus.on('save:loaded', () => {
        this.lift();
      }),
    );
    if (world.addWaterMover) this.off.push(world.addWaterMover((at, out) => this.flow(at, out)));
  }

  private get hour(): number {
    const { sky, clock } = this.services ?? {};
    return sky?.seconds ?? clock?.elapsed ?? 0;
  }

  /** Where it lies, and for how many days it has, once it does. */
  get lies(): { readonly at: Vec3; readonly heading: number; readonly days: number } | null {
    const { fell, mood } = this.one;
    if (!fell || mood !== 'down' || !this.settled) return null;
    return { at: fell.at, heading: fell.heading, days: this.one.age(this.hour) };
  }

  /** What is left of it in the end, where that lies in the world: three corners to a face. */
  skeleton(): BufferGeometry | null {
    return this.settled && this.plain ? this.plain.laid : null;
  }

  /** What it takes up of the bed, so that nothing grows up through it. */
  get covers(): readonly { readonly position: Vec3; readonly size: number }[] {
    const { mood, pose } = this.one;
    if (mood !== 'down' || !this.settled) return [];
    return this.balls.map(({ girth }, i) => ({
      position: pose.spine[round((i * 2 + 1) / SPACING)] ?? [0, 0, 0],
      size: max(0.5, girth * 0.72),
    }));
  }

  /** While it sings for the last time, and until it is on the bed, nothing else has anything to say. */
  get heard(): number {
    const { mood, far, since } = this.one;
    if (mood === 'last') return ease(since, 0, 3) * (1 - ease(far, 90, 190));
    if (mood === 'falling') return 1 - ease(far, 60, 130);
    return 0;
  }

  /** Somebody could be about to hear it. */
  get near(): boolean {
    return this.one.about;
  }

  get looming(): readonly Looming[] {
    const { mood, far, heart } = this.one;
    if (mood !== 'last' && mood !== 'falling' && mood !== 'singing') return [];
    if (far > HUSH[0] * 1.5) return [];
    return [{ at: heart, far, hush: HUSH, mood: 'calm', minds: false }];
  }

  private flow(at: Vec3, out: Point): boolean {
    const { one, solid } = this;
    if (one.mood === 'abroad' || solid || one.far > 60) return false;
    if (one.mood === 'down' && (!this.settled || comesTo(one.age(this.hour)).rot > 0.6))
      return false;
    return shoved(at, this.balls, this.way, this.speed, out);
  }

  update(dt: number): void {
    const { services, cast, one, sea, ways } = this;
    if (!services || !cast || services.clock.paused || dt <= 0) return;
    cast.begin(dt);
    const { eye } = cast;
    one.update(sea, dt, { hour: this.hour, rated: ways.rated(), busy: ways.busy(eye) });
    for (const { what, at } of one.heard.splice(0)) this.say(what, at);
    if (one.about) this.moves(dt, eye);
    else if (one.mood === 'down') this.stays(dt, eye, services);
    else this.show(false, false);
    if (one.landed) {
      one.landed = false;
      this.lands();
    }
    cast.end();
  }

  private say(what: Said, at: Vec3): void {
    const { cast, services, one } = this;
    if (!cast || !services) return;
    if (what === 'phrase') {
      cast.sing(one.far > 90 ? 'elder_far' : 'elder_song', at, WORDS, undefined, true);
    } else if (what === 'calls') cast.sing('elder_calls', at, WORDS);
    else cast.sing(`elder_${what}`, at, 5, undefined, true);
  }

  private show(flesh: boolean, bones: boolean): void {
    if (this.flesh) this.flesh.visible = flesh;
    if (this.bones) this.bones.visible = bones;
    if (flesh || bones) return;
    for (const habit of ['empties_rooms', 'sits_on_bones'] as const)
      this.cast?.herd(habit)?.show(0);
  }

  /** The skin goes where the pose is. */
  private wear(rot: number): void {
    const { laid, one } = this;
    const { pose } = one;
    laid.skinSpine.value.forEach((joint, i) => {
      const [x, y, z] = pose.spine[i] ?? [0, 0, 0];
      joint.set(x, y, z);
    });
    laid.fallSides.value.forEach((side, i) => {
      const [x, y, z] = pose.sides[i] ?? [1, 0, 0];
      side.set(x, y, z);
    });
    pose.fins.forEach((angle, i) => (laid.fallFins.value[i] = angle));
    laid.fallTail.value = pose.tail;
    laid.fallBeat.value = one.beat;
    laid.fallLife.value = one.life;
    laid.fallLit.value = one.lit;
    laid.fallWave.value = one.wave;
    laid.fallSong.value = one.song;
    laid.fallRot.value = rot;
    this.balls.forEach(({ at }, i) => pose.lay([0, 0, -(i * 2 + 1)], 0, at));
  }

  /** Alive, or on its way down. */
  private moves(dt: number, eye: Vec3): void {
    const { one, sea, spot, was, way } = this;
    const { heart, pose, lit, far } = one;
    if (this.solid) this.lift();
    this.settled = false;
    const seen = far < SEEN;
    this.show(seen, false);
    if (!seen && far > 200) return;
    this.wear(0);
    for (const k of [0, 1, 2] as const) {
      way[k] = (heart[k] - was[k]) / dt;
      was[k] = heart[k];
    }
    const speed = Math.hypot(...way);
    this.speed = min(3, speed);
    for (const k of [0, 1, 2] as const) way[k] = speed > 8 ? 0 : way[k] / max(0.01, speed);
    this.living.others.push({ position: heart, reach: 11, hunts: false });
    if (!seen) return;
    this.trace(eye);
    // The lamps on this side of it light the water round them, and swell as the song goes by.
    for (const i of GLOWS) {
      const burns = clamp(lit - i) * (0.3 + 0.7 * one.life);
      if (burns <= 0) continue;
      const back = lampAt(i);
      const [x, , z] = pose.sides[round(back / SPACING)] ?? [1, 0, 0];
      const side = x * (eye[0] - heart[0]) + z * (eye[2] - heart[2]) < 0 ? -1 : 1;
      pose.lay([side * (girthAt(back)[0] + 0.12), 0.08, -back], 0, spot);
      const swell = one.song * exp(-(((i - one.wave) / 1.6) ** 2));
      sea.halo(spot, (i ? 1.1 : 1.5) + 0.9 * swell, (0.42 + 0.55 * swell) * burns, 'warm');
    }
  }

  /** The scanner finds any part of it, alive or dead. */
  private trace(eye: Vec3): void {
    const { cast, balls } = this;
    if (!cast) return;
    for (const { at, girth } of balls)
      if (apart(at, eye) < girth + 12) cast.trace('sings_last', at, [0, 0, 1], whole, girth);
  }

  /** All that it lifts off the bed as it comes down on it. */
  private lands(): void {
    const { one, sea, spot } = this;
    if (one.far > 90) return;
    for (let i = 0; i < 120; i++) {
      const back = 2 + ((i * 0.618034) % 1) * 30;
      const side = i % 2 ? 1 : -1;
      const [half, low] = girthAt(back);
      const out = 0.8 + 0.7 * ((i * 0.37) % 1);
      one.pose.lay([side * half * out, low + 0.2, -back], 0, spot);
      const [fx, , fz] = one.pose.sides[min(LINKS - 1, round(back / SPACING))] ?? [1, 0, 0];
      const push = side * (0.9 + 1.4 * ((i * 0.71) % 1));
      sea.stir(
        'silt',
        spot,
        [fx * push, 0.35 + 0.7 * ((i * 0.53) % 1), fz * push],
        0.5 + 0.9 * ((i * 0.29) % 1),
        6 + 9 * ((i * 0.83) % 1),
      );
    }
  }

  /** On the bed, and for how long. */
  private stays(dt: number, eye: Vec3, services: GameServices): void {
    const { one, sea } = this;
    const { fell, far, pose } = one;
    if (!fell || far > SEEN + 40) {
      this.show(false, false);
      if (far > 330) this.lift();
      return;
    }
    if (!this.settled && !this.settle()) {
      this.show(false, false);
      return;
    }
    const days = one.age(this.hour);
    const { rot, moss, clearers, tenants } = comesTo(days);
    const seen = far < SEEN;
    this.show(seen && rot < 0.999, seen && rot > 0.02);
    this.wear(rot);
    this.moss.value = moss;
    this.speed = 0;
    this.looks -= dt;
    if (this.looks <= 0) {
      this.looks = 1;
      this.firm(services, rot > 0.62 ? 'bones' : 'flesh');
    }
    if (!seen) return;
    this.trace(eye);
    const { cast } = this;
    if (!cast) return;
    const { visitor, dark, time, still } = sea;
    const close = far < CLOSE;
    const eels = cast.herd('empties_rooms');
    if (eels) {
      const haste = visitor.under && visitor.speed > 2.6 && far < 5 ? visitor.position : null;
      const count = close ? this.clearers.update(dt, clearers, haste) : 0;
      this.clearers.draw(eels, count, eye, (at, nose) => {
        cast.trace('empties_rooms', at, nose, eel);
      });
      const { tugs } = this.clearers;
      if (tugs && far < 14) cast.sing('clearer_tug', tugs, 120);
    }
    const tufts = cast.herd('sits_on_bones');
    if (tufts)
      this.tenants.draw(
        ...([tufts, dt, still ? 8 : time, close ? tenants : 0] as const),
        max(dark, ease(-eye[1], 45, 80)),
        visitor.near && !visitor.craft ? visitor.position : null,
        eye,
        (at, size) => {
          cast.trace('sits_on_bones', at, [0, 0, 1], tuft, size);
        },
      );
    if (tenants > 0.3 && dark > 0.4)
      for (let i = 0; i < 5; i++) {
        pose.lay([0, 1.2, -(8 + 3.1 * i)], 0, this.spot);
        sea.halo(this.spot, 2.6, 0.16 * tenants * dark, 'warm');
      }
    this.groan(dt, days);
  }

  /** It gives, now and then, for as long as there is weight on it. */
  private groan(dt: number, days: number): void {
    const { one, cast } = this;
    this.groans -= dt;
    if (this.groans > 0 || one.far > 38) return;
    this.groans = 45 + 70 * (0.5 + 0.5 * sin(days * 977));
    if (days < 9) cast?.sing('elder_settles', one.heart, 300);
  }

  /** Lay all of it out on the bed as that is, once that is there. */
  private settle(): boolean {
    const { one, bones, rest, plain, sea } = this;
    const { fell, pose } = one;
    if (!fell || !bones || !rest || !plain) return false;
    for (const k of [-1, 0, 1]) {
      const [x, z] = [fell.at[0] + 18 * k * sin(fell.heading), fell.at[2] + 18 * k * cos(fell.heading)]; // prettier-ignore
      if (sea.floor(x, z) === null) return false;
    }
    pose.lies(fell, (x, z, below) => sea.floor(x, z, below));
    laidOut(bones.geometry, rest, pose, fell.at);
    bones.position.set(...fell.at);
    laidOut(plain.laid, plain.rest, pose, fell.at);
    this.clearers.settle(pose);
    const still = plain.rest.getAttribute('position');
    this.tenants.settle(
      seatsOn(
        plain.laid.getAttribute('position').array,
        plain.laid.index?.array ?? [],
        (corner) => clamp(-still.getZ(corner) / LENGTH),
        fell.at,
        (x, z) => sea.floor(x, z, fell.at[1] + 9) ?? fell.at[1],
      ),
    );
    this.settled = true;
    return true;
  }

  /** Make it solid, unless somebody or something of theirs would be shut in. */
  private firm({ physics }: GameServices, kind: 'flesh' | 'bones'): void {
    const { one, plain, solid } = this;
    if (solid?.kind === kind || !one.fell || !plain) return;
    const { position } = this.sea.visitor;
    // All of the bones are inside of the flesh, so whoever is out of that is out of them as well.
    if (!solid) {
      const inside = (at: Vec3, room: number) =>
        this.balls.some((ball) => apart(ball.at, at) < ball.girth + room);
      if (inside(position, 1.1) || this.ways.parked().some((at) => inside(at, 3.6))) return;
    }
    this.soften();
    const { at } = one.fell;
    const handles: ColliderHandle[] = [];
    if (kind === 'bones') {
      const { array } = plain.laid.getAttribute('position');
      handles.push(
        physics.addCollider({
          shape: {
            kind: 'trimesh',
            vertices: new Float32Array(array),
            indices: new Uint32Array(plain.laid.index?.array ?? []),
          },
          ...{ position: at, group: 'static', userData: SOLID },
        }),
      );
    } else
      for (let back = 0; back < 34; back += back < 4 ? 2 : 3.5) {
        const points: number[] = [];
        for (const z of [back, min(34, back + (back < 4 ? 2 : 3.5))]) {
          const [half, low, high] = girthAt(z);
          for (let i = 0; i < 10; i++) {
            const turn = (i / 10) * 2 * PI;
            const y = (low + high) / 2 + ((high - low) / 2) * sin(turn);
            one.pose.lay([half * cos(turn) * 0.97, y * 0.97, -z], 0, this.spot);
            for (const k of [0, 1, 2] as const) points.push(this.spot[k] - at[k]);
          }
        }
        handles.push(
          physics.addCollider({
            shape: { kind: 'hull', points: new Float32Array(points) },
            ...{ position: at, group: 'static', userData: SOLID },
          }),
        );
      }
    this.solid = { kind, handles };
  }

  private soften(): void {
    for (const handle of this.solid?.handles ?? []) this.services?.physics.removeCollider(handle);
    this.solid = null;
  }

  /** Nothing of it is there any more, until it is laid out again. */
  private lift(): void {
    this.soften();
    this.settled = false;
    this.show(false, false);
  }

  dispose(): void {
    this.soften();
    for (const off of this.off.splice(0)) off();
    for (const mesh of [this.flesh, this.bones])
      if (mesh) {
        this.services?.render.remove(mesh);
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
    this.rest?.dispose();
    this.plain?.rest.dispose();
    this.plain?.laid.dispose();
    this.cast?.dispose();
    this.flesh = this.bones = this.rest = this.plain = this.cast = this.services = null;
  }
}

const eel: readonly Part[] = [
  [0.5, 0, 0.1],
  [0, 0, 0.1],
  [-0.5, 0, 0.1],
];
const tuft: readonly Part[] = [[0, 0.2, 0.2]];
