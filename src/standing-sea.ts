import { Vector3 } from 'three';
import { z } from 'zod';
import type { WellVoice } from './audio/well-voice';
import {
  audioCueId,
  SYSTEM_ORDER,
  type ColliderHandle,
  type GameServices,
  type GameSystem,
  type SaveSectionProvider,
  type Unsubscribe,
  type Vec3,
} from './contracts';
import { Structure, upright, type Walls } from './core/walls';
import { BUBBLE, Commotion, DROP, DUST } from './expedition/commotion';
import { HangingDrops } from './hanging-drops';
import { KEPT, LeftRings } from './left-rings';
import { ease, Parting, SHUTS, type Company } from './parting';
import { hasRoom, PartingTime } from './parting-time';
import type { ThreeRenderService } from './rendering';
import { headed, HEADS, WellVisitor } from './wildlife/well-visitor';

const { cos, exp, hypot, max, min, PI, random, sin } = Math;

/** What it has to know of whoever it opens for. */
export interface Someone {
  /** They are in the water by themselves, and nothing else has their mind or is about to happen. */
  readonly free: () => boolean;
  /** They are at something that cannot go on in there, such as flying a craft. */
  readonly away: () => boolean;
  /** Homes and craft, which it keeps well clear of. */
  readonly built: () => Pick<Walls, 'gap'> | null;
  /** Seconds for which they have kept their eyes shut. */
  readonly listens: () => number;
  /** They asked for less movement. */
  readonly still: () => boolean;
  /** A wall of water goes over them, this hard from 0 to 1. */
  readonly washed: (hard: number) => void;
  /** The beat, as it goes through whoever stands on the ground. */
  readonly beaten: (loud: number) => void;
  /** They have never seen anything like it. */
  readonly marvels: (what: string) => void;
  /** A hand may be laid on something at this place, which moves. Returns how to take that back. */
  readonly touches: (at: Vec3) => { readonly id: string; readonly stop: Unsubscribe };
}

/** Metres to anything built: before it begins, and once it stands open. */
const [CLEAR, BARS] = [48, 31];
/** Seconds until the great one comes, and how long that still has to be open for it to come at all. */
const [COMES, NEEDS] = [24, 120];
/** Seconds between two looks at where they are. */
const LOOKS = 0.5;
/** Seconds that a hand stays on it. */
const PETS = 5.5;
const FOAM = 0xcdeeee;
const SILT = 0x9a9382;
const NOWHERE: Vec3 = [0, -9999, 0];

const section = z.object({
  seen: z.number().int().min(0),
  waited: z.number().min(0),
  rings: z.array(z.tuple([z.number(), z.number()])).max(KEPT),
});
type Saved = z.infer<typeof section>;

/** The way from an ear to somewhere, as the sea round it is heard. */
const toEar = (at: Vec3, eye: Vec3): Vec3 => [at[0] - eye[0], at[1] - eye[1], at[2] - eye[2]];

/**
 * Once in a long while the beat stops, and the sea stands still for somebody. It comes down round
 * them, sets them on its bed, and draws back. They can walk there for some minutes, and it goes with
 * them. Then the beat is back, and so is the sea.
 */
export class StandingSea implements GameSystem {
  readonly id = 'standing-sea';
  readonly order = SYSTEM_ORDER.input + 11;
  readonly parting = new Parting();
  readonly time = new PartingTime();
  readonly drops = new HangingDrops();
  visitor: WellVisitor | null = null;
  private rings: LeftRings | null = null;
  private stuff: Commotion | null = null;
  private services: GameServices | null = null;
  private readonly clock = { value: 0 };
  private readonly off: Unsubscribe[] = [];
  private readonly was: [number, number, number] = [0, 0, 0];
  private readonly along: [number, number] = [0, 0];
  private lookIn = 0;
  private fits = false;
  private over = false;
  private mood = this.parting.mood;
  private hush = 0;
  private struck = false;
  private came = false;
  private burstIn = 0;
  private soundIn = 0;
  private bubbles = 0;
  private walls: Structure | null = null;
  private solid: ColliderHandle[] = [];
  /** Where a hand can be laid on it, and since when one is there. */
  private readonly snout: [number, number, number] = [...NOWHERE];
  private petting = 0;
  private readonly at = new Vector3();
  private readonly way = new Vector3();

  constructor(
    private readonly someone: Someone,
    private readonly voice: WellVoice,
  ) {}

  init(services: GameServices): void {
    this.services = services;
    const { bus, render, world } = services;
    const { well, look } = this.parting;
    world.partSea?.(well);
    (render as ThreeRenderService).partSea(well, look);
    this.visitor = new WellVisitor(render, this.clock);
    this.rings = new LeftRings(render, this.bed);
    this.stuff = new Commotion('standing-sea');
    // In front of the wall, which is itself drawn over all that is behind it.
    this.stuff.mesh.renderOrder = 2;
    render.add(this.stuff.mesh, 'effects');
    const pull = world.addWaterMover?.((at, out) => this.pull(at, out));
    if (pull) this.off.push(pull);
    const { id, stop } = this.someone.touches(this.snout);
    this.off.push(
      stop,
      bus.on('interaction:performed', ({ target }) => {
        if (target === id && this.visitor?.mood === 'looking') this.pet();
      }),
      bus.on('player:whistled', ({ position, open }) => {
        if (open && this.parting.open) this.parting.sound(1, position[1]);
      }),
      bus.on('save:loaded', () => {
        this.stop();
      }),
      bus.on('survival:collapsed', () => {
        this.stop();
      }),
    );
  }

  /** The sea has gone quiet for it, from 0 to 1. */
  get quiet(): number {
    return this.hush;
  }
  /** Waves lie down for as long as it lasts. */
  get calm(): number {
    const { mood, since } = this.parting;
    if (mood === 'shut') return 0;
    if (mood === 'signs') return ease(since, 0, 9);
    return mood === 'after' ? 1 - ease(since, 6, 24) : 1;
  }
  /** They stand on the bed, with air over them. */
  get inside(): boolean {
    const eye = this.services?.render.camera.position;
    return !!eye && this.parting.well.holds([eye.x, eye.y, eye.z]);
  }
  /** It has all of their mind. */
  get rapt(): boolean {
    return this.parting.busy && this.parting.mood !== 'after';
  }
  /** Where a palm lies on something large, if one does. */
  get palm(): Vec3 | null {
    return this.petting > 0 ? this.snout : null;
  }

  /** What nobody can swim through, for all that lives in the sea. */
  *structures(): Generator<Structure> {
    if (this.walls) yield this.walls;
  }

  /** The bed under a place in open water. */
  private readonly bed = (x: number, z: number): number | null =>
    this.services?.world.heightAt(x, z, 0) ?? null;

  /** The sea sets them down before it draws back, and throws them about when it comes in again. */
  private pull([x, y, z]: Vec3, out: [number, number, number]): boolean {
    const { mood, since, well, look } = this.parting;
    if (mood === 'signs' || mood === 'opening') {
      const strong = mood === 'signs' ? min(1, max(0, since - 9) / 8) : 1;
      const far = hypot(well.x - x, well.z - z);
      if (strong <= 0 || far > 24) return false;
      out[0] = out[2] = 0;
      out[1] = -1.7 * strong * (far < 12 ? 1 : (24 - far) / 12);
      return true;
    }
    if (mood !== 'closing' && mood !== 'after') return false;
    const left =
      (mood === 'closing' ? look.broken : max(0, 1 - since / 5)) *
      (this.someone.still() ? 0.25 : 1);
    if (left < 0.05) return false;
    const t = look.time;
    out[0] = left * (3.1 * sin(t * 1.7) + 1.4 * sin(t * 3.9 + 1));
    out[1] = left * (1.6 * sin(t * 2.3 + 2) + 0.7);
    out[2] = left * (3.1 * cos(t * 1.5) + 1.4 * cos(t * 4.3));
    return y < 0;
  }

  /** It opens here and now. */
  call(): void {
    const { services, parting, time, voice } = this;
    if (!services || parting.busy) return;
    this.over = false;
    this.came = this.struck = false;
    time.began();
    voice.expect();
    services.audio.expect?.(['giant_hello', 'giant_near', 'wave_over'].map(audioCueId));
    parting.begin(this.company(services.render.camera.position.toArray()));
    this.alarm(46);
  }

  /** Whatever is near makes off. */
  private alarm(metres: number): void {
    const { well } = this.parting;
    this.services?.bus.emit('wildlife:alarm', { position: [well.x, -4, well.z], metres });
  }

  private company(eye: Vec3): Company {
    return { eye, along: this.along, bed: this.bed, over: this.over };
  }

  private stop(): void {
    this.parting.shut();
    this.visitor?.vanish();
    this.drops.clear();
    this.hush = this.petting = 0;
    this.lookIn = 2;
    this.fits = false;
  }

  update(dt: number): void {
    const { services, parting, was, along, someone, time } = this;
    if (!services || services.clock.paused || dt <= 0) return;
    const eye = services.render.camera.position.toArray();
    const moved = hypot(eye[0] - was[0], eye[1] - was[1], eye[2] - was[2]);
    // Somebody who is suddenly elsewhere has been taken there.
    const taken = moved > 12;
    along[0] = taken ? 0 : (eye[0] - was[0]) / dt;
    along[1] = taken ? 0 : (eye[2] - was[2]) / dt;
    was.splice(0, 3, ...eye);
    if (taken && parting.busy) this.stop();

    this.lookIn -= dt;
    if (this.lookIn <= 0) {
      this.lookIn = LOOKS;
      this.look(eye);
    }
    if (!parting.busy && time.update(dt, eye, this.fits, someone.listens())) this.call();

    parting.update(dt, this.company(eye));
    this.clock.value += dt;
    const wanted = this.quietness();
    this.hush += (wanted - this.hush) * (1 - exp(-dt * (wanted > this.hush ? 0.9 : 0.6)));
    if (!parting.busy && this.hush < 0.01) this.hush = 0;
    if (parting.mood !== this.mood) this.turned(parting.mood, this.mood);
    this.mood = parting.mood;
    const { sky } = services;
    this.stuff?.update(dt, sky?.daylight ?? 1, !parting.well.holds(eye));
    if (!parting.busy) {
      this.walls = null;
      this.sound(dt, eye);
      return;
    }
    if (someone.still()) parting.look.broken = min(parting.look.broken, 0.6);
    this.hanging(dt, eye);
    this.visits(dt, eye);
    this.keepOut();
    this.water(dt, eye);
    this.sound(dt, eye);
  }

  /** Whether it could begin here, or has to end. */
  private look(eye: Vec3): void {
    const { someone, parting } = this;
    const gap = () => someone.built()?.gap(eye, 60) ?? 60;
    if (parting.busy) {
      const { well } = parting;
      const deep = -(this.bed(well.x, well.z) ?? 0);
      this.over = someone.away() || deep < 6 || deep > 52 || eye[1] > 0.6 || gap() < BARS;
      return;
    }
    this.fits = someone.free() && gap() > CLEAR && hasRoom(eye, this.bed);
  }

  private quietness(): number {
    const { mood, since } = this.parting;
    if (mood === 'shut') return 0;
    if (mood === 'closing') return 0.7;
    return mood === 'after' ? 0.7 * (1 - ease(since, 4, 20)) : 1;
  }

  private turned(mood: Parting['mood'], from: Parting['mood']): void {
    const { voice, someone, parting, services } = this;
    if (mood === 'signs') voice.say('Everything stops.');
    else if (mood === 'opening') this.alarm(60);
    else if (mood === 'open') {
      someone.marvels('standing sea');
      voice.say('Water runs down on every side.');
    } else if (mood === 'closing') {
      voice.beat(0.62);
      voice.say('The beat is back.');
      someone.beaten(1);
      parting.sound(1.4, -parting.deep);
      this.struck = false;
      this.visitor?.leave();
    } else if (mood === 'after' && from === 'closing') {
      const { well } = parting;
      this.rings?.leave(well.x, well.z);
      services?.bus.emit('save:requested', { reason: 'checkpoint' });
    }
  }

  private hanging(dt: number, eye: Vec3): void {
    const { drops, parting, voice } = this;
    const { well, look, wide, mood } = parting;
    if (mood === 'closing') drops.fall();
    if (well.open) {
      const ring = look.rings[1];
      drops.update(dt, { well, wide, time: look.time, ring }, eye, this.bed, look);
    } else drops.clear();
    let heard = 0;
    for (const { at, size, face } of drops.burst.splice(0)) {
      this.splash(at, size, face ? 5 : 3);
      if (size < 0.03 && !face) continue;
      if (heard++ < 5) voice.drip(toEar(at, eye), size);
    }
  }

  private splash([x, y, z]: Vec3, size: number, most: number): void {
    const { at, way, stuff } = this;
    if (!stuff || this.someone.still()) return;
    for (let i = min(most, 1 + Math.round(size * 30)); i > 0; i--) {
      const turn = random() * 2 * PI;
      at.set(x, y, z);
      way.set(cos(turn) * random() * 1.2, 0.5 + 1.5 * random(), sin(turn) * random() * 1.2);
      const wide = 0.008 + size * 0.14 * random();
      stuff.puff(DROP, at, way, 0.5, [wide, wide], FOAM, 0.7, 9.8);
    }
  }

  /** One of the largest comes to look at the hole in its sea, once in all the time that it stands. */
  private visits(dt: number, eye: Vec3): void {
    const { visitor, parting, services, someone } = this;
    if (!visitor || !services) return;
    const { well, look, mood, since, left } = parting;
    if (mood === 'open' && !this.came && since > COMES && left > NEEDS) this.invite();
    visitor.update(dt, well, eye, this.bed, someone.still());
    if (visitor.news === 'through') {
      parting.sound(0.9, visitor.nose[1]);
      this.voice.burst(toEar(visitor.nose, eye), 0.2, 0.6);
      someone.marvels('visitor in the open sea');
    }
    if (visitor.news === 'speaks') this.speaks('giant_hello');
    if (visitor.news === 'out') this.voice.burst(toEar(visitor.nose, eye), 0.15, 0.7);
    look.hole = [...visitor.hole];
    const looking = visitor.mood === 'looking';
    if (this.petting > 0) {
      this.petting = looking ? max(0, this.petting - dt) : 0;
      visitor.stay(dt);
    }
    visitor.nearest(eye, this.snout);
    if (!looking) this.snout.splice(0, 3, ...NOWHERE);
    this.harden(visitor.inside);
  }

  private pet(): void {
    this.petting = PETS;
    if (this.visitor?.soothe()) this.speaks('giant_hello');
  }

  private speaks(cue: string): void {
    const { visitor, parting, services } = this;
    if (!visitor || !services) return;
    parting.sound(1, visitor.nose[1]);
    parting.look.quiver = 1;
    services.bus.emit('audio:cue', { cue: audioCueId(cue), position: [...visitor.nose] });
  }

  /** Nobody walks through its head. */
  private harden(inside: boolean): void {
    const { visitor, services } = this;
    if (!visitor || !services) return;
    const { physics } = services;
    if (!inside) {
      for (const one of this.solid.splice(0)) physics.removeCollider(one);
      return;
    }
    const spots = visitor.heads();
    if (!this.solid.length)
      this.solid = HEADS.map(({ radius }, i) =>
        physics.addCollider({
          group: 'static',
          position: spots[i] ?? NOWHERE,
          shape: { kind: 'sphere', radius },
        }),
      );
    else
      this.solid.forEach((one, i) => {
        physics.moveCollider?.(one, spots[i] ?? NOWHERE, [0, 0, 0, 1]);
      });
  }

  /** It comes, once. */
  invite(): void {
    const { visitor, parting, services } = this;
    if (!visitor || !services) return;
    this.came = true;
    const looks = services.render.camera.getWorldDirection(this.way).toArray();
    visitor.come(parting.well, headed(looks), -parting.deep);
  }

  /** Whatever swims stays on its side of the wall. */
  private keepOut(): void {
    const { well, deep, wide } = this.parting;
    if (!well.open || wide < 2) {
      this.walls = null;
      return;
    }
    const half = well.radius(-deep * 0.4) + 0.6;
    this.walls = new Structure(
      [
        {
          at: [well.x, -deep / 2, well.z],
          half: [half, deep / 2 + 2, half],
          axes: upright(0),
          cut: half * 1.414,
          moves: true,
          air: true,
        },
      ],
      false,
    );
  }

  /** White water, bubbles and sand, once it lets go. */
  private water(dt: number, eye: Vec3): void {
    const { parting, someone, stuff, services, at, way, voice } = this;
    const { mood, since, well, wide, deep } = parting;
    const calm = someone.still();
    if (mood === 'closing' && since > SHUTS.holds * 0.8 && !this.struck) {
      this.burstIn -= dt;
      if (this.burstIn <= 0) {
        this.burstIn = 0.1 + 0.16 * random();
        const turn = random() * 2 * PI;
        const from: Vec3 = [well.x + wide * cos(turn), -deep + 3, well.z + wide * sin(turn)];
        if (random() < 0.5) voice.burst(toEar(from, eye), 0.2, 0.45 + 0.4 * random());
        // Sand jumps ahead of it.
        for (let i = calm ? 0 : 7; i > 0 && stuff; i--) {
          const round = turn + (random() - 0.5) * 1.5;
          const [x, z] = [well.x + wide * cos(round), well.z + wide * sin(round)];
          at.set(x, (this.bed(x, z) ?? -deep) + 0.3, z);
          way.set(-cos(round) * 7, 2 + 2 * random(), -sin(round) * 7);
          stuff.puff(DUST, at, way, 1.7, [1.2, 5.2], random() < 0.85 ? FOAM : SILT, 0.75, -0.2);
          for (let k = 0; k < 4; k++) {
            at.y = -deep + 1 + 7 * random();
            way.set(
              -cos(round) * (4 + 7 * random()),
              2 + 5 * random(),
              -sin(round) * (4 + 7 * random()),
            );
            const size = 0.03 + 0.14 * random() ** 3;
            stuff.puff(DROP, at, way, 1.3, [size, size], FOAM, 0.85, 9.8);
          }
        }
      }
    }
    const wet = !well.holds(eye) && eye[1] < 0;
    if (mood === 'closing' && !this.struck && wet && since > SHUTS.holds) {
      this.struck = true;
      this.bubbles = calm ? 60 : 340;
      for (let i = calm ? 0 : 46; i > 0 && stuff; i--) {
        const turn = random() * 2 * PI;
        const far = 1.5 + 4 * random();
        at.set(eye[0] + far * cos(turn), eye[1] - 1.5 + 3.5 * random(), eye[2] + far * sin(turn));
        way.set((random() - 0.5) * 5, (random() - 0.3) * 3, (random() - 0.5) * 5);
        stuff.puff(DUST, at, way, 1.6 + 1.8 * random(), [1.4, 4.2], FOAM, 0.8, -0.3);
      }
      someone.washed(calm ? 0.4 : 1);
      services?.bus.emit('audio:cue', { cue: audioCueId('wave_over'), position: null });
      services?.bus.emit('wildlife:alarm', { position: [...eye], metres: 30 });
    }
    if (this.bubbles <= 0 || !stuff) return;
    for (let i = min(this.bubbles, Math.ceil(170 * dt)); i > 0; i--, this.bubbles--) {
      const turn = random() * 2 * PI;
      const far = 0.5 + 4.5 * random();
      at.set(eye[0] + far * cos(turn), eye[1] - 1.6 + 3 * random(), eye[2] + far * sin(turn));
      way.set((random() - 0.5) * 3, (random() - 0.6) * 2, (random() - 0.5) * 3);
      const size = 0.012 + 0.07 * random() ** 3;
      stuff.puff(BUBBLE, at, way, 1.6 + 2.4 * random(), [size, size * 1.3], FOAM, 0.8);
    }
  }

  private sound(dt: number, eye: Vec3): void {
    this.soundIn -= dt;
    if (this.soundIn > 0) return;
    this.soundIn = 0.12;
    const { mood, since, well, look, wide } = this.parting;
    const inside = well.holds(eye) ? 1 : 0.35;
    const [dx, dz] = [eye[0] - well.x, eye[2] - well.z];
    const off = hypot(dx, dz);
    const gap = max(0.5, well.radius(eye[1]) - off);
    const near = off > 0.5 ? min(1, off / max(1, wide)) : 0;
    const from = off > 0.5 ? toEar([eye[0] + dx / off, eye[1], eye[2] + dz / off], eye) : NOWHERE;
    const opening = mood === 'opening' ? ease(since, 0.5, 5) : 0;
    const open = mood === 'open' ? 1 : 0;
    const shuts = mood === 'closing' ? ease(since, SHUTS.holds * 0.7, SHUTS.holds + SHUTS.runs) : 0;
    this.voice.set({
      runs: open * inside * min(1.4, 9 / gap) * (1 - 0.6 * look.calm) + 0.3 * shuts,
      holds: open * (0.5 + 0.5 * look.calm) + 0.4 * opening,
      draws: opening * inside,
      breaks: this.struck
        ? 0.5 * (mood === 'closing' ? look.broken : max(0, 1 - since / 7))
        : shuts ** 1.4,
      ...{ from: from === NOWHERE ? [0, 0, 0] : from, near },
    });
  }

  saveProvider(): SaveSectionProvider<Saved> {
    return {
      key: 'standing_sea',
      version: 1,
      migrations: [],
      parse: (data) => section.parse(data),
      capture: () => ({
        seen: this.time.seen,
        waited: Math.round(this.time.waited),
        rings: (this.rings?.places ?? []).map(([x, z]): [number, number] => [x, z]),
      }),
      restore: ({ seen, waited, rings }) => {
        this.time.seen = seen;
        this.time.waited = waited;
        this.rings?.restore(rings);
      },
      reset: () => {
        this.time.seen = this.time.waited = 0;
        this.rings?.restore([]);
      },
    };
  }

  dispose(): void {
    const { services, stuff } = this;
    for (const off of this.off.splice(0)) off();
    if (services) for (const one of this.solid.splice(0)) services.physics.removeCollider(one);
    this.visitor?.dispose();
    this.rings?.dispose();
    if (stuff) {
      services?.render.remove(stuff.mesh);
      stuff.dispose();
    }
    this.services = null;
  }
}
